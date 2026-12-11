---
"@create-font/server": patch
"@create-font/states": patch
"@create-font/glyphs-app": patch
"create-font": patch
---

The editor opens fonts whose `create-font.json` has a `createdAt` again. The
RPC client had been reviving JSON strings that look like dates, numbers or
booleans, so `createdAt` arrived as a `Date` and failed validation with
"Expected a string."; it now parses source values as written. createdAt is
parsed and written with `Temporal` from `@js-temporal/polyfill` instead
of `Date`, so it also works in runtimes without a native `Temporal`, such
as Bun, and is typed as a branded `ISO8601` string.
