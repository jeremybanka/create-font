import type { UiStateTokens } from "@create-art/editor"
import type { LivePdfCompilationState } from "@create-design/pdf"
import type { PdfExportRequest } from "@create-design/pdf"
import type { LivePngCompilationState } from "@create-design/png"
import type { LiveSvgCompilationState, SvgDiagnostic } from "@create-design/svg"
import { atomFamily } from "atom.io"

import type { BrowserPdfPreviewState } from "./browser-pdf-preview.ts"
import type { BrowserSvgPreviewState } from "./browser-svg-preview.ts"
import type { DesignTransformOrigin } from "./design-arrangement.ts"

/*
 * State owned by one mounted tile component. Every family is keyed by the
 * `useId()` of the instance that owns it, which disposes its members when it
 * is removed. The families live here because a component file in this package
 * exports only its component.
 */

/* ------------------------------------------------------------------------ */
/* Font combobox                                                              */
/* ------------------------------------------------------------------------ */

/** Whether a combobox is showing its list. */
export const designFontComboboxOpenAtoms = atomFamily<boolean, string>({
	key: "designFontComboboxOpen",
	default: false,
})
/** Text typed into a combobox since its list opened. */
export const designFontComboboxQueryAtoms = atomFamily<string, string>({
	key: "designFontComboboxQuery",
	default: "",
})
/** The option highlighted in a combobox since its list opened. */
export const designFontComboboxActiveFontAtoms = atomFamily<
	string | null,
	string
>({
	key: "designFontComboboxActiveFont",
	default: null,
})

/* ------------------------------------------------------------------------ */
/* Export previews                                                            */
/* ------------------------------------------------------------------------ */

/** The compiler state last published to a PDF preview. */
export const pdfPreviewCompilationAtoms = atomFamily<
	LivePdfCompilationState,
	string
>({
	key: "pdfPreviewCompilation",
	default: Object.freeze({ status: "idle", lastGood: null }),
})
/** The browser resources last published to a PDF preview. */
export const pdfPreviewResourceAtoms = atomFamily<
	BrowserPdfPreviewState,
	string
>({
	key: "pdfPreviewResource",
	default: Object.freeze({
		active: null,
		diagnostic: null,
		pending: null,
		status: "idle",
	}),
})
/** The compiler state last published to an SVG preview. */
export const svgPreviewCompilationAtoms = atomFamily<
	LiveSvgCompilationState,
	string
>({
	key: "svgPreviewCompilation",
	default: Object.freeze({ status: "idle", lastGood: null }),
})
/** The browser resources last published to an SVG preview. */
export const svgPreviewResourceAtoms = atomFamily<
	BrowserSvgPreviewState,
	string
>({
	key: "svgPreviewResource",
	default: Object.freeze({
		active: null,
		diagnostic: null,
		pending: null,
		status: "idle",
	}),
})
/** The compiler state last published to a PNG preview. */
export const pngPreviewCompilationAtoms = atomFamily<
	LivePngCompilationState,
	string
>({
	key: "pngPreviewCompilation",
	default: Object.freeze({ status: "idle", lastGood: null }),
})
/** The object URL of the image a PNG preview shows. */
export const pngPreviewUrlAtoms = atomFamily<string | null, string>({
	key: "pngPreviewUrl",
	default: null,
})

/* ------------------------------------------------------------------------ */
/* Pages tile                                                                 */
/* ------------------------------------------------------------------------ */

/** An artboard name being typed; null shows the artboard's own name. */
export const artboardNameDraftAtoms = atomFamily<string | null, string>({
	key: "artboardNameDraft",
	default: null,
})

/* ------------------------------------------------------------------------ */
/* Layers tile                                                                */
/* ------------------------------------------------------------------------ */

/**
 * Branches whose disclosure differs from its default. A branch present when
 * the tile mounted starts collapsed; one created afterwards starts expanded.
 */
export const layersTileToggledBranchesAtoms = atomFamily<
	ReadonlySet<string>,
	string
>({
	key: "layersTileToggledBranches",
	default: () => new Set(),
})
/** The row that last took focus; null or a missing row means the first row. */
export const layersTileFocusedRowAtoms = atomFamily<string | null, string>({
	key: "layersTileFocusedRow",
	default: null,
})
/** The row being dragged. */
export const layersTileDraggedRowAtoms = atomFamily<string | null, string>({
	key: "layersTileDraggedRow",
	default: null,
})
/** The row a drag is over. */
export const layersTileDropRowAtoms = atomFamily<string | null, string>({
	key: "layersTileDropRow",
	default: null,
})
/**
 * A target layer name being typed, with the layer identity and name it was
 * typed against. It is shown while that layer is still the target.
 */
export const layersTileLayerNameDraftAtoms = atomFamily<
	Readonly<{ text: string; base: string }> | null,
	string
>({
	key: "layersTileLayerNameDraft",
	default: null,
})
/** The parent chosen for a hierarchy row in the move controls. */
export const layersTileMoveParentChoiceAtoms = atomFamily<
	Readonly<{ rowKey: string; parentKey: string }> | null,
	string
>({
	key: "layersTileMoveParentChoice",
	default: null,
})
/** The linked artboard chosen for placement; unknown keys mean the first. */
export const layersTileLinkedArtboardChoiceAtoms = atomFamily<string, string>({
	key: "layersTileLinkedArtboardChoice",
	default: "",
})

/* ------------------------------------------------------------------------ */
/* Export tile                                                                */
/* ------------------------------------------------------------------------ */

export const exportTileFormatAtoms = atomFamily<"pdf" | "svg" | "png", string>({
	key: "exportTileFormat",
	default: "pdf",
})
export const exportTilePdfPreviewEnabledAtoms = atomFamily<boolean, string>({
	key: "exportTilePdfPreviewEnabled",
	default: false,
})
export const exportTileSvgPreviewEnabledAtoms = atomFamily<boolean, string>({
	key: "exportTileSvgPreviewEnabled",
	default: false,
})
export const exportTilePngPreviewEnabledAtoms = atomFamily<boolean, string>({
	key: "exportTilePngPreviewEnabled",
	default: false,
})
export const exportTilePngScaleAtoms = atomFamily<number, string>({
	key: "exportTilePngScale",
	default: 1,
})
/** "artboard", "transparent", or a `#rrggbb` color. */
export const exportTilePngBackgroundAtoms = atomFamily<string, string>({
	key: "exportTilePngBackground",
	default: "artboard",
})
export const exportTileSvgImportDiagnosticsAtoms = atomFamily<
	readonly SvgDiagnostic[],
	string
>({
	key: "exportTileSvgImportDiagnostics",
	default: [],
})
export const exportTileScopeAtoms = atomFamily<
	PdfExportRequest["scope"]["kind"],
	string
>({
	key: "exportTileScope",
	default: "active",
})
/** Null until chosen: the artboard that was active when the tile mounted. */
export const exportTileSelectedArtboardIdsAtoms = atomFamily<
	readonly string[] | null,
	string
>({
	key: "exportTileSelectedArtboardIds",
	default: null,
})
/** Null until chosen: the artboard that was active when the tile mounted. */
export const exportTileRangeStartAtoms = atomFamily<string | null, string>({
	key: "exportTileRangeStart",
	default: null,
})
/** Null until chosen: the artboard that was active when the tile mounted. */
export const exportTileRangeEndAtoms = atomFamily<string | null, string>({
	key: "exportTileRangeEnd",
	default: null,
})
export const exportTileIncludeBleedAtoms = atomFamily<boolean, string>({
	key: "exportTileIncludeBleed",
	default: false,
})
export const exportTileCheckOutsideArtworkAtoms = atomFamily<boolean, string>({
	key: "exportTileCheckOutsideArtwork",
	default: false,
})

/* ------------------------------------------------------------------------ */
/* Transform, blend, and appearance tiles                                     */
/* ------------------------------------------------------------------------ */

export const transformTileOriginAtoms = atomFamily<
	DesignTransformOrigin,
	string
>({
	key: "transformTileOrigin",
	default: "center",
})
export const transformTileConstrainProportionsAtoms = atomFamily<
	boolean,
	string
>({
	key: "transformTileConstrainProportions",
	default: false,
})
/** A blend name being typed; null shows the blend's own name. */
export const blendNameDraftAtoms = atomFamily<string | null, string>({
	key: "blendNameDraft",
	default: null,
})
/** A dash pattern being typed; null shows the selection's own pattern. */
export const strokeDashArrayDraftAtoms = atomFamily<string | null, string>({
	key: "strokeDashArrayDraft",
	default: null,
})

/** Every family above, for installation into an editor's store. */
export const designTileStates: UiStateTokens = [
	designFontComboboxOpenAtoms,
	designFontComboboxQueryAtoms,
	designFontComboboxActiveFontAtoms,
	pdfPreviewCompilationAtoms,
	pdfPreviewResourceAtoms,
	svgPreviewCompilationAtoms,
	svgPreviewResourceAtoms,
	pngPreviewCompilationAtoms,
	pngPreviewUrlAtoms,
	artboardNameDraftAtoms,
	layersTileToggledBranchesAtoms,
	layersTileFocusedRowAtoms,
	layersTileDraggedRowAtoms,
	layersTileDropRowAtoms,
	layersTileLayerNameDraftAtoms,
	layersTileMoveParentChoiceAtoms,
	layersTileLinkedArtboardChoiceAtoms,
	exportTileFormatAtoms,
	exportTilePdfPreviewEnabledAtoms,
	exportTileSvgPreviewEnabledAtoms,
	exportTilePngPreviewEnabledAtoms,
	exportTilePngScaleAtoms,
	exportTilePngBackgroundAtoms,
	exportTileSvgImportDiagnosticsAtoms,
	exportTileScopeAtoms,
	exportTileSelectedArtboardIdsAtoms,
	exportTileRangeStartAtoms,
	exportTileRangeEndAtoms,
	exportTileIncludeBleedAtoms,
	exportTileCheckOutsideArtworkAtoms,
	transformTileOriginAtoms,
	transformTileConstrainProportionsAtoms,
	blendNameDraftAtoms,
	strokeDashArrayDraftAtoms,
]
