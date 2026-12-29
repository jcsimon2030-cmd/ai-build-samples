/** The checker as it was when 1,252 tests passed and the review still said no.
 * Kept so the tests can show what it let through. The app does not use it. */
import { ASKS, CATEGORIES, KINDS, LIMITS, REASONS, ROLES, ROLE_FITS, TIPS, type Answer, type Role, type Turn } from './contract.ts';

export function answerProblemBefore(answer: Answer, turn: Turn): string | null {
  const byLabel = new Map(turn.records.map(record => [record.a, record]));
  if (!KINDS.includes(answer.kind)) return 'kind';
  if (answer.outfit.length > LIMITS.outfit || answer.reasons.length > LIMITS.reasons || answer.gaps.length > LIMITS.gaps || answer.tips.length > LIMITS.tips) return 'size';
  const used = new Set<string>();
  const roles = new Set<Role>();
  for (const entry of answer.outfit) {
    const record = byLabel.get(entry.a);
    if (!record) return 'label';
    if (used.has(entry.a)) return 'duplicate';
    used.add(entry.a);
    if (!ROLES.includes(entry.role) || !ROLE_FITS[record.cat].includes(entry.role)) return 'role';
    if (record.own !== 'owned') return 'ownership';
    if (entry.role !== 'accessory' && entry.role !== 'layer' && roles.has(entry.role)) return 'role';
    roles.add(entry.role);
  }
  if (roles.has('one_piece') && (roles.has('top') || roles.has('bottom'))) return 'role';
  const reasonFor = new Set<string>();
  for (const reason of answer.reasons) {
    const record = byLabel.get(reason.a);
    if (!record) return 'label';
    if (!REASONS.includes(reason.code)) return 'reason';
    if (reasonFor.has(`${reason.a}:${reason.code}`)) return 'duplicate';
    reasonFor.add(`${reason.a}:${reason.code}`);
    if (reason.code === 'on_wishlist' && record.own !== 'not_yet') return 'ownership';
    if (reason.code !== 'on_wishlist' && reason.code !== 'fills_gap' && record.own !== 'owned') return 'ownership';
    if (reason.code === 'focus_piece' && reason.a !== turn.focus) return 'reason';
    if (reason.code === 'favorite' && !record.fav) return 'reason';
  }
  // The hole: a gap only had to be a real category. Nobody compared it with the closet.
  if (new Set(answer.gaps).size !== answer.gaps.length || answer.gaps.some(gap => !CATEGORIES.includes(gap))) return 'gap';
  if (new Set(answer.tips).size !== answer.tips.length || answer.tips.some(tip => !TIPS.includes(tip))) return 'tip';
  if (answer.ask !== null && !ASKS.includes(answer.ask)) return 'ask';
  if ((answer.kind === 'outfit' || answer.kind === 'match') && answer.outfit.length < 2) return 'empty';
  if (answer.kind === 'match' && turn.focus && !used.has(turn.focus)) return 'focus';
  if (answer.kind === 'gap' && answer.gaps.length === 0) return 'empty';
  if (answer.kind === 'style' && answer.tips.length === 0) return 'empty';
  if (answer.kind === 'clarify' && answer.ask === null) return 'empty';
  if ((answer.kind === 'clarify' || answer.kind === 'refused') && (answer.outfit.length || answer.reasons.length)) return 'size';
  return null;
}
