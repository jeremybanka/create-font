---
"@create-font/theia": patch
---

Combining accents now sit over every Theia letter. B F H J K M P Q V X and
b f m p q v x had no mark anchors, so a combining mark typed after them
landed beside the letter; they now have top and bottom anchors at the same
heights as their neighbours. The contextual capitals that `calt` swaps in
beside narrow letters (such as H.l in `EĤ`) carry their base letter's
anchors too, shifted with the outline, so accents follow them.
