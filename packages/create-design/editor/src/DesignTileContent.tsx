import type { Children, SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	useDisposal,
	useGetter,
	useId,
	useSetter,
	useStore,
} from "@atom.io/spa"
import type { TargetedEvent } from "@atom.io/spa/jsx-runtime"
import {
	AlignBottomIcon,
	AlignCenterHorizontallyIcon,
	AlignCenterVerticallyIcon,
	AlignLeftIcon,
	AlignRightIcon,
	AlignTopIcon,
	ChevronDownIcon,
	ChevronRightIcon,
	EyeClosedIcon,
	EyeOpenIcon,
	Link1Icon,
	LinkBreak1Icon,
	LockClosedIcon,
	SpaceBetweenHorizontallyIcon,
	SpaceBetweenVerticallyIcon,
	TrashIcon,
	styleString,
	TileButton,
	TileButtonGroup,
	CurvatureCombControls,
	TileNumericField,
	TileSelect,
	TileTextField,
	TooltipButton,
	NumericInput,
} from "@create-art/editor"
import {
	DEFAULT_DESIGN_ARTBOARD_BORDER_COLOR,
	DESIGN_LAYER_UI_COLORS,
} from "@create-design/source"
import type {
	AppearancePaintTarget,
	AppearancePaintValue,
} from "./appearance.ts"
import {
	cmykToRgb,
	oppositeColorSpace,
	resolveDesignBlend,
	resolvedCmyk,
	resolvedRgb,
	rgbToCmyk,
	swatchCss,
	projectDesignEffectiveHierarchy,
} from "@create-design/model"
import { DESIGN_TOOLS } from "./design-tools.ts"
import {
	artboardPreset,
	DESIGN_ARTBOARD_PRESETS,
	type DesignArtboardPresetId,
} from "./artboard-operations.ts"
import type { DesignSnapCategory } from "./design-canvas.ts"
import { exactObjectBounds } from "./shape-expansion.ts"
import { visibleObjectBounds } from "@create-design/model"
import type {
	DesignTileContext,
	DesignTileKind,
} from "./design-tile-registry.ts"
import type {
	DesignHierarchyNode,
	DesignHierarchyParent,
} from "./design-hierarchy.ts"
import type {
	DesignAlignmentTarget,
	DesignTransformOrigin,
} from "./design-arrangement.ts"
import css from "./DesignTileContent.module.css"
import { PdfPreview } from "./PdfPreview.tsx"
import { SvgPreview } from "./SvgPreview.tsx"
import { PngPreview } from "./PngPreview.tsx"
import { preflightPngExport, type PngExportRequest } from "@create-design/png"
import { preflightSvgExport, type SvgExportTarget } from "@create-design/svg"
import { resolvePdfArtboards, type PdfExportRequest } from "@create-design/pdf"
import { preflightPdfExport } from "@create-design/pdf"
import {
	ARTWORK_OUTSIDE_ARTBOARDS_LINT,
	type ExportDiagnostic,
	type ExportPreflightPreferences,
} from "@create-design/pdf"
import { DesignVersionControlTile } from "./DesignVersionControlTile.tsx"
import { DesignFontCombobox } from "./DesignFontCombobox.tsx"
import type {
	ColorDefinition,
	DesignArtboard,
	DesignDocument,
	DesignBlend,
	DesignLayer,
	DesignLayerUiColor,
	DesignObject,
	DesignSceneChild,
	DesignStroke,
	DesignSwatch,
	DesignTool,
} from "./types.ts"
import { designLayerUiColorCss } from "./design-layer-ui-color.ts"
import { seekInStore } from "atom.io/internal"
import {
	artboardNameDraftAtoms,
	blendNameDraftAtoms,
	exportTileCheckOutsideArtworkAtoms,
	exportTileFormatAtoms,
	exportTileIncludeBleedAtoms,
	exportTilePdfPreviewEnabledAtoms,
	exportTilePngBackgroundAtoms,
	exportTilePngPreviewEnabledAtoms,
	exportTilePngScaleAtoms,
	exportTileRangeEndAtoms,
	exportTileRangeStartAtoms,
	exportTileScopeAtoms,
	exportTileSelectedArtboardIdsAtoms,
	exportTileSvgImportDiagnosticsAtoms,
	exportTileSvgPreviewEnabledAtoms,
	layersTileDraggedRowAtoms,
	layersTileDropRowAtoms,
	layersTileFocusedRowAtoms,
	layersTileLayerNameDraftAtoms,
	layersTileLinkedArtboardChoiceAtoms,
	layersTileMoveParentChoiceAtoms,
	layersTileToggledBranchesAtoms,
	strokeDashArrayDraftAtoms,
	transformTileConstrainProportionsAtoms,
	transformTileOriginAtoms,
} from "./design-tile-states.ts"

const svg = {
	AlignBottom: AlignBottomIcon,
	AlignCenterHorizontally: AlignCenterHorizontallyIcon,
	AlignCenterVertically: AlignCenterVerticallyIcon,
	AlignLeft: AlignLeftIcon,
	AlignRight: AlignRightIcon,
	AlignTop: AlignTopIcon,
	EyeClosed: EyeClosedIcon,
	EyeOpen: EyeOpenIcon,
	Link: Link1Icon,
	LinkBreak: LinkBreak1Icon,
	LockClosed: LockClosedIcon,
	SpaceBetweenHorizontally: SpaceBetweenHorizontallyIcon,
	SpaceBetweenVertically: SpaceBetweenVerticallyIcon,
	Trash: TrashIcon,
}

function ArtboardNameInput(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const id = useId()
	const getDraft = useGetter(artboardNameDraftAtoms, id)
	const setDraft = useSetter(artboardNameDraftAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(artboardNameDraftAtoms, id)
	})
	const name = (): string => getDraft() ?? props.context.activeArtboard.name
	const commit = (): void => {
		const trimmed = name().trim()
		if (trimmed.length === 0) setDraft(null)
		else if (trimmed !== props.context.activeArtboard.name)
			props.context.setArtboardProperty({ name: trimmed })
	}
	return (
		<artboard-name-input>
			<label data-field>
				<span>Artboard name</span>
				<input
					value={name()}
					onInput={(event) => setDraft(event.currentTarget.value)}
					onBlur={commit}
					onKeyDown={(event) => {
						if (event.key !== "Enter") return
						commit()
						event.currentTarget.blur()
					}}
				/>
			</label>
		</artboard-name-input>
	)
}

function DesignPagesTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const artboard = (): DesignArtboard => props.context.activeArtboard
	const index = (): number =>
		props.context.document.artboards.findIndex(({ id }) => id === artboard().id)
	const setNumber = (
		property: "x" | "y" | "width" | "height",
		value: number,
	): void => {
		if (!Number.isFinite(value)) return
		if ((property === "width" || property === "height") && value <= 0) return
		props.context.setArtboardProperty({ [property]: value })
	}
	return (
		<design-pages-tile aria-label="Document artboards">
			<page-actions role="toolbar" aria-label="Artboard actions">
				<button type="button" onClick={props.context.createArtboard}>
					New
				</button>
				<button type="button" onClick={props.context.duplicateArtboard}>
					Duplicate
				</button>
				<button
					type="button"
					disabled={props.context.document.artboards.length === 1}
					onClick={props.context.deleteArtboard}
				>
					Delete
				</button>
			</page-actions>
			<artboard-list role="listbox" aria-label="Artboards">
				{props.context.document.artboards.map((candidate, candidateIndex) => (
					<button
						key={candidate.id}
						type="button"
						role="option"
						aria-selected={candidate.id === artboard().id}
						aria-current={candidate.id === artboard().id ? "page" : undefined}
						onClick={() => props.context.activateArtboard(candidate, true)}
						onKeyDown={(event) => {
							const direction =
								event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
							if (direction === 0) return
							event.preventDefault()
							const next =
								props.context.document.artboards[candidateIndex + direction]
							if (next !== undefined) props.context.activateArtboard(next)
						}}
					>
						<page-thumbnail
							data-transparent={candidate.backgroundColor === undefined}
							style={styleString({
								aspectRatio: `${candidate.width} / ${candidate.height}`,
								borderColor:
									candidate.borderColor ?? DEFAULT_DESIGN_ARTBOARD_BORDER_COLOR,
								background: candidate.backgroundColor,
							})}
						/>
						<span>
							<strong>{candidate.name}</strong>
							<small>
								{candidate.width} × {candidate.height} pt
							</small>
						</span>
					</button>
				))}
			</artboard-list>
			<ArtboardNameInput
				key={artboard().id + artboard().name}
				context={props.context}
			/>
			<artboard-appearance-fields>
				<label data-field>
					<span>Background</span>
					<input
						type="color"
						aria-label="Artboard background color"
						value={artboard().backgroundColor ?? "#ffffff"}
						onInput={(event) =>
							props.context.setArtboardProperty({
								backgroundColor: event.currentTarget.value,
							})
						}
					/>
				</label>
				<button
					type="button"
					disabled={artboard().backgroundColor === undefined}
					onClick={() =>
						props.context.setArtboardProperty({ backgroundColor: undefined })
					}
				>
					Transparent
				</button>
				<label data-field>
					<span>Border</span>
					<input
						type="color"
						aria-label="Artboard border color"
						value={
							artboard().borderColor ?? DEFAULT_DESIGN_ARTBOARD_BORDER_COLOR
						}
						onInput={(event) =>
							props.context.setArtboardProperty({
								borderColor: event.currentTarget.value,
							})
						}
					/>
				</label>
				<button
					type="button"
					disabled={artboard().borderColor === undefined}
					onClick={() =>
						props.context.setArtboardProperty({ borderColor: undefined })
					}
				>
					Reset border
				</button>
			</artboard-appearance-fields>
			<label data-field>
				<span>Preset</span>
				<select
					aria-label="Artboard preset"
					value=""
					onChange={(event) => {
						const preset = artboardPreset(
							event.currentTarget.value as DesignArtboardPresetId,
						)
						props.context.setArtboardProperty({
							width: preset.width,
							height: preset.height,
						})
						// The control is a menu: it always shows its placeholder.
						event.currentTarget.value = ""
					}}
				>
					<option value="" disabled>
						Choose a size…
					</option>
					{DESIGN_ARTBOARD_PRESETS.map((preset) => (
						<option key={preset.id} value={preset.id}>
							{preset.name} — {preset.width} × {preset.height}
						</option>
					))}
				</select>
			</label>
			<artboard-number-grid>
				{(["x", "y", "width", "height"] as const).map((property) => (
					<label key={property} data-field>
						<span>
							{property === "width"
								? "W"
								: property === "height"
									? "H"
									: property.toUpperCase()}
						</span>
						<input
							type="number"
							step="any"
							value={artboard()[property]}
							onInput={(event) =>
								setNumber(property, event.currentTarget.valueAsNumber)
							}
						/>
					</label>
				))}
			</artboard-number-grid>
			<page-actions role="toolbar" aria-label="Artboard order and orientation">
				<button
					type="button"
					onClick={() =>
						props.context.setArtboardProperty({
							width: artboard().height,
							height: artboard().width,
						})
					}
				>
					Swap orientation
				</button>
				<button
					type="button"
					disabled={index() === 0}
					onClick={() => props.context.reorderArtboard(-1)}
				>
					Move up
				</button>
				<button
					type="button"
					disabled={index() === props.context.document.artboards.length - 1}
					onClick={() => props.context.reorderArtboard(1)}
				>
					Move down
				</button>
			</page-actions>
			<page-actions role="toolbar" aria-label="Fit artboards">
				<button type="button" onClick={props.context.focusCanvas}>
					Fit active
				</button>
				<button type="button" onClick={props.context.fitAllArtboards}>
					Fit all
				</button>
			</page-actions>
			<label data-artwork-preference>
				<input
					type="checkbox"
					checked={props.context.moveArtworkWithArtboard}
					onChange={(event) =>
						props.context.setMoveArtworkWithArtboard(
							event.currentTarget.checked,
						)
					}
				/>
				<span>Move intersecting artwork with artboard</span>
			</label>
		</design-pages-tile>
	)
}

type TreeRow = Readonly<{
	key: string
	kind: "layer" | "group" | "object"
	name: string
	depth: number
	parentKey: string | null
	hasChildren: boolean
	layerId: string | null
	groupScope: readonly string[]
	object?: DesignObject
	descendantCount?: number
}>
type DesignGroup = DesignDocument["groups"][number]

const groupsByList = new WeakMap<
	DesignDocument["groups"],
	ReadonlyMap<string, DesignGroup>
>()
/** The document's groups by id; one map serves one `groups` list. */
function groupsById(
	document: DesignDocument,
): ReadonlyMap<string, DesignGroup> {
	let groups = groupsByList.get(document.groups)
	if (groups === undefined) {
		groups = new Map(document.groups.map((group) => [group.id, group]))
		groupsByList.set(document.groups, groups)
	}
	return groups
}

const objectsByList = new WeakMap<
	DesignDocument["objects"],
	ReadonlyMap<string, DesignObject>
>()
/** The document's objects by id; one map serves one `objects` list. */
function objectsById(
	document: DesignDocument,
): ReadonlyMap<string, DesignObject> {
	let objects = objectsByList.get(document.objects)
	if (objects === undefined) {
		objects = new Map(document.objects.map((object) => [object.id, object]))
		objectsByList.set(document.objects, objects)
	}
	return objects
}

type DesignEffectiveHierarchy = ReturnType<
	typeof projectDesignEffectiveHierarchy
>
const effectiveHierarchies = new WeakMap<
	DesignDocument,
	DesignEffectiveHierarchy
>()
/** The effective visibility and locking of a document, projected once. */
function effectiveHierarchyOf(
	document: DesignDocument,
): DesignEffectiveHierarchy {
	let effective = effectiveHierarchies.get(document)
	if (effective === undefined) {
		effective = projectDesignEffectiveHierarchy(document)
		effectiveHierarchies.set(document, effective)
	}
	return effective
}

function descendantObjectIds(
	groups: ReadonlyMap<string, DesignGroup>,
	children: readonly DesignSceneChild[],
): string[] {
	return children.flatMap((child) =>
		child.kind === "object"
			? [child.id]
			: descendantObjectIds(groups, groups.get(child.id)?.children ?? []),
	)
}

/** The visible rows of the layer tree, top of the stack first. */
function layerTreeRows(
	document: DesignDocument,
	isExpanded: (key: string) => boolean,
): readonly TreeRow[] {
	const groups = groupsById(document)
	const objects = objectsById(document)
	const result: TreeRow[] = []
	const appendChildren = (
		children: readonly DesignSceneChild[],
		layer: DesignLayer,
		parentKey: string,
		depth: number,
		parentScope: readonly string[],
	): void => {
		for (const child of [...children].reverse()) {
			if (child.kind === "object") {
				const object = objects.get(child.id)
				if (object !== undefined)
					result.push({
						key: `object:${object.id}`,
						kind: "object",
						name: object.name,
						depth,
						parentKey,
						hasChildren: false,
						layerId: layer.id,
						groupScope: parentScope,
						object,
					})
				continue
			}
			const group = groups.get(child.id)
			if (group === undefined) continue
			const key = `group:${group.id}`
			const groupScope = [...parentScope, group.id]
			result.push({
				key,
				kind: "group",
				name: group.name,
				depth,
				parentKey,
				hasChildren: group.children.length > 0,
				layerId: layer.id,
				groupScope,
				descendantCount: descendantObjectIds(groups, group.children).length,
			})
			if (isExpanded(key))
				appendChildren(group.children, layer, key, depth + 1, groupScope)
		}
	}
	for (const layer of [...document.layers].reverse()) {
		const key = `layer:${layer.id}`
		result.push({
			key,
			kind: "layer",
			name: layer.name,
			depth: 1,
			parentKey: null,
			hasChildren: layer.children.length > 0,
			layerId: layer.id,
			groupScope: [],
			descendantCount: descendantObjectIds(groups, layer.children).length,
		})
		if (isExpanded(key)) appendChildren(layer.children, layer, key, 2, [])
	}
	return result
}

function hierarchyNodeForRow(row: TreeRow): DesignHierarchyNode | null {
	return row.kind === "layer"
		? null
		: { kind: row.kind, id: row.key.slice(row.kind.length + 1) }
}

function hierarchyParentForKey(key: string): DesignHierarchyParent {
	const separator = key.indexOf(":")
	return {
		kind: key.slice(0, separator) as DesignHierarchyParent["kind"],
		id: key.slice(separator + 1),
	}
}

function DesignLayersTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const id = useId()
	const getToggledBranches = useGetter(layersTileToggledBranchesAtoms, id)
	const setToggledBranches = useSetter(layersTileToggledBranchesAtoms, id)
	const getFocusedRow = useGetter(layersTileFocusedRowAtoms, id)
	const setFocusedKey = useSetter(layersTileFocusedRowAtoms, id)
	const getDraggedKey = useGetter(layersTileDraggedRowAtoms, id)
	const setDraggedKey = useSetter(layersTileDraggedRowAtoms, id)
	const getDropKey = useGetter(layersTileDropRowAtoms, id)
	const setDropKey = useSetter(layersTileDropRowAtoms, id)
	const getLayerNameDraft = useGetter(layersTileLayerNameDraftAtoms, id)
	const setLayerNameDraft = useSetter(layersTileLayerNameDraftAtoms, id)
	const getMoveParentChoice = useGetter(layersTileMoveParentChoiceAtoms, id)
	const setMoveParentChoice = useSetter(layersTileMoveParentChoiceAtoms, id)
	const getLinkedArtboardChoiceKey = useGetter(
		layersTileLinkedArtboardChoiceAtoms,
		id,
	)
	const setLinkedArtboardChoiceKey = useSetter(
		layersTileLinkedArtboardChoiceAtoms,
		id,
	)
	// A member exists once it has been read; disposing one that was never
	// shown is reported as an error, so those are looked for first.
	const store = useStore()
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(layersTileToggledBranchesAtoms, id)
		dispose(layersTileFocusedRowAtoms, id)
		dispose(layersTileDraggedRowAtoms, id)
		dispose(layersTileDropRowAtoms, id)
		dispose(layersTileLayerNameDraftAtoms, id)
		if (seekInStore(store, layersTileMoveParentChoiceAtoms, id) !== undefined)
			dispose(layersTileMoveParentChoiceAtoms, id)
		dispose(layersTileLinkedArtboardChoiceAtoms, id)
	})
	// Branches present at mount start collapsed; later ones start expanded.
	const initialBranches: ReadonlySet<string> = new Set([
		...props.context.document.layers.map((layer) => `layer:${layer.id}`),
		...props.context.document.groups.map((group) => `group:${group.id}`),
	])
	const rowElements = new Map<string, HTMLElement>()

	const groups = (): ReadonlyMap<string, DesignGroup> =>
		groupsById(props.context.document)
	const effective = (): DesignEffectiveHierarchy =>
		effectiveHierarchyOf(props.context.document)
	const isExpanded = (key: string): boolean =>
		getToggledBranches().has(key) === initialBranches.has(key)
	// The rows last built, with the document and disclosures they were built
	// from, so that every reader in one update shares one build.
	let builtFrom: DesignDocument | undefined
	let builtWith: ReadonlySet<string> | undefined
	let builtRows: readonly TreeRow[] = []
	let builtKeys: ReadonlySet<string> = new Set()
	const rows = (): readonly TreeRow[] => {
		const document = props.context.document
		const toggled = getToggledBranches()
		if (document !== builtFrom || toggled !== builtWith) {
			builtRows = layerTreeRows(document, isExpanded)
			builtKeys = new Set(builtRows.map(({ key }) => key))
			builtFrom = document
			builtWith = toggled
		}
		return builtRows
	}
	// Focus stays on the row that last took it; a row that is gone hands it
	// to the first row.
	const focusedKey = (): string | null => {
		const focused = getFocusedRow()
		const first = rows()[0]
		return focused !== null && builtKeys.has(focused)
			? focused
			: (first?.key ?? focused)
	}
	const focusRow = (key: string): void => {
		setFocusedKey(key)
		rowElements.get(key)?.focus()
		requestAnimationFrame(() => rowElements.get(key)?.focus())
	}
	const toggle = (key: string): void =>
		setToggledBranches((current) => {
			const next = new Set(current)
			if (next.has(key)) next.delete(key)
			else next.add(key)
			return next
		})
	const selectRow = (row: TreeRow, additive = false): void => {
		if (row.kind === "layer") props.context.selectLayer(row.layerId!)
		else if (row.kind === "group")
			props.context.selectHierarchyGroup(
				row.key.slice("group:".length),
				row.layerId!,
				row.groupScope.slice(0, -1),
			)
		else if (row.object !== undefined)
			props.context.selectHierarchyObject(
				row.object,
				row.layerId!,
				row.groupScope,
				additive,
			)
	}
	const childrenForParent = (
		parent: DesignHierarchyParent,
	): readonly DesignSceneChild[] =>
		parent.kind === "layer"
			? (props.context.document.layers.find(({ id }) => id === parent.id)
					?.children ?? [])
			: (groups().get(parent.id)?.children ?? [])
	const moveToRow = (sourceKey: string, target: TreeRow): void => {
		const source = rows().find(({ key }) => key === sourceKey)
		if (source === undefined) return
		const node = hierarchyNodeForRow(source)
		if (node === null) return
		if (target.kind === "layer" || target.kind === "group") {
			const parent = hierarchyParentForKey(target.key)
			const length = childrenForParent(parent).length
			props.context.moveHierarchyNode(
				node,
				parent,
				source.parentKey === target.key ? Math.max(0, length - 1) : length,
			)
			return
		}
		if (target.parentKey === null) return
		const parent = hierarchyParentForKey(target.parentKey)
		const targetIndex = childrenForParent(parent).findIndex(
			(child) => child.kind === "object" && child.id === target.object?.id,
		)
		if (targetIndex >= 0) {
			const sourceIndex = childrenForParent(parent).findIndex(
				(child) => child.kind === node.kind && child.id === node.id,
			)
			props.context.moveHierarchyNode(
				node,
				parent,
				targetIndex +
					1 -
					(sourceIndex >= 0 && sourceIndex < targetIndex ? 1 : 0),
			)
		}
	}
	const pathRelated = (row: TreeRow): boolean => {
		if (row.layerId !== props.context.activeLayerId) return false
		const active = props.context.activeGroupScope
		if (active.length === 0) return true
		const path = row.groupScope
		return (
			active.every((id, index) => path[index] === id) ||
			path.every((id, index) => active[index] === id)
		)
	}
	const stateLabel = (row: TreeRow): string => {
		const context = props.context
		if (row.kind === "layer") {
			const layer = context.document.layers.find(
				({ id }) => id === row.layerId,
			)!
			const layerIndex = context.document.layers.findIndex(
				({ id }) => id === layer.id,
			)
			return [
				row.layerId === context.activeLayerId ? "Target layer" : "Layer",
				`UI color ${layer.uiColor ?? DESIGN_LAYER_UI_COLORS[layerIndex % DESIGN_LAYER_UI_COLORS.length]}`,
				`${row.descendantCount ?? 0} descendants`,
				...(layer.hidden ? ["Hidden"] : ["Visible"]),
				...(layer.locked ? ["Locked"] : ["Unlocked"]),
			].join(" · ")
		}
		if (row.kind === "group") {
			const group = groups().get(row.key.slice("group:".length))
			const entries = descendantObjectIds(
				groups(),
				group?.children ?? [],
			).flatMap((id) => {
				const entry = effective().byObjectId.get(id)
				return entry === undefined ? [] : [entry]
			})
			const hidden = entries.find(({ visible }) => !visible)
			const locked = entries.find((entry) => entry.locked)
			return [
				group?.clippingPathId === undefined ? "Group" : "Clipping mask",
				`${row.descendantCount ?? 0} descendants`,
				...(hidden === undefined
					? []
					: [
							hidden.hiddenBy?.kind === "layer"
								? `Hidden by ${hidden.layer.name} layer`
								: "Contains hidden artwork",
						]),
				...(locked === undefined
					? []
					: [
							locked.lockedBy?.kind === "layer"
								? `Locked by ${locked.layer.name} layer`
								: "Contains locked artwork",
						]),
			].join(" · ")
		}
		const entry = effective().byObjectId.get(row.object!.id)
		return [
			entry?.clippingForGroupId === null ||
			entry?.clippingForGroupId === undefined
				? row.object?.geometry.kind === "image"
					? "Placed image"
					: row.object?.geometry.kind === "artboard-link"
						? `Live linked artboard from ${row.object.geometry.projectId}/${row.object.geometry.artboardId}`
						: "Object"
				: "Clipping path",
			...(entry?.hiddenBy === null || entry?.hiddenBy === undefined
				? ["Visible"]
				: [
						entry.hiddenBy.kind === "layer"
							? `Hidden by ${entry.hiddenBy.name} layer`
							: "Hidden on object",
					]),
			...(entry?.lockedBy === null || entry?.lockedBy === undefined
				? ["Unlocked"]
				: [
						entry.lockedBy.kind === "layer"
							? `Locked by ${entry.lockedBy.name} layer`
							: "Locked on object",
					]),
		].join(" · ")
	}
	const activeScopeNames = (): readonly Readonly<{
		id: string
		name: string
	}>[] =>
		props.context.activeGroupScope.flatMap((id) => {
			const group = groups().get(id)
			return group === undefined ? [] : [{ id, name: group.name }]
		})
	const activeLayer = (): DesignLayer =>
		props.context.document.layers.find(
			({ id }) => id === props.context.activeLayerId,
		)!
	const activeLayerIndex = (): number =>
		props.context.document.layers.findIndex(
			({ id }) => id === props.context.activeLayerId,
		)
	// A typed name is shown while the layer it was typed against is the target.
	const layerNameBase = (): string =>
		`${activeLayer().id}\0${activeLayer().name}`
	const activeLayerName = (): string => {
		const draft = getLayerNameDraft()
		return draft !== null && draft.base === layerNameBase()
			? draft.text
			: activeLayer().name
	}
	const commitActiveLayerName = (): void => {
		const trimmed = activeLayerName().trim()
		if (trimmed.length === 0) setLayerNameDraft(null)
		else props.context.renameLayer(activeLayer().id, trimmed)
	}
	const selectedRow = (): TreeRow | undefined =>
		props.context.selectedGroupId === null
			? props.context.selectedObjectIds.length === 1
				? rows().find(
						(row) =>
							row.kind === "object" &&
							row.object?.id === props.context.selectedObjectIds[0],
					)
				: undefined
			: rows().find(
					(row) =>
						row.kind === "group" &&
						row.key === `group:${props.context.selectedGroupId}`,
				)
	const linkedArtboardChoices = () =>
		(props.context.linkedArtboardResources ?? []).flatMap((resource) =>
			resource.document.artboards.map((artboard) => ({
				key: `${encodeURIComponent(resource.projectId)}/${encodeURIComponent(artboard.id)}`,
				resource,
				artboard,
			})),
		)
	// A choice that is no longer offered falls back to the first one.
	const chosenLinkedArtboard = () => {
		const choices = linkedArtboardChoices()
		const chosen = getLinkedArtboardChoiceKey()
		return choices.find(({ key }) => key === chosen) ?? choices[0]
	}
	/** Controls for moving the one selected object or group in the hierarchy. */
	const moveControls = (): Children => {
		const context = props.context
		const selectedHierarchyRow = selectedRow()
		const selectedNode =
			selectedHierarchyRow === undefined
				? null
				: hierarchyNodeForRow(selectedHierarchyRow)
		if (selectedHierarchyRow === undefined || selectedNode === null) return null
		const selectedParent =
			selectedHierarchyRow.parentKey === null
				? null
				: hierarchyParentForKey(selectedHierarchyRow.parentKey)
		const selectedSiblings =
			selectedParent === null ? [] : childrenForParent(selectedParent)
		const selectedSiblingIndex = selectedSiblings.findIndex(
			(child) =>
				child.kind === selectedNode.kind && child.id === selectedNode.id,
		)
		const invalidGroupParents = new Set<string>()
		if (selectedNode.kind === "group") {
			const visitGroup = (groupId: string): void => {
				if (invalidGroupParents.has(groupId)) return
				invalidGroupParents.add(groupId)
				for (const child of groups().get(groupId)?.children ?? [])
					if (child.kind === "group") visitGroup(child.id)
			}
			visitGroup(selectedNode.id)
		}
		const parentChoices = [
			...context.document.layers.map((layer) => ({
				key: `layer:${layer.id}`,
				label: `Layer · ${layer.name}`,
				disabled: Boolean(layer.hidden || layer.locked),
			})),
			...context.document.groups.map((group) => {
				const layerId = rows().find(
					({ key }) => key === `group:${group.id}`,
				)?.layerId
				const layer = context.document.layers.find(({ id }) => id === layerId)
				return {
					key: `group:${group.id}`,
					label: `Group · ${group.name}`,
					disabled:
						invalidGroupParents.has(group.id) ||
						Boolean(layer?.hidden || layer?.locked),
				}
			}),
		]
		const moveParentChoice = getMoveParentChoice()
		const moveParentKey =
			moveParentChoice !== null &&
			moveParentChoice.rowKey === selectedHierarchyRow.key
				? moveParentChoice.parentKey
				: (selectedHierarchyRow.parentKey ?? "")
		return (
			<layer-management aria-label={`Move ${selectedHierarchyRow.name}`}>
				<strong>Move {selectedHierarchyRow.name}</strong>
				<label>
					<span>Parent layer or group</span>
					<select
						aria-label={`Parent for ${selectedHierarchyRow.name}`}
						value={moveParentKey}
						onChange={(event) =>
							setMoveParentChoice({
								rowKey: selectedHierarchyRow.key,
								parentKey: event.currentTarget.value,
							})
						}
					>
						{parentChoices.map((choice) => (
							<option
								key={choice.key}
								value={choice.key}
								disabled={choice.disabled}
								selected={choice.key === moveParentKey}
							>
								{choice.label}
							</option>
						))}
					</select>
				</label>
				<layer-actions
					role="toolbar"
					aria-label={`${selectedHierarchyRow.name} hierarchy`}
				>
					<button
						type="button"
						disabled={moveParentKey === ""}
						onClick={() => {
							const parent = hierarchyParentForKey(moveParentKey)
							context.moveHierarchyNode(
								selectedNode,
								parent,
								childrenForParent(parent).length -
									(selectedHierarchyRow.parentKey === moveParentKey ? 1 : 0),
							)
						}}
					>
						Move to top
					</button>
					<button
						type="button"
						disabled={
							selectedParent === null ||
							selectedSiblingIndex < 0 ||
							selectedSiblingIndex === selectedSiblings.length - 1
						}
						onClick={() =>
							context.moveHierarchyNode(
								selectedNode,
								selectedParent!,
								selectedSiblingIndex + 1,
							)
						}
					>
						Move up
					</button>
					<button
						type="button"
						disabled={selectedParent === null || selectedSiblingIndex <= 0}
						onClick={() =>
							context.moveHierarchyNode(
								selectedNode,
								selectedParent!,
								selectedSiblingIndex - 1,
							)
						}
					>
						Move down
					</button>
				</layer-actions>
			</layer-management>
		)
	}
	return (
		<design-layers-tile>
			<strong>
				{props.context.document.objects.length} objects ·{" "}
				{props.context.document.blends?.length ?? 0} live blends
			</strong>
			<layer-toolbar role="toolbar" aria-label="Layer authoring">
				<button type="button" onClick={props.context.createLayer}>
					New layer
				</button>
			</layer-toolbar>
			<linked-artboard-placement aria-label="Place live linked artwork">
				<linked-artboard-heading>
					<span>
						<svg.Link aria-hidden="true" />
						<strong>Live linked artwork</strong>
					</span>
					<small>Place an artboard from another workspace design.</small>
				</linked-artboard-heading>
				<label>
					<span>Source artboard</span>
					<select
						aria-label="Linked artboard to place"
						value={chosenLinkedArtboard()?.key ?? ""}
						disabled={chosenLinkedArtboard() === undefined}
						onChange={(event) =>
							setLinkedArtboardChoiceKey(event.currentTarget.value)
						}
					>
						{linkedArtboardChoices().length === 0 ? (
							<option value="">No linked designs available</option>
						) : (
							linkedArtboardChoices().map(({ key, resource, artboard }) => (
								<option
									key={key}
									value={key}
									selected={key === chosenLinkedArtboard()?.key}
								>
									{resource.projectId} · {artboard.name}
								</option>
							))
						)}
					</select>
				</label>
				<button
					type="button"
					disabled={
						chosenLinkedArtboard() === undefined ||
						props.context.placeLinkedArtboard === undefined
					}
					onClick={() => {
						const choice = chosenLinkedArtboard()
						if (choice === undefined) return
						props.context.placeLinkedArtboard?.(
							choice.resource,
							choice.artboard,
						)
					}}
				>
					<svg.Link aria-hidden="true" />
					Place live artboard
				</button>
			</linked-artboard-placement>
			{props.context.activeGroupScope.length === 0 ? null : (
				<layer-breadcrumb aria-label="Active group editing scope">
					<button
						type="button"
						onClick={() => props.context.setHierarchyScope([])}
					>
						Document
					</button>
					{activeScopeNames().map((group, index) => (
						<button
							key={group.id}
							type="button"
							aria-current={
								index === activeScopeNames().length - 1 ? "location" : undefined
							}
							onClick={() =>
								props.context.setHierarchyScope(
									props.context.activeGroupScope.slice(0, index + 1),
								)
							}
						>
							{group.name}
						</button>
					))}
				</layer-breadcrumb>
			)}
			<layer-tree role="tree" aria-label="Document layers">
				{rows().map((row, index) => {
					const branch = row.hasChildren
					const clippingPath =
						row.kind === "object" &&
						(effective().byObjectId.get(row.object!.id)?.clippingForGroupId ??
							null) !== null
					const selected =
						row.kind === "group"
							? props.context.selectedGroupId === row.key.slice("group:".length)
							: row.kind === "object"
								? props.context.selectedObjectIds.includes(row.object!.id) &&
									props.context.selectedGroupId === null
								: false
					const label = stateLabel(row)
					const rowLayer = props.context.document.layers.find(
						({ id }) => id === row.layerId,
					)
					const rowLayerIndex = props.context.document.layers.findIndex(
						({ id }) => id === row.layerId,
					)
					return (
						<layer-tree-row
							key={row.key}
							ref={(element: HTMLElement | null) => {
								if (element === null) rowElements.delete(row.key)
								else rowElements.set(row.key, element)
							}}
							role="treeitem"
							aria-level={row.depth}
							aria-expanded={branch ? isExpanded(row.key) : undefined}
							aria-selected={selected ? "true" : "false"}
							aria-current={
								row.kind === "layer" &&
								row.layerId === props.context.activeLayerId
									? "true"
									: undefined
							}
							aria-label={`${row.name}. ${label}${pathRelated(row) ? "" : ". Outside the active editing scope"}`}
							tabIndex={focusedKey() === row.key ? 0 : -1}
							data-layer-kind={row.kind}
							data-tree-key={row.key}
							data-clipping-path={clippingPath ? "true" : undefined}
							draggable={row.kind !== "layer"}
							data-dragging={getDraggedKey() === row.key ? "true" : undefined}
							data-drop-target={getDropKey() === row.key ? "true" : undefined}
							data-active-scope={
								row.kind === "group" &&
								row.groupScope.length ===
									props.context.activeGroupScope.length &&
								row.groupScope.every(
									(id, scopeIndex) =>
										props.context.activeGroupScope[scopeIndex] === id,
								)
									? "true"
									: undefined
							}
							data-out-of-scope={pathRelated(row) ? undefined : "true"}
							style={styleString({ "--tree-depth": row.depth })}
							onFocusIn={() => setFocusedKey(row.key)}
							onDragStart={(event) => {
								if (row.kind === "layer") return
								setDraggedKey(row.key)
								if (event.dataTransfer === null) return
								event.dataTransfer.effectAllowed = "move"
								event.dataTransfer.setData("text/plain", row.key)
							}}
							onDragOver={(event) => {
								if (getDraggedKey() === null || getDraggedKey() === row.key)
									return
								event.preventDefault()
								if (event.dataTransfer !== null)
									event.dataTransfer.dropEffect = "move"
								setDropKey(row.key)
							}}
							onDragLeave={() => {
								if (getDropKey() === row.key) setDropKey(null)
							}}
							onDrop={(event) => {
								event.preventDefault()
								const sourceKey =
									getDraggedKey() ??
									event.dataTransfer?.getData("text/plain") ??
									""
								if (sourceKey !== "" && sourceKey !== row.key)
									moveToRow(sourceKey, row)
								setDraggedKey(null)
								setDropKey(null)
							}}
							onDragEnd={() => {
								setDraggedKey(null)
								setDropKey(null)
							}}
							onClick={(event) =>
								selectRow(row, event.shiftKey || event.metaKey || event.ctrlKey)
							}
							onKeyDown={(event) => {
								const previous = rows()[index - 1]
								const next = rows()[index + 1]
								if (event.key === "ArrowDown" && next !== undefined)
									focusRow(next.key)
								else if (event.key === "ArrowUp" && previous !== undefined)
									focusRow(previous.key)
								else if (event.key === "Home") focusRow(rows()[0]!.key)
								else if (event.key === "End") focusRow(rows().at(-1)!.key)
								else if (event.key === "ArrowRight" && branch) {
									if (!isExpanded(row.key)) toggle(row.key)
									else if (next?.parentKey === row.key) focusRow(next.key)
								} else if (event.key === "ArrowLeft") {
									if (branch && isExpanded(row.key)) toggle(row.key)
									else if (row.parentKey !== null) focusRow(row.parentKey)
								} else if (event.key === "Enter" || event.key === " ")
									selectRow(
										row,
										event.shiftKey || event.metaKey || event.ctrlKey,
									)
								else return
								event.preventDefault()
							}}
						>
							{branch ? (
								<button
									type="button"
									data-disclosure
									aria-label={`${isExpanded(row.key) ? "Collapse" : "Expand"} ${row.name}`}
									onClick={(event) => {
										event.stopPropagation()
										toggle(row.key)
									}}
								>
									{isExpanded(row.key) ? (
										<ChevronDownIcon width={18} height={18} />
									) : (
										<ChevronRightIcon width={18} height={18} />
									)}
								</button>
							) : (
								<i data-disclosure-placeholder />
							)}
							<i
								data-layer-color
								style={styleString({
									background: designLayerUiColorCss(
										rowLayer?.uiColor,
										rowLayerIndex,
									),
								})}
							/>
							<span>
								<b>{row.name}</b>
							</span>
							{row.kind === "group" ? (
								<button
									type="button"
									data-edit-scope
									aria-label={`Edit inside ${row.name}`}
									onClick={(event) => {
										event.stopPropagation()
										props.context.setHierarchyScope(row.groupScope)
									}}
								>
									Edit
								</button>
							) : row.kind === "layer" && rowLayer !== undefined ? (
								<layer-row-controls aria-label={`${rowLayer.name} state`}>
									<button
										type="button"
										data-layer-visibility
										aria-label={`${rowLayer.hidden ? "Show" : "Hide"} ${rowLayer.name}`}
										aria-pressed={!rowLayer.hidden}
										title={`${rowLayer.hidden ? "Show" : "Hide"} ${rowLayer.name}`}
										onClick={(event) => {
											event.stopPropagation()
											if (event.altKey)
												props.context.toggleOtherLayerVisibility(rowLayer.id)
											else
												props.context.setLayerVisibility(
													rowLayer.id,
													Boolean(rowLayer.hidden),
												)
										}}
										onKeyDown={(event) => event.stopPropagation()}
									>
										{rowLayer.hidden ? <svg.EyeClosed /> : <svg.EyeOpen />}
									</button>
									<button
										type="button"
										data-layer-lock
										aria-label={`${rowLayer.locked ? "Unlock" : "Lock"} ${rowLayer.name}`}
										aria-pressed={Boolean(rowLayer.locked)}
										title={`${rowLayer.locked ? "Unlock" : "Lock"} ${rowLayer.name}`}
										onClick={(event) => {
											event.stopPropagation()
											if (event.altKey)
												props.context.toggleOtherLayerLocks(rowLayer.id)
											else
												props.context.setLayerLocked(
													rowLayer.id,
													!rowLayer.locked,
												)
										}}
										onKeyDown={(event) => event.stopPropagation()}
									>
										{rowLayer.locked ? <svg.LockClosed /> : null}
									</button>
								</layer-row-controls>
							) : row.object?.geometry.kind === "artboard-link" ? (
								<small data-live-link-badge title="Live linked artboard">
									<svg.Link aria-hidden="true" />
									Live
								</small>
							) : clippingPath ? (
								<small data-clipping-path-badge>Clip</small>
							) : null}
						</layer-tree-row>
					)
				})}
			</layer-tree>
			<layer-management aria-label={`Manage ${activeLayer().name}`}>
				<label>
					<span>Target layer name</span>
					<input
						value={activeLayerName()}
						onInput={(event) =>
							setLayerNameDraft({
								text: event.currentTarget.value,
								base: layerNameBase(),
							})
						}
						onFocusOut={commitActiveLayerName}
						onKeyDown={(event) => {
							if (event.key !== "Enter") return
							commitActiveLayerName()
							event.currentTarget.blur()
						}}
					/>
				</label>
				<label>
					<span>Layer UI color</span>
					<select
						aria-label={`UI color for ${activeLayer().name}`}
						value={
							activeLayer().uiColor ??
							DESIGN_LAYER_UI_COLORS[
								activeLayerIndex() % DESIGN_LAYER_UI_COLORS.length
							]
						}
						onChange={(event) =>
							props.context.setLayerUiColor(
								activeLayer().id,
								event.currentTarget.value as DesignLayerUiColor,
							)
						}
					>
						{DESIGN_LAYER_UI_COLORS.map((color) => (
							<option key={color} value={color}>
								{color[0]!.toUpperCase() + color.slice(1)}
							</option>
						))}
					</select>
				</label>
				<layer-actions
					role="toolbar"
					aria-label={`${activeLayer().name} actions`}
				>
					<button
						type="button"
						onClick={() => props.context.duplicateLayer(activeLayer().id)}
					>
						Duplicate
					</button>
					<button
						type="button"
						disabled={
							activeLayerIndex() === props.context.document.layers.length - 1
						}
						onClick={() => props.context.reorderLayer(activeLayer().id, "up")}
					>
						Move up
					</button>
					<button
						type="button"
						disabled={activeLayerIndex() === 0}
						onClick={() => props.context.reorderLayer(activeLayer().id, "down")}
					>
						Move down
					</button>
					<button
						type="button"
						disabled={props.context.document.layers.length === 1}
						title={
							props.context.document.layers.length === 1
								? "A document must keep at least one layer"
								: `Delete ${activeLayer().name} and its contents`
						}
						onClick={() => props.context.deleteLayer(activeLayer().id)}
					>
						Delete
					</button>
				</layer-actions>
			</layer-management>
			{moveControls()}
			{(props.context.document.blends?.length ?? 0) === 0 ? null : (
				<design-live-blends aria-label="Live blends">
					<strong>Live blends</strong>
					{[...(props.context.document.blends ?? [])].reverse().map((blend) => (
						<button
							key={blend.id}
							type="button"
							data-layer-kind="blend"
							aria-label={`Select live blend ${blend.name}`}
							aria-pressed={props.context.selectedBlend?.id === blend.id}
							onClick={() => props.context.selectBlend(blend)}
						>
							<i data-layer-color />
							<span>{blend.name}</span>
							<layer-icons>
								<small>{blend.steps} steps</small>
								{blend.locked ? <svg.LockClosed /> : null}
							</layer-icons>
						</button>
					))}
				</design-live-blends>
			)}
		</design-layers-tile>
	)
}

const SNAP_CATEGORIES = [
	["artboards", "Artboard edges and centers"],
	["guides", "Guides"],
	["objectBounds", "Object bounds"],
	["anchors", "Anchors"],
	["controlPoints", "Control points"],
] as const satisfies readonly (readonly [DesignSnapCategory, string])[]

function DesignCanvasTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const allGuidesLocked = (): boolean =>
		props.context.document.guides.length > 0 &&
		props.context.document.guides.every((guide) => guide.locked)
	const someGuidesLocked = (): boolean =>
		props.context.document.guides.some((guide) => guide.locked)
	const guideLockLabel = (): string =>
		allGuidesLocked() ? "Unlock all guides" : "Lock all guides"
	return (
		<design-canvas-tile>
			<label data-field>
				<span>Document title</span>
				<input
					aria-label="Document title"
					value={props.context.document.title}
					onInput={(event) =>
						props.context.setDocumentTitle(event.currentTarget.value)
					}
				/>
			</label>
			<span>
				{props.context.activeArtboard.width} ×{" "}
				{props.context.activeArtboard.height} pt ·{" "}
				{Math.round(props.context.zoom * 100)}%
			</span>
			<button type="button" onClick={props.context.focusCanvas}>
				Focus artboard
			</button>
			<strong>Smart snapping</strong>
			<snap-options role="group" aria-label="Snap categories">
				{SNAP_CATEGORIES.map(([category, label]) => (
					<label key={category}>
						<input
							type="checkbox"
							checked={props.context.snapSettings.enabled[category]}
							onChange={(event) =>
								props.context.setSnapCategory(
									category,
									event.currentTarget.checked,
								)
							}
						/>
						<span>{label}</span>
					</label>
				))}
				<label>
					<span>Threshold</span>
					<input
						type="range"
						min={1}
						max={24}
						value={props.context.snapSettings.thresholdPixels}
						onInput={(event) =>
							props.context.setSnapThreshold(event.currentTarget.valueAsNumber)
						}
					/>
					<output>{props.context.snapSettings.thresholdPixels} px</output>
				</label>
			</snap-options>
			<strong>Guides</strong>
			<guide-global-controls role="group" aria-label="All guides">
				<button
					type="button"
					disabled={props.context.document.guides.length === 0}
					aria-label={
						props.context.guidesVisible ? "Hide all guides" : "Show all guides"
					}
					aria-pressed={!props.context.guidesVisible}
					title={
						props.context.document.guides.length === 0
							? "Create a guide before changing guide visibility."
							: props.context.guidesVisible
								? "Hide all guides"
								: "Show all guides"
					}
					onClick={() =>
						props.context.setGuidesVisible(!props.context.guidesVisible)
					}
				>
					{props.context.guidesVisible ? <svg.EyeOpen /> : <svg.EyeClosed />}
				</button>
				<button
					type="button"
					disabled={props.context.document.guides.length === 0}
					aria-label={guideLockLabel()}
					aria-pressed={
						allGuidesLocked() ? true : someGuidesLocked() ? "mixed" : false
					}
					title={
						props.context.document.guides.length === 0
							? "Create a guide before changing guide locks."
							: guideLockLabel()
					}
					onClick={() => props.context.setAllGuidesLocked(!allGuidesLocked())}
				>
					{allGuidesLocked() ? <svg.LockClosed /> : null}
				</button>
			</guide-global-controls>
			{props.context.document.guides.length === 0 ? (
				<span>Click a ruler to create a guide.</span>
			) : (
				<guide-list>
					{props.context.document.guides.map((guide) => (
						<guide-row
							key={guide.id}
							data-selected={
								props.context.selectedGuideId === guide.id || undefined
							}
						>
							<button
								type="button"
								onClick={() => props.context.selectGuide(guide.id)}
							>
								{Number(
									((Math.atan2(guide.b.y - guide.a.y, guide.b.x - guide.a.x) *
										180) /
										Math.PI +
										180) %
										180,
								).toFixed(1)}
								° through {Number(guide.a.x.toFixed(2))},{" "}
								{Number(guide.a.y.toFixed(2))} pt
							</button>
							<button
								type="button"
								aria-label={guide.locked ? "Unlock guide" : "Lock guide"}
								aria-pressed={Boolean(guide.locked)}
								title={guide.locked ? "Unlock guide" : "Lock guide"}
								onClick={() => props.context.toggleGuideLock(guide.id)}
							>
								{guide.locked ? <svg.LockClosed /> : null}
							</button>
							<button
								type="button"
								aria-label="Delete guide"
								disabled={guide.locked}
								onClick={() => props.context.deleteGuide(guide.id)}
							>
								<svg.Trash />
							</button>
						</guide-row>
					))}
				</guide-list>
			)}
		</design-canvas-tile>
	)
}

function DesignToolsTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	return (
		<design-tools-tile role="toolbar" aria-label="Tools">
			{(
				Object.entries(DESIGN_TOOLS) as readonly [
					DesignTool,
					(typeof DESIGN_TOOLS)[DesignTool],
				][]
			).map(([id, definition]) => {
				const svg = { Icon: definition.icon }
				const disabled = (): boolean =>
					(id === "text" || id === "area-text") &&
					props.context.textToolsDisabledReason !== null
				return (
					<TooltipButton
						key={id}
						label={definition.label}
						description={definition.description}
						aria-pressed={props.context.tool === id}
						disabled={disabled()}
						disabledReason={
							disabled()
								? (props.context.textToolsDisabledReason ?? undefined)
								: undefined
						}
						placement="bottom"
						shortcut={{
							ariaKeyShortcuts: definition.key,
							keycaps: [definition.key],
						}}
						onClick={() => props.context.selectTool(id)}
					>
						<svg.Icon aria-hidden="true" />
					</TooltipButton>
				)
			})}
		</design-tools-tile>
	)
}

type CompactExportDiagnostic = Readonly<{
	code: string
	message: string
	severity: string
	stage?: string
}>

function CompactExportDiagnostics(
	props: Readonly<{
		diagnostics: readonly CompactExportDiagnostic[]
		label: string
		live?: boolean
	}>,
): SpaElement {
	/** Diagnostics that read the same, with the number of entities each covers. */
	const groups = (): readonly Readonly<{
		diagnostic: CompactExportDiagnostic
		count: number
	}>[] => {
		const counted = new Map<
			string,
			Readonly<{ diagnostic: CompactExportDiagnostic; count: number }>
		>()
		for (const diagnostic of props.diagnostics) {
			const key = `${diagnostic.severity}\0${diagnostic.stage ?? ""}\0${diagnostic.message}`
			counted.set(key, {
				diagnostic,
				count: (counted.get(key)?.count ?? 0) + 1,
			})
		}
		return [...counted.values()]
	}
	const errors = (): number =>
		props.diagnostics.filter(({ severity }) => severity === "error").length
	const warnings = (): number =>
		props.diagnostics.filter(({ severity }) => severity === "warning").length
	return (
		<compact-export-diagnostics>
			<details
				data-export-preflight
				data-decision={errors() > 0 ? "blocked" : "ready"}
				open={errors() > 0}
				aria-live={props.live ? "polite" : undefined}
			>
				<summary>
					<strong>{props.label}</strong>
					<span>
						{errors() > 0
							? `${errors()} error${errors() === 1 ? "" : "s"}`
							: null}
						{errors() > 0 && warnings() > 0 ? " · " : null}
						{warnings() > 0
							? `${warnings()} warning${warnings() === 1 ? "" : "s"}`
							: errors() === 0
								? `${props.diagnostics.length} notice${props.diagnostics.length === 1 ? "" : "s"}`
								: null}
					</span>
				</summary>
				<ul aria-label={`${props.label} details`}>
					{groups().map(({ count, diagnostic }) => (
						<li
							key={`${diagnostic.code}:${diagnostic.stage ?? ""}:${diagnostic.message}`}
							data-severity={diagnostic.severity}
						>
							<strong>{diagnostic.stage ?? diagnostic.severity}</strong>
							<span>{diagnostic.message}</span>
							{count === 1 ? null : <small>Applies to {count} items</small>}
						</li>
					))}
				</ul>
			</details>
		</compact-export-diagnostics>
	)
}

const NO_OPTIONAL_LINTS: ExportPreflightPreferences = Object.freeze({
	enabledLints: [],
})
const OUTSIDE_ARTWORK_LINT: ExportPreflightPreferences = Object.freeze({
	enabledLints: [ARTWORK_OUTSIDE_ARTBOARDS_LINT],
})

function DesignExportTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const id = useId()
	const getFormat = useGetter(exportTileFormatAtoms, id)
	const setFormat = useSetter(exportTileFormatAtoms, id)
	const getPreviewEnabled = useGetter(exportTilePdfPreviewEnabledAtoms, id)
	const setPreviewEnabled = useSetter(exportTilePdfPreviewEnabledAtoms, id)
	const getSvgPreviewEnabled = useGetter(exportTileSvgPreviewEnabledAtoms, id)
	const setSvgPreviewEnabled = useSetter(exportTileSvgPreviewEnabledAtoms, id)
	const getPngPreviewEnabled = useGetter(exportTilePngPreviewEnabledAtoms, id)
	const setPngPreviewEnabled = useSetter(exportTilePngPreviewEnabledAtoms, id)
	const getPngScale = useGetter(exportTilePngScaleAtoms, id)
	const setPngScale = useSetter(exportTilePngScaleAtoms, id)
	const getPngBackground = useGetter(exportTilePngBackgroundAtoms, id)
	const setPngBackground = useSetter(exportTilePngBackgroundAtoms, id)
	const getSvgImportDiagnostics = useGetter(
		exportTileSvgImportDiagnosticsAtoms,
		id,
	)
	const setSvgImportDiagnostics = useSetter(
		exportTileSvgImportDiagnosticsAtoms,
		id,
	)
	const getScope = useGetter(exportTileScopeAtoms, id)
	const setScope = useSetter(exportTileScopeAtoms, id)
	const getSelectedArtboardIds = useGetter(
		exportTileSelectedArtboardIdsAtoms,
		id,
	)
	const setSelectedArtboardIds = useSetter(
		exportTileSelectedArtboardIdsAtoms,
		id,
	)
	const getRangeStartId = useGetter(exportTileRangeStartAtoms, id)
	const setRangeStartId = useSetter(exportTileRangeStartAtoms, id)
	const getRangeEndId = useGetter(exportTileRangeEndAtoms, id)
	const setRangeEndId = useSetter(exportTileRangeEndAtoms, id)
	const getIncludeBleed = useGetter(exportTileIncludeBleedAtoms, id)
	const setIncludeBleed = useSetter(exportTileIncludeBleedAtoms, id)
	const getCheckOutsideArtwork = useGetter(
		exportTileCheckOutsideArtworkAtoms,
		id,
	)
	const setCheckOutsideArtwork = useSetter(
		exportTileCheckOutsideArtworkAtoms,
		id,
	)
	// A member exists once it has been read; disposing one that was never
	// shown is reported as an error, so those are looked for first.
	const store = useStore()
	const dispose = useDisposal()
	let disposed = false
	onCleanup(() => {
		disposed = true
		dispose(exportTileFormatAtoms, id)
		dispose(exportTilePdfPreviewEnabledAtoms, id)
		if (seekInStore(store, exportTileSvgPreviewEnabledAtoms, id) !== undefined)
			dispose(exportTileSvgPreviewEnabledAtoms, id)
		if (seekInStore(store, exportTilePngPreviewEnabledAtoms, id) !== undefined)
			dispose(exportTilePngPreviewEnabledAtoms, id)
		if (seekInStore(store, exportTilePngScaleAtoms, id) !== undefined)
			dispose(exportTilePngScaleAtoms, id)
		if (seekInStore(store, exportTilePngBackgroundAtoms, id) !== undefined)
			dispose(exportTilePngBackgroundAtoms, id)
		if (
			seekInStore(store, exportTileSvgImportDiagnosticsAtoms, id) !== undefined
		)
			dispose(exportTileSvgImportDiagnosticsAtoms, id)
		dispose(exportTileScopeAtoms, id)
		if (
			seekInStore(store, exportTileSelectedArtboardIdsAtoms, id) !== undefined
		)
			dispose(exportTileSelectedArtboardIdsAtoms, id)
		if (seekInStore(store, exportTileRangeStartAtoms, id) !== undefined)
			dispose(exportTileRangeStartAtoms, id)
		if (seekInStore(store, exportTileRangeEndAtoms, id) !== undefined)
			dispose(exportTileRangeEndAtoms, id)
		dispose(exportTileIncludeBleedAtoms, id)
		dispose(exportTileCheckOutsideArtworkAtoms, id)
	})
	// Until a scope is edited it refers to the artboard active at mount.
	const initialArtboardId = props.context.activeArtboard.id

	const exportDocument = (): DesignDocument =>
		props.context.exportDocumentSnapshot ?? props.context.document
	const isArtboard = (artboardId: string): boolean =>
		exportDocument().artboards.some(({ id }) => id === artboardId)
	const selectedIds = (): readonly string[] => {
		const chosen = getSelectedArtboardIds() ?? [initialArtboardId]
		const valid = exportDocument()
			.artboards.filter(({ id }) => chosen.includes(id))
			.map(({ id }) => id)
		return valid.length === 0 ? [props.context.activeArtboard.id] : valid
	}
	const rangeId = (chosen: string | null): string => {
		const artboardId = chosen ?? initialArtboardId
		return isArtboard(artboardId) ? artboardId : props.context.activeArtboard.id
	}
	const startId = (): string => rangeId(getRangeStartId())
	const endId = (): string => rangeId(getRangeEndId())

	// Requests are compared by identity downstream (preflight, the live
	// compilers), so each derived request is kept while its content is equal.
	let lastTarget: PdfExportRequest | undefined
	const target = (): PdfExportRequest => {
		const scope = getScope()
		const next: PdfExportRequest = {
			scope:
				scope === "all"
					? { kind: "all" }
					: scope === "selected"
						? { kind: "selected", artboardIds: selectedIds() }
						: scope === "range"
							? {
									kind: "range",
									startArtboardId: startId(),
									endArtboardId: endId(),
								}
							: { kind: "active", artboardId: props.context.activeArtboard.id },
			includeBleed: getIncludeBleed(),
		}
		if (
			lastTarget === undefined ||
			JSON.stringify(lastTarget) !== JSON.stringify(next)
		)
			lastTarget = next
		return lastTarget
	}
	const pageCount = (): number =>
		resolvePdfArtboards(exportDocument(), target()).length
	const preflightPreferences = (): ExportPreflightPreferences =>
		getCheckOutsideArtwork() ? OUTSIDE_ARTWORK_LINT : NO_OPTIONAL_LINTS

	// Preflight walks the whole document: each result is kept for as long as
	// the inputs it was computed from are the current ones.
	let pdfPreflightInputs: readonly unknown[] = []
	let pdfPreflight: ReturnType<typeof preflightPdfExport> | undefined
	const preflight = (): ReturnType<typeof preflightPdfExport> => {
		const inputs = [
			exportDocument(),
			target(),
			preflightPreferences(),
			props.context.textService,
			props.context.textFontRevision,
		]
		if (
			pdfPreflight === undefined ||
			inputs.some((input, index) => input !== pdfPreflightInputs[index])
		) {
			pdfPreflight = preflightPdfExport(
				exportDocument(),
				target(),
				preflightPreferences(),
				props.context.textService,
			)
			pdfPreflightInputs = inputs
		}
		return pdfPreflight
	}
	const diagnosticGroups = () => {
		const groups = new Map<
			string,
			Readonly<{ label: string; diagnostics: ExportDiagnostic[] }>
		>()
		groups.set("document", { label: "Document", diagnostics: [] })
		for (const artboard of exportDocument().artboards)
			groups.set(artboard.id, {
				label: artboard.name,
				diagnostics: [],
			})
		for (const diagnostic of preflight().diagnostics) {
			const artboard = exportDocument().artboards.find(
				({ id }) => id === diagnostic.artboardId,
			)
			const key = artboard?.id ?? "document"
			const group = groups.get(key) ?? {
				label: artboard?.name ?? "Document",
				diagnostics: [],
			}
			group.diagnostics.push(diagnostic)
			groups.set(key, group)
		}
		return [...groups.entries()].filter(
			([, { diagnostics }]) => diagnostics.length > 0,
		)
	}
	const followDiagnostic = (diagnostic: ExportDiagnostic): void => {
		const context = props.context
		const action = diagnostic.action
		if (action?.kind === "select-entity" && action.entityKind === "object") {
			const object = context.document.objects.find(
				({ id }) => id === action.entityId,
			)
			if (object !== undefined) context.selectObject(object)
		}
		if (action?.kind === "activate-artboard") {
			const artboard = context.document.artboards.find(
				({ id }) => id === action.artboardId,
			)
			if (artboard !== undefined) context.activateArtboard(artboard, true)
		}
	}
	const canExport = (): boolean => preflight().decision === "ready"

	let lastSvgTarget: Readonly<{ artboardId: string }> | undefined
	const svgTarget = (): SvgExportTarget => {
		const artboardId = props.context.activeArtboard.id
		if (lastSvgTarget?.artboardId !== artboardId) lastSvgTarget = { artboardId }
		return lastSvgTarget
	}
	let svgPreflightDocument: DesignDocument | undefined
	let svgPreflightTarget: SvgExportTarget | undefined
	let lastSvgPreflight: ReturnType<typeof preflightSvgExport> | undefined
	const svgPreflight = (): ReturnType<typeof preflightSvgExport> => {
		const document = exportDocument()
		const request = svgTarget()
		if (
			lastSvgPreflight === undefined ||
			document !== svgPreflightDocument ||
			request !== svgPreflightTarget
		) {
			lastSvgPreflight = preflightSvgExport(document, request)
			svgPreflightDocument = document
			svgPreflightTarget = request
		}
		return lastSvgPreflight
	}

	let pngRequestScope: PdfExportRequest["scope"] | undefined
	let pngRequestScale: number | undefined
	let pngRequestBackground: string | undefined
	let lastPngRequest: PngExportRequest | undefined
	const pngRequest = (): PngExportRequest => {
		const scope = target().scope
		const scale = getPngScale()
		const background = getPngBackground()
		if (
			lastPngRequest === undefined ||
			scope !== pngRequestScope ||
			scale !== pngRequestScale ||
			background !== pngRequestBackground
		) {
			lastPngRequest = {
				scope,
				scale,
				...(background === "artboard"
					? {}
					: {
							background:
								background === "transparent"
									? ({ kind: "transparent" } as const)
									: {
											kind: "color",
											r: Number.parseInt(background.slice(1, 3), 16),
											g: Number.parseInt(background.slice(3, 5), 16),
											b: Number.parseInt(background.slice(5, 7), 16),
										},
						}),
			}
			pngRequestScope = scope
			pngRequestScale = scale
			pngRequestBackground = background
		}
		return lastPngRequest
	}
	let pngPreflightDocument: DesignDocument | undefined
	let pngPreflightRequest: PngExportRequest | undefined
	let lastPngPreflight: ReturnType<typeof preflightPngExport> | undefined
	const pngPreflight = (): ReturnType<typeof preflightPngExport> => {
		const document = exportDocument()
		const request = pngRequest()
		if (
			lastPngPreflight === undefined ||
			document !== pngPreflightDocument ||
			request !== pngPreflightRequest
		) {
			lastPngPreflight = preflightPngExport(document, request)
			pngPreflightDocument = document
			pngPreflightRequest = request
		}
		return lastPngPreflight
	}
	return (
		<design-export-tile>
			<export-heading>
				<strong>Export</strong>
				<span>Prepare, inspect, and save the current design.</span>
			</export-heading>
			<TileButtonGroup aria-label="Export format" compact>
				{(["pdf", "svg", "png"] as const).map((id) => (
					<TileButton
						key={id}
						compact
						aria-pressed={getFormat() === id}
						aria-controls={
							getFormat() === id ? `export-${id}-panel` : undefined
						}
						onClick={() => setFormat(id)}
					>
						{id.toUpperCase()}
					</TileButton>
				))}
			</TileButtonGroup>
			{getFormat() !== "pdf" ? null : (
				<export-format-panel
					id="export-pdf-panel"
					role="region"
					aria-label="PDF export options"
				>
					<export-format-heading>
						<strong>Portable Document Format</strong>
						<span>
							{pageCount()} page{pageCount() === 1 ? "" : "s"}
						</span>
					</export-format-heading>
					<p>
						RGB and CMYK vector fills and strokes are preserved through
						mondrian.pdf.
					</p>
					<TileSelect
						label="Pages"
						data-export-scope
						value={getScope()}
						onChange={(event) =>
							setScope(
								event.currentTarget.value as PdfExportRequest["scope"]["kind"],
							)
						}
					>
						<option value="active">Active artboard</option>
						<option value="all">All artboards</option>
						<option value="selected">Selected artboards</option>
						<option value="range">Artboard range</option>
					</TileSelect>
					{getScope() !== "selected" ? null : (
						<fieldset data-export-selection>
							<legend>Selected artboards</legend>
							{exportDocument().artboards.map((artboard) => (
								<label key={artboard.id}>
									<input
										type="checkbox"
										checked={selectedIds().includes(artboard.id)}
										onChange={(event) => {
											const checked = event.currentTarget.checked
											setSelectedArtboardIds((current) => {
												const chosen = current ?? [initialArtboardId]
												return checked
													? [...new Set([...chosen, artboard.id])]
													: chosen.filter((id) => id !== artboard.id)
											})
										}}
									/>
									<span>{artboard.name}</span>
								</label>
							))}
						</fieldset>
					)}
					{getScope() !== "range" ? null : (
						<export-range>
							<label data-field>
								<span>From</span>
								<select
									value={startId()}
									onChange={(event) =>
										setRangeStartId(event.currentTarget.value)
									}
								>
									{exportDocument().artboards.map((artboard) => (
										<option
											key={artboard.id}
											value={artboard.id}
											selected={artboard.id === startId()}
										>
											{artboard.name}
										</option>
									))}
								</select>
							</label>
							<label data-field>
								<span>To</span>
								<select
									value={endId()}
									onChange={(event) => setRangeEndId(event.currentTarget.value)}
								>
									{exportDocument().artboards.map((artboard) => (
										<option
											key={artboard.id}
											value={artboard.id}
											selected={artboard.id === endId()}
										>
											{artboard.name}
										</option>
									))}
								</select>
							</label>
						</export-range>
					)}
					<label data-include-bleed>
						<input
							type="checkbox"
							checked={getIncludeBleed()}
							onChange={(event) => setIncludeBleed(event.currentTarget.checked)}
						/>
						<span>Include authored bleed</span>
					</label>
					<label data-outside-artwork-lint>
						<input
							type="checkbox"
							checked={getCheckOutsideArtwork()}
							onChange={(event) =>
								setCheckOutsideArtwork(event.currentTarget.checked)
							}
						/>
						<span>Check artwork outside exported artboards</span>
					</label>
					{preflight().diagnostics.length === 0 ? null : (
						<details
							aria-live="polite"
							data-export-preflight
							data-decision={preflight().decision}
							open={preflight().decision === "blocked"}
						>
							<summary>
								<strong>Preflight</strong>
								<span>
									{preflight().summary.errors} errors ·{" "}
									{preflight().summary.warnings} warnings ·{" "}
									{preflight().summary.infos} notices
								</span>
							</summary>
							{diagnosticGroups().map(([key, group]) => (
								<section key={key} aria-label={`${group.label} diagnostics`}>
									<strong>{group.label}</strong>
									<ul>
										{group.diagnostics.map((diagnostic, index) => (
											<li
												key={`${diagnostic.code}:${diagnostic.entityId ?? diagnostic.artboardId ?? index}`}
												data-severity={diagnostic.severity}
											>
												<span>
													<strong>{diagnostic.severity}</strong>{" "}
													{diagnostic.message}
												</span>
												{diagnostic.action?.kind === "select-entity" &&
												diagnostic.action.entityKind === "object" ? (
													<TileButton
														compact
														type="button"
														onClick={() => followDiagnostic(diagnostic)}
													>
														Select object
													</TileButton>
												) : diagnostic.action?.kind === "activate-artboard" &&
												  exportDocument().artboards.some(
														({ id }) => id === diagnostic.artboardId,
												  ) ? (
													<TileButton
														compact
														type="button"
														onClick={() => followDiagnostic(diagnostic)}
													>
														Show artboard
													</TileButton>
												) : null}
											</li>
										))}
									</ul>
								</section>
							))}
						</details>
					)}
					<TileButton
						type="button"
						tone="primary"
						style="width:100%"
						disabled={!canExport()}
						onClick={() =>
							props.context.exportDocument(target(), preflightPreferences())
						}
					>
						Export {pageCount()} page{pageCount() === 1 ? "" : "s"} as PDF
					</TileButton>
					<label data-live-preview>
						<input
							type="checkbox"
							checked={getPreviewEnabled()}
							onChange={(event) =>
								setPreviewEnabled(event.currentTarget.checked)
							}
						/>
						<span>Live PDF proof</span>
					</label>
					{getPreviewEnabled() ? (
						<PdfPreview
							document={exportDocument()}
							target={target()}
							preflightPreferences={preflightPreferences()}
							{...(props.context.textService === undefined
								? {}
								: { textService: props.context.textService })}
						/>
					) : null}
				</export-format-panel>
			)}
			{getFormat() !== "svg" ? null : (
				<export-format-panel
					id="export-svg-panel"
					role="region"
					aria-label="SVG export options"
				>
					<export-format-heading>
						<strong>Scalable Vector Graphics</strong>
						<span>Active artboard</span>
					</export-format-heading>
					<p>
						Export or import the supported vector subset through the same
						headless SVG pipeline used by preview and the CLI.
					</p>
					{svgPreflight().diagnostics.length === 0 ? null : (
						<CompactExportDiagnostics
							diagnostics={svgPreflight().diagnostics}
							label="SVG preflight"
						/>
					)}
					<TileButton
						type="button"
						tone="primary"
						style="width:100%"
						disabled={svgPreflight().decision === "blocked"}
						onClick={() => props.context.exportSvgDocument(svgTarget())}
					>
						Export active artboard as SVG
					</TileButton>
					<label data-field>
						<span>Import SVG into active artboard</span>
						<input
							type="file"
							accept="image/svg+xml,.svg"
							onChange={(event) => {
								const file = event.currentTarget.files?.[0]
								if (file === undefined) return
								void file.text().then((source) => {
									const result = props.context.importSvgDocument(source)
									if (!disposed) setSvgImportDiagnostics(result.diagnostics)
								})
								event.currentTarget.value = ""
							}}
						/>
					</label>
					{getSvgImportDiagnostics().length === 0 ? null : (
						<CompactExportDiagnostics
							diagnostics={getSvgImportDiagnostics()}
							label="Import feedback"
							live
						/>
					)}
					<label data-live-preview>
						<input
							type="checkbox"
							checked={getSvgPreviewEnabled()}
							onChange={(event) =>
								setSvgPreviewEnabled(event.currentTarget.checked)
							}
						/>
						<span>Live SVG proof</span>
					</label>
					{getSvgPreviewEnabled() ? (
						<SvgPreview document={exportDocument()} target={svgTarget()} />
					) : null}
				</export-format-panel>
			)}
			{getFormat() !== "png" ? null : (
				<export-format-panel
					id="export-png-panel"
					role="region"
					aria-label="PNG export options"
				>
					<export-format-heading>
						<strong>Portable Network Graphics</strong>
						<span>
							{pngPreflight().artboards.length} artboard
							{pngPreflight().artboards.length === 1 ? "" : "s"}
						</span>
					</export-format-heading>
					<p>
						Rasterize the chosen artboard scope through the same deterministic,
						headless pipeline used by the CLI and live proof.
					</p>
					<export-field-row>
						<TileSelect
							label="Scale"
							value={getPngScale()}
							onChange={(event) =>
								setPngScale(Number(event.currentTarget.value))
							}
						>
							<option value={1}>1×</option>
							<option value={2}>2×</option>
							<option value={4}>4×</option>
						</TileSelect>
						<TileSelect
							label="Background"
							value={getPngBackground()}
							onChange={(event) => setPngBackground(event.currentTarget.value)}
						>
							<option value="artboard">Artboard setting</option>
							<option value="transparent">Transparent</option>
							<option value="#ffffff">White</option>
							<option value="#000000">Black</option>
						</TileSelect>
					</export-field-row>
					{pngPreflight().diagnostics.length === 0 ? null : (
						<CompactExportDiagnostics
							diagnostics={pngPreflight().diagnostics}
							label="PNG preflight"
						/>
					)}
					<TileButton
						type="button"
						tone="primary"
						style="width:100%"
						disabled={pngPreflight().decision === "blocked"}
						onClick={() => props.context.exportPngDocument(pngRequest())}
					>
						Export {pngPreflight().artboards.length} artboard
						{pngPreflight().artboards.length === 1 ? "" : "s"} as PNG
					</TileButton>
					<label data-live-preview>
						<input
							type="checkbox"
							checked={getPngPreviewEnabled()}
							onChange={(event) =>
								setPngPreviewEnabled(event.currentTarget.checked)
							}
						/>
						<span>Live PNG proof (opt in)</span>
					</label>
					{getPngPreviewEnabled() ? (
						<PngPreview document={exportDocument()} request={pngRequest()} />
					) : null}
				</export-format-panel>
			)}
		</design-export-tile>
	)
}

const TRANSFORM_ORIGINS = [
	{ id: "top-left", label: "Top left" },
	{ id: "top", label: "Top center" },
	{ id: "top-right", label: "Top right" },
	{ id: "left", label: "Center left" },
	{ id: "center", label: "Center" },
	{ id: "right", label: "Center right" },
	{ id: "bottom-left", label: "Bottom left" },
	{ id: "bottom", label: "Bottom center" },
	{ id: "bottom-right", label: "Bottom right" },
] as const satisfies readonly Readonly<{
	id: DesignTransformOrigin
	label: string
}>[]

function inspectorNumber(value: number): number {
	const rounded = Math.round(value * 1_000) / 1_000
	return Object.is(rounded, -0) ? 0 : rounded
}

function TransformOriginPicker(
	props: Readonly<{
		disabled?: boolean
		onChange: (origin: DesignTransformOrigin) => void
		value: DesignTransformOrigin
	}>,
): SpaElement {
	const disabled = (): boolean => props.disabled ?? false
	const selectIndex = (index: number, grid?: HTMLElement | null): void => {
		const origin = TRANSFORM_ORIGINS[index]
		if (origin === undefined) return
		props.onChange(origin.id)
		grid?.querySelectorAll<HTMLButtonElement>("button")[index]?.focus()
	}
	const navigate = (
		event: TargetedEvent<HTMLButtonElement, KeyboardEvent>,
		index: number,
	): void => {
		const row = Math.floor(index / 3)
		const column = index % 3
		const next =
			event.key === "Home"
				? 0
				: event.key === "End"
					? TRANSFORM_ORIGINS.length - 1
					: event.key === "ArrowLeft"
						? row * 3 + Math.max(0, column - 1)
						: event.key === "ArrowRight"
							? row * 3 + Math.min(2, column + 1)
							: event.key === "ArrowUp"
								? Math.max(0, row - 1) * 3 + column
								: event.key === "ArrowDown"
									? Math.min(2, row + 1) * 3 + column
									: null
		if (next === null) return
		event.preventDefault()
		selectIndex(next, event.currentTarget.closest("transform-origin-grid"))
	}
	return (
		<transform-origin-picker>
			<span>Origin</span>
			<transform-origin-grid
				role="radiogroup"
				aria-label="Transform origin"
				aria-disabled={disabled() || undefined}
			>
				{TRANSFORM_ORIGINS.map((origin, index) => (
					<button
						key={origin.id}
						type="button"
						disabled={disabled()}
						role="radio"
						aria-label={origin.label}
						aria-checked={origin.id === props.value}
						title={origin.label}
						tabIndex={!disabled() && origin.id === props.value ? 0 : -1}
						onClick={() => selectIndex(index)}
						onKeyDown={(event) => navigate(event, index)}
					>
						<span aria-hidden="true" />
					</button>
				))}
			</transform-origin-grid>
			<small aria-live="polite">
				{TRANSFORM_ORIGINS.find(({ id }) => id === props.value)?.label}
			</small>
		</transform-origin-picker>
	)
}

function selectionCountLabel(context: DesignTileContext): string {
	return context.selectedObjectCount === 0
		? "No selection"
		: context.selectedObjectCount === 1
			? "1 selected"
			: `${context.selectedObjectCount} selected`
}

function DesignTransformTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const id = useId()
	const getOrigin = useGetter(transformTileOriginAtoms, id)
	const setOrigin = useSetter(transformTileOriginAtoms, id)
	const getConstrainProportions = useGetter(
		transformTileConstrainProportionsAtoms,
		id,
	)
	const setConstrainProportions = useSetter(
		transformTileConstrainProportionsAtoms,
		id,
	)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(transformTileOriginAtoms, id)
		dispose(transformTileConstrainProportionsAtoms, id)
	})
	const transformDisabledReason = (): string | null =>
		props.context.selectionBounds === null
			? "Select one or more objects to transform."
			: (props.context.selectionTransformDisabledReason ?? null)
	const originX = (): number => {
		const bounds = props.context.selectionBounds
		const origin = getOrigin()
		return bounds === null
			? 0
			: origin.endsWith("left") || origin === "left"
				? bounds.minX
				: origin.endsWith("right") || origin === "right"
					? bounds.maxX
					: (bounds.minX + bounds.maxX) / 2
	}
	const originY = (): number => {
		const bounds = props.context.selectionBounds
		const origin = getOrigin()
		return bounds === null
			? 0
			: origin.startsWith("top") || origin === "top"
				? bounds.minY
				: origin.startsWith("bottom") || origin === "bottom"
					? bounds.maxY
					: (bounds.minY + bounds.maxY) / 2
	}
	const width = (): number => {
		const bounds = props.context.selectionBounds
		return bounds === null ? 0 : bounds.maxX - bounds.minX
	}
	const height = (): number => {
		const bounds = props.context.selectionBounds
		return bounds === null ? 0 : bounds.maxY - bounds.minY
	}
	const displayedOriginX = (): number => inspectorNumber(originX())
	const displayedOriginY = (): number => inspectorNumber(originY())
	const displayedWidth = (): number => inspectorNumber(width())
	const displayedHeight = (): number => inspectorNumber(height())
	const constrainDisabledReason = (): string | null =>
		transformDisabledReason() ??
		(width() === 0 || height() === 0
			? "A zero-width or zero-height selection has no proportion to preserve."
			: null)
	return (
		<design-transform-tile>
			<selection-transform-editor aria-label="Selection transform">
				<transform-editor-heading>
					<strong>Selection</strong>
					<span>{selectionCountLabel(props.context)}</span>
				</transform-editor-heading>
				<transform-disabled-reason
					role="note"
					data-active={transformDisabledReason() !== null || undefined}
				>
					{transformDisabledReason() ??
						"Position, size, and rotation apply to the complete selection."}
				</transform-disabled-reason>
				<TransformOriginPicker
					value={getOrigin()}
					disabled={transformDisabledReason() !== null}
					onChange={setOrigin}
				/>
				<transform-number-grid>
					<TileNumericField
						label="Selection X"
						value={displayedOriginX()}
						step="any"
						arrowStep={1}
						disabled={transformDisabledReason() !== null}
						onCommit={(x) =>
							props.context.transformSelection({ origin: getOrigin(), x })
						}
					/>
					<TileNumericField
						label="Selection Y"
						value={displayedOriginY()}
						step="any"
						arrowStep={1}
						disabled={transformDisabledReason() !== null}
						onCommit={(y) =>
							props.context.transformSelection({ origin: getOrigin(), y })
						}
					/>
					<TileNumericField
						label="Selection width"
						min={0}
						value={displayedWidth()}
						step="any"
						arrowStep={1}
						disabled={transformDisabledReason() !== null}
						onCommit={(nextWidth) =>
							props.context.transformSelection({
								origin: getOrigin(),
								width: nextWidth,
								constrainProportions: getConstrainProportions(),
							})
						}
					/>
					<TileNumericField
						label="Selection height"
						min={0}
						value={displayedHeight()}
						step="any"
						arrowStep={1}
						disabled={transformDisabledReason() !== null}
						onCommit={(nextHeight) =>
							props.context.transformSelection({
								origin: getOrigin(),
								height: nextHeight,
								constrainProportions: getConstrainProportions(),
							})
						}
					/>
					<transform-rotation-field>
						<TileNumericField
							label="Rotate by degrees"
							value={0}
							step="any"
							arrowStep={1}
							resetAfterCommit
							disabled={transformDisabledReason() !== null}
							onCommit={(rotation) =>
								props.context.transformSelection({
									origin: getOrigin(),
									rotation,
								})
							}
						/>
					</transform-rotation-field>
				</transform-number-grid>
				<TileButton
					aria-label="Constrain proportions"
					aria-pressed={getConstrainProportions()}
					disabled={constrainDisabledReason() !== null}
					style="justify-content:flex-start;width:100%"
					title={constrainDisabledReason() ?? "Preserve width-to-height ratio"}
					onClick={() => setConstrainProportions((current) => !current)}
				>
					{getConstrainProportions() ? <svg.Link /> : <svg.LinkBreak />}
					Constrain proportions
				</TileButton>
			</selection-transform-editor>
		</design-transform-tile>
	)
}

function DesignArrangeTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const keyObject = (): DesignObject | null =>
		props.context.keyObjectId === null
			? null
			: (props.context.document.objects.find(
					({ id }) => id === props.context.keyObjectId,
				) ?? null)
	const transformDisabledReason = (): string | null =>
		props.context.selectionBounds === null
			? "Select one or more objects to arrange."
			: (props.context.selectionTransformDisabledReason ?? null)
	const arrangementUnitCount = (): number =>
		props.context.selectionArrangementUnitCount ??
		props.context.selectedObjectCount
	const alignmentDisabledReason = (): string | null =>
		transformDisabledReason() ??
		(props.context.alignmentTarget === "artboard"
			? null
			: arrangementUnitCount() < 2
				? `Select at least two objects to align to the ${props.context.alignmentTarget === "key-object" ? "key object" : "selection"}.`
				: null)
	const distributionDisabledReason = (): string | null =>
		transformDisabledReason() ??
		(arrangementUnitCount() < 3
			? "Select at least three objects to distribute them."
			: null)
	return (
		<design-arrange-tile>
			<selection-arrangement-controls aria-label="Selection arrangement">
				<arrangement-heading>
					<strong>Selection</strong>
					<span aria-live="polite">
						{keyObject() === null
							? selectionCountLabel(props.context)
							: `Key: ${keyObject()?.name}`}
					</span>
				</arrangement-heading>
				<TileSelect
					label="Align to"
					value={props.context.alignmentTarget}
					disabled={transformDisabledReason() !== null}
					onChange={(event) =>
						props.context.setAlignmentTarget(
							event.currentTarget.value as DesignAlignmentTarget,
						)
					}
				>
					<option value="selection">Selection</option>
					<option value="key-object" disabled={keyObject() === null}>
						{keyObject() === null
							? "Key object (none)"
							: `Key object: ${keyObject()?.name}`}
					</option>
					<option value="artboard">Active artboard</option>
				</TileSelect>
				<TileButtonGroup aria-label="Align selection" compact>
					{(
						[
							["left", svg.AlignLeft],
							["center", svg.AlignCenterHorizontally],
							["right", svg.AlignRight],
							["top", svg.AlignTop],
							["middle", svg.AlignCenterVertically],
							["bottom", svg.AlignBottom],
						] as const
					).map(([alignment, Icon]) => (
						<TileButton
							key={alignment}
							compact
							iconOnly
							aria-label={`Align ${alignment}`}
							title={alignmentDisabledReason() ?? `Align ${alignment}`}
							disabled={alignmentDisabledReason() !== null}
							onClick={() =>
								props.context.alignSelection(
									alignment,
									props.context.alignmentTarget,
									props.context.keyObjectId ?? undefined,
								)
							}
						>
							<Icon />
						</TileButton>
					))}
				</TileButtonGroup>
				<TileButtonGroup aria-label="Distribute selection" compact>
					<TileButton
						compact
						aria-label="Distribute horizontally"
						title={distributionDisabledReason() ?? "Distribute horizontally"}
						disabled={distributionDisabledReason() !== null}
						onClick={() => props.context.distributeSelection("x")}
					>
						<svg.SpaceBetweenHorizontally /> Horizontal
					</TileButton>
					<TileButton
						compact
						aria-label="Distribute vertically"
						title={distributionDisabledReason() ?? "Distribute vertically"}
						disabled={distributionDisabledReason() !== null}
						onClick={() => props.context.distributeSelection("y")}
					>
						<svg.SpaceBetweenVertically /> Vertical
					</TileButton>
				</TileButtonGroup>
				<arrangement-help data-kind="alignment">
					{alignmentDisabledReason() ??
						"Choose an edge or center to align the selection."}
				</arrangement-help>
				<arrangement-help data-kind="distribution">
					{distributionDisabledReason() ??
						"Distribute three or more objects with equal spacing."}
				</arrangement-help>
			</selection-arrangement-controls>
		</design-arrange-tile>
	)
}

type ObjectGeometryField = Readonly<{
	disabled: boolean
	label: string
	onChange?: (value: number) => void
	value: number
}>

function objectGeometryFields(
	context: DesignTileContext,
	object: DesignObject | null,
): readonly ObjectGeometryField[] {
	if (object?.geometry.kind === "rectangle") {
		const geometry = object.geometry
		return [
			{
				disabled: false,
				label: "Local X",
				value: geometry.x,
				onChange: (x) => context.setObjectGeometry(object, { ...geometry, x }),
			},
			{
				disabled: false,
				label: "Local Y",
				value: geometry.y,
				onChange: (y) => context.setObjectGeometry(object, { ...geometry, y }),
			},
			{
				disabled: false,
				label: "Width",
				value: geometry.width,
				onChange: (width) =>
					context.setObjectGeometry(object, { ...geometry, width }),
			},
			{
				disabled: false,
				label: "Height",
				value: geometry.height,
				onChange: (height) =>
					context.setObjectGeometry(object, { ...geometry, height }),
			},
		]
	}
	if (object?.geometry.kind === "ellipse") {
		const geometry = object.geometry
		return [
			{
				disabled: false,
				label: "Center X",
				value: geometry.centerX,
				onChange: (centerX) =>
					context.setObjectGeometry(object, { ...geometry, centerX }),
			},
			{
				disabled: false,
				label: "Center Y",
				value: geometry.centerY,
				onChange: (centerY) =>
					context.setObjectGeometry(object, { ...geometry, centerY }),
			},
			{
				disabled: false,
				label: "Radius X",
				value: geometry.radiusX,
				onChange: (radiusX) =>
					context.setObjectGeometry(object, { ...geometry, radiusX }),
			},
			{
				disabled: false,
				label: "Radius Y",
				value: geometry.radiusY,
				onChange: (radiusY) =>
					context.setObjectGeometry(object, { ...geometry, radiusY }),
			},
		]
	}
	if (object?.geometry.kind === "artboard-link") {
		return [
			{
				disabled: true,
				label: "Local X",
				value: 0,
			},
			{
				disabled: true,
				label: "Local Y",
				value: 0,
			},
			{
				disabled: true,
				label: "Width",
				value: object.geometry.width,
			},
			{
				disabled: true,
				label: "Height",
				value: object.geometry.height,
			},
		]
	}
	return ["Local X", "Local Y", "Width", "Height"].map((label) => ({
		disabled: true,
		label,
		value: 0,
	}))
}

function objectSelectionSummary(
	context: DesignTileContext,
	object: DesignObject | null,
): string {
	if (context.tool === "direct" && context.selectedObjectCount > 0)
		return `Direct selection: ${context.directSelectionSummary}`
	if (context.selectedObjectCount > 1)
		return `${context.selectedObjectCount} objects selected. Select one object to edit its properties.`
	if (object === null) return "Select one object to inspect its properties."
	return `${object.name} is selected.`
}

function DesignObjectTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const object = (): DesignObject | null => props.context.selectedObject
	const interactionBounds = () => props.context.selectedObjectBounds ?? null
	const bounds = () => {
		const selected = object()
		const interaction = interactionBounds()
		return selected?.geometry.kind === "text" && interaction !== null
			? {
					x: interaction.minX,
					y: interaction.minY,
					width: interaction.maxX - interaction.minX,
					height: interaction.maxY - interaction.minY,
				}
			: selected === null
				? null
				: exactObjectBounds(selected)
	}
	const visibleBounds = () => {
		const selected = object()
		return selected?.geometry.kind === "text"
			? interactionBounds()
			: selected === null
				? null
				: visibleObjectBounds(selected)
	}
	const visibleWidth = (): number => {
		const visible = visibleBounds()
		return visible === null ? 0 : visible.maxX - visible.minX
	}
	const visibleHeight = (): number => {
		const visible = visibleBounds()
		return visible === null ? 0 : visible.maxY - visible.minY
	}
	const geometryLabel = (): string => {
		const kind = object()?.geometry.kind
		return kind === "rectangle"
			? "Live rectangle"
			: kind === "ellipse"
				? "Live ellipse"
				: kind === "path"
					? "Path geometry"
					: kind === "artboard-link"
						? "Linked artboard"
						: "Object geometry"
	}
	const linkedGeometry = () => {
		const geometry = object()?.geometry
		return geometry?.kind === "artboard-link" ? geometry : null
	}
	const linkedSourceArtboard = (): DesignArtboard | undefined => {
		const geometry = linkedGeometry()
		return geometry === null
			? undefined
			: props.context.linkedArtboardResources
					?.find(({ projectId }) => projectId === geometry.projectId)
					?.document.artboards.find(({ id }) => id === geometry.artboardId)
	}
	const cornerProfileFieldset = (): Children => {
		const cornerControls = props.context.cornerProfileControls ?? null
		if (cornerControls === null) return null
		return (
			<fieldset
				aria-label={`Corner profile controls for ${cornerControls.count} selected corner${cornerControls.count === 1 ? "" : "s"}`}
				data-corner-profile-controls
			>
				<legend>Corner profiles</legend>
				<small>
					Editing {cornerControls.count} hard corner
					{cornerControls.count === 1 ? "" : "s"}
				</small>
				<label>
					Profile
					<select
						aria-label="Corner profile"
						value={cornerControls.profile}
						onChange={(event) => {
							const profile = event.currentTarget.value as
								| "sharp"
								| "circular"
								| "squircle"
							props.context.setCornerProfiles(
								profile,
								cornerControls.amount > 0 ? cornerControls.amount : 12,
							)
						}}
					>
						<option value="sharp">Sharp / right angle</option>
						<option value="circular">Circular</option>
						<option value="squircle">Squircle</option>
					</select>
				</label>
				<label>
					Amount
					<input
						type="number"
						aria-label="Corner amount in document geometry units"
						min={0}
						step={1}
						value={cornerControls.amount}
						disabled={cornerControls.profile === "sharp"}
						{...(cornerControls.amountWarning === null
							? {}
							: {
									"aria-describedby": "corner-amount-clamp-warning",
									"data-corner-amount-clamped": true,
								})}
						onInput={(event) =>
							props.context.setCornerProfiles(
								cornerControls.profile,
								event.currentTarget.valueAsNumber,
							)
						}
					/>
				</label>
				{cornerControls.amountWarning === null ? null : (
					<small
						id="corner-amount-clamp-warning"
						role="status"
						data-corner-amount-warning
					>
						{cornerControls.amountWarning}
					</small>
				)}
			</fieldset>
		)
	}
	return (
		<design-object-tile>
			<object-selection-summary role="status">
				{objectSelectionSummary(props.context, object())}
			</object-selection-summary>
			{linkedGeometry() === null ? null : (
				<object-live-link
					data-source-available={
						linkedSourceArtboard() === undefined ? "false" : "true"
					}
				>
					<object-live-link-heading>
						<span>
							<svg.Link aria-hidden="true" />
							<strong>Live linked artboard</strong>
						</span>
						<small>
							{linkedSourceArtboard() === undefined
								? "Source unavailable"
								: "Live"}
						</small>
					</object-live-link-heading>
					<dl>
						<object-live-link-source>
							<dt>Design</dt>
							<dd>{linkedGeometry()?.projectId}</dd>
						</object-live-link-source>
						<object-live-link-source>
							<dt>Artboard</dt>
							<dd>
								{linkedSourceArtboard()?.name ?? linkedGeometry()?.artboardId}
							</dd>
						</object-live-link-source>
					</dl>
					<p>
						Updates with its source and transforms or snaps as one group-like
						object.
					</p>
				</object-live-link>
			)}
			<TileTextField
				label="Name"
				value={object()?.name ?? ""}
				placeholder="No single object selected"
				disabled={object() === null}
				onInput={(event) => {
					const object = props.context.selectedObject
					if (object !== null)
						props.context.setObjectProperty(object, {
							name: event.currentTarget.value,
						})
				}}
			/>
			<object-geometry-editor>
				<strong>{geometryLabel()}</strong>
				<shape-number-grid>
					{objectGeometryFields(props.context, object()).map((field) => (
						<ShapeNumberInput
							key={field.label}
							label={field.label}
							value={field.value}
							disabled={field.disabled}
							{...(field.label === "Width" ||
							field.label === "Height" ||
							field.label.startsWith("Radius")
								? { min: 0 }
								: {})}
							{...(field.onChange === undefined
								? {}
								: { onChange: field.onChange })}
						/>
					))}
				</shape-number-grid>
				<object-geometry-help>
					{object()?.geometry.kind === "path"
						? "Edit path coordinates with Direct Selection."
						: object()?.geometry.kind === "artboard-link"
							? `Portable live reference to ${linkedGeometry()?.projectId}/${linkedGeometry()?.artboardId}; transform it as one object.`
							: object() === null
								? "Select one object to edit exact geometry."
								: "Live geometry remains editable until expanded."}
				</object-geometry-help>
				<strong>
					{object()?.geometry.kind === "text"
						? "Text interaction bounds"
						: "Geometric document bounds"}
				</strong>
				<shape-number-grid>
					<ShapeNumberInput
						disabled={bounds() === null}
						label="Bounds X"
						value={bounds()?.x ?? 0}
					/>
					<ShapeNumberInput
						disabled={bounds() === null}
						label="Bounds Y"
						value={bounds()?.y ?? 0}
					/>
					<ShapeNumberInput
						disabled={bounds() === null}
						label="Bounds width"
						value={bounds()?.width ?? 0}
					/>
					<ShapeNumberInput
						disabled={bounds() === null}
						label="Bounds height"
						value={bounds()?.height ?? 0}
					/>
				</shape-number-grid>
				<strong>Visible document bounds</strong>
				<shape-number-grid>
					<ShapeNumberInput
						disabled={visibleBounds() === null}
						label="Visible X"
						value={visibleBounds()?.minX ?? 0}
					/>
					<ShapeNumberInput
						disabled={visibleBounds() === null}
						label="Visible Y"
						value={visibleBounds()?.minY ?? 0}
					/>
					<ShapeNumberInput
						disabled={visibleBounds() === null}
						label="Visible width"
						value={visibleWidth()}
					/>
					<ShapeNumberInput
						disabled={visibleBounds() === null}
						label="Visible height"
						value={visibleHeight()}
					/>
				</shape-number-grid>
			</object-geometry-editor>
			{cornerProfileFieldset()}
			<button
				type="button"
				data-expand-shape
				disabled={props.context.expansionDisabledReason !== null}
				aria-describedby="expand-shape-eligibility"
				onClick={props.context.expandSelection}
			>
				Expand Shape
			</button>
			<p id="expand-shape-eligibility">
				{props.context.expansionDisabledReason ??
					"Converts live shape parameters or corner profiles to ordinary editable cubic path geometry."}
			</p>
			<button
				type="button"
				data-expand-stroke
				disabled={props.context.strokeExpansionDisabledReason !== null}
				aria-describedby="expand-stroke-eligibility"
				onClick={props.context.expandStrokeSelection}
			>
				Expand Stroke
			</button>
			<p id="expand-stroke-eligibility">
				{props.context.strokeExpansionDisabledReason ??
					"Converts the visible stroke to ordinary editable filled contours."}
			</p>
			<design-object-actions>
				<TileButton
					aria-pressed={object()?.hidden ?? false}
					disabled={object() === null}
					onClick={() => {
						const object = props.context.selectedObject
						if (object !== null)
							props.context.setObjectProperty(object, {
								hidden: !object.hidden,
							})
					}}
				>
					{object()?.hidden ? <svg.EyeClosed /> : <svg.EyeOpen />}
					{object()?.hidden ? "Hidden" : "Visible"}
				</TileButton>
				<TileButton
					aria-pressed={object()?.locked ?? false}
					disabled={object() === null}
					onClick={() => {
						const object = props.context.selectedObject
						if (object !== null)
							props.context.setObjectProperty(object, {
								locked: !object.locked,
							})
					}}
				>
					{object()?.locked ? <svg.LockClosed /> : null}
					{object()?.locked ? "Locked" : "Unlocked"}
				</TileButton>
			</design-object-actions>
			<TileButton
				tone="danger"
				disabled={props.context.selectedObjectCount === 0}
				onClick={props.context.deleteSelection}
			>
				<svg.Trash /> Delete selection
			</TileButton>
		</design-object-tile>
	)
}

function BlendNameInput(
	props: Readonly<{ blend: DesignBlend; context: DesignTileContext }>,
): SpaElement {
	const id = useId()
	const getDraft = useGetter(blendNameDraftAtoms, id)
	const setDraft = useSetter(blendNameDraftAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(blendNameDraftAtoms, id)
	})
	const name = (): string => getDraft() ?? props.blend.name
	const commit = (): void => {
		const trimmed = name().trim()
		if (trimmed.length === 0) setDraft(null)
		else if (trimmed !== props.blend.name)
			props.context.setBlendProperty(props.blend, { name: trimmed })
	}
	return (
		<blend-name-input>
			<label data-field>
				<span>Blend name</span>
				<input
					aria-label="Blend name"
					value={name()}
					onInput={(event) => setDraft(event.currentTarget.value)}
					onBlur={commit}
					onKeyDown={(event) => {
						if (event.key !== "Enter") return
						commit()
						event.currentTarget.blur()
					}}
				/>
			</label>
		</blend-name-input>
	)
}

function BlendEditor(
	props: Readonly<{ blend: DesignBlend; context: DesignTileContext }>,
): SpaElement {
	const resolution = () =>
		resolveDesignBlend(props.context.document, props.blend)
	const endpoint = (kind: "start" | "end"): DesignObject | undefined =>
		props.context.document.objects.find(
			({ id }) =>
				id ===
				(kind === "start"
					? props.blend.startObjectId
					: props.blend.endObjectId),
		)
	return (
		<blend-editor>
			<BlendNameInput
				key={`${props.blend.id}:${props.blend.name}`}
				blend={props.blend}
				context={props.context}
			/>
			<TileNumericField
				label="Specified steps"
				value={props.blend.steps}
				min={1}
				max={10_000}
				step={1}
				arrowStep={1}
				onCommit={(steps) =>
					props.context.setBlendProperty(props.blend, { steps })
				}
			/>
			<small>
				{props.blend.steps} intermediate path
				{props.blend.steps === 1 ? "" : "s"}; endpoints are retained.
			</small>
			{(["start", "end"] as const).map((kind) => {
				const object = endpoint(kind)
				const editable = object?.geometry.kind === "path" && !object.locked
				return (
					<blend-endpoint key={kind} data-endpoint={kind}>
						<strong>
							{kind === "start" ? "Start" : "End"}: {object?.name ?? "Missing"}
						</strong>
						<button
							type="button"
							disabled={!editable}
							title={
								editable
									? `Reverse ${kind} endpoint direction`
									: "Direction editing requires an unlocked ordinary path endpoint."
							}
							onClick={() => props.context.reverseBlendEndpoint(kind)}
						>
							Reverse {kind} direction
						</button>
						{object?.geometry.kind !== "path"
							? null
							: object.geometry.contours.map((contour, contourIndex) => (
									<label key={contour.id} data-field>
										<span>Contour {contourIndex + 1} first point</span>
										<select
											aria-label={`${kind === "start" ? "Start" : "End"} contour ${contourIndex + 1} first point`}
											disabled={!editable || !contour.closed}
											value={contour.points[0]?.id ?? ""}
											onChange={(event) =>
												props.context.setBlendFirstPoint(
													kind,
													contour.id,
													event.currentTarget.value,
												)
											}
										>
											{contour.points.map((point, pointIndex) => (
												<option
													key={point.id}
													value={point.id}
													selected={pointIndex === 0}
												>
													Point {pointIndex + 1}
												</option>
											))}
										</select>
									</label>
								))}
					</blend-endpoint>
				)
			})}
			{props.context.blendDiagnosticMessages.length === 0 ? (
				<p role="status">Blend is ready and previews live.</p>
			) : (
				<ul aria-label="Blend diagnostics" aria-live="polite">
					{props.context.blendDiagnosticMessages.map((message) => (
						<li key={message}>{message}</li>
					))}
				</ul>
			)}
			<button
				type="button"
				data-expand-blend
				disabled={resolution().status !== "ready" || props.blend.locked}
				aria-describedby="expand-blend-policy"
				onClick={props.context.expandBlend}
			>
				Expand Blend
			</button>
			<p id="expand-blend-policy">
				Retains both endpoint objects and replaces the live blend with selected,
				ordinary editable intermediate paths in the same stacking position.
			</p>
		</blend-editor>
	)
}

function DesignBlendTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	// The editor is given the blend it was shown for, never a missing one.
	const blendEditor = (): Children => {
		const blend = props.context.selectedBlend
		return blend === null ? (
			<p>Select a live blend on the canvas or in Layers to edit it.</p>
		) : (
			<BlendEditor blend={blend} context={props.context} />
		)
	}
	return (
		<design-blend-tile aria-label="Live blend editor">
			<strong>Live contour blend</strong>
			<button
				type="button"
				aria-describedby="make-blend-eligibility"
				disabled={props.context.blendCreationDisabledReason !== null}
				onClick={props.context.makeBlend}
			>
				Make Blend
			</button>
			<p id="make-blend-eligibility">
				{props.context.blendCreationDisabledReason ??
					"Create a live blend from the two selected objects; endpoints remain ordinary objects."}
			</p>
			{blendEditor()}
		</design-blend-tile>
	)
}

function DesignCurvatureCombTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	return (
		<design-curvature-comb-tile>
			<CurvatureCombControls
				enabled={props.context.curvatureCombEnabled}
				disabledReason={props.context.curvatureCombDisabledReason}
				size={props.context.curvatureCombSize}
				intensity={props.context.curvatureCombIntensity}
				side={props.context.curvatureCombSide}
				onEnabledChange={(enabled) =>
					props.context.setCurvatureCombEnabled(enabled)
				}
				onSizeChange={(size) => props.context.setCurvatureCombSize(size)}
				onIntensityChange={(intensity) =>
					props.context.setCurvatureCombIntensity(intensity)
				}
				onSideChange={(side) => props.context.setCurvatureCombSide(side)}
			/>
		</design-curvature-comb-tile>
	)
}

function ShapeNumberInput(props: {
	readonly disabled?: boolean
	readonly label: string
	readonly min?: number
	readonly onChange?: (value: number) => void
	readonly value: number
}): SpaElement {
	const disabled = (): boolean => props.disabled ?? false
	return (
		<shape-number-input>
			<label>
				<span>{props.label}</span>
				<input
					type="number"
					value={props.value}
					disabled={disabled()}
					{...(props.min === undefined ? {} : { min: props.min })}
					readOnly={disabled() || props.onChange === undefined}
					onInput={(event) =>
						props.onChange?.(Number(event.currentTarget.value))
					}
				/>
			</label>
		</shape-number-input>
	)
}

function ChannelInput(props: {
	readonly label: string
	readonly max: number
	readonly onChange: (value: number) => void
	readonly value: number
}): SpaElement {
	return (
		<channel-input>
			<label>
				<span>{props.label}</span>
				<input
					type="number"
					min={0}
					max={props.max}
					step={1}
					value={props.value}
					onInput={(event) => props.onChange(Number(event.currentTarget.value))}
				/>
			</label>
		</channel-input>
	)
}

function ColorChannels(props: {
	readonly color: ColorDefinition
	readonly onChange: (color: ColorDefinition) => void
}): SpaElement {
	// Each color space has its own channels, described for the color in hand.
	const channels = (): Children => {
		const color = props.color
		const onChange = props.onChange
		return color.space === "rgb" ? (
			<>
				<ChannelInput
					label="R"
					value={color.r}
					max={255}
					onChange={(r) => onChange({ ...color, r })}
				/>
				<ChannelInput
					label="G"
					value={color.g}
					max={255}
					onChange={(g) => onChange({ ...color, g })}
				/>
				<ChannelInput
					label="B"
					value={color.b}
					max={255}
					onChange={(b) => onChange({ ...color, b })}
				/>
			</>
		) : (
			<>
				<ChannelInput
					label="C"
					value={color.c}
					max={100}
					onChange={(c) => onChange({ ...color, c })}
				/>
				<ChannelInput
					label="M"
					value={color.m}
					max={100}
					onChange={(m) => onChange({ ...color, m })}
				/>
				<ChannelInput
					label="Y"
					value={color.y}
					max={100}
					onChange={(y) => onChange({ ...color, y })}
				/>
				<ChannelInput
					label="K"
					value={color.k}
					max={100}
					onChange={(k) => onChange({ ...color, k })}
				/>
			</>
		)
	}
	return <color-channels>{channels()}</color-channels>
}

function SwatchEditor(props: {
	readonly onChange: (swatch: DesignSwatch) => void
	readonly swatch: DesignSwatch
}): SpaElement {
	const source = (): ColorDefinition => props.swatch.source
	const automatic = (): ColorDefinition => {
		const color = source()
		return color.space === "rgb" ? rgbToCmyk(color) : cmykToRgb(color)
	}
	const alternate = (): ColorDefinition => props.swatch.alternate ?? automatic()
	const alternateChannels = (): string => {
		const color = alternate()
		return color.space === "rgb"
			? `${color.r}, ${color.g}, ${color.b}`
			: `${color.c}, ${color.m}, ${color.y}, ${color.k}`
	}
	const updateSource = (next: ColorDefinition): void =>
		props.onChange({ ...props.swatch, source: next })
	const updateAlternate = (next: ColorDefinition): void =>
		props.onChange({ ...props.swatch, alternate: next })
	return (
		<swatch-editor>
			<label data-field>
				<span>Swatch name</span>
				<input
					value={props.swatch.name}
					onInput={(event) =>
						props.onChange({
							...props.swatch,
							name: event.currentTarget.value,
						})
					}
				/>
			</label>
			<color-space-tabs role="group" aria-label="Source color space">
				{(["rgb", "cmyk"] as const).map((space) => (
					<button
						key={space}
						type="button"
						aria-pressed={source().space === space}
						onClick={() => {
							if (source().space === space) return
							props.onChange({
								...props.swatch,
								source:
									space === "rgb"
										? resolvedRgb(props.swatch)
										: resolvedCmyk(props.swatch),
								alternate: undefined,
							})
						}}
					>
						{space.toUpperCase()}
					</button>
				))}
			</color-space-tabs>
			<ColorChannels color={source()} onChange={updateSource} />
			<label data-manual-toggle>
				<input
					type="checkbox"
					checked={props.swatch.alternate !== undefined}
					onChange={(event) =>
						props.onChange({
							...props.swatch,
							alternate: event.currentTarget.checked ? automatic() : undefined,
						})
					}
				/>
				<span>
					Manual {oppositeColorSpace(source()).toUpperCase()} equivalent
				</span>
			</label>
			{props.swatch.alternate === undefined ? (
				<p>
					Automatic {oppositeColorSpace(source()).toUpperCase()}:{" "}
					{alternateChannels()}
				</p>
			) : (
				<alternate-color>
					<ColorChannels color={alternate()} onChange={updateAlternate} />
				</alternate-color>
			)}
		</swatch-editor>
	)
}

function appearancePaintLabel(
	value: AppearancePaintValue,
	document: DesignDocument,
): string {
	if (value === "mixed") return "Mixed"
	if (value === null) return "None"
	return document.swatches.find((swatch) => swatch.id === value)?.name ?? value
}

function AppearancePaintControl(props: {
	readonly context: DesignTileContext
	readonly target: AppearancePaintTarget
}): SpaElement {
	const value = (): AppearancePaintValue =>
		props.context.appearanceSummary[props.target]
	const label = (): string =>
		appearancePaintLabel(value(), props.context.document)
	const swatch = (): DesignSwatch | undefined => {
		const paint = value()
		return typeof paint === "string" && paint !== "mixed"
			? props.context.document.swatches.find(
					(candidate) => candidate.id === paint,
				)
			: undefined
	}
	const chipStyle = (): string | undefined => {
		const paint = swatch()
		return paint === undefined
			? undefined
			: styleString({ background: swatchCss(paint) })
	}
	const describedBy = "appearance-eligibility"
	return (
		<appearance-paint-control
			data-target={props.target}
			data-mixed={value() === "mixed"}
		>
			<button
				type="button"
				data-paint-target
				aria-label={`${props.target === "fill" ? "Fill" : "Stroke"} paint: ${label()}`}
				aria-keyshortcuts="X"
				aria-pressed={props.context.appearanceTarget === props.target}
				aria-describedby={describedBy}
				disabled={props.context.appearanceDisabledReason !== null}
				onClick={() => props.context.setAppearanceTarget(props.target)}
			>
				<i
					data-appearance-chip
					data-none={swatch() === undefined}
					style={chipStyle()}
				/>
				<span>
					<strong>{props.target === "fill" ? "Fill" : "Stroke"}</strong>
					<small>{label()}</small>
				</span>
			</button>
			<button
				type="button"
				data-paint-none
				aria-label={`Set ${props.target} paint to none`}
				aria-describedby={describedBy}
				disabled={props.context.appearanceDisabledReason !== null}
				onClick={() =>
					props.context.applyAppearancePaint(props.target, undefined)
				}
			>
				None
			</button>
		</appearance-paint-control>
	)
}

function propertyPlaceholder(value: unknown): string | undefined {
	return value === "mixed" ? "Mixed" : value === null ? "No stroke" : undefined
}

function StrokeDashArrayControl(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const value = () => props.context.appearanceSummary.strokeStyle.dashArray
	const id = useId()
	const getDraft = useGetter(strokeDashArrayDraftAtoms, id)
	const setDraft = useSetter(strokeDashArrayDraftAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(strokeDashArrayDraftAtoms, id)
	})
	const text = (): string => {
		const draft = getDraft()
		if (draft !== null) return draft
		const pattern = value()
		return Array.isArray(pattern) ? pattern.join(", ") : ""
	}
	const commit = (): void => {
		const entries = text()
			.split(/[\s,]+/u)
			.filter(Boolean)
			.map(Number)
		props.context.applyStrokeProperties({ dashArray: entries })
	}
	return (
		<stroke-dash-array-control>
			<label data-stroke-field>
				<span>Dash pattern</span>
				<input
					type="text"
					inputMode="decimal"
					value={text()}
					placeholder={propertyPlaceholder(value()) ?? "Solid"}
					aria-label="Stroke dash pattern"
					aria-describedby="stroke-properties-eligibility"
					disabled={props.context.strokePropertiesDisabledReason !== null}
					onInput={(event) => setDraft(event.currentTarget.value)}
					onBlur={commit}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							commit()
							event.currentTarget.blur()
						}
					}}
				/>
			</label>
		</stroke-dash-array-control>
	)
}

function StrokePropertiesEditor(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const style = () => props.context.appearanceSummary.strokeStyle
	const disabled = (): boolean =>
		props.context.strokePropertiesDisabledReason !== null
	const numberInput = (
		label: string,
		property: "width" | "miterLimit" | "dashOffset",
		minimum?: number,
	) => {
		const value = style()[property]
		const placeholder = propertyPlaceholder(value)
		return (
			<label data-stroke-field>
				<span>{label}</span>
				<NumericInput
					value={typeof value === "number" ? value : null}
					step="any"
					arrowStep={1}
					fallbackValue={minimum ?? 0}
					{...(minimum === undefined ? {} : { min: minimum })}
					{...(placeholder === undefined ? {} : { placeholder })}
					aria-label={`Stroke ${label.toLowerCase()}`}
					aria-describedby="stroke-properties-eligibility"
					disabled={disabled()}
					onCommit={(nextValue) =>
						props.context.applyStrokeProperties({ [property]: nextValue })
					}
				/>
			</label>
		)
	}
	const select = <Property extends "cap" | "join">(
		label: string,
		property: Property,
		options: readonly DesignStroke[Property][],
	) => (
		<label data-stroke-field>
			<span>{label}</span>
			<select
				value={
					style()[property] === null || style()[property] === "mixed"
						? ""
						: style()[property]
				}
				aria-label={`Stroke ${label.toLowerCase()}`}
				aria-describedby="stroke-properties-eligibility"
				disabled={disabled()}
				onChange={(event) =>
					props.context.applyStrokeProperties({
						[property]: event.currentTarget.value,
					} as Partial<Omit<DesignStroke, "swatchId">>)
				}
			>
				<option value="" disabled>
					{propertyPlaceholder(style()[property])}
				</option>
				{options.map((option) => (
					<option key={option} value={option}>
						{option[0]?.toUpperCase()}
						{option.slice(1)}
					</option>
				))}
			</select>
		</label>
	)
	// A new pattern replaces the dash control, and with it any typed draft.
	const dashKey = (): string => {
		const pattern = style().dashArray
		return Array.isArray(pattern) ? pattern.join(",") : String(pattern)
	}
	return (
		<stroke-properties-editor role="group" aria-label="Stroke properties">
			<strong>Stroke properties</strong>
			{numberInput("Width", "width", 0)}
			{select("Cap", "cap", ["butt", "round", "square"])}
			{select("Join", "join", ["miter", "round", "bevel"])}
			{numberInput("Miter limit", "miterLimit", 1)}
			<StrokeDashArrayControl key={dashKey()} context={props.context} />
			{numberInput("Dash offset", "dashOffset")}
			<p id="stroke-properties-eligibility">
				{props.context.strokePropertiesDisabledReason ??
					"Stroke properties apply to the complete selection and new objects."}
			</p>
		</stroke-properties-editor>
	)
}

function DesignAppearanceTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	// The editor is given the swatch it was shown for, never a missing one.
	const swatchEditor = (): Children => {
		const swatch = props.context.selectedSwatch
		return swatch === undefined ? null : (
			<SwatchEditor
				swatch={swatch}
				onChange={(next) => props.context.updateSwatch(next)}
			/>
		)
	}
	return (
		<design-appearance-tile>
			<appearance-editor role="group" aria-label="Object appearance">
				<appearance-heading>
					<strong>Fill and stroke</strong>
					<span>
						{props.context.selectedObjectCount === 0
							? "New objects"
							: props.context.selectedObjectCount === 1
								? "1 selected object"
								: `${props.context.selectedObjectCount} selected objects`}
					</span>
					<kbd title="Toggle the active fill or stroke target">X</kbd>
				</appearance-heading>
				<AppearancePaintControl context={props.context} target="fill" />
				<AppearancePaintControl context={props.context} target="stroke" />
				<StrokePropertiesEditor context={props.context} />
				<button
					type="button"
					data-swap-appearance
					aria-label="Swap fill and stroke paints"
					aria-keyshortcuts="Shift+X"
					aria-describedby="appearance-eligibility"
					disabled={props.context.appearanceDisabledReason !== null}
					onClick={props.context.swapAppearancePaints}
				>
					Swap fill and stroke <kbd>Shift+X</kbd>
				</button>
				<p id="appearance-eligibility">
					{props.context.appearanceDisabledReason ??
						(props.context.selectedObjectCount === 0
							? "Changes set the appearance used by new Pen, rectangle, and ellipse objects."
							: "Changes apply to the complete selection in one history entry and become the default for new objects.")}
				</p>
			</appearance-editor>
			<swatch-list>
				{props.context.document.swatches.map((swatch) => (
					<button
						key={swatch.id}
						type="button"
						aria-label={`Use ${swatch.name} as ${props.context.appearanceTarget} paint`}
						aria-pressed={props.context.selectedSwatchId === swatch.id}
						aria-describedby="appearance-eligibility"
						disabled={props.context.appearanceDisabledReason !== null}
						onClick={() => {
							props.context.selectSwatch(swatch)
							props.context.applyAppearancePaint(
								props.context.appearanceTarget,
								swatch.id,
							)
						}}
					>
						<i
							data-swatch-chip
							style={styleString({ background: swatchCss(swatch) })}
						/>
						<span>
							<strong>{swatch.name}</strong>
							<small>
								{swatch.source.space.toUpperCase()}
								{swatch.alternate === undefined ? " · auto" : " · manual"}
							</small>
						</span>
					</button>
				))}
				<button type="button" data-add-swatch onClick={props.context.addSwatch}>
					+ New swatch
				</button>
			</swatch-list>
			{swatchEditor()}
		</design-appearance-tile>
	)
}

function DesignTypographyTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	const object = () => {
		const selected = props.context.selectedObject
		return selected?.geometry.kind === "text" ? selected : null
	}
	const textGeometry = () => {
		const geometry = props.context.selectedObject?.geometry
		return geometry?.kind === "text" ? geometry : null
	}
	const typography = () => textGeometry()?.typography ?? null
	const manualKerning = (): number => {
		const kerning = typography()?.kerning
		return kerning === undefined || kerning === "auto" ? 0 : kerning
	}
	const controlsDisabled = (): boolean =>
		typography() === null || props.context.textToolsDisabledReason !== null
	const beginEditing = (): void => {
		const selected = object()
		if (selected !== null) props.context.beginTextEditing(selected)
	}
	const number = (
		label: string,
		value: number,
		onChange: (value: number) => void,
		minimum?: number,
	) => (
		<label data-field data-number-field>
			<span>{label}</span>
			<input
				type="number"
				step="any"
				value={value}
				disabled={controlsDisabled()}
				{...(minimum === undefined ? {} : { min: minimum })}
				onInput={(event) => {
					const next = event.currentTarget.valueAsNumber
					if (Number.isFinite(next)) onChange(next)
				}}
			/>
		</label>
	)
	const areaTextControls = (): Children => {
		const geometry = textGeometry()
		const frame = geometry?.mode === "area" ? geometry.frame : undefined
		if (frame === undefined) return null
		return (
			<area-text-controls>
				<area-text-heading>
					<strong>Area frame</strong>
					<span>{props.context.textOverset ? "Overset" : "Fits"}</span>
				</area-text-heading>
				<shape-number-grid>
					{number(
						"Width",
						frame.width,
						(width) => props.context.applyAreaTextFrame({ width }),
						0.01,
					)}
					{number(
						"Height",
						frame.height,
						(height) => props.context.applyAreaTextFrame({ height }),
						0.01,
					)}
					{number(
						"Top inset",
						frame.inset.top,
						(top) =>
							props.context.applyAreaTextFrame({
								inset: { ...frame.inset, top },
							}),
						0,
					)}
					{number(
						"Right inset",
						frame.inset.right,
						(right) =>
							props.context.applyAreaTextFrame({
								inset: { ...frame.inset, right },
							}),
						0,
					)}
					{number(
						"Bottom inset",
						frame.inset.bottom,
						(bottom) =>
							props.context.applyAreaTextFrame({
								inset: { ...frame.inset, bottom },
							}),
						0,
					)}
					{number(
						"Left inset",
						frame.inset.left,
						(left) =>
							props.context.applyAreaTextFrame({
								inset: { ...frame.inset, left },
							}),
						0,
					)}
				</shape-number-grid>
				<label data-field>
					<span>Vertical alignment</span>
					<select
						disabled={controlsDisabled()}
						value={frame.verticalAlignment}
						onChange={(event) =>
							props.context.applyAreaTextFrame({
								verticalAlignment: event.currentTarget.value as
									| "top"
									| "center"
									| "bottom",
							})
						}
					>
						<option value="top">Top</option>
						<option value="center">Center</option>
						<option value="bottom">Bottom</option>
					</select>
				</label>
				<area-text-status role="status" aria-live="polite">
					{props.context.textOverset
						? "Overset text: hidden characters remain editable. Enlarge the frame or reduce the type."
						: "All source characters fit in the frame."}
				</area-text-status>
			</area-text-controls>
		)
	}
	return (
		<design-typography-tile>
			<typography-heading>
				<strong>Typography</strong>
				<span>{object()?.name ?? "New text defaults"}</span>
			</typography-heading>
			<typography-font-section aria-label="Workspace font">
				<label data-field>
					<span>Font family</span>
					<DesignFontCombobox
						label="Font family"
						fonts={props.context.availableTextFonts}
						selectedFontId={props.context.activeTextFontId}
						disabled={props.context.textToolsDisabledReason !== null}
						onSelect={props.context.selectTextFont}
					/>
				</label>
				<label data-font-upload>
					<span>Add font</span>
					<input
						type="file"
						aria-label="Add OpenType font to workspace"
						accept=".otf,.ttf,.woff,.woff2,font/otf,font/ttf,font/woff,font/woff2"
						onChange={(event) => {
							const file = event.currentTarget.files?.[0]
							if (file !== undefined) void props.context.registerTextFont(file)
						}}
					/>
				</label>
			</typography-font-section>
			{props.context.textToolsDisabledReason === null ? null : (
				<typography-empty-state role="status">
					<strong>No workspace fonts yet</strong>
					<span>{props.context.textToolsDisabledReason}</span>
					<small>Add an OTF, TTF, WOFF, or WOFF2 file above to begin.</small>
				</typography-empty-state>
			)}
			<typography-selection-status role="status">
				{object() === null
					? "Select text to edit its type settings. Font choice applies to the next text object."
					: `${object()?.name}: settings apply to the complete object${props.context.textSelectionRange === null ? "." : `, including outside range ${props.context.textSelectionRange.start}–${props.context.textSelectionRange.end}.`}`}
			</typography-selection-status>
			{object() === null ? (
				<typography-conversion>
					<button
						type="button"
						disabled={props.context.areaTextConversionDisabledReason !== null}
						title={props.context.areaTextConversionDisabledReason ?? undefined}
						onClick={props.context.convertSelectionToAreaText}
					>
						Convert rectangle to Area Type
					</button>
					<small>{props.context.areaTextConversionDisabledReason}</small>
				</typography-conversion>
			) : null}
			<typography-controls aria-label="Type settings">
				<strong>Type settings</strong>
				<shape-number-grid>
					{number(
						"Size",
						typography()?.size ?? 0,
						(size) => props.context.applyTextTypography({ size }),
						0.01,
					)}
					{number(
						"Leading",
						typography()?.leading ?? 0,
						(leading) => props.context.applyTextTypography({ leading }),
						0.01,
					)}
					{number("Tracking", typography()?.tracking ?? 0, (tracking) =>
						props.context.applyTextTypography({ tracking }),
					)}
					{number("Kerning", manualKerning(), (kerning) =>
						props.context.applyTextTypography({ kerning }),
					)}
				</shape-number-grid>
				<typography-select-grid>
					<label data-field>
						<span>Kerning</span>
						<select
							disabled={controlsDisabled()}
							value={typography()?.kerning === "auto" ? "auto" : "manual"}
							onChange={(event) =>
								props.context.applyTextTypography({
									kerning: event.currentTarget.value === "auto" ? "auto" : 0,
								})
							}
						>
							<option value="auto">Automatic</option>
							<option value="manual">Manual</option>
						</select>
					</label>
					<label data-field>
						<span>Align</span>
						<select
							disabled={controlsDisabled()}
							value={typography()?.alignment ?? "start"}
							onChange={(event) =>
								props.context.applyTextTypography({
									alignment: event.currentTarget.value as
										| "start"
										| "center"
										| "end"
										| "justify",
								})
							}
						>
							<option value="start">Start</option>
							<option value="center">Center</option>
							<option value="end">End</option>
							<option value="justify">Justify</option>
						</select>
					</label>
					<label data-field>
						<span>Direction</span>
						<select
							disabled={controlsDisabled()}
							value={typography()?.direction ?? "auto"}
							onChange={(event) =>
								props.context.applyTextTypography({
									direction: event.currentTarget.value as
										| "auto"
										| "ltr"
										| "rtl"
										| "ttb"
										| "btt",
								})
							}
						>
							<option value="auto">Automatic</option>
							<option value="ltr">Left to right</option>
							<option value="rtl">Right to left</option>
							<option value="ttb">Top to bottom</option>
							<option value="btt">Bottom to top</option>
						</select>
					</label>
				</typography-select-grid>
			</typography-controls>
			{areaTextControls()}
			<typography-actions>
				<button
					type="button"
					disabled={
						object() === null || props.context.textToolsDisabledReason !== null
					}
					onClick={() => beginEditing()}
				>
					Edit text
				</button>
				<button
					type="button"
					data-expand-text
					disabled={props.context.textExpansionDisabledReason !== null}
					onClick={props.context.expandTextSelection}
				>
					Expand Text
				</button>
			</typography-actions>
			<typography-action-help>
				{props.context.textExpansionDisabledReason ??
					"Expand Text replaces live text with grouped glyph paths in one undoable entry."}
			</typography-action-help>
		</design-typography-tile>
	)
}

export function DesignTileContent(props: {
	readonly context: DesignTileContext
	readonly kind: DesignTileKind
}): SpaElement {
	return (
		<design-tile-content className={css.class}>
			{props.kind === "version-control" ? (
				<DesignVersionControlTile context={props.context} />
			) : props.kind === "pages" ? (
				<DesignPagesTile context={props.context} />
			) : props.kind === "layers" ? (
				<DesignLayersTile context={props.context} />
			) : props.kind === "canvas" ? (
				<DesignCanvasTile context={props.context} />
			) : props.kind === "tools" ? (
				<DesignToolsTile context={props.context} />
			) : props.kind === "curvature-comb" ? (
				<DesignCurvatureCombTile context={props.context} />
			) : props.kind === "export" ? (
				<DesignExportTile context={props.context} />
			) : props.kind === "object" ? (
				<DesignObjectTile context={props.context} />
			) : props.kind === "blend" ? (
				<DesignBlendTile context={props.context} />
			) : props.kind === "transform" ? (
				<DesignTransformTile context={props.context} />
			) : props.kind === "arrange" ? (
				<DesignArrangeTile context={props.context} />
			) : props.kind === "typography" ? (
				<DesignTypographyTile context={props.context} />
			) : (
				<DesignAppearanceTile context={props.context} />
			)}
		</design-tile-content>
	)
}
