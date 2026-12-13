---
"@create-font/target": patch
---

Set the WWS bit (`OS/2.fsSelection` bit 8) in every built font. create-font never writes name IDs 21/22, so its family and subfamily names are always the weight/width/slope names.
