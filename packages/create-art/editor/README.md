# `@create-art/editor`

Shared editor foundations for create-art applications. The package owns
product-neutral tiling, canvas transforms, vector interaction contracts, source
review controls, command palettes, and form controls used by both the font and
design editors. Components are written for `@atom.io/spa`; `@atom.io/spa`,
`atom.io`, and `konva` are runtime dependencies shared with the host
application. The package also owns the narrow `@atom.io/spa/konva` surface
shared by the canvas scenes, the interface icons, and a few utilities both
editors use: `mountRoot` for a root whose content an embedding page replaces,
`omitProps` and `styleString` for JSX attributes, and `installUiStates`.

Components use SPA's hooks directly. State that belongs to one component
instance is a module-scope atom family keyed by the component's `key` or
`useId()`, disposed in `onCleanup`. An editor that renders inside its own
atom.io store installs `sharedEditorUiStates` there with `installUiStates`
before it mounts.
