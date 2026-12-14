# Brahmin

Brahmin is a variable sans serif by Jeremy Banka. Its upright and italic
styles each span weights 100–700. Try “Waffle”, “NATO” and “4:30” to see
the contextual connections, capitals and punctuation. The standard
ligatures include `fi`, `fj`, `ft`, `tt` and `!?`.

## Use Brahmin

Install `@librefonts/brahmin` and import its stylesheet once.

```ts
import "@librefonts/brahmin/font.css"
import brahmin from "@librefonts/brahmin"
import italic from "@librefonts/brahmin/italic"

document.body.style.fontFamily = `${brahmin.family}, sans-serif`
console.log(italic.instances)
```

The stylesheet registers two variable fonts under the family name
`Brahmin`. Use `font-style: italic` or an `<em>` element for the drawn
italic. The typed exports describe each style's version, weight axis,
named instances, OpenType features and metrics.

```css
blockquote {
	font-family: "Brahmin", sans-serif;
	font-style: italic;
	font-weight: 350;
}

abbr {
	font-variant-caps: all-small-caps;
}
```

For desktop or native use, the package exports
`@librefonts/brahmin/brahmin.ttf` and
`@librefonts/brahmin/brahmin-italic.ttf`. Install both for style linking.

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
holds the upright project in `fonts/brahmin` and the italic project in
`fonts/brahmin-italic`. Their versions advance together through Changesets.
Only `@librefonts/brahmin` is published. Run these commands at the repository
root after building create-font.

```sh
pnpm --filter @librefonts/brahmin build
pnpm --filter @librefonts/brahmin lint
pnpm --filter @librefonts/brahmin test
pnpm --filter @librefonts/brahmin fontspector
```

The build writes both styles to `fonts/brahmin/dist`. The tests render
the sample, pangram, NATO alphabet, Cicero text and glyph inventory for
each style. Review and commit changed pages under `tests/__pdf_artifacts__`.

The original Glyphs 2 project was split into two Glyphs 3 sources. Each
uses three masters at design coordinates 30, 130 and 210. The weight map
preserves the eight original instance locations for each style. The two
experimental display masters are outside this release.

To edit a style, run `pnpm font dev brahmin` or `pnpm font dev brahmin-italic`.
To recover the corresponding Glyphs sources, run the following commands.

```sh
pnpm font export brahmin --glyphs=Brahmin.glyphs
pnpm font export brahmin-italic --glyphs=Brahmin-Italic.glyphs
```

## License

You may use both styles of Brahmin and their sources under either the
[Mozilla Public License 2.0](./LICENSE) or the
[SIL Open Font License 1.1](./OFL.txt). No Reserved Font Names are declared.
