import { sharedEditorUiStates, type UiStateTokens } from "@create-art/editor"
import { atomFamily } from "atom.io"

import { glyphCanvasStates } from "./glyph-canvas-states.ts"
import { inferredColorPreferenceAtoms } from "./inferred-color-preference.ts"
import type { SelectionOrigin } from "./outline-selection.ts"
import { previewColorDefault, type PreviewSampleId } from "./preview-tile.ts"
import { elementSizeAtoms } from "./use-element-size.ts"

/*
 * Component state of the font editor's views. Each family is keyed by the ID
 * of the component instance that owns it and disposed when that instance is
 * removed. The definitions live here because a component module exports only
 * its component.
 */

/* ------------------------------------------------------------------------ */
/* GlyphLibrary                                                               */
/* ------------------------------------------------------------------------ */

export const glyphLibraryQueryAtoms = atomFamily<string, string>({
	key: "glyphLibraryQuery",
	default: "",
})
/** The names typed into one open add-glyphs dialog. */
export const addGlyphNamesAtoms = atomFamily<string, string>({
	key: "addGlyphNames",
	default: "",
})

/* ------------------------------------------------------------------------ */
/* SelectionDimensions                                                        */
/* ------------------------------------------------------------------------ */

export const selectionOriginAtoms = atomFamily<SelectionOrigin, string>({
	key: "selectionOrigin",
	default: "center",
})

/* ------------------------------------------------------------------------ */
/* PreviewTile                                                                */
/* ------------------------------------------------------------------------ */

export const previewTileTextAtoms = atomFamily<string, string>({
	key: "previewTileText",
	default: "Hamburgefontsiv",
})
export const previewTileSampleAtoms = atomFamily<PreviewSampleId, string>({
	key: "previewTileSample",
	default: "custom",
})
export const previewTileNoiseSeedAtoms = atomFamily<string, string>({
	key: "previewTileNoiseSeed",
	default: "can",
})
/** The noise seed the proof shows; it trails the typed seed by a short delay. */
export const previewTileRenderedNoiseSeedAtoms = atomFamily<string, string>({
	key: "previewTileRenderedNoiseSeed",
	default: "can",
})
export const previewTileFontSizeAtoms = atomFamily<number, string>({
	key: "previewTileFontSize",
	default: 42,
})
export const previewTileLineHeightAtoms = atomFamily<number, string>({
	key: "previewTileLineHeight",
	default: 1.15,
})
/** Milliseconds from font activation to the second painted frame. */
export const previewTilePaintDurationAtoms = atomFamily<number | null, string>({
	key: "previewTilePaintDuration",
	default: null,
})
export const previewTileProofWidthAtoms = atomFamily<number, string>({
	key: "previewTileProofWidth",
	default: 0,
})
export const previewTileProofHeightAtoms = atomFamily<number, string>({
	key: "previewTileProofHeight",
	default: 0,
})
/** Axis coordinates chosen in one tile, by axis ID; others use the default. */
export const previewTileCoordinatesAtoms = atomFamily<
	Readonly<Record<string, number>>,
	string
>({
	key: "previewTileCoordinates",
	default: Object.freeze({}),
})
export const previewTileColorsAtoms = atomFamily<"dark" | "light", string>({
	key: "previewTileColors",
	default: () =>
		previewColorDefault(
			typeof window !== "undefined" &&
				typeof window.matchMedia === "function" &&
				window.matchMedia("(prefers-color-scheme: light)").matches,
		),
})

/**
 * Every module-scope component state the font editor renders. The editor
 * installs these into its workspace store before mounting.
 */
export const fontEditorUiStates: UiStateTokens = [
	...sharedEditorUiStates,
	...glyphCanvasStates,
	addGlyphNamesAtoms,
	elementSizeAtoms,
	glyphLibraryQueryAtoms,
	inferredColorPreferenceAtoms,
	previewTileColorsAtoms,
	previewTileCoordinatesAtoms,
	previewTileFontSizeAtoms,
	previewTileLineHeightAtoms,
	previewTileNoiseSeedAtoms,
	previewTilePaintDurationAtoms,
	previewTileProofHeightAtoms,
	previewTileProofWidthAtoms,
	previewTileRenderedNoiseSeedAtoms,
	previewTileSampleAtoms,
	previewTileTextAtoms,
	selectionOriginAtoms,
]
