export declare const RANKS: string[];
export declare const SUITS: string[];
export declare const GRID_SIZE = 16;
export declare const COMMUNITY_SIZE = 3;
export declare const PICKS = 2;
/** Time to memorize (seconds). */
export declare const LOOK_PRESETS: number[];
/** Time to pick (seconds). "No limit" is stored as NO_LIMIT. */
export declare const PICK_PRESETS: number[];
export declare const NO_LIMIT = 600;
export declare const SUIT_SYMBOL: Record<string, string>;
export declare const rankOf: (c: string) => string;
export declare const suitOf: (c: string) => string;
export declare const isRed: (c: string) => boolean;
/** 'TD' -> '10' for display. */
export declare const rankLabel: (c: string) => string;
export declare const cardLabel: (c: string) => string;
/** A fresh deal: 16 cards for the grid and 3 different community cards. */
export declare function deal(rand?: () => number): {
    cards: string[];
    community: string[];
};
export type Hand = {
    /** 1 high card … 9 straight flush. */
    category: number;
    /** Higher is better; equal scores are a tie. 0 = no hand. */
    score: number;
    name: string;
};
export declare const NO_HAND: Hand;
/** Rates exactly 5 cards. */
export declare function evaluate(cards: string[]): Hand;
/** A play's picks are card positions (0-15) saved as strings. Keeps the first 2 valid, different ones. */
export declare function picksOf(words: string[]): number[];
export declare function handFor(cards: string[], community: string[], words: string[]): {
    picks: number[];
    five: string[];
    hand: Hand;
};
export type Standing = {
    uid: string;
    name: string;
    picks: number[];
    five: string[];
    hand: Hand;
    place: number;
};
/** Best hand first. Tied hands share a place and the next place is skipped (1, 1, 3). */
export declare function rankHands(cards: string[], community: string[], plays: {
    uid: string;
    name: string;
    words: string[];
}[]): Standing[];
export declare const timeLabel: (s: number) => string;
/** Hand names by category, for the practice target. */
export declare const CATEGORY_NAMES: string[];
/** The best hand any 2 of the 16 cards can make with the community cards (the practice target). */
export declare function bestHand(cards: string[], community: string[]): {
    picks: number[];
    five: string[];
    hand: Hand;
};
