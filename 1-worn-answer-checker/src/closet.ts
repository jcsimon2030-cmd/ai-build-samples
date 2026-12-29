/** Counts the closet and builds one turn. Cut down from the app: the real one also searches for
 * the best 24 pieces, keeps off-topic questions on the phone and asks for permission first. */
import { CATEGORIES, LIMITS, type Answer, type Category, type Facts, type Intent, type PieceRecord, type Turn } from './contract.ts';

export interface Piece {
  id: string;
  name: string;
  category: Category;
  /** ready: can be worn now. away: in the wash, lent, stored. not_yet: wanted, not owned. gone: sold or donated. */
  standing: 'ready' | 'away' | 'not_yet' | 'gone';
  favorite?: boolean;
}

export function countCloset(pieces: readonly Piece[]): Facts {
  const ready = Object.fromEntries(CATEGORIES.map(category => [category, 0])) as Record<Category, number>;
  const facts: Facts = { searched: 0, ready, away: 0, notYet: 0 };
  for (const piece of pieces) {
    if (piece.standing === 'gone') continue;
    facts.searched += 1;
    if (piece.standing === 'ready') ready[piece.category] += 1;
    else if (piece.standing === 'away') facts.away += 1;
    else facts.notYet += 1;
  }
  return facts;
}

/** Real ids stay in `labels`, on this side. Only r1, r2 ... would go to the model. */
export function makeTurn(pieces: readonly Piece[], intent: Intent, focusId: string | null = null): { turn: Turn; labels: Map<string, string> } {
  const wantsNotYet = intent === 'gaps' || intent === 'capsule' || intent === 'wishlist';
  const usable = pieces.filter(piece => piece.standing === 'ready' || (wantsNotYet && piece.standing === 'not_yet'));
  const focusFirst = [...usable].sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId));
  const labels = new Map<string, string>();
  const records = focusFirst.slice(0, LIMITS.records).map((piece, i): PieceRecord => {
    const a = `r${i + 1}`;
    labels.set(a, piece.id);
    return { a, name: piece.name, cat: piece.category, own: piece.standing === 'not_yet' ? 'not_yet' : 'owned', fav: !!piece.favorite };
  });
  const focus = [...labels].find(([, id]) => id === focusId)?.[0] ?? null;
  return { turn: { intent, focus, records, facts: countCloset(pieces) }, labels };
}

const CATEGORY_LABEL: Record<Category, string> = { top: 'tops', bottom: 'bottoms', one_piece: 'dresses and one-pieces', footwear: 'shoes', outerwear: 'jackets and coats', accessory: 'accessories', other: 'other pieces' };

/** The app's own words. Called only after the check. */
export function sentences(answer: Answer, turn: Turn): string[] {
  const nameOf = (label: string) => turn.records.find(record => record.a === label)!.name;
  return [
    ...(answer.outfit.length ? [`Wear: ${answer.outfit.map(entry => nameOf(entry.a)).join(', ')}.`] : []),
    ...answer.gaps.map(gap => `Your closet is light on ${CATEGORY_LABEL[gap]}.`),
  ];
}
