---
"@create-font/theia": patch
---

Combining accents now sit over every Theia letter. B F H J K M P Q V X and
b f m p q v x had no mark anchors, so a combining mark typed after them
landed beside the letter. The capitals get the other capitals' top anchor
(x 500, y 1052; J follows Ĵ at 600 in Medium and 640 in Thin), and the
lowercase get 900 at x-height or 1180 on ascenders, with bottom anchors
too. Accents over the ascenders b d f h k l now share one height, l's 1180
(d, h and k were at 1280), and t takes T's height instead of sitting inside
its own ascender. The contextual capitals that `calt` swaps in
beside narrow letters (such as H.l in `EĤ`) now carry their base letter's
anchors, shifted with the outline, so accents follow them too.
