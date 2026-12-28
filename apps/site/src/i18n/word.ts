/** Marks a word in a table that is said later, so that scripts/translations.ts finds it. */
export const word = <T extends string>(english: T): T => english;
