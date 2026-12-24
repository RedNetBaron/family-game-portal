export declare const CATEGORY_COUNTS: number[];
export declare const TIMER_PRESETS: number[];
export declare const CHALLENGE_MS: number;
/** Lowercase, drop a leading "the/a/an", keep only letters and digits. */
export declare function normalize(answer: string): string;
export declare function startsWithLetter(answer: string, letter: string): boolean;
/**
 * Points for an accepted answer: 1 point for each main word when every main word starts with the letter
 * ("Bugs Bunny" = 2, "Bed Bath and Beyond" = 3 for B). Small words like "and" or "of" are skipped.
 * If any main word starts with another letter ("Bob Dylan"), the answer scores 1.
 */
export declare function answerPoints(answer: string, letter: string): number;
export type AnswerStatus = 'ok' | 'blank' | 'wrong-letter' | 'duplicate' | 'rejected';
export type ScoredAnswer = {
    uid: string;
    name: string;
    answer: string;
    status: AnswerStatus;
    points: number;
    rejectVotes: number;
};
export type PlayAnswers = {
    uid: string;
    name: string;
    answers: string[];
};
/** votes: voter uid -> set of "categoryIndex|authorUid" keys they reject. */
export declare function scoreGame(letter: string, categoryCount: number, plays: PlayAnswers[], votes: Record<string, Record<string, boolean>>): {
    byCategory: ScoredAnswer[][];
    standings: {
        uid: string;
        name: string;
        score: number;
    }[];
};
