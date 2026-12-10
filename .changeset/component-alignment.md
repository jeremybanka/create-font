---
"@create-font/states": minor
"@create-font/editor": minor
---

Automatically aligned components follow their bases. A composite whose components sit where Glyphs' automatic alignment puts them stays aligned through edits: when a base is respaced or its width changes, its marks move to its anchors and the composite takes its width, at that master, with undo. Composites placed by hand, such as raised numerators, keep their positions, and a composite whose own width was set keeps it. Changing a left side bearing now moves a glyph's components and anchors with its outlines, and the glyph inspector shows whether a composite is aligned.
