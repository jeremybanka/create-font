# Font projects

Each immediate subdirectory is an independently addressable create-font font
project. The development server discovers projects by finding
`fonts/*/create-font.json`.

When the repository contains one font, `font dev` selects it automatically. With
multiple projects, pass the directory name, as in `font dev <name>`. Run
`create-font <name>` inside the workspace to add another font project.

## Libre Fonts

- [Manufab](manufab/) has nine named weights from Razor to Bold. Use it to
  profile curve conversion and compare export formats.
- [Segnavia](segnavia/) includes upright and [italic](segnavia-italic/) styles.
- [Theia](theia/) is a monospaced coding family with contextual alternates.
- [Ferox](ferox/) is an ultra-heavy, blocky companion to Theia with one weight.

## Choosing a format

Import `@librefonts/<family>/font.css` once to register the family on the web.
It references only WOFF2 files. Import `@librefonts/<family>` for typed
metadata without loading a font. Segnavia also exposes italic metadata at
`@librefonts/segnavia/italic`.

The variable font filenames use lowercase family names, with `-italic` for Segnavia's
second style. For example, `@librefonts/segnavia/segnavia-italic.woff2` and
`@librefonts/segnavia/segnavia-italic.otf` provide the same variable CFF2
outlines and hints for web and desktop use. Replace any direct `.ttf` import with `.otf`
for desktop use or `.woff2` for web use. The standalone `font build` command
still produces a TrueType file by default.

For print and applications without variable font controls, each named style
has a separate hinted OpenType/CFF file. Resolve the case-sensitive path
`@librefonts/<family>/static/<Family>-<Style>.otf`, omitting spaces in the
style name. For example, a Node application can find the file with

```ts
const bold = import.meta
	.resolve("@librefonts/segnavia/static/Segnavia-BoldItalic.otf")
```

These files add to the npm download. The web stylesheet still loads only
the variable WOFF2 files.

## A font as a package

A font project is also a workspace package, and it is built, checked and
released like any other. Theia (`fonts/theia`) is the model. Its
`package.json` carries the scripts that CI runs:

| Script        | Command                                                   | What it guards                                                          |
| ------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `build`       | `font build` and `package-static-fonts.ts`                | Build variable OTF and WOFF2, static OTFs, metadata and CSS.            |
| `lint`        | `font check`                                              | The Adobe feature sources compile without diagnostics.                  |
| `test`        | `vp test`                                                 | The checked-in specimens match the font as it renders now.              |
| `fontspector` | `fontspector --error-code-on fail -x overlaps_bit <font>` | The built font passes Google's quality checks with no FAIL diagnostics. |

The static packaging script stages the current batch in `dist/instances/`.
This keeps earlier CLI builds in `dist/static/` out of the archive and allows
Theia's public filenames to stay stable across versions. Segnavia stages both
projects together. The package checks resolve every exported instance from
the tarball and compare its weight and style to the typed metadata.

The Libre Fonts packages also run the Google Fonts licensing checks before the
universal profile on the OTFs. Fontspector 1.9.3 expects a TrueType `gvar`
table for `overlaps_bit`, so the CFF2 checks exclude this one test.
Pass the built fonts and the matching `OFL.txt` together
in one directory so Fontspector checks the notice against the actual files.
Name IDs 13 and 14 carry the standard OFL notice and URL. ID 10 explains
the additional MPL option and links to the sources.

The specimen test renders the font's standard specimens with
`create-font/specimen` and compares each with the pages checked in under
`tests/__pdf_artifacts__`, using `mondrian.pdf`'s artifact matcher:

- `sample`: Wikipedia's typeface specimen, with the theme color as its
  band and the theme word as its sample word;
- `pangram`: "The five boxing wizards jump quickly." at each named instance;
- `nato`: the NATO phonetic alphabet;
- `cicero`: Rackham's translation of the passage of Cicero that Lorem ipsum
  comes from;
- `glyphs`: every glyph at each end of every axis.

They're drawn from the same model the build writes into the font, evaluated
at each location, so they show every master's outlines. The test passes the
theme to `renderProjectSpecimens`.

Running the tests locally redraws the pages. Review the changed PNGs with the
font change and commit them together. In CI, where `CI` is set, a page that
differs fails the test. The job uploads the expected and actual pages and the
differences as the `specimen-differences` artifact.

The Fonts job in `.github/workflows/test.yml` runs these scripts for every
package under `fonts/` that defines them:

- it builds each font with its dependencies, then lints it;
- `node scripts/check-font-packages.ts` packs the four public families and
  verifies their metadata, stylesheets and binary exports from a temporary
  consumer project;
- it verifies its specimen through the `fonts` test shard in
  `scripts/node-test-shards.ts`;
- it runs fontspector, installed by mise as `cargo:fontspector`, logs each
  package's full report, and adds it to the job summary.

To add a font to the job, give its package these scripts and list it in the
`fonts` shard. `mise install cargo:fontspector` builds the pinned
fontspector locally for the `fontspector` script; jobs install it only when
they pass it to the setup action's `packages`.
