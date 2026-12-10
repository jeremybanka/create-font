import type { EditorFontSource } from "@create-font/states"
import type { OpenTypeLayout } from "@create-font/target"

import type { EditorVersionControl } from "./version-control.ts"

export type EditorBrowserOptions = Readonly<{
	featureLayout?: EditorFeatureLayout
	featureSubstitutions?: readonly EditorFeatureSubstitution[]
	onSourceChange?: (source: EditorFontSource) => Promise<void> | void
	onSourceDirty?: (source: EditorFontSource) => void
	source: EditorFontSource
	validation?: Readonly<{ ok: boolean; issueCount: number }>
	versionControl?: EditorVersionControl
	workspaceProject?: EditorWorkspaceProject
}>

export type EditorWorkspaceProject = Readonly<{
	id: string
	onChange: (
		projectId: string,
		source: EditorFontSource,
	) => boolean | Promise<boolean>
	projects: readonly Readonly<{ id: string; name: string; path: string }>[]
}>

/**
 * The font's compiled layout, which the canvas shapes its text with. Layout
 * glyph numbers are positions in `glyphIds`.
 */
export interface EditorFeatureLayout {
	readonly glyphIds: readonly string[]
	readonly layout: OpenTypeLayout
}

/** Substitutions compiled into the live preview font. */
export interface EditorFeatureSubstitution {
	readonly feature: string
	readonly from: readonly string[]
	readonly to: string
	readonly contextIndex?: number
}

export type MountedEditor = Readonly<{
	update: (options: EditorBrowserOptions) => void
	unmount: () => void
}>

export declare function mountEditor(
	host: HTMLElement,
	options: EditorBrowserOptions,
): MountedEditor

export type { EditorFontSource }
