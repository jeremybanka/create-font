# Manufab

Jeremy Banka designed Manufab in 2019. Its weight axis runs from Razor (10)
to Bold (700), with nine named instances. Bold is the default master. The
contextual alternates feature changes the T after F, T or E.

## Using Manufab

```ts
import "@librefonts/manufab/font.css"
import manufab from "@librefonts/manufab"

document.body.style.fontFamily = `${manufab.family}, sans-serif`
```

The stylesheet loads one variable WOFF2 across the full weight range.
The default export describes the family, axes, instances, metrics and features.

- Use `@librefonts/manufab/manufab.woff2` for a custom web stylesheet.
- Install `@librefonts/manufab/manufab.otf` for the variable CFF2 desktop font.
- For a single weight, use a hinted static OTF such as
  `@librefonts/manufab/static/Manufab-Razor.otf`. Replace `Razor` with
  `Thin`, `Ultralight`, `Light`, `Book`, `Regular`, `Medium`, `Demibold` or `Bold`.

The variable OTF and WOFF2 share the same cubic outlines and hints.

## Source and coverage

Run `pnpm font dev manufab` from the workspace root to edit the two masters.
The project keeps the imported Glyphs 2 data in `interchange/glyphs-app/`.
The current Glyphs exporter requires a Glyphs 3 source, so this project
supports editing and building in create-font but cannot round-trip to Glyphs 2.

The source includes unfinished drawings for the asterisk, percent sign,
braces, inverted question mark, modifier circumflex and tabular digits.
These empty placeholders stay out of the build so missing characters can
fall back to another font. The font includes a visible missing-character
box and composes Ü from U and the combining diaeresis.

Run `pnpm build`, `pnpm lint`, `pnpm test` and `pnpm fontspector` in this
directory. Review the specimen pages under `tests/__pdf_artifacts__` after
changing the design.

## License

Use Manufab and its sources under either the [Mozilla Public License 2.0](LICENSE)
or the [SIL Open Font License 1.1](OFL.txt).
