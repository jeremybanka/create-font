# create-font

`create-font` is the application package for the create-font font toolchain. It
ships three Node-compatible executables with separate roles. Create a new
workspace with the initializer:

```sh
npx create-font my-font
cd my-font
npm exec -- font dev
```

The generated workspace lists only `create-font` as a development dependency.
Installing that package links both `create-font` and `font` locally. Inside an
existing workspace, the initializer adds another font project without replacing
the workspace or reinstalling its dependencies:

Run `npx create-font display-font` to add another font.

The repository development workflow, browser builds, and test suite use the
Node and pnpm versions pinned by `mise.toml`. The installed runtime source uses
Node-compatible APIs that Bun also implements. The interactive Elysia server
selects its native Bun adapter under Bun and its official Node adapter
otherwise. A smaller Bun CI job exercises the native adapter and built CLI. The
command-line interface is defined with `comline`; its interactive server is an
Elysia application; and
`create-font/rpc-client` exposes the corresponding Eden Treaty client factory.
The reusable workspace routes and client typing live in `@create-font/server`;
this package composes them with the editor application and CLI build handler.
The composed application discovers projects below `fonts/`, attaches the
filesystem source service, and hydrates the editor through the same Elysia/Eden
contract used for persistence. This keeps the server independent from the
atom.io implementation in `@create-font/states`.

## Executables

`create-font [name]` creates a workspace when the current directory is not one,
or creates `fonts/<name>` when run inside an existing create-font workspace. A
new workspace contains a private `package.json`, the local `create-font`
development dependency, and a minimal validated Regular font source with one
default master. New workspaces use `npm install` by default. Pass
`--package-manager=pnpm`, `--package-manager=yarn`, or `--package-manager=bun`
to choose another installer, or `--no-install` to defer installation.

Import a Glyphs 2, 3, or 4 text source directly into the same native directory
format with `--from`:

```sh
npx create-font --from ./MyFamily.glyphs --no-install
# or choose the project directory name explicitly
npx create-font my-family --from ./MyFamily.glyphs
```

Without an explicit name, a filesystem-safe form of the `.glyphs` filename
becomes the workspace and font directory name. Import finishes parsing,
lowering, and native source validation before it creates the font directory,
writes all font JSON units in a private sibling directory, then publishes that
complete font project with one rename. A newly named workspace is staged as a
whole when its destination does not exist. When the destination is an existing
user-owned empty directory, that directory is preserved and workspace metadata
can precede the atomic font-directory publication. Syntax and lowering failures
include a source path (and line/column for plist syntax); lossy but usable
conversions are printed as warnings. Binary plists and `.glyphspackage`
directories are not accepted—save an editable text `.glyphs` file first.
Components and anchors stay native components and anchors. Data create-font
does not model yet, such as guides, background and special layers, per-master
kerning, and feature code outside create-font's supported subset, is kept
under `interchange/glyphs-app/` in the font directory so it can be exported
again, and is diagnosed with a warning. See the `@create-font/glyphs-app`
support table for the complete conversion contract and limits.

`font build [name]` validates the selected directory source, projects it through
the editor compiler, and emits a deterministic variable TrueType font by default. Run
inside a font project, it builds that project, so a font's own package
`build` script can be `font build`.

Use `font build [name] --format=cff2` to deliver one variable OpenType
`.otf` with the original cubic curves, named instances, variable advances
and layout. Use `--format=ttf` for explicit TrueType output. The workspace
API accepts the same choice with `POST /api/build?format=cff2`.
See the [Manufab proof](../../docs/variable-export-proof.md) for a comparison.

Use `font build [name] --format=otf` to export all named styles to
`dist/static/<PostScriptName>.otf` as individual classic CFF files. Add
`--instance="Bold Italic"` for one style or `--hinting=auto` for CFF hints.
This leaves the variable package and stylesheet alone. See the
[static OpenType proof](../../docs/static-otf.md).

Use `font build [name] --format=woff2` or `POST /api/build?format=woff2`
for web delivery. This writes both a variable CFF2 `.otf` and a compressed
`.woff2` from one compilation. The stylesheet references the webfont. Both
files honor `--hinting=auto` (or `&hinting=auto` in the API). See the
[download sizes and browser checks](../../docs/woff2.md).

For small text, try `font build [name] --format=cff2 --hinting=auto` or
`POST /api/build?format=cff2&hinting=auto`. This embeds alignment and stem
hints in the same variable file used by the stylesheet. Use `--hinting=none`
(the default) to build without hints. Both commands write the same filename,
so save a copy before comparing them. Requesting automatic hints for TrueType
fails before writing. The editor preview stays unhinted.
See the [small-text proofs](../../docs/hinting.md) for renderer differences.

Variable builds write these files to the project's `dist/` directory. Switching
formats keeps the existing binaries and refreshes the shared CSS and metadata for the
last build. Projects with explicit npm export maps can add `.otf` and `.woff2` entries
to expose the binaries directly.

- `<project>.ttf` or `<project>.otf`, named after the project directory,
  plus `<project>.woff2` for web builds
- `font.css`, an `@font-face` rule with a relative `url()` that bundlers
  resolve and hash, covering the `wght` and `wdth` axis ranges, and
  `font.css.d.ts`, so TypeScript accepts the stylesheet import;
- `index.js` and `index.d.ts`, the font's family, version, axes, named
  instances, layout features and vertical metrics, typed as literal values.

The source reader only looks in the source format's own directories, so
`dist/`, `node_modules/` and tests beside the source are not source. The
command prints each output's absolute path. Each file is replaced atomically
only after source validation, target ingestion, and serialization complete.

Run `npm exec -- font build manufab` to build with Node, or invoke the
same local executable with Bun.

`font export [name] --glyphs=<file>.glyphs` writes a font imported from Glyphs
back to a `.glyphs` file, replacing it atomically. An unchanged import exports
byte for byte. Outlines, components, anchors, widths, Unicode values, and
feature code edited in create-font are written back; edits to font info, axes,
masters, instances, and kerning are not yet, and the command warns when it
finds them. Feature entries Glyphs generates automatically are regenerated from
the current glyphs when the font builds, validates, or exports, as Glyphs does
when it exports. Fonts imported from Glyphs format 2 cannot be exported; save
the source in Glyphs 3 or later and import it again.

The target-v1 profile supports simple unhinted quadratic glyphs, complete
`gvar` point deltas, a Windows Unicode `cmap`, named instances, the required
13-table variable TrueType set, and optional `avar`. Builds add `GSUB` from
feature code, `GPOS` kerning and `mark`/`mkmk` attachment from anchors, with
anchor positions that vary across masters, and a `GDEF` class for each glyph:
its `category` when set, otherwise a base when it has anchors marks attach to
and a ligature when its name joins glyphs with `_`. Composite glyphs, color,
vertical metrics, and instructions remain later profiles.

`font dev [name]` starts the Elysia workspace process on loopback by default. It
discovers `fonts/*/create-font.json`, selects the sole project automatically, and
serves its validated source units through the workspace RPC. With multiple font
projects, select one by directory name:

Run `npm exec -- font dev manufab` with Node, or invoke the same local
executable with Bun. The server uses the Create Art application group's
distinctive `http://127.0.0.1:16384/` default; pass `--port` to override it.
One Ctrl-C gracefully closes the workspace server.

`font serve` remains an alias for `font dev`.

## Specimens

`create-font/specimen` renders a font project's standard specimens, each as
a PDF made with `mondrian.pdf`:

- `sample`: Wikipedia's typeface specimen, with the theme color as its band
  and the theme word as its sample word;
- `pangram`: "The five boxing wizards jump quickly." at each named instance;
- `nato`: the NATO phonetic alphabet;
- `cicero`: H. Rackham's 1914 translation of the passage of Cicero that Lorem
  ipsum comes from;
- `glyphs`: every glyph at each end of every axis.

Text is set at the Regular instance, or the default location without one,
and shaped with the font's GSUB; GPOS isn't applied. Glyphs are drawn as
paths from the model `font build` serializes, evaluated at each location, so
the specimens don't depend on a PDF renderer's handling of variable fonts.
The same font always produces the same bytes.

```ts
import { renderProjectSpecimens } from "create-font/specimen"

const { sample, pangram, nato, cicero, glyphs } = await renderProjectSpecimens(
	`fonts/theia`,
	{ theme: { color: `#c9a59c`, word: `Selenogenesis` } },
)
```

`renderSpecimens(font, { family, version, theme })` renders an already
compiled font. A font package checks its specimens into its tests; see
[`fonts/README.md`](../../fonts/README.md#a-font-as-a-package).

## Shell completion

Both executables can install dynamic completion for Bash, Zsh, Fish, Nushell,
or Carapace. Install the integrations you use, for example:

```sh
font completion install zsh
create-font completion install zsh
```

Completion suggests commands, options, package managers, files and directories,
and font projects discovered below the selected `--root`. Use `completion
<shell>` without `install` to print a standalone integration script.

## Adobe feature tooling

`font check [name]` validates every indexed `.fea` source and its transitive
includes without compiling a font or writing any files. The default `stylish`
format prints source frames to stderr. `--format=json` writes the complete,
deterministically ordered diagnostic array to stdout for CI. Errors, file
failures, and Wasm initialization failures exit nonzero; warnings are reported
but do not affect the exit code. `NO_COLOR` disables terminal color and
`FORCE_COLOR=1` enables it.

All feature consumers use the same project-aware operation from
`@create-font/source`. The operation calls the Rust/`fea-rs` parser through its
versioned Wasm ABI, resolves includes in the project host, converts UTF-8 parser
ranges to UTF-16, checks exported glyph names, and compiles only the semantic
subset the target supports: classes, substitution, lookups, lookup flags, and
language systems, with feaLib's lookup semantics. Adobe syntax accepted by
`fea-rs` is not necessarily compilable by create-font: positioning rules,
`markClass`, `table` blocks, and other constructs produce `fea.unsupported`
diagnostics rather than being ignored. dprint formatting likewise establishes
syntactic validity, not create-font semantic support.

`create-font-fea-lsp --stdio` starts the standalone language server. It supports
incremental document synchronization, multiple workspace folders, open-buffer
overrides, watched feature/index/glyph inputs, stale-result suppression,
project glyph and keyword completion, document symbols, and glyph hover.
Operational JSON logs go only to stderr and are controlled by
`CREATE_FONT_FEA_LOG_LEVEL=off|error|info|debug`; stdout remains LSP protocol
traffic.

Build the platform-independent VS Code extension with:

```sh
font vsix --build-only
```

The resulting `artifacts/CreateFontFeatures.vsix` bundles the language client,
server, parser JavaScript, and parser Wasm. Omit `--build-only` to install it
with `code`, or select a compatible editor with
`font vsix --target=code-insiders`. The extension recognizes `.fea`, includes
basic highlighting, and provides **Create Font: Restart Feature Language
Server**. Settings:

- `createFont.features.executablePath`: alternate LSP executable;
- `createFont.features.modulePath`: alternate server module;
- `createFont.features.logLevel`: operational logging;
- `createFont.features.trace.server`: protocol tracing, independently.

If the server reports a Wasm ABI or initialization failure, rebuild/reinstall
the VSIX and ensure an alternate server path is not mixing create-font
versions. No Rust toolchain or native parser executable is used at runtime.

Reads carry content-hash revisions. Single- and multi-unit writes use
optimistic concurrency, idempotency keys, whole-project validation, and a
transaction journal so coordinated entity/index edits either commit together
or roll back.

## Editor application boundary

The consumer package owns `public/index.html` and `public/index.tsx`. Its small
browser bootstrap opens the server event stream before loading one coherent
source snapshot, assembles that snapshot into local editor state, and persists
changed units directly through the multi-write route. Ordered events carry only
changed and removed units. A revision gap or reconnected stream recovers through
one fresh snapshot. Dirty tabs buffer remote events until their local
revision-guarded write completes, so another window cannot silently replace an
edit that is waiting to save.

The server is the sole source revision sequencer and durable authority. The
browser uses the browser-only `@create-font/source/browser` entrypoint to split
editor state into unit writes; Zod schemas, whole-project validation, and the
transaction journal stay in the server process.

`@create-font/editor` publishes its own browser-ready `editor.js` and
`editor.css`. The Elysia server resolves those files from the installed
production dependency and serves them under `/editor/`. Once a source is ready,
the bootstrap dynamically imports the editor and calls its `mountEditor`
boundary. The editor artifact owns its Preact renderer and hooks; it never
shares component state with the bootstrap bundle.

The repository's `pnpm dev` command splits the development serving path at a
deliberate boundary. Node runs the Elysia HTTP and WebSocket API in watch mode
on port 3001. Vite serves `public/index.tsx` on port 3000 with Preact and CSS
HMR. Vite aliases the editor browser entry to its workspace source and proxies
`/api`, including WebSocket upgrades, to Node, so editor changes retain HMR
without requiring a package build. Production emits only the bootstrap under
`dist/public`; the editor implementation remains in the dependency package
instead of being duplicated there.
