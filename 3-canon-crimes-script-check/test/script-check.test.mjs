import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { MAX, chapters, check, plan } from '../script-check.mjs';

const load = name => JSON.parse(fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
const script = () => load('sample-script.json');
const voices = load('sample-voices.json');

test('the sample script passes', () => assert.deepEqual(check(script()).bad, []));

test('a script with no sources is stopped', () => {
  for (const sources of [undefined, []]) assert.match(check({ ...script(), sources }).bad.join(), /no sources listed/);
});

test('missing parts, unknown speakers, markup and empty lines are stopped', () => {
  const broken = script();
  delete broken.verdict;
  broken.sections.pop();
  broken.sections[0].lines = [{ speaker: 'greg', text: 'Hello' }, { speaker: 'liam', text: '**loud**' }, { speaker: 'liam', text: ' ' }];
  const bad = check(broken).bad.join('\n');
  for (const problem of [/missing field: verdict/, /sections must be exactly/, /unknown speaker "greg"/, /markup in text/, /empty line/]) assert.match(bad, problem);
});

test('a file with no sections gets a list of problems, not a crash', () => assert.ok(check({}).bad.length > 5));

test('every line is voiced once, in order, inside the limit, with one section per request', () => {
  const long = script();
  long.sections[2].lines = Array.from({ length: 9 }, (_, i) => ({ speaker: ['bella', 'sarah', 'liam'][i % 3], text: `Line ${i} ${'word '.repeat(140)}`.trim() }));
  const { requests } = plan(long, voices);
  assert.ok(requests.every(request => request.characters <= MAX));
  assert.ok(requests.filter(request => request.section === 'charge_1').length > 1, 'the long section was split');
  const voiced = requests.flatMap(request => request.dialogue.map(line => `${request.section}|${line.text}`));
  assert.deepEqual(voiced, long.sections.flatMap(section => section.lines.map(line => `${section.id}|${line.delivery ? `[${line.delivery}] ` : ''}${line.text}`)));
});

test('a speaker with no voice is stopped before anything is sent', () => assert.throws(() => plan(script(), { ...voices, liam: {} }), /no voice for liam/));

test('chapter times come from the real audio lengths', () => {
  const marks = chapters(plan(script(), voices), () => 60.5, 0.5);
  assert.deepEqual(marks.slice(0, 3), [{ id: 'cold_open', time: '0:00' }, { id: 'intro', time: '1:01' }, { id: 'charge_1', time: '2:02' }]);
  assert.equal(marks.length, 8);
  assert.throws(() => chapters(plan(script(), voices), () => NaN), /no audio length/);
});
