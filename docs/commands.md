# Repository commands

Run these commands from the repository root with `pnpm run <command>`. `mise.toml` selects the toolchain. Package-level commands keep the same meaning while narrowing their scope.

Following the [mise Node.js cookbook](https://mise.jdx.dev/mise-cookbook/nodejs.html#add-node-modules-binaries-to-the-path), mise adds the repository root’s `node_modules/.bin` to `PATH`. With shell activation or `mise exec -- <tool>`, installed dependency CLIs are available from the root and package directories.

| Command           | Contract                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `fmt`             | Apply the repository formatting policy.                                                                            |
| `check:fmt`       | Validate formatting without rewriting maintained files; language-specific validators are listed below.             |
| `check`           | Run every static check listed below. Generated prerequisites and caches may be written; source fixes are explicit. |
| `test`            | Run the normal test suite once and return a failing status when tests fail.                                        |
| `test:watch`      | Watch the available interactive test suites.                                                                       |
| `build`           | Build distributable artifacts.                                                                                     |
| `change`          | Author pending release notes.                                                                                      |
| `release:version` | Prepare versions and release metadata without publishing.                                                          |
| `release:publish` | Build as required by the release pipeline and publish packages.                                                    |
| `cov`             | Run instrumented tests and generate local coverage reports.                                                        |

Run `pnpm run workflows:update` to refresh pinned GitHub Actions and mise versions. Pass `--dry-run` to preview the updates.

## Static checks

- `check:agents`: `agents validate`.
- `check:clippy`: `mise exec -- cargo clippy --workspace --all-targets -- -D warnings`.
- `check:eslint`: `pnpm -r check:eslint`.
- `check:fmt`: `vp run dprint-plugin-fea#build && node ./packages/create-art/source-format/src/cli.ts check fonts designs && dprint check`.
- `check:lasertag`: `pnpm -r check:lasertag`.
- `check:vp`: `vp check --no-fmt`.
- `check:peers`: `pnpm peers check`.
- `check:rustfmt`: `mise exec -- cargo fmt --all -- --check`.

`check:vp` runs Vite Plus linting and TypeScript checks; `check:fmt` handles formatting separately.

`check:vp` uses the generated package declarations. Run `pnpm build` first after a fresh checkout or package API changes; the aggregate `check` command already does this. CI restores the declarations from its Build job before running Vite Plus.

## Command notes

`test:watch` watches the Vitest suites; the Create Font app watches its unit suite. `cov` covers the font editor, matching the existing CI coverage surface. Rust formatting is included in `fmt` and checked by `check:rustfmt`.

## Migration

Use `check:fmt` for formatting validation and `check:<tool>` for static checks. Use the canonical commands directly; superseded names have been removed.

## Unused code

Run `pnpm run check:unused` to check workspace files, exports, types, and dependencies. Run `pnpm run check:unused:production` to check production entrypoints without tests, examples, or contributor scripts keeping source code reachable. Both commands participate in `check` and run sequentially in a dedicated Knip CI job alongside the other static checks. Findings fail the check; neither command deletes code.

`knip.ts` preserves published entrypoint exports and accounts for executable configuration, workers, examples, and fixture projects. Review findings against public API and dynamically loaded inputs before removing code; source reachability does not measure final bundle size.
