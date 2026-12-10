---
"@create-font/theia": patch
---

Combining accents now sit over every Theia capital. B F H J K M P Q V X had
no mark anchors, so a combining mark typed after them landed beside the
letter. They get the same top anchor as the other capitals (x 500, y 1052;
J follows Ĵ at 600 in Medium and 640 in Thin) and a bottom anchor. Accents
over h and k drop to l's height (1180), so ĥ and k̂ clear their ascenders by
as much as ĺ does.
