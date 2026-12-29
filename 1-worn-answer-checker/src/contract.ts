/** The shapes one question and one answer may take. Nothing here talks to a model.
 *
 * The model never sends sentences. It picks from the fixed lists below, and the app writes the
 * words. So an invented garment, a link or a block of code has no field to travel in. */

export const CATEGORIES = ['top', 'bottom', 'one_piece', 'footwear', 'outerwear', 'accessory', 'other'] as const;
export type Category = typeof CATEGORIES[number];

/** What the person is asking for, worked out on the phone. */
export const INTENTS = ['outfit', 'match', 'occasion', 'style', 'capsule', 'gaps', 'wishlist'] as const;
export type Intent = typeof INTENTS[number];

/** The kinds of answer. */
export const KINDS = ['outfit', 'match', 'gap', 'style', 'clarify', 'refused'] as const;
export type Kind = typeof KINDS[number];

/** A piece's place in a look, and which roles a piece of each category may take. */
export const ROLES = ['top', 'bottom', 'one_piece', 'footwear', 'outerwear', 'layer', 'accessory'] as const;
export type Role = typeof ROLES[number];
export const ROLE_FITS: Record<Category, readonly Role[]> = {
  top: ['top', 'layer'],
  bottom: ['bottom'],
  one_piece: ['one_piece'],
  footwear: ['footwear'],
  outerwear: ['outerwear', 'layer'],
  accessory: ['accessory'],
  other: ['accessory', 'layer'],
};

export const REASONS = ['color_match', 'color_contrast', 'neutral_base', 'occasion_fit', 'favorite', 'versatile', 'layering', 'completes_look', 'focus_piece', 'fills_gap', 'on_wishlist'] as const;
export type Reason = typeof REASONS[number];
export const TIPS = ['tuck_top', 'roll_sleeves', 'match_leathers', 'one_statement', 'tonal_look', 'add_texture', 'balance_proportions', 'dress_up_shoes', 'dress_down_sneakers', 'layer_light', 'belt_waist', 'cuff_hem'] as const;
export type Tip = typeof TIPS[number];
export const ASKS = ['which_occasion', 'which_piece', 'how_formal', 'what_weather', 'more_pieces'] as const;
export type Ask = typeof ASKS[number];

export const LIMITS = { records: 24, outfit: 6, reasons: 8, gaps: 4, tips: 3 } as const;

/** One piece as the model sees it. `a` is a throwaway label (r1, r2 ...), never the real id. */
export interface PieceRecord {
  a: string;
  name: string;
  cat: Category;
  own: 'owned' | 'not_yet';
  fav: boolean;
}

/** Counts worked out by the app from the whole closet, never by the model. */
export interface Facts {
  searched: number;
  /** Owned pieces ready to wear, by category. */
  ready: Record<Category, number>;
  /** Owned pieces in the wash, at the tailor, lent out or in storage. */
  away: number;
  notYet: number;
}

export interface Turn {
  intent: Intent;
  /** The label of the piece the question is about, if there is one. */
  focus: string | null;
  records: PieceRecord[];
  facts: Facts;
}

export interface Answer {
  kind: Kind;
  outfit: Array<{ a: string; role: Role }>;
  reasons: Array<{ a: string; code: Reason }>;
  gaps: Category[];
  tips: Tip[];
  ask: Ask | null;
}
