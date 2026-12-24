# Ferox

Ferox is an ultra-heavy, blocky monospaced font by Jeremy Banka. Its letters
follow the skeletons of [Theia](../theia/). Their mass and their long, cut
corners take after the industrial lettering of Killzone's Helghast and the
Crosley typeface.

It has one weight, Black (900), and every glyph that Theia has: accented
Latin, joined coding operators, arrows, fractions, box drawing and symbols.
Each cell is as wide as Theia's.

As in Theia, the Greek is unfinished. Every Greek glyph but π is set not to
export, and those characters fall back to another font.

## Using Ferox

```ts
import "@librefonts/ferox/font.css"
import ferox from "@librefonts/ferox"

document.body.style.fontFamily = `${ferox.family}, monospace`
```

- `@librefonts/ferox/font.css` declares `@font-face` for the family "Ferox"
  at weight 900 and loads one WOFF2.
- `@librefonts/ferox/static/Ferox-Black.otf` is the font to install on a
  desktop.
- `@librefonts/ferox/ferox.woff2` is for a custom web stylesheet, and
  `@librefonts/ferox/ferox.otf` has the same outlines.

create-font builds variable fonts, which need an axis. Ferox has a hidden
weight axis from 900 to 1000 that changes nothing. The static OTF has no axis.

## Source and checks

`prototypes/heavy-mono` holds the drawings, from the first draft of
“handgloves” to draft 21, whose letters, digits and punctuation these are.
`prototypes/heavy-mono/ferox` holds everything else, and writes `glyphs/` and
`cmap/`:

```sh
node --conditions=development prototypes/heavy-mono/ferox/write.ts
```

Running it replaces edits made to the glyphs in the editor.

Run `pnpm build`, `pnpm lint`, `pnpm test` and `pnpm fontspector` in this
directory. Review the specimen pages under `tests/__pdf_artifacts__` after
changing the design. Fontspector expects a variable font to have a Regular
instance, so the script leaves that check out.

## License

You may use Ferox and its sources under either the
[Mozilla Public License 2.0](./LICENSE) or the
[SIL Open Font License 1.1](./OFL.txt). No Reserved Font Names are declared.
