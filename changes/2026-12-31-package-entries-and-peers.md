---
date: 2026-12-31
kind: breaking
where: format
---

Internal helpers of `@sulur/stemblocks` moved to `@sulur/stemblocks/internal`, and `@sulur/stemblocks/vocabs` now exports only `VOCABS`, `vocabOf`, `registerVocab` and `Vocab` (the unused `loadVocab`, `loadVocabs`, `VOCAB_LOADERS` and `VOCAB_NAMES` were removed). `@sulur/stemblocks-react` now requires `@ui-sdk/core` and `@ui-sdk/react` pinned to `0.1.0-beta.26` as peer dependencies instead of optional peers.
