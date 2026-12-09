---
"@create-art/editor": minor
"@create-font/editor": patch
"@create-design/editor": patch
"create-font": patch
---

Render the font and design editors with `@atom.io/spa` instead of React. `@create-art/editor` components are now SPA components: the package depends on `@atom.io/spa` and `atom.io` instead of peering on React, `UiLayoutControl` reports its handle through a `handleRef` callback, and the package exports the interface icons, `mountRoot`, `omitProps`, `styleString`, and `installUiStates` with `sharedEditorUiStates` for editors that render inside their own atom.io store. The editor browser entries keep their `mountEditor` and `mountDesignEditor` APIs, and `create-font` no longer installs React.
