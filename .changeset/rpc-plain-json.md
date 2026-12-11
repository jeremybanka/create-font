---
"@create-font/server": patch
"create-font": patch
---

The editor keeps source values exactly as they are written. The RPC client
had been reviving JSON strings that look like dates, numbers or booleans, so
a font family named "1984" arrived as a number and a date-like string as a
`Date`; successful JSON responses are now parsed as written.
