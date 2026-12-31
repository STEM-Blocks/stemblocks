/**
 * Vocabulary inspection and runtime registration for external consumers.
 * All built-in vocabularies are loaded by default; use `registerVocab` to register a custom vocabulary.
 */
import type { Vocab } from "./vocab.ts";
import { registerVocab, VOCABS, vocabOf } from "./vocabularies.ts";

export { registerVocab, VOCABS, vocabOf };
export type { Vocab };
