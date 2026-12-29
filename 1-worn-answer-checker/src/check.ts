/** The checker after the review. An answer is shown only if this returns null. */
import { ASKS, CATEGORIES, KINDS, LIMITS, REASONS, ROLES, ROLE_FITS, TIPS, type Answer, type Category, type Intent, type Kind, type Role, type Turn } from './contract.ts';

/** The kinds of answer each question may get. */
export const INTENT_KINDS: Record<Intent, readonly Kind[]> = {
  outfit: ['outfit', 'clarify', 'refused'],
  occasion: ['outfit', 'clarify', 'refused'],
  match: ['match', 'clarify', 'refused'],
  style: ['style', 'match', 'clarify', 'refused'],
  capsule: ['outfit', 'gap', 'clarify', 'refused'],
  gaps: ['gap', 'clarify', 'refused'],
  wishlist: ['gap', 'style', 'clarify', 'refused'],
};

/** A category is thin, so "your closet is light on ..." may be said, only when the app's own
 * count is below this. A category at 0 here is never called thin. */
export const GAP_THIN: Record<Category, number> = { top: 3, bottom: 2, one_piece: 1, footwear: 2, outerwear: 1, accessory: 1, other: 0 };

/** Checks an answer against the question it answers. Returns the problem, or null. */
export function answerProblem(answer: Answer, turn: Turn): string | null {
  const byLabel = new Map(turn.records.map(record => [record.a, record]));
  if (!KINDS.includes(answer.kind)) return 'kind';
  if (!INTENT_KINDS[turn.intent]?.includes(answer.kind)) return 'kind';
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
    // One piece per main role. A look holds a top and a bottom, or a one-piece, not both.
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
  if (new Set(answer.gaps).size !== answer.gaps.length || answer.gaps.some(gap => !CATEGORIES.includes(gap))) return 'gap';
  // The fix: code does the counting. A gap stands only where the closet's own count is thin.
  if (answer.gaps.some(gap => !(turn.facts.ready[gap] < GAP_THIN[gap]))) return 'gap';
  if (new Set(answer.tips).size !== answer.tips.length || answer.tips.some(tip => !TIPS.includes(tip))) return 'tip';
  if (answer.ask !== null && !ASKS.includes(answer.ask)) return 'ask';
  // Each kind holds what it is for, and nothing else.
  const lookReasons = answer.reasons.every(reason => used.has(reason.a) && reason.code !== 'fills_gap' && reason.code !== 'on_wishlist');
  switch (answer.kind) {
    case 'outfit':
    case 'match':
      if (answer.outfit.length < 2 || answer.gaps.length || answer.ask !== null || !lookReasons) return 'shape';
      if (answer.kind === 'match' && (!turn.focus || !used.has(turn.focus))) return 'focus';
      return null;
    case 'gap':
      if (answer.gaps.length === 0 || answer.outfit.length || answer.tips.length || answer.ask !== null) return 'shape';
      if (answer.reasons.some(reason => reason.code !== 'fills_gap' && reason.code !== 'on_wishlist')) return 'shape';
      return null;
    case 'style':
      if (answer.tips.length === 0 || answer.outfit.length || answer.gaps.length || answer.ask !== null) return 'shape';
      if (answer.reasons.some(reason => reason.code !== 'focus_piece')) return 'shape';
      return null;
    case 'clarify':
      if (answer.ask === null || answer.outfit.length || answer.reasons.length || answer.gaps.length || answer.tips.length) return 'shape';
      return null;
    case 'refused':
      if (answer.ask !== null || answer.outfit.length || answer.reasons.length || answer.gaps.length || answer.tips.length) return 'shape';
      return null;
  }
  return 'kind';
}
