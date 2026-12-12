import { type Category } from './trivia-questions.js';
export declare const QUESTION_COUNTS: number[];
export declare const PER_QUESTION_PRESETS: number[];
export declare const MIN_PER_QUESTION = 5;
export declare const MAX_PER_QUESTION = 60;
/** Pause after each answer to show whether it was right. */
export declare const REVEAL_SECONDS = 2;
export type TriviaQuestion = {
    category: Category;
    question: string;
    choices: string[];
    answer: number;
};
export declare function pickQuestions(categories: Category[], count: number, rand?: () => number, used?: Record<string, number>): TriviaQuestion[];
/** Total time for a round: every question's timer plus the reveal pauses. */
export declare function roundSeconds(count: number, perQuestion: number): number;
/** A player's answer is stored as "choice:milliseconds", with choice -1 when time ran out. */
export declare function encodeAnswer(choice: number, ms: number): string;
export declare function decodeAnswer(s: string | undefined): {
    choice: number;
    ms: number;
} | null;
/** 100 points for a right answer, plus up to 50 for answering fast. */
export declare function answerPoints(q: TriviaQuestion, a: {
    choice: number;
    ms: number;
} | null, perQuestion: number): number;
export declare function scoreTrivia(questions: TriviaQuestion[], perQuestion: number, plays: {
    uid: string;
    name: string;
    answers: string[];
}[]): {
    uid: string;
    name: string;
    score: number;
    correct: number;
}[];
