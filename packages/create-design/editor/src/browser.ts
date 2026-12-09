import { jsx } from "@atom.io/spa/jsx-runtime"
import { mountRoot, type MountedRoot } from "@create-art/editor"

import type {
	DesignEditorBrowserOptions,
	MountedDesignEditor,
} from "./browser-api.ts"
import { DesignApplication } from "./DesignApplication.tsx"
import { migrateDesignTilingStorage } from "./design-tile-registry.ts"

export function mountDesignEditor(
	host: HTMLElement,
	options: DesignEditorBrowserOptions = {},
): MountedDesignEditor {
	try {
		migrateDesignTilingStorage(localStorage)
	} catch {
		// Layout persistence is best-effort in restricted browser contexts.
	}
	let root: MountedRoot | undefined
	let mounted = true
	let graphRevision = 0
	let previousOptions: DesignEditorBrowserOptions | undefined
	const update = (nextOptions: DesignEditorBrowserOptions): void => {
		if (!mounted) throw new Error("Cannot update an unmounted design editor.")
		if (
			previousOptions !== undefined &&
			(previousOptions.initialDocument !== nextOptions.initialDocument ||
				previousOptions.imageResources !== nextOptions.imageResources ||
				previousOptions.sourceSession !== nextOptions.sourceSession)
		)
			graphRevision += 1
		previousOptions = nextOptions
		// The root content is a reactive child, so a new key remounts the editor.
		const content = jsx(DesignApplication, {
			...nextOptions,
			key: `design-editor:${graphRevision}`,
		})
		if (root === undefined) root = mountRoot(host, content)
		else root.update(content)
	}
	update(options)
	return {
		update,
		unmount() {
			if (!mounted) return
			mounted = false
			root?.dispose()
		},
	}
}

export type {
	DesignDocument,
	DesignEditorBrowserOptions,
	DesignImageResource,
	DesignSourceSession,
	MountedDesignEditor,
} from "./browser-api.ts"
