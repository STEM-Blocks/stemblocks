### Ask before you show

- **Options:** 2 to 4 options reflecting real student misconceptions; exactly one has `"right": true`. The question names all options or none.
- **Replies:** Explain which idea a wrong option comes from and what the scene shows instead. Never write "Right" or "Wrong" (the UI adds it).
- **Waiting state:** The scene pauses at `at` (default 0) with `ask.set` applied, then plays to `until` after a choice. Anything only in beat `set` is already visible while the reader thinks.
- **No spoilers:** The beat `title`, `say` and `show` stay hidden until answered. Keep live result values out of the question, keep revealing arrows or labels hidden (via `ask.set` or outside `focus`), and keep the block's `title` and `about` spoiler-free.
- **Live numbers in `say`:** `{name}` reads the current time. For an end state ("ends at", "settles at"), write a closed-form formula (e.g. `{V*(1 - exp(-1)):2|V}`) and verify it with a `check`; otherwise state the current value ("is now at {T:3}").
- **Translucent overlaps:** If the answer relies on overlapping translucent shapes looking brighter, use separate nodes; the browser renders only the nearest copy of one `repeat`.
- **Inspecting:** `--beat <id>` draws the end of the beat; `--beats` draws every beat plus the question frame (or pass `--t` with `at` and `--set` with `ask.set`).
- **Assistant use:** `stem_read` exposes the question and answer; `stem_control` with `answer` submits it. While waiting, give a hint, never the answer.
