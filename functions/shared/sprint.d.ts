export type Level = 'easy' | 'medium' | 'hard';
export declare const LEVELS: {
    id: Level;
    label: string;
    blurb: string;
}[];
export declare const TIMER_PRESETS: number[];
export declare const MIN_SECONDS = 30;
export declare const MAX_SECONDS = 300;
export declare const MAX_PROBLEMS = 400;
type Op = '+' | '-' | 'x' | '/';
export declare const SYMBOL: Record<Op, string>;
/** Enough problems that nobody runs out: about three a second, plus some spare. */
export declare function problemCount(seconds: number): number;
export declare function makeProblems(level: Level, count: number, rand?: () => number): string[];
export declare function parseProblem(p: string): {
    a: number;
    op: Op;
    b: number;
};
export declare function answerOf(p: string): number;
export declare function showProblem(p: string): string;
/** Each answer is stored by problem: the number typed, or '-' when skipped. One point per right answer. */
export declare function scoreSprint(problems: string[], plays: {
    uid: string;
    name: string;
    answers: string[];
}[]): {
    uid: string;
    name: string;
    score: number;
    right: number;
    skipped: number;
}[];
export {};
