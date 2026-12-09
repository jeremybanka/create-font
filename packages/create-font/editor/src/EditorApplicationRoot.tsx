import type { EditorFontSource } from "@create-font/states"
import type { SpaElement } from "@atom.io/spa"
import { onCleanup, onCommit, onMount, Root } from "@atom.io/spa"

import { AppShell } from "./AppShell.tsx"
import { startBrowserLiveFont } from "./browser-font-face.ts"
import css from "./EditorApplicationRoot.module.css"
import { createEditorWorkspace } from "./editor-workspace.ts"
import "./globals.css"
import type { EditorVersionControl } from "./version-control.ts"
import type { EditorFeatureSubstitution } from "./browser-api.ts"
import type { EditorWorkspaceProject } from "./browser-api.ts"
import { createSourcePersistenceScheduler } from "./source-persistence.ts"

export type EditorApplicationRootProps = Readonly<{
	featureSubstitutions?: readonly EditorFeatureSubstitution[]
	onSourceChange?: (source: EditorFontSource) => Promise<void> | void
	onSourceDirty?: (source: EditorFontSource) => void
	source: EditorFontSource
	validation?: Readonly<{ ok: boolean; issueCount: number }>
	versionControl?: EditorVersionControl
	workspaceProject?: EditorWorkspaceProject
}>

export function EditorApplicationRoot(
	props: EditorApplicationRootProps,
): SpaElement {
	const workspace = createEditorWorkspace(
		props.source,
		props.validation,
		props.featureSubstitutions,
	)
	let applyingSource = false
	let currentSource = props.source

	onCommit(
		() => props.featureSubstitutions,
		(featureSubstitutions) => {
			workspace.actions.setFeatureSubstitutions(featureSubstitutions ?? [])
		},
	)

	onMount(() => {
		const stopBrowserNavigation = workspace.startBrowserNavigation()
		const stopBrowserFont = startBrowserLiveFont(
			workspace.font.silo,
			workspace.liveFont.compilation,
			workspace.liveFont.active,
			workspace.liveFont.family,
		)
		onCleanup(() => {
			stopBrowserNavigation()
			workspace.dispose()
			stopBrowserFont()
		})

		const flush = (): void => {
			if (applyingSource) return
			const nextSource = workspace.font.read.editorSource()
			if (nextSource !== null) {
				// The parent renders this same source object again when the save is
				// acknowledged so that validation can update. Record its identity now;
				// otherwise the acknowledgement looks like an external replacement and
				// clears the glyph timeline and selection.
				currentSource = nextSource
				void props.onSourceChange?.(nextSource)
			}
		}
		const persistence = createSourcePersistenceScheduler(flush)
		// The callbacks are read when the document changes, so the parent may
		// replace them without interrupting a pending save.
		const unsubscribe = workspace.font.silo.subscribe(
			workspace.font.atoms.documentRevision,
			() => {
				if (applyingSource || props.onSourceChange === undefined) return
				const dirtySource = workspace.font.read.editorSource()
				if (dirtySource !== null) props.onSourceDirty?.(dirtySource)
				// Projecting the complete source is synchronous and can take longer than
				// one frame. Wait for an actual editing pause so a Pen gesture does not
				// pay that cost after every point.
				persistence.request()
			},
		)
		onCleanup(() => {
			unsubscribe()
			persistence.cancel()
		})
	})

	onCommit(
		() => props.source,
		(source) => {
			if (currentSource === source) return
			currentSource = source
			applyingSource = true
			try {
				workspace.actions.replaceSource(source)
			} finally {
				applyingSource = false
			}
		},
	)

	onCommit(
		() => props.validation,
		(validation) => {
			if (validation !== undefined) {
				workspace.font.silo.setState(workspace.ui.validation, validation)
			}
		},
	)

	return (
		<editor-application-root className={css.class}>
			<Root store={workspace.font.silo.store}>
				<AppShell
					workspace={workspace}
					{...(props.versionControl === undefined
						? {}
						: { versionControl: props.versionControl })}
					{...(props.workspaceProject === undefined
						? {}
						: { workspaceProject: props.workspaceProject })}
				/>
			</Root>
		</editor-application-root>
	)
}
