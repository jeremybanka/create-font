import { mountRoot } from "@create-art/editor"
import { jsx } from "@atom.io/spa/jsx-runtime"

import { EditorApplicationRoot } from "./EditorApplicationRoot.tsx"
import type { EditorBrowserOptions, MountedEditor } from "./browser-api.ts"

/**
 * Mount the editor into a host element while keeping its SPA renderer inside
 * the editor package's browser artifact.
 */
export function mountEditor(
	host: HTMLElement,
	options: EditorBrowserOptions,
): MountedEditor {
	const root = mountRoot(host, jsx(EditorApplicationRoot, options))
	let mounted = true
	return {
		update: (nextOptions) => {
			if (!mounted) throw new Error(`Cannot update an unmounted editor.`)
			root.update(jsx(EditorApplicationRoot, nextOptions))
		},
		unmount: () => {
			if (!mounted) return
			mounted = false
			root.dispose()
		},
	}
}

export type {
	EditorBrowserOptions,
	EditorFontSource,
	MountedEditor,
} from "./browser-api.ts"
export type {
	EditorVersionControl,
	VersionControlChangeUnit,
	VersionControlCommitRequest,
	VersionControlComparison,
} from "./version-control.ts"
