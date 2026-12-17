# Segnavia

Segnavia is a variable sans serif by Jeremy Banka. Its upright and italic
styles each span weights 100–700. Try “Waffle”, “NATO” and “4:30” to see
the contextual connections, capitals and punctuation. The standard
ligatures include `fi`, `fj`, `ft`, `tt` and `!?`.

## Tipografia per l’orientamento

[Read the field manual](https://github.com/jeremybanka/create-font/blob/main/fonts/segnavia/field-manual/Segnavia.pdf)
or [print a pocket copy](https://github.com/jeremybanka/create-font/tree/main/fonts/segnavia/field-manual).
Follow the signs from Overlake Village to the SR 520 Trail through 16 pages
of station lettering, departures, field notes and all eight weights in both styles.

## Use Segnavia

Install `@librefonts/segnavia` and import its stylesheet once.

```ts
import "@librefonts/segnavia/font.css"
import segnavia from "@librefonts/segnavia"
import italic from "@librefonts/segnavia/italic"

document.body.style.fontFamily = `${segnavia.family}, sans-serif`
console.log(italic.instances)
```

The stylesheet registers two variable WOFF2 files under the family name
`Segnavia`. Use `font-style: italic` or an `<em>` element for the drawn
italic. The typed exports describe each style's version, weight axis,
named instances, OpenType features and metrics.

```css
blockquote {
	font-family: "Segnavia", sans-serif;
	font-style: italic;
	font-weight: 350;
}

abbr {
	font-variant-caps: all-small-caps;
}
```

For direct access, append a filename below to `@librefonts/segnavia/`.

| Use                    | Upright          | Italic                  |
| ---------------------- | ---------------- | ----------------------- |
| Custom web stylesheet  | `segnavia.woff2` | `segnavia-italic.woff2` |
| Desktop (CFF2)         | `segnavia.otf`   | `segnavia-italic.otf`   |
| TrueType compatibility | `segnavia.ttf`   | `segnavia-italic.ttf`   |

Install both styles of one desktop format for style linking. Each variable
OTF and its matching WOFF2 share the same cubic outlines and hints.

| Weight | Name              |
| ------ | ----------------- |
| 100    | Thin              |
| 200    | ExtraLight        |
| 300    | Light             |
| 350    | Book              |
| 400    | Regular or Italic |
| 500    | Medium            |
| 600    | SemiBold          |
| 700    | Bold              |

## Source and checks

The [create-font repository](https://github.com/jeremybanka/create-font/tree/main/fonts)
holds the upright project in `fonts/segnavia` and the italic project in
`fonts/segnavia-italic`. Their versions advance together through Changesets.
Only `@librefonts/segnavia` is published. Run these commands at the repository
root after building create-font.

```sh
pnpm --filter @librefonts/segnavia build
pnpm --filter @librefonts/segnavia lint
pnpm --filter @librefonts/segnavia test
pnpm --filter @librefonts/segnavia fontspector
```

The build writes both styles to `fonts/segnavia/dist`. The tests render
the sample, pangram, NATO alphabet, Cicero text and glyph inventory for
each style. The field manual check uses both built TTFs, so build before testing.
Review and commit changed pages under `tests/__pdf_artifacts__`.

The original Glyphs 2 project was split into two Glyphs 3 sources. Each
uses three masters at design coordinates 30, 130 and 210. The weight map
preserves the eight original instance locations for each style. The two
experimental display masters are outside this release.

To edit a style, run `pnpm font dev segnavia` or `pnpm font dev segnavia-italic`.
To recover the corresponding Glyphs sources, run the following commands.

```sh
pnpm font export segnavia --glyphs=Segnavia.glyphs
pnpm font export segnavia-italic --glyphs=Segnavia-Italic.glyphs
```

## License

You may use both styles of Segnavia and their sources under either the
[Mozilla Public License 2.0](./LICENSE) or the
[SIL Open Font License 1.1](./OFL.txt). No Reserved Font Names are declared.
