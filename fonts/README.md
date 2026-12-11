# Font projects

Each immediate subdirectory is an independently addressable create-font font
project. The development server discovers projects by finding
`fonts/*/create-font.json`.

When the repository contains one font, `font dev` selects it automatically. With
multiple projects, pass the directory name, as in `font dev <name>`. Run
`create-font <name>` inside the workspace to add another font project.

## A font as a package

A font project is also a workspace package, and it is built, checked and
released like any other. Theia (`fonts/theia`) is the model. Its
`package.json` carries the scripts that CI runs:

| Script        | Command                                   | What it guards                                                          |
| ------------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| `build`       | `font build`                              | The font compiles, and `dist/` holds what the package publishes.        |
| `lint`        | `font check`                              | The Adobe feature sources compile without diagnostics.                  |
| `test`        | `vp test`                                 | The checked-in specimen matches the font as it renders now.             |
| `fontspector` | `fontspector --error-code-on fail <font>` | The built font passes Google's quality checks with no FAIL diagnostics. |

The specimen test renders the font with `create-font/specimen` and compares
it with the pages checked in under `tests/__pdf_artifacts__/specimen`, using
`mondrian.pdf`'s artifact matcher. The specimen has a cover with a weight
waterfall and shaped sample text, then every glyph at each end of every axis.
It is drawn from the same model the build writes into the font, evaluated at
each location, so it shows every master's outlines.

Running the tests locally redraws the pages. Review the changed PNGs with the
font change and commit them together. In CI, where `CI` is set, a page that
differs fails the test. The job uploads the expected and actual pages and the
differences as the `specimen-differences` artifact.

The Fonts job in `.github/workflows/test.yml` runs these scripts for every
package under `fonts/` that defines them:

- it builds each font with its dependencies, then lints it;
- it verifies its specimen through the `fonts` test shard in
  `scripts/node-test-shards.ts`;
- it runs fontspector, installed by mise as `cargo:fontspector`, logs each
  package's full report, and adds it to the job summary.

To add a font to the job, give its package these scripts and list it in the
`fonts` shard. `mise install cargo:fontspector` builds the pinned
fontspector locally for the `fontspector` script; jobs install it only when
they pass it to the setup action's `packages`.
