import { sharedEditorUiStates, type UiStateTokens } from "@create-art/editor"

import { designApplicationStates } from "./design-application-states.ts"
import { designCanvasThemeAtoms } from "./design-canvas-theme.ts"
import { designTileStates } from "./design-tile-states.ts"
import { designVersionControlControllerAtoms } from "./design-version-control.ts"

/**
 * Every module-scope component state the design editor renders. The editor
 * installs these into its document store before mounting.
 */
export const designEditorUiStates: UiStateTokens = [
	...sharedEditorUiStates,
	...designApplicationStates,
	...designTileStates,
	designCanvasThemeAtoms,
	designVersionControlControllerAtoms,
]
