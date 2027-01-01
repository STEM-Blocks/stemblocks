---
date: 2027-01-01
kind: better
where: format
---
Wide, low 2D scenes now get flatter frames (up to 3.2, also with `layout`), and `label` nodes accept `size` and draw real TeX fraction bars in SVG as well as PNG and the browser. The checker now catches overlapping authored labels (including tall fractions and mid-run labels), flat scenes whose drawn parts fill only a small part of the picture, repeated arrow profiles that pierce the next row's tails, and controls that change readouts while leaving the main scene unchanged.
