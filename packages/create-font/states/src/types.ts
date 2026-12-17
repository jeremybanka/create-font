import type {
	Diagnostic,
	FontMetricsSource,
	FontNamesSource,
	FontStyleSource,
	NonEmptyReadonlyArray,
	VariableFont,
	VariableFontSource,
} from "@create-font/target"

export const CREATE_FONT_EDITOR_FORMAT = "create-font.editor" as const
export const CREATE_FONT_EDITOR_VERSION = 7 as const

/** Stable, serialization-safe identifiers scoped by editor entity kind. */
export type AxisId = `axis:${string}`
export type MasterId = `master:${string}`
export type InstanceId = `instance:${string}`
export type GlyphId = `glyph:${string}`
export type ContourId = `contour:${string}`
export type PointId = `point:${string}`
export type ComponentId = `component:${string}`
export type AnchorId = `anchor:${string}`
export type RuleId = `rule:${string}`

export type EditorEntityId =
	| AxisId
	| MasterId
	| InstanceId
	| GlyphId
	| ContourId
	| PointId
	| ComponentId
	| AnchorId
	| RuleId

/**
 * A user-space design location keyed by stable axis identity, not by an axis
 * tag or array position. Missing coordinates can be diagnosed during
 * projection without making an in-progress editor document unrepresentable.
 */
export type EditorLocationSource = Readonly<Partial<Record<AxisId, number>>>

export interface EditorAxisMapEntrySource {
	readonly from: number
	readonly to: number
}

/**
 * One point where a design coordinate appears to users: the value fvar,
 * CSS font-weight, and font menus use.
 */
export interface EditorAxisUserMapEntry {
	readonly design: number
	readonly user: number
}

export interface EditorAxisSource {
	readonly id: AxisId
	readonly tag: string
	readonly name: string
	readonly min: number
	readonly default: number
	readonly max: number
	readonly hidden?: boolean
	readonly map?: readonly EditorAxisMapEntrySource[]
	/**
	 * Design-to-user mapping. With one, `min`, `default`, `max`, and every
	 * master and instance location are design coordinates (such as stem
	 * widths), and builds derive fvar user values and avar from these entries.
	 */
	readonly userMap?: readonly EditorAxisUserMapEntry[]
}

/** A signed overshoot at a design line. A matching name overrides that
 * line from metrics.json. Other names identify additional alignment zones. */
export interface EditorAlignmentZone {
	readonly name: string
	readonly position: number
	readonly overshoot: number
}

/** Per-master Glyphs stem slots. Zero marks an unused slot. */
export interface EditorStemWidths {
	readonly horizontal: readonly number[]
	readonly vertical: readonly number[]
}

export interface EditorDefaultMasterSource {
	readonly stemWidths?: EditorStemWidths
	readonly alignmentZones?: readonly EditorAlignmentZone[]
	readonly id: MasterId
	readonly kind: "default"
	readonly name: string
}

export interface EditorNonIntermediateSupportSource {
	readonly kind: "non-intermediate"
}

export interface EditorIntermediateSupportSource {
	readonly kind: "intermediate"
	readonly start: EditorLocationSource
	readonly end: EditorLocationSource
}

export type EditorMasterSupportSource =
	| EditorNonIntermediateSupportSource
	| EditorIntermediateSupportSource

/**
 * A source master becomes one `gvar` tuple. Its location is the tuple peak;
 * intermediate start/end locations are present only when the tuple needs an
 * explicitly bounded support region.
 */
export interface EditorSourceMasterSource {
	readonly stemWidths?: EditorStemWidths
	readonly alignmentZones?: readonly EditorAlignmentZone[]
	readonly id: MasterId
	readonly kind: "source"
	readonly name: string
	readonly location: EditorLocationSource
	readonly support: EditorMasterSupportSource
}

export type EditorMasterSource =
	| EditorDefaultMasterSource
	| EditorSourceMasterSource

export interface EditorInstanceSource {
	readonly id: InstanceId
	readonly name: string
	readonly coordinates: EditorLocationSource
	readonly postScriptName?: string
	readonly elidable?: boolean
}

export type EditorNodeMode = "soft" | "hard"
export type EditorHandleKind = "incoming" | "outgoing"

export const VERTICAL_ALIGNMENT_METRIC_IDS = [
	"baseline",
	"ascender",
	"descender",
	"winAscent",
	"winDescent",
	"xHeight",
	"capHeight",
	"underlinePosition",
] as const

export type VerticalAlignmentMetricId =
	(typeof VERTICAL_ALIGNMENT_METRIC_IDS)[number]

export type EditorOvershootSource = Readonly<
	Record<VerticalAlignmentMetricId, number>
>

export interface EditorFontMetricsSource extends FontMetricsSource {
	/** The em, in font units; every other metric is measured in it. */
	readonly unitsPerEm: number
	/** The smallest recommended size, in pixels per em (`head.lowestRecPPEM`). */
	readonly lowestPpem: number
	/** Overshoot depths for editor guides and cubic hinting. */
	readonly overshoots: EditorOvershootSource
	/**
	 * OpenType line metrics, when they differ from the design ascender and
	 * descender. Builds write them to `hhea` and the `OS/2` typographic
	 * fields; `ascender` and `descender` stay the editor's design lines.
	 */
	readonly typoAscender?: number
	readonly typoDescender?: number
}

/** A handle endpoint expressed as a vector relative to its owning node. */
export interface EditorHandleVectorSource {
	readonly x: number
	readonly y: number
}

export interface EditorPointSource {
	readonly id: PointId
	/**
	 * Soft nodes keep present handles on one tangent line when edited. A sole
	 * handle's direction is derived from the adjacent segment on its handleless
	 * side. Hard nodes allow independent handles.
	 */
	readonly mode: EditorNodeMode
	/** Live-corner metadata; omitted for the canonical sharp corner. */
	readonly corner?: Readonly<{
		readonly profile: "circular" | "squircle"
		readonly amount: number
	}>
}

export interface EditorContourSource {
	readonly id: ContourId
	/** Open contours are valid editor state but must be closed before export. */
	readonly closed: boolean
	readonly points: readonly EditorLayerPointSource[]
}

/** One complete master-local authoring node. */
export interface EditorLayerPointSource extends EditorPointSource {
	readonly x: number
	readonly y: number
	/** Relative vector from the node to the preceding cubic control point. */
	readonly incoming?: EditorHandleVectorSource
	/** Relative vector from the node to the following cubic control point. */
	readonly outgoing?: EditorHandleVectorSource
}

/**
 * How a component is positioned relative to the components before it.
 *
 * Omitted means automatic: a component whose glyph has an attaching anchor
 * (`_top`) is placed on the matching anchor (`top`) of the preceding
 * components, and the layer takes its advance width from them.
 */
export type EditorComponentAlignment = "disabled" | "forced" | "horizontal"

/**
 * A reference to another glyph's same-master layer, placed by an affine
 * transform. The referenced outline is resolved during projection, so edits
 * to the base glyph flow into every glyph that uses it.
 *
 * The transform is applied as scale, then slant, then rotation, then
 * translation by (`x`, `y`).
 */
export interface EditorComponentSource {
	readonly id: ComponentId
	readonly glyphId: GlyphId
	readonly x: number
	readonly y: number
	/** Horizontal scale factor; omitted for 1. */
	readonly scaleX?: number
	/** Vertical scale factor; omitted for 1. */
	readonly scaleY?: number
	/** Counterclockwise rotation in degrees; omitted for 0. */
	readonly angle?: number
	/** Horizontal slant in degrees; omitted for 0. */
	readonly slantX?: number
	/** Vertical slant in degrees; omitted for 0. */
	readonly slantY?: number
	/** Omitted for automatic alignment. */
	readonly alignment?: EditorComponentAlignment
	/** Base anchor to attach to when the base offers several candidates. */
	readonly anchor?: string
}

/**
 * A named attachment point. Base glyphs carry anchors such as `top`; marks
 * carry the matching attaching anchor `_top`. Anchors position components
 * and generate mark-attachment positioning in builds.
 */
export interface EditorAnchorSource {
	readonly id: AnchorId
	readonly name: string
	readonly x: number
	readonly y: number
}

/** One independently authored, ordered glyph outline at one master. */
export interface EditorGlyphLayerSource {
	readonly masterId: MasterId
	readonly advanceWidth: number
	readonly leftSideBearing: number
	/** Authored order is the ordinal interpolation contract and export order. */
	readonly contours: readonly EditorContourSource[]
	/**
	 * Ordered component references. Like contours, component _n_ in one master
	 * corresponds to component _n_ in every other master and must reference
	 * the same glyph.
	 */
	readonly components?: readonly EditorComponentSource[]
	/** Named anchors; names are unique within a layer. */
	readonly anchors?: readonly EditorAnchorSource[]
	/** Metrics keys of this master only, per side, over the glyph's keys. */
	readonly metricsKeys?: EditorMetricsKeys
}

/** A glyph-scoped, editor-only oriented measuring line. */
export interface EditorRuleSource {
	readonly id: RuleId
	readonly a: Readonly<{ x: number; y: number }>
	readonly b: Readonly<{ x: number; y: number }>
}

/**
 * OpenType glyph class (GDEF). `nonspacing-mark` is a mark that is drawn over
 * or under another glyph and takes no horizontal space: compiled fonts give it
 * a zero advance width in every master, whatever its authored width.
 */
export type EditorGlyphCategory =
	| "base"
	| "ligature"
	| "mark"
	| "nonspacing-mark"
	| "component"

export interface EditorGlyphSource {
	readonly id: GlyphId
	readonly name: string
	/** Whether the glyph participates in projection and export. */
	readonly export: boolean
	/** Absent means unclassified. */
	readonly category?: EditorGlyphCategory
	/** Editor-only annotation; never projected into the low-level IR. */
	readonly note?: string
	/** Editor-only color label expressed as a CSS color string. */
	readonly color?: string
	readonly overlap?: boolean
	/**
	 * Kerning groups, as Glyphs' `kernLeft` and `kernRight`. `left` is the
	 * group of the glyph's left side, which kerns against glyphs before it;
	 * `right` kerns against glyphs after it.
	 */
	readonly kerningGroups?: EditorKerningGroups
	/** Metrics keys shared by every master; a layer's own keys take precedence. */
	readonly metricsKeys?: EditorMetricsKeys
	/** Editor-only measuring guides, shared by every master of this glyph. */
	readonly rules?: readonly EditorRuleSource[]
	/** At most one independently authored layer per master. */
	readonly layers: readonly EditorGlyphLayerSource[]
}

export interface EditorCmapEntrySource {
	readonly codePoint: number
	readonly glyphId: GlyphId
}

/**
 * Glyphs metrics keys: formulas that set a side bearing or the advance width
 * from another glyph, such as `H`, `=|n`, `=o+10`, or `=600`. They apply when
 * metrics are updated, as in Glyphs, not on every edit.
 */
export interface EditorMetricsKeys {
	readonly left?: string
	readonly right?: string
	readonly width?: string
}

export interface EditorKerningGroups {
	readonly left?: string
	readonly right?: string
}

/** A kerning group named in a pair: `@name`. */
export type KerningGroupRef = `@${string}`

/**
 * One side of a kerning pair: a glyph, or a group. A group on the left side
 * names glyphs' `kerningGroups.right`; on the right side, their
 * `kerningGroups.left`.
 */
export type EditorKerningSide = GlyphId | KerningGroupRef

/**
 * A horizontal advance adjustment between two sides. `value` applies at every
 * master; `values` gives the value per master, and a master without one does
 * not have this pair, so a less specific pair applies there.
 *
 * Where several pairs match two glyphs, the most specific one wins: glyph and
 * glyph, then glyph and group, then group and glyph, then group and group.
 */
export type EditorKerningPairSource = Readonly<{
	left: EditorKerningSide
	right: EditorKerningSide
}> &
	(
		| Readonly<{ value: number; values?: never }>
		| Readonly<{
				value?: never
				values: Readonly<Partial<Record<MasterId, number>>>
		  }>
	)

/**
 * Serializable high-level source for one variable-font editor document.
 * Entity arrays preserve author order while stable IDs allow atom families to
 * address individual entities independently of that order.
 */
/**
 * Font names as authored. The build derives the unique ID (name ID 3) and the
 * version string (name ID 5) from the font's version. `vendorId` is the
 * OS/2 vendor tag that identifies the foundry. With `versionInFamilyName`,
 * the build adds the version to the family names, so "Theia" ships as
 * "Theia 0.4.0".
 */
export type EditorFontNamesSource = Omit<
	FontNamesSource,
	"uniqueId" | "version"
> & {
	readonly vendorId: string
	readonly versionInFamilyName?: boolean
}

export interface EditorFontSource {
	readonly format: typeof CREATE_FONT_EDITOR_FORMAT
	readonly editorVersion: typeof CREATE_FONT_EDITOR_VERSION
	/**
	 * The font's semantic version, such as `0.4.0`. In a source directory it
	 * is the `version` in the font's package.json, so release tools such as
	 * changesets can bump it. Builds derive `head.fontRevision`, the version
	 * string, and the unique ID from it.
	 */
	readonly version: string
	/**
	 * When the font was created, an ISO 8601 UTC time to the second such as
	 * `2020-04-20T16:01:04Z`. It is written once, when the project is created
	 * or imported, and becomes `head.created`; builds take `head.modified`
	 * from git.
	 */
	readonly createdAt: string
	readonly names: EditorFontNamesSource
	readonly metrics: EditorFontMetricsSource
	readonly style: FontStyleSource
	readonly axes: readonly EditorAxisSource[]
	readonly masters: readonly EditorMasterSource[]
	readonly defaultMasterId: MasterId
	readonly instances: readonly EditorInstanceSource[]
	/** Array order is glyph ID order in the projected font. */
	readonly glyphs: readonly EditorGlyphSource[]
	readonly cmap: readonly EditorCmapEntrySource[]
	readonly kerning?: readonly EditorKerningPairSource[]
}

export type ProjectionIssueSeverity = "error" | "warning"

interface ProjectionIssueBase {
	readonly code: string
	/** Stable JSONPath-like location in the editor source. */
	readonly path: string
	readonly message: string
	/** Stable entity identity for editor selection/highlighting, when known. */
	readonly entityId?: EditorEntityId
}

export interface ProjectionError extends ProjectionIssueBase {
	readonly severity: "error"
}

export interface ProjectionWarning extends ProjectionIssueBase {
	readonly severity: "warning"
}

export type ProjectionIssue = ProjectionError | ProjectionWarning

export interface ProjectionSuccess<Value> {
	readonly ok: true
	readonly value: Value
	readonly warnings: readonly ProjectionWarning[]
}

export interface ProjectionFailure {
	readonly ok: false
	readonly errors: NonEmptyReadonlyArray<ProjectionError>
	readonly warnings: readonly ProjectionWarning[]
}

export type ProjectionResult<Value> =
	| ProjectionSuccess<Value>
	| ProjectionFailure

/** Projection stopped before a complete low-level source could be produced. */
export interface FontProjectionFailure {
	readonly ok: false
	readonly stage: "projection-failed"
	readonly projectionErrors: NonEmptyReadonlyArray<ProjectionError>
	readonly projectionWarnings: readonly ProjectionWarning[]
}

/** Projection succeeded, but the low-level ingestion proof rejected it. */
export interface FontIngestionFailure {
	readonly ok: false
	readonly stage: "ingestion-failed"
	readonly source: VariableFontSource
	readonly projectionWarnings: readonly ProjectionWarning[]
	readonly ingestionErrors: NonEmptyReadonlyArray<Diagnostic>
	readonly ingestionWarnings: readonly Diagnostic[]
}

/** Both editor projection and low-level ingestion proof succeeded. */
export interface FontCompilationSuccess {
	readonly ok: true
	readonly stage: "compiled"
	readonly source: VariableFontSource
	readonly font: VariableFont
	readonly projectionWarnings: readonly ProjectionWarning[]
	readonly ingestionWarnings: readonly Diagnostic[]
}

export type FontCompilation =
	| FontProjectionFailure
	| FontIngestionFailure
	| FontCompilationSuccess
