export type Category = 'Geography' | 'Science & Nature' | 'History' | 'Sports' | 'Movies & TV' | 'Music' | 'Food & Drink' | 'General Knowledge';
type Q = [string, string, string, string, string, 1 | 2 | 3];
export declare const BANK: Record<Category, Q[]>;
export declare const CATEGORIES: Category[];
export {};
