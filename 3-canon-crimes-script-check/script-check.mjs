#!/usr/bin/env node
// Helper for a podcast pipeline. Needs only Node. Trimmed from the plugin's own helper.
//   node script-check.mjs check      sample-script.json
//   node script-check.mjs voice-plan sample-script.json sample-voices.json
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const ORDER = ['cold_open', 'intro', 'charge_1', 'charge_2', 'charge_3', 'real_protagonist', 'cowards_cut', 'fallout_verdict'];
const CAST = ['bella', 'sarah', 'liam'];
const VERDICTS = ['Guilty', 'Guilty with mitigating circumstances', 'Acquitted on a technicality'];
export const MAX = 2000;     // most characters to send the voice service in one request

const words = t => t.trim().split(/\s+/).filter(Boolean).length;
const spoken = l => (l.delivery ? `[${l.delivery}] ` : '') + l.text;
const lines = s => (s.sections ?? []).flatMap(x => x.lines.map(l => ({ section: x.id, speaker: l.speaker ?? x.speaker, ...l })));
const clock = s => {
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};

/** Everything that must be right before any money is spent on voices. */
export function check(s) {
  const bad = [], warn = [];
  for (const k of ['episode', 'title', 'movie_on_trial', 'canon_crime', 'real_protagonist', 'verdict', 'youtube_title', 'youtube_description'])
    if (!s[k]) bad.push(`missing field: ${k}`);
  if (!VERDICTS.includes(s.verdict)) bad.push(`verdict not recognised: ${s.verdict}`);
  if ((s.youtube_title ?? '').length >= 100) bad.push('youtube_title must be under 100 characters');
  const ids = (s.sections ?? []).map(x => x.id);
  if (ids.join() !== ORDER.join()) bad.push(`sections must be exactly: ${ORDER.join(', ')}`);
  for (const l of lines(s)) {
    if (!CAST.includes(l.speaker)) bad.push(`${l.section}: unknown speaker "${l.speaker}"`);
    if (!l.text?.trim()) { bad.push(`${l.section}: empty line`); continue; }
    if (/[*_#{}]|\[/.test(l.text)) bad.push(`${l.section}: markup in text: ${l.text.slice(0, 50)}`);
    if (spoken(l).length > MAX) bad.push(`${l.section}: one line is over ${MAX} characters`);
  }
  for (const x of s.sections ?? []) if (x.type === 'charge') {
    if (!x.title) bad.push(`${x.id}: no title`);
    if (!CAST.every(c => x.lines.some(l => l.speaker === c))) warn.push(`${x.id}: not all three voices speak`);
  }
  if (!s.sources?.length) bad.push('no sources listed: every production fact and quote needs one');
  const n = lines(s).reduce((a, l) => a + words(l.text ?? ''), 0);
  const c = lines(s).reduce((a, l) => a + spoken(l).length, 0);
  return { bad, warn, words: n, characters: c, minutes: +(n / 150).toFixed(1) };
}

/** Splits the script into voice requests. Two sections never share one, so chapter times stay exact. */
export function plan(s, v) {
  const out = [];
  for (const x of s.sections) {
    let cur = null;
    for (const l of x.lines) {
      const who = l.speaker ?? x.speaker, text = spoken(l);
      if (!v[who]?.voice_id) throw new Error(`no voice for ${who}`);
      if (!cur || cur.characters + text.length > MAX) {
        cur = { id: `r${String(out.length + 1).padStart(3, '0')}`, section: x.id, characters: 0, dialogue: [] };
        out.push(cur);
      }
      cur.characters += text.length;
      cur.dialogue.push({ speaker: who, text, voice_id: v[who].voice_id });
    }
  }
  return { episode: s.episode, characters: out.reduce((a, r) => a + r.characters, 0), requests: out };
}

/** Chapter times from the measured length of each finished audio file, not from a guess. */
export function chapters(p, secondsOf, gap = 0) {
  let t = 0; const at = {};
  for (const r of p.requests) {
    const d = secondsOf(r.id);
    if (!(d > 0)) throw new Error(`no audio length for ${r.id}`);
    at[r.section] ??= t;
    t += d + gap;
  }
  return Object.entries(at).map(([id, seconds]) => ({ id, time: clock(seconds) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [cmd, file, voices] = process.argv.slice(2);
  const load = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  const die = m => { console.error(m); process.exit(1); };
  if (!['check', 'voice-plan'].includes(cmd) || !file || (cmd === 'voice-plan' && !voices)) die('usage: node script-check.mjs check script.json | voice-plan script.json voices.json');
  const s = load(file), r = check(s);
  console.log(`${r.words} words, about ${r.minutes} minutes, ${r.characters} characters to voice`);
  r.warn.forEach(w => console.log('look at: ' + w));
  if (r.bad.length) die('PROBLEMS\n' + r.bad.join('\n'));
  if (cmd === 'check') console.log('script is valid');
  else console.log(JSON.stringify(plan(s, load(voices)), null, 2));
}
