---
"create-font": minor
---

`create-font/specimen` renders a font project's specimen as a PDF: a cover
with a weight waterfall and shaped sample text, then every glyph at each end
of every axis, drawn from the compiled font at each location. The same font
always renders the same bytes, so a font package can check its specimen in
and fail CI when it is out of date.
