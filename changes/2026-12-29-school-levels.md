---
date: 2026-12-29
kind: new
where: site, blocks
pull: 37
---

A block can have several school levels: SD, SMP, SMA, S1 and S2, from primary school to master. Each level has its own words, controls, pace and questions. The gallery filters by level, a block has a switch on its page, and the address keeps the level, so a teacher can share it. In code it is `atLevel(doc, levels, "smp")`, with the levels in `@sulur/stemblocks-blocks/<block>.levels.json`.
