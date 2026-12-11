export * from "./remote.ts"
export * from "./components.ts"
export {
	axisUserMapIssues,
	designToUser,
	userAxisSource,
	type DesignAxisSource,
} from "./axis-user-map.ts"
export {
	buildGeneratedLayout,
	propagateAnchors,
	propagateAnchorsWith,
} from "./mark-layout.ts"
export * from "./component-alignment.ts"
export * from "./curve-geometry.ts"
export * from "./kerning.ts"
export {
	createdAtOf,
	type ISO8601,
	OPENTYPE_EPOCH_OFFSET,
	parseCreatedAt,
} from "./created-at.ts"
export { legacyFontNames } from "./legacy-names.ts"
export {
	type FontVersion,
	type FontVersionResult,
	fontRevisionOf,
	parseFontVersion,
	uniqueIdOf,
	versionedFontNames,
	versionStringOf,
} from "./font-version.ts"
export * from "./metrics-keys.ts"
export * from "./state.ts"
export * from "./types.ts"
export * from "./vertical-metrics.ts"
export {
	buildMasterScalarMatrix,
	invertScalarMatrix,
	normalizeAxisCoordinate,
	normalizeEditorLocation,
	quantizeF2Dot14,
	quantizeFixed16Dot16,
	regionScalar,
	solveMasterDeltaVector,
	solveMasterDeltaVectors,
	type AxisIdLocation,
	type MasterScalarMatrix,
	type NormalizedTagLocation,
	type ScalarMatrix,
} from "./variation-model.ts"
export type {
	GeneratedLayout,
	GlyphClass,
	GposLookup,
	GsubLookup,
	LayoutAnchor,
	LayoutChainRule,
	LayoutGlyphSet,
	LayoutLanguageSystem,
	LayoutLigatureAttachment,
	LayoutMarkAttachment,
	LayoutTable,
	LayoutValuePair,
	LayoutValueRecord,
	OpenTypeLayout,
	Panose,
	PanoseFamilyKind,
} from "@create-font/target"
export {
	PANOSE_DIGITS,
	PANOSE_FAMILY_KINDS,
	panoseBytes,
	panoseFromBytes,
	panoseSpacing,
} from "@create-font/target"
