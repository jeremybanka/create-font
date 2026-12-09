import type { Children, SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import type { TargetedEvent } from "@atom.io/spa/jsx-runtime"
import { atomFamily } from "atom.io"

import css from "./TilingWorkspace.module.css"
import { scrollActiveDescendantIntoView } from "./active-descendant-scroll.ts"
import {
	availableTileRegistrations,
	type TileRegistration,
	type TileRegistry,
} from "./tile-registry.ts"
import {
	BookmarkFilledIcon,
	ChevronDownIcon,
	ChevronUpIcon,
	Cross2Icon,
	DragHandleDots2Icon,
	EnterFullScreenIcon,
	ExitFullScreenIcon,
	MagnifyingGlassIcon,
	PlusIcon,
	QuestionMarkCircledIcon,
} from "./icons.ts"
import { styleString } from "./jsx-utils.ts"
import {
	addTile,
	columnHitSurface,
	columnOverflowState,
	columnSlotAllocation,
	createTilingHistory,
	duplicateTile,
	editTilingHistory,
	findTile,
	hotbarClearanceForColumn,
	moveTile,
	moveTileBy,
	moveTileToEdge,
	parseTilingLayout,
	redoTilingHistory,
	removeTile,
	serializeTilingLayout,
	setColumnAlignment,
	setTileFill,
	scrollbarScrollTopFromPointer,
	toggleColumnCollapsed,
	visibleColumnIds,
	type ColumnOverflowState,
	type ColumnSlotAllocation,
	type TileColumn,
	type TileColumnId,
	type TileInstance,
	type TileKind,
	type TilingHistory,
	type TilingLayout,
	undoTilingHistory,
} from "./tiling-workspace.ts"

const svg = {
	BookmarkFilled: BookmarkFilledIcon,
	ChevronDown: ChevronDownIcon,
	ChevronUp: ChevronUpIcon,
	Cross: Cross2Icon,
	DragHandleDots: DragHandleDots2Icon,
	EnterFullScreen: EnterFullScreenIcon,
	ExitFullScreen: ExitFullScreenIcon,
	MagnifyingGlass: MagnifyingGlassIcon,
	Plus: PlusIcon,
	QuestionMarkCircled: QuestionMarkCircledIcon,
}

export interface TilingWorkspaceStatus {
	readonly dirty: boolean
	readonly management: boolean
}

export interface TileCommandRequest<Kind extends string> {
	readonly id: number
	readonly kind: Kind
}

export interface TilingWorkspaceProps<Kind extends string, Context> {
	readonly context: Context
	readonly registry: TileRegistry<Kind, Context>
	readonly defaultLayout: TilingLayout<Kind>
	readonly storageKey: string
	readonly parseLayout?: (value: string | null) => TilingLayout | null
	readonly commandRequest?: TileCommandRequest<Kind> | null
	readonly enabled?: boolean
	readonly onStatusChange?: (status: TilingWorkspaceStatus) => void
	/** Durable layout replacement supplied by the containing UI-layout manager. */
	readonly layout?: TilingLayout<Kind>
	readonly onLayoutChange?: (layout: TilingLayout<Kind>) => void
	/** Product-level layout persistence controls shown in the management HUD. */
	readonly layoutManagement?: Children
	/** Persists the whole product UI layout when management's S command is used. */
	readonly onSaveLayout?: () => void
}

interface TileShortcut {
	readonly keys: string
	readonly action: string
}

type PendingCommand = "move" | "align" | null
type DragPayload =
	| { readonly type: "tile"; readonly tileId: string }
	| { readonly type: "pool"; readonly kind: TileKind }

type HistoryAction =
	| { readonly type: "edit"; readonly layout: TilingLayout }
	| { readonly type: "replace"; readonly layout: TilingLayout }
	| { readonly type: "undo" }
	| { readonly type: "redo" }

const TILE_SHORTCUTS: readonly TileShortcut[] = [
	{ keys: "⇧ Space", action: "Enter or exit management" },
	{ keys: "⇧ 1–4", action: "Toggle column outside management" },
	{ keys: "1–4", action: "Select column or destination" },
	{ keys: "J / K · ↓ / ↑", action: "Select next or previous tile" },
	{ keys: "⇧ J / ⇧ K", action: "Reorder selected tile" },
	{ keys: "G / ⇧ G", action: "Move tile to top or bottom" },
	{ keys: "M → 1–4", action: "Move tile to column" },
	{ keys: "A → T / B", action: "Pack column top or bottom" },
	{ keys: "C", action: "Collapse or expand column" },
	{ keys: "F", action: "Toggle fill affinity" },
	{ keys: "N", action: "Focus tile pool" },
	{ keys: "↑ / ↓ · Enter", action: "Choose and add tile from pool" },
	{ keys: "D", action: "Duplicate selected tile" },
	{ keys: "X · Del · ⌫", action: "Remove selected tile" },
	{ keys: "⌘/Ctrl Z", action: "Undo layout edit" },
	{ keys: "⌘/Ctrl ⇧ Z", action: "Redo layout edit" },
	{ keys: "S", action: "Save UI layout" },
	{ keys: "R", action: "Revert to saved workspace" },
	{ keys: "?", action: "Toggle keyboard help" },
	{ keys: "Esc", action: "Cancel pending command" },
]

const LEFT_COLUMNS = [1, 2] as const
const RIGHT_COLUMNS = [3, 4] as const
const ALL_COLUMNS = [1, 2, 3, 4] as const

function historyReducer(
	history: TilingHistory,
	action: HistoryAction,
): TilingHistory {
	switch (action.type) {
		case "edit":
			return editTilingHistory(history, action.layout)
		case "replace":
			return createTilingHistory(action.layout)
		case "undo":
			return undoTilingHistory(history)
		case "redo":
			return redoTilingHistory(history)
	}
}

function readInitialState(
	fallback: TilingLayout,
	storageKey: string,
	parseLayout: (value: string | null) => TilingLayout | null,
): {
	readonly history: TilingHistory
	readonly saved: string
} {
	if (typeof window === "undefined") {
		return {
			history: createTilingHistory(fallback),
			saved: serializeTilingLayout(fallback),
		}
	}
	try {
		const saved =
			parseLayout(localStorage.getItem(`${storageKey}:saved:v1`)) ?? fallback
		const draft = parseLayout(localStorage.getItem(`${storageKey}:draft:v1`))
		return {
			history: createTilingHistory(draft ?? saved),
			saved: serializeTilingLayout(saved),
		}
	} catch {
		return {
			history: createTilingHistory(fallback),
			saved: serializeTilingLayout(fallback),
		}
	}
}

function isColumnId(value: number): value is TileColumnId {
	return value === 1 || value === 2 || value === 3 || value === 4
}

function matchesTypeahead(query: string, value: string): boolean {
	let previous = -1
	for (const character of query) {
		const index = value.indexOf(character, previous + 1)
		if (index < 0) return false
		previous = index
	}
	return true
}

function filterTileDefinitions<Kind extends string, Context>(
	definitions: readonly TileRegistration<Kind, Context>[],
	query: string,
): readonly TileRegistration<Kind, Context>[] {
	const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
	if (tokens.length === 0) return definitions
	return definitions.filter((definition) => {
		const searchable =
			`${definition.name} ${definition.description} ${definition.kind}`
				.toLowerCase()
				.replaceAll("-", " ")
		return tokens.every((token) => matchesTypeahead(token, searchable))
	})
}

type ColumnMeasureKey = readonly [workspace: string, column: TileColumnId]

function initialViewportWidth(): number {
	return typeof window === "undefined" ? 1_200 : window.innerWidth
}

/** Layout history; `null` until edited, when the restored history applies. */
export const tilingHistoryAtoms = atomFamily<TilingHistory | null, string>({
	key: "tilingHistory",
	default: null,
})
/** The saved layout, serialized; `null` until saved, when the stored one applies. */
export const tilingSavedAtoms = atomFamily<string | null, string>({
	key: "tilingSaved",
	default: null,
})
export const tilingManagementAtoms = atomFamily<boolean, string>({
	key: "tilingManagement",
	default: false,
})
export const tilingSelectedColumnAtoms = atomFamily<TileColumnId, string>({
	key: "tilingSelectedColumn",
	default: 3,
})
export const tilingActiveLeftAtoms = atomFamily<1 | 2, string>({
	key: "tilingActiveLeft",
	default: 1,
})
export const tilingActiveRightAtoms = atomFamily<3 | 4, string>({
	key: "tilingActiveRight",
	default: 3,
})
/** The selected tile; `undefined` until selected, when the default applies. */
export const tilingSelectedTileIdAtoms = atomFamily<
	string | null | undefined,
	string
>({
	key: "tilingSelectedTileId",
	default: undefined,
})
export const tilingPendingAtoms = atomFamily<PendingCommand, string>({
	key: "tilingPending",
	default: null,
})
export const tilingPoolFocusedAtoms = atomFamily<boolean, string>({
	key: "tilingPoolFocused",
	default: false,
})
export const tilingPoolQueryAtoms = atomFamily<string, string>({
	key: "tilingPoolQuery",
	default: "",
})
export const tilingPoolIndexAtoms = atomFamily<number, string>({
	key: "tilingPoolIndex",
	default: 0,
})
/** Counts keyboard requests to bring the active pool option into view. */
export const tilingPoolScrollRequestAtoms = atomFamily<number, string>({
	key: "tilingPoolScrollRequest",
	default: 0,
})
export const tilingHelpOpenAtoms = atomFamily<boolean, string>({
	key: "tilingHelpOpen",
	default: false,
})
/** Columns the viewport has room for on the left; none means one lane. */
export const tilingLeftSlotsAtoms = atomFamily<
	ColumnSlotAllocation["left"],
	string
>({
	key: "tilingLeftSlots",
	default: () => columnSlotAllocation(initialViewportWidth()).left,
})
export const tilingRightSlotsAtoms = atomFamily<
	ColumnSlotAllocation["right"],
	string
>({
	key: "tilingRightSlots",
	default: () => columnSlotAllocation(initialViewportWidth()).right,
})
export const tilingDraggingAtoms = atomFamily<boolean, string>({
	key: "tilingDragging",
	default: false,
})
/** Space a column leaves at its foot for the hotbar, in pixels. */
export const tilingColumnClearanceAtoms = atomFamily<number, ColumnMeasureKey>({
	key: "tilingColumnClearance",
	default: 0,
})
/** A column's measured overflow; `null` while it is not on screen. */
export const tilingColumnOverflowAtoms = atomFamily<
	ColumnOverflowState | null,
	ColumnMeasureKey
>({
	key: "tilingColumnOverflow",
	default: null,
})

function forEachColumn<T>(
	bind: (columnId: TileColumnId) => T,
): Readonly<Record<TileColumnId, T>> {
	return { 1: bind(1), 2: bind(2), 3: bind(3), 4: bind(4) }
}

/**
 * A ref that files an element under its column and keeps it observed. A
 * column changing lanes mounts its replacement before this one is released.
 */
function columnElementRef<E extends Element>(
	elements: Map<TileColumnId, E>,
	observer: ResizeObserver | null,
	columnId: TileColumnId,
): (element: E | null) => void {
	let attached: E | null = null
	return (element) => {
		if (element !== null) {
			attached = element
			elements.set(columnId, element)
			observer?.observe(element)
			return
		}
		if (attached === null) return
		observer?.unobserve(attached)
		if (elements.get(columnId) === attached) elements.delete(columnId)
		attached = null
	}
}

function observedRef(
	observer: ResizeObserver | null,
): (element: Element | null) => void {
	let attached: Element | null = null
	return (element) => {
		if (attached !== null) observer?.unobserve(attached)
		attached = element
		if (element !== null) observer?.observe(element)
	}
}

export function TilingWorkspace<Kind extends string, Context>(
	props: TilingWorkspaceProps<Kind, Context>,
): SpaElement {
	const id = useId()
	const getHistory = useGetter(tilingHistoryAtoms, id)
	const setHistory = useSetter(tilingHistoryAtoms, id)
	const getSaved = useGetter(tilingSavedAtoms, id)
	const setSaved = useSetter(tilingSavedAtoms, id)
	const getManagement = useGetter(tilingManagementAtoms, id)
	const setManagement = useSetter(tilingManagementAtoms, id)
	const getSelectedColumn = useGetter(tilingSelectedColumnAtoms, id)
	const setSelectedColumn = useSetter(tilingSelectedColumnAtoms, id)
	const getActiveLeft = useGetter(tilingActiveLeftAtoms, id)
	const setActiveLeft = useSetter(tilingActiveLeftAtoms, id)
	const getActiveRight = useGetter(tilingActiveRightAtoms, id)
	const setActiveRight = useSetter(tilingActiveRightAtoms, id)
	const getChosenTileId = useGetter(tilingSelectedTileIdAtoms, id)
	const setSelectedTileId = useSetter(tilingSelectedTileIdAtoms, id)
	const getPending = useGetter(tilingPendingAtoms, id)
	const setPending = useSetter(tilingPendingAtoms, id)
	const getPoolFocused = useGetter(tilingPoolFocusedAtoms, id)
	const setPoolFocused = useSetter(tilingPoolFocusedAtoms, id)
	const getPoolQuery = useGetter(tilingPoolQueryAtoms, id)
	const setPoolQuery = useSetter(tilingPoolQueryAtoms, id)
	const getPoolIndex = useGetter(tilingPoolIndexAtoms, id)
	const setPoolIndex = useSetter(tilingPoolIndexAtoms, id)
	const getPoolScrollRequest = useGetter(tilingPoolScrollRequestAtoms, id)
	const setPoolScrollRequest = useSetter(tilingPoolScrollRequestAtoms, id)
	const getHelpOpen = useGetter(tilingHelpOpenAtoms, id)
	const setHelpOpen = useSetter(tilingHelpOpenAtoms, id)
	const getLeftSlots = useGetter(tilingLeftSlotsAtoms, id)
	const setLeftSlots = useSetter(tilingLeftSlotsAtoms, id)
	const getRightSlots = useGetter(tilingRightSlotsAtoms, id)
	const setRightSlots = useSetter(tilingRightSlotsAtoms, id)
	const getDragging = useGetter(tilingDraggingAtoms, id)
	const setDragging = useSetter(tilingDraggingAtoms, id)
	const getClearance = forEachColumn((columnId) =>
		useGetter(tilingColumnClearanceAtoms, [id, columnId]),
	)
	const setClearance = forEachColumn((columnId) =>
		useSetter(tilingColumnClearanceAtoms, [id, columnId]),
	)
	const getOverflow = forEachColumn((columnId) =>
		useGetter(tilingColumnOverflowAtoms, [id, columnId]),
	)
	const setOverflow = forEachColumn((columnId) =>
		useSetter(tilingColumnOverflowAtoms, [id, columnId]),
	)
	// The pool's members exist from setup, so cleanup disposes what it owns.
	getPoolQuery()
	getPoolIndex()
	const dispose = useDisposal()
	// A frame requested before removal may arrive after it; state is gone then.
	let removed = false
	onCleanup(() => {
		removed = true
		dispose(tilingHistoryAtoms, id)
		dispose(tilingSavedAtoms, id)
		dispose(tilingManagementAtoms, id)
		dispose(tilingSelectedColumnAtoms, id)
		dispose(tilingActiveLeftAtoms, id)
		dispose(tilingActiveRightAtoms, id)
		dispose(tilingSelectedTileIdAtoms, id)
		dispose(tilingPendingAtoms, id)
		dispose(tilingPoolFocusedAtoms, id)
		dispose(tilingPoolQueryAtoms, id)
		dispose(tilingPoolIndexAtoms, id)
		dispose(tilingPoolScrollRequestAtoms, id)
		dispose(tilingHelpOpenAtoms, id)
		dispose(tilingLeftSlotsAtoms, id)
		dispose(tilingRightSlotsAtoms, id)
		dispose(tilingDraggingAtoms, id)
		for (const columnId of ALL_COLUMNS) {
			dispose(tilingColumnClearanceAtoms, [id, columnId])
			dispose(tilingColumnOverflowAtoms, [id, columnId])
		}
	})

	// What this instance starts from, until its state is written.
	const initial = readInitialState(
		props.defaultLayout,
		props.storageKey,
		props.parseLayout ?? parseTilingLayout,
	)
	const initialTileId =
		props.defaultLayout.columns.find((column) => column.id === 3)?.tiles[0]
			?.id ??
		props.defaultLayout.columns.flatMap((column) => column.tiles)[0]?.id ??
		null

	// Gesture bookkeeping and elements the view does not render.
	let dragPayload: DragPayload | null = null
	let scrollbarDrag: {
		readonly columnId: TileColumnId
		readonly pointerId: number
		readonly grabOffset: number
	} | null = null
	let reportedLayout = serializeTilingLayout(initial.history.present)
	let poolInput: HTMLInputElement | null = null
	let poolItems: HTMLElement | null = null
	let workspace: HTMLElement | null = null
	let observedHotbar: HTMLElement | null = null
	let measureFrame: number | null = null
	const columns = new Map<TileColumnId, HTMLElement>()
	const scrolls = new Map<TileColumnId, HTMLElement>()
	const scrollbars = new Map<TileColumnId, HTMLElement>()
	const clearanceObserver =
		typeof ResizeObserver === "undefined"
			? null
			: new ResizeObserver(() => measureColumnClearance())
	const overflowObserver =
		typeof ResizeObserver === "undefined"
			? null
			: new ResizeObserver(() => measureColumnOverflow())
	onCleanup(() => {
		clearanceObserver?.disconnect()
		overflowObserver?.disconnect()
		if (measureFrame !== null) cancelAnimationFrame(measureFrame)
	})

	// Derived values, read live from JSX and current in handlers.
	const history = (): TilingHistory => getHistory() ?? initial.history
	const layout = (): TilingLayout => history().present
	const saved = (): string => getSaved() ?? initial.saved
	const selectedTileId = (): string | null => {
		const chosen = getChosenTileId()
		return chosen === undefined ? initialTileId : chosen
	}
	const enabled = (): boolean => props.enabled ?? true
	const dirty = (): boolean => serializeTilingLayout(layout()) !== saved()
	const visibleColumns = (): readonly TileColumnId[] =>
		visibleColumnIds(
			{ left: getLeftSlots(), right: getRightSlots() },
			getActiveLeft(),
			getActiveRight(),
			getSelectedColumn(),
		)
	const filteredTileDefinitions = (): readonly TileRegistration<
		Kind,
		Context
	>[] =>
		filterTileDefinitions(
			availableTileRegistrations(props.registry, props.context),
			getPoolQuery(),
		)
	const activeTileDefinition = ():
		| TileRegistration<Kind, Context>
		| undefined => filteredTileDefinitions()[getPoolIndex()]
	const tileName = (tile: TileInstance): string =>
		props.registry.byKind.get(tile.kind as Kind)?.name ?? tile.kind

	const dispatch = (action: HistoryAction): void => {
		setHistory((current) => historyReducer(current ?? initial.history, action))
	}

	const selectColumn = (columnId: TileColumnId): void => {
		setSelectedColumn(columnId)
		if (columnId === 1 || columnId === 2) setActiveLeft(columnId)
		else setActiveRight(columnId)
		const column = layout().columns.find((item) => item.id === columnId)
		const tileId = selectedTileId()
		if (!column?.tiles.some((tile) => tile.id === tileId)) {
			setSelectedTileId(column?.tiles[0]?.id ?? null)
		}
	}

	const applyEdit = (next: TilingLayout, nextTileId?: string | null): void => {
		dispatch({ type: "edit", layout: next })
		if (nextTileId !== undefined) setSelectedTileId(nextTileId)
	}

	const addTileToColumn = (
		kind: TileKind,
		columnId: TileColumnId,
		beforeTileId?: string,
	): void => {
		const added = addTile(
			layout(),
			kind,
			columnId,
			beforeTileId,
			props.registry.byKind.get(kind as Kind)?.defaultFill ?? false,
		)
		applyEdit(added.layout, added.tileId)
		selectColumn(columnId)
		setSelectedTileId(added.tileId)
		setPoolFocused(false)
		setPoolQuery("")
	}

	const moveSelectedTile = (columnId: TileColumnId): void => {
		const tileId = selectedTileId()
		if (tileId === null) return
		applyEdit(moveTile(layout(), tileId, columnId), tileId)
		selectColumn(columnId)
		setSelectedTileId(tileId)
	}

	const deleteTile = (tileId: string): void => {
		const current = layout()
		const found = findTile(current, tileId)
		if (found === null) return
		const column = current.columns.find((item) => item.id === found.columnId)
		const nextTile =
			column?.tiles[found.index + 1] ?? column?.tiles[found.index - 1] ?? null
		const selected = selectedTileId()
		applyEdit(
			removeTile(current, tileId),
			selected === tileId ? (nextTile?.id ?? null) : selected,
		)
	}

	const save = (): void => {
		const serialized = serializeTilingLayout(layout())
		try {
			localStorage.setItem(`${props.storageKey}:saved:v1`, serialized)
			localStorage.setItem(`${props.storageKey}:draft:v1`, serialized)
		} catch {
			// Saving still establishes the in-memory baseline when storage is unavailable.
		}
		setSaved(serialized)
	}

	const revert = (): void => {
		const savedLayout = (props.parseLayout ?? parseTilingLayout)(saved())
		if (savedLayout === null) return
		const selectedColumn = getSelectedColumn()
		dispatch({ type: "replace", layout: savedLayout })
		setSelectedTileId(
			savedLayout.columns.find((column) => column.id === selectedColumn)
				?.tiles[0]?.id ?? null,
		)
	}

	const leaveCommands = (): void => {
		setPoolFocused(false)
		setPoolQuery("")
		setHelpOpen(false)
		setPending(null)
	}

	const toggleManagement = (): void => {
		if (!enabled() && !getManagement()) return
		setManagement((active) => !active)
		leaveCommands()
	}

	const measureColumnClearance = (): void => {
		const hotbar = document.querySelector<HTMLElement>("action-hotbar-group")
		if (hotbar !== observedHotbar) {
			if (observedHotbar !== null) clearanceObserver?.unobserve(observedHotbar)
			// Record the element first: an observer may report synchronously.
			observedHotbar = hotbar
			if (hotbar !== null) clearanceObserver?.observe(hotbar)
		}
		const next: Partial<Record<TileColumnId, number>> = {}
		if (!getManagement()) {
			if (workspace === null || hotbar === null) return
			const hotbarBounds = hotbar.getBoundingClientRect()
			const workspaceBounds = workspace.getBoundingClientRect()
			for (const columnId of visibleColumns()) {
				const column = columns.get(columnId)
				if (column === undefined) continue
				next[columnId] = hotbarClearanceForColumn(
					column.getBoundingClientRect(),
					hotbarBounds,
					workspaceBounds.bottom,
				)
			}
		}
		for (const columnId of ALL_COLUMNS) {
			const clearance = next[columnId] ?? 0
			if (getClearance[columnId]() !== clearance)
				setClearance[columnId](clearance)
		}
	}

	const measureColumnOverflow = (): void => {
		const next: Partial<Record<TileColumnId, ColumnOverflowState>> = {}
		for (const columnId of visibleColumns()) {
			const scroll = scrolls.get(columnId)
			if (scroll === undefined) continue
			next[columnId] = columnOverflowState(scroll)
			const scrollbar = scrollbars.get(columnId)
			if (scrollbar !== undefined) {
				const maximum = Math.max(0, scroll.scrollHeight - scroll.clientHeight)
				const thumbRatio =
					scroll.scrollHeight <= 0
						? 1
						: Math.max(0.12, scroll.clientHeight / scroll.scrollHeight)
				const progress = maximum <= 0 ? 0 : scroll.scrollTop / maximum
				const thumbHeight = Math.max(18, scrollbar.clientHeight * thumbRatio)
				const thumbTop =
					progress * Math.max(0, scrollbar.clientHeight - thumbHeight)
				scrollbar.style.setProperty("--scroll-thumb-height", `${thumbHeight}px`)
				scrollbar.style.setProperty("--scroll-thumb-top", `${thumbTop}px`)
				scrollbar.setAttribute("aria-valuemax", String(Math.round(maximum)))
				scrollbar.setAttribute(
					"aria-valuenow",
					String(Math.round(scroll.scrollTop)),
				)
			}
		}
		for (const columnId of ALL_COLUMNS) {
			const overflow = next[columnId] ?? null
			if (getOverflow[columnId]() !== overflow) setOverflow[columnId](overflow)
		}
	}

	/** Measure on the next frame, once, however many changes asked for it. */
	const requestMeasure = (): void => {
		if (measureFrame !== null) return
		measureFrame = requestAnimationFrame(() => {
			measureFrame = null
			measureColumnClearance()
			measureColumnOverflow()
		})
	}

	const scrollColumnFromPointer = (
		event: TargetedEvent<HTMLElement, PointerEvent>,
		columnId: TileColumnId,
		grabOffset: number,
	): void => {
		const scroll = scrolls.get(columnId)
		if (scroll === undefined) return
		const track = event.currentTarget
		if (!(track instanceof HTMLElement)) return
		const bounds = track.getBoundingClientRect()
		const thumb = track.firstElementChild
		if (!(thumb instanceof HTMLElement)) return
		scroll.scrollTop = scrollbarScrollTopFromPointer({
			pointerPosition: event.clientY,
			trackStart: bounds.top,
			trackSize: bounds.height,
			thumbSize: thumb.getBoundingClientRect().height,
			maximum: scroll.scrollHeight - scroll.clientHeight,
			grabOffset,
		})
		measureColumnOverflow()
	}

	const scrollColumnFromKeyboard = (
		event: TargetedEvent<HTMLElement, KeyboardEvent>,
		columnId: TileColumnId,
	): void => {
		const scroll = scrolls.get(columnId)
		if (scroll === undefined) return
		const maximum = scroll.scrollHeight - scroll.clientHeight
		const next =
			event.key === "Home"
				? 0
				: event.key === "End"
					? maximum
					: event.key === "PageUp"
						? scroll.scrollTop - scroll.clientHeight
						: event.key === "PageDown"
							? scroll.scrollTop + scroll.clientHeight
							: event.key === "ArrowUp"
								? scroll.scrollTop - 40
								: event.key === "ArrowDown"
									? scroll.scrollTop + 40
									: null
		if (next === null) return
		event.preventDefault()
		scroll.scrollTop = Math.max(0, Math.min(maximum, next))
		measureColumnOverflow()
	}

	const dropPayload = (columnId: TileColumnId, beforeTileId?: string): void => {
		const payload = dragPayload
		if (payload === null) return
		if (payload.type === "pool") {
			addTileToColumn(payload.kind, columnId, beforeTileId)
		} else {
			applyEdit(
				moveTile(layout(), payload.tileId, columnId, beforeTileId),
				payload.tileId,
			)
			selectColumn(columnId)
			setSelectedTileId(payload.tileId)
		}
		dragPayload = null
		setDragging(false)
	}

	const handleKeyDown = (event: KeyboardEvent): void => {
		const management = getManagement()
		const current = layout()
		const selectedColumn = getSelectedColumn()
		const tileId = selectedTileId()
		const pending = getPending()
		const editableTarget =
			event.target instanceof HTMLInputElement ||
			event.target instanceof HTMLTextAreaElement ||
			event.target instanceof HTMLSelectElement ||
			(event.target instanceof HTMLElement && event.target.isContentEditable)
		const digit = event.code.startsWith("Digit")
			? Number(event.code.slice("Digit".length))
			: Number.NaN
		const isModeToggle =
			event.code === "Space" &&
			event.shiftKey &&
			!event.altKey &&
			!event.ctrlKey &&
			!event.metaKey
		if (isModeToggle && !editableTarget) {
			event.preventDefault()
			event.stopImmediatePropagation()
			toggleManagement()
			return
		}
		if (
			enabled() &&
			!management &&
			event.shiftKey &&
			!event.altKey &&
			!event.ctrlKey &&
			!event.metaKey &&
			!editableTarget &&
			isColumnId(digit)
		) {
			event.preventDefault()
			event.stopImmediatePropagation()
			selectColumn(digit)
			applyEdit(toggleColumnCollapsed(current, digit))
			return
		}
		if (!management) return
		if (editableTarget) return
		event.stopImmediatePropagation()

		if (
			isColumnId(digit) &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.altKey
		) {
			event.preventDefault()
			if (pending === "move") {
				moveSelectedTile(digit)
				setPending(null)
			} else if (getPoolFocused()) {
				const definition = activeTileDefinition()
				if (definition !== undefined) addTileToColumn(definition.kind, digit)
			} else {
				selectColumn(digit)
			}
			return
		}

		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
			event.preventDefault()
			dispatch({ type: event.shiftKey ? "redo" : "undo" })
			return
		}
		if (event.metaKey || event.ctrlKey || event.altKey) return

		const key = event.key.toLowerCase()
		if (pending === "align" && (key === "t" || key === "b")) {
			event.preventDefault()
			applyEdit(
				setColumnAlignment(
					current,
					selectedColumn,
					key === "t" ? "top" : "bottom",
				),
			)
			setPending(null)
			return
		}
		if (event.key === "Escape") {
			event.preventDefault()
			if (getHelpOpen()) setHelpOpen(false)
			else {
				setPending(null)
				setPoolFocused(false)
				setPoolQuery("")
			}
			return
		}
		if (event.key === "?") {
			event.preventDefault()
			setHelpOpen((open) => !open)
			setPoolFocused(false)
			setPoolQuery("")
			setPending(null)
			return
		}
		if (key === "n") {
			event.preventDefault()
			setPoolFocused(true)
			setPoolQuery("")
			setPoolIndex(0)
			setHelpOpen(false)
			setPending(null)
			return
		}
		if (key === "m") {
			event.preventDefault()
			setPending("move")
			setPoolFocused(false)
			return
		}
		if (key === "a") {
			event.preventDefault()
			setPending("align")
			setPoolFocused(false)
			return
		}
		if (
			key === "j" ||
			event.key === "ArrowDown" ||
			key === "k" ||
			event.key === "ArrowUp"
		) {
			event.preventDefault()
			const column = current.columns.find((item) => item.id === selectedColumn)
			if (column === undefined || column.tiles.length === 0) return
			const direction = key === "j" || event.key === "ArrowDown" ? 1 : -1
			const index = column.tiles.findIndex((tile) => tile.id === tileId)
			if (event.shiftKey && tileId !== null) {
				applyEdit(moveTileBy(current, tileId, direction), tileId)
			} else {
				const next = Math.max(
					0,
					Math.min(
						column.tiles.length - 1,
						(index < 0 ? 0 : index) + direction,
					),
				)
				setSelectedTileId(column.tiles[next]?.id ?? null)
			}
			return
		}
		if (key === "g" && tileId !== null) {
			event.preventDefault()
			applyEdit(
				moveTileToEdge(current, tileId, event.shiftKey ? "bottom" : "top"),
				tileId,
			)
			return
		}
		if (key === "c") {
			event.preventDefault()
			applyEdit(toggleColumnCollapsed(current, selectedColumn))
			return
		}
		if (key === "f" && tileId !== null) {
			event.preventDefault()
			const tile = findTile(current, tileId)?.tile
			if (tile !== undefined)
				applyEdit(setTileFill(current, tile.id, !tile.fill), tile.id)
			return
		}
		if (key === "d" && tileId !== null) {
			event.preventDefault()
			const duplicated = duplicateTile(current, tileId)
			if (duplicated !== null) applyEdit(duplicated.layout, duplicated.tileId)
			return
		}
		if (
			(key === "x" || event.key === "Delete" || event.key === "Backspace") &&
			tileId !== null
		) {
			event.preventDefault()
			deleteTile(tileId)
			return
		}
		if (key === "s") {
			event.preventDefault()
			if (props.onSaveLayout === undefined) save()
			else props.onSaveLayout()
			return
		}
		if (key === "r" && props.layoutManagement === undefined) {
			event.preventDefault()
			revert()
		}
	}

	onMount(() => {
		const handleResize = (): void => {
			const allocation = columnSlotAllocation(window.innerWidth)
			if (getLeftSlots() !== allocation.left) setLeftSlots(allocation.left)
			if (getRightSlots() !== allocation.right) setRightSlots(allocation.right)
			requestMeasure()
		}
		window.addEventListener("resize", handleResize)
		window.addEventListener("keydown", handleKeyDown, { capture: true })
		onCleanup(() => {
			window.removeEventListener("resize", handleResize)
			window.removeEventListener("keydown", handleKeyDown, { capture: true })
		})
	})

	// A layout supplied by the containing manager replaces the live one.
	onCommit(
		() => props.layout,
		(supplied) => {
			if (
				supplied !== undefined &&
				serializeTilingLayout(supplied) !== serializeTilingLayout(layout())
			)
				dispatch({ type: "replace", layout: supplied })
		},
	)

	// The manager hears of each layout it has not supplied or been told of.
	onCommit(
		() => {
			const serialized = serializeTilingLayout(layout())
			return props.layout === undefined ||
				serializeTilingLayout(props.layout) === serialized
				? serialized
				: null
		},
		(serialized) => {
			if (serialized === null || reportedLayout === serialized) return
			reportedLayout = serialized
			props.onLayoutChange?.(layout() as TilingLayout<Kind>)
		},
	)

	// Keyboard navigation scrolls once the option it moved to is in the list.
	onCommit(getPoolScrollRequest, (request) => {
		const kind = activeTileDefinition()?.kind
		if (request === 0 || kind === undefined) return
		scrollActiveDescendantIntoView(
			poolItems,
			document.getElementById(`tile-pool-${kind}`),
		)
	})

	// Columns are measured again after anything that moves or resizes them.
	onCommit(layout, requestMeasure)
	onCommit(getManagement, requestMeasure)
	onCommit(() => visibleColumns().join(), requestMeasure)
	onCommit(
		() =>
			ALL_COLUMNS.map(
				(columnId) => `${getClearance[columnId]()}:${getOverflow[columnId]()}`,
			).join(),
		requestMeasure,
	)

	onCommit(layout, (current) => {
		try {
			localStorage.setItem(
				`${props.storageKey}:draft:v1`,
				serializeTilingLayout(current),
			)
		} catch {
			// Recovery is best-effort in restricted or private browsing contexts.
		}
	})

	// A command request focuses its tile, adding the tile when it is missing.
	onCommit(
		() => props.commandRequest?.id ?? null,
		(requestId) => {
			const request = props.commandRequest
			if (requestId === null || request === null || request === undefined)
				return
			const registration = props.registry.byKind.get(request.kind)
			if (
				registration === undefined ||
				registration.available?.(props.context) === false
			)
				return
			const current = layout()
			const existing = current.columns
				.flatMap((column) => column.tiles)
				.find((tile) => tile.kind === request.kind)
			const focus = (tileId: string): void => {
				if (removed) return
				const found = findTile(current, tileId)
				if (found !== null) {
					const column = current.columns.find(
						(candidate) => candidate.id === found.columnId,
					)
					if (column?.collapsed === true) {
						applyEdit(toggleColumnCollapsed(current, found.columnId), tileId)
					}
					selectColumn(found.columnId)
				}
				setSelectedTileId(tileId)
				setManagement(false)
				requestAnimationFrame(() => {
					workspace
						?.querySelector<HTMLElement>(
							`workspace-tile[data-tile-id="${CSS.escape(tileId)}"]`,
						)
						?.focus()
				})
			}
			if (existing !== undefined) {
				focus(existing.id)
				return
			}
			const columnId =
				registration.defaultPlacement?.column ?? getSelectedColumn()
			const added = addTile(
				current,
				registration.kind,
				columnId,
				undefined,
				registration.defaultFill ?? false,
			)
			applyEdit(added.layout, added.tileId)
			selectColumn(columnId)
			setSelectedTileId(added.tileId)
			requestAnimationFrame(() => focus(added.tileId))
		},
	)

	// The selection follows its tile to another column, and leaves a tile
	// that is gone for the first tile of the selected column.
	onCommit(
		() => {
			const tileId = selectedTileId()
			if (tileId === null) return null
			const found = findTile(layout(), tileId)
			if (found === null) return "missing"
			return found.columnId === getSelectedColumn() ? null : found.columnId
		},
		(repair) => {
			if (repair === null) return
			if (repair === "missing") {
				const selectedColumn = getSelectedColumn()
				setSelectedTileId(
					layout().columns.find((column) => column.id === selectedColumn)
						?.tiles[0]?.id ?? null,
				)
				return
			}
			setSelectedColumn(repair)
			if (repair === 1 || repair === 2) setActiveLeft(repair)
			else setActiveRight(repair)
		},
	)

	onCommit(
		() => `${dirty()}:${getManagement()}`,
		() => {
			props.onStatusChange?.({ dirty: dirty(), management: getManagement() })
		},
	)

	// Management ends when the workspace is disabled under it.
	onCommit(
		() => !enabled() && getManagement(),
		(interrupted) => {
			if (!interrupted) return
			setManagement(false)
			leaveCommands()
		},
	)

	onCommit(getPoolFocused, (focused) => {
		if (!focused) return
		const frame = requestAnimationFrame(() => {
			poolInput?.focus()
			poolInput?.select()
		})
		return () => cancelAnimationFrame(frame)
	})

	const renderTileContent = (tile: TileInstance): Children => {
		const registration = props.registry.byKind.get(tile.kind as Kind)
		if (registration === undefined)
			return (
				<unavailable-tile role="status">
					<strong>Tile unavailable</strong>
					<span>
						“{tile.kind}” is not registered in this application. Its place in
						the saved layout is preserved.
					</span>
				</unavailable-tile>
			)
		if (registration.available?.(props.context) === false)
			return (
				<unavailable-tile role="status">
					<strong>{registration.name} unavailable</strong>
					<span>
						This tile will return when its application context is available.
					</span>
				</unavailable-tile>
			)
		return registration.render({
			context: props.context,
			tile: tile as TileInstance<Kind>,
		})
	}

	const renderTile = (column: TileColumn, tile: TileInstance): SpaElement => (
		<workspace-tile
			key={tile.id}
			tabIndex={-1}
			data-tile-id={tile.id}
			data-kind={tile.kind}
			data-selected={
				getManagement() && selectedTileId() === tile.id ? "true" : "false"
			}
			data-fill={tile.fill ? "true" : "false"}
			draggable={getManagement()}
			onClick={(event) => {
				if (!getManagement()) return
				event.stopPropagation()
				selectColumn(column.id)
				setSelectedTileId(tile.id)
			}}
			onDragStart={(event) => {
				dragPayload = { type: "tile", tileId: tile.id }
				setDragging(true)
				if (event.dataTransfer !== null)
					event.dataTransfer.effectAllowed = "move"
			}}
			onDragEnd={() => {
				dragPayload = null
				setDragging(false)
			}}
			onDragOver={(event) => {
				if (!getManagement()) return
				event.preventDefault()
				event.stopPropagation()
			}}
			onDrop={(event) => {
				event.preventDefault()
				event.stopPropagation()
				dropPayload(column.id, tile.id)
			}}
		>
			<tile-heading>
				<svg.DragHandleDots aria-hidden="true" />
				<strong>{tileName(tile)}</strong>
				<tile-actions>
					{tile.fill ? <span>Fill</span> : null}
					{getManagement() ? (
						<button
							type="button"
							aria-label={`Remove ${tileName(tile)}`}
							onClick={(event) => {
								event.stopPropagation()
								deleteTile(tile.id)
							}}
						>
							<svg.Cross aria-hidden="true" />
						</button>
					) : null}
				</tile-actions>
			</tile-heading>
			<tile-content
				aria-hidden={getManagement() ? "true" : undefined}
				inert={getManagement()}
			>
				{renderTileContent(tile)}
			</tile-content>
		</workspace-tile>
	)

	const renderColumn = (column: TileColumn): SpaElement => {
		const selected = (): boolean =>
			getManagement() && getSelectedColumn() === column.id
		if (column.collapsed) {
			return (
				<collapsed-column
					key={column.id}
					data-side={column.id <= 2 ? "left" : "right"}
					data-selected={selected() ? "true" : "false"}
				>
					<button
						type="button"
						aria-label={`Expand column ${column.id}`}
						onDragOver={(event) => {
							if (getManagement()) event.preventDefault()
						}}
						onDrop={(event) => {
							if (!getManagement()) return
							event.preventDefault()
							dropPayload(column.id)
						}}
						onClick={() => {
							selectColumn(column.id)
							applyEdit(toggleColumnCollapsed(layout(), column.id))
						}}
					>
						<svg.EnterFullScreen aria-hidden="true" />
						<strong>{column.id}</strong>
						<small>{column.tiles.length}</small>
					</button>
				</collapsed-column>
			)
		}
		const clearance = getClearance[column.id]
		const overflow = getOverflow[column.id]
		return (
			<tile-column
				key={column.id}
				ref={columnElementRef(columns, clearanceObserver, column.id)}
				data-selected={selected() ? "true" : "false"}
				data-alignment={column.alignment}
				data-hit-surface={columnHitSurface(getManagement())}
				data-hotbar-clearance={clearance() > 0 ? "true" : "false"}
				data-overflow={overflow() ?? "fit"}
				style={styleString({
					"--tile-column-clearance": `${clearance()}px`,
				})}
				onClick={() => getManagement() && selectColumn(column.id)}
				onDragOver={(event) => {
					if (!getManagement()) return
					event.preventDefault()
				}}
				onDrop={(event) => {
					event.preventDefault()
					event.stopPropagation()
					dropPayload(column.id)
				}}
			>
				<column-heading>
					<button
						type="button"
						aria-expanded="true"
						aria-label={`Collapse column ${column.id}`}
						onClick={(event) => {
							event.stopPropagation()
							selectColumn(column.id)
							applyEdit(toggleColumnCollapsed(layout(), column.id))
						}}
					>
						<strong>{column.id}</strong>
						<span>Column {column.id}</span>
						<column-state>
							{column.alignment === "top" ? (
								<svg.ChevronUp aria-label="Top aligned" />
							) : (
								<svg.ChevronDown aria-label="Bottom aligned" />
							)}
							<svg.ExitFullScreen aria-label="Collapse column" />
						</column-state>
					</button>
				</column-heading>
				<column-scroll
					id={`tile-column-scroll-${column.id}`}
					ref={columnElementRef(scrolls, overflowObserver, column.id)}
					onScroll={measureColumnOverflow}
				>
					<tile-stack ref={observedRef(overflowObserver)}>
						{column.tiles.map((tile) => renderTile(column, tile))}
						{column.tiles.length === 0 ? (
							<empty-column>
								<span>Empty column</span>
								<small>Drop a tile here or press N</small>
							</empty-column>
						) : null}
					</tile-stack>
				</column-scroll>
				{overflow() === "fit" ? null : (
					<column-scrollbar
						ref={columnElementRef(scrollbars, null, column.id)}
						role="scrollbar"
						tabIndex={0}
						aria-label={`Scroll column ${column.id}`}
						aria-controls={`tile-column-scroll-${column.id}`}
						aria-orientation="vertical"
						aria-valuemin={0}
						onKeyDown={(event) => scrollColumnFromKeyboard(event, column.id)}
						onPointerDown={(event) => {
							const target = event.currentTarget
							if (target instanceof HTMLElement) {
								const thumb = target.firstElementChild
								if (!(thumb instanceof HTMLElement)) return
								const thumbBounds = thumb.getBoundingClientRect()
								const grabbedThumb =
									event.clientY >= thumbBounds.top &&
									event.clientY <= thumbBounds.bottom
								const grabOffset = grabbedThumb
									? event.clientY - thumbBounds.top
									: thumbBounds.height / 2
								scrollbarDrag = {
									columnId: column.id,
									pointerId: event.pointerId,
									grabOffset,
								}
								target.setPointerCapture(event.pointerId)
								scrollColumnFromPointer(event, column.id, grabOffset)
							}
						}}
						onPointerMove={(event) => {
							const target = event.currentTarget
							const drag = scrollbarDrag
							if (
								target instanceof HTMLElement &&
								target.hasPointerCapture(event.pointerId) &&
								drag?.pointerId === event.pointerId &&
								drag.columnId === column.id
							) {
								scrollColumnFromPointer(event, column.id, drag.grabOffset)
							}
						}}
						onPointerUp={(event) => {
							if (scrollbarDrag?.pointerId === event.pointerId) {
								scrollbarDrag = null
							}
						}}
						onPointerCancel={(event) => {
							if (scrollbarDrag?.pointerId === event.pointerId) {
								scrollbarDrag = null
							}
						}}
					>
						<span />
					</column-scrollbar>
				)}
			</tile-column>
		)
	}

	const renderLane = (
		side: "left" | "right",
		columnIds: readonly TileColumnId[],
		visibleSlots: () => number,
		pageIndex: () => number,
	): SpaElement => (
		<tile-lane data-side={side} data-slots={visibleSlots()}>
			<tile-track
				style={styleString({
					transform: `translateX(calc(${pageIndex()} * (var(--tile-column-width) + var(--tile-column-gap)) * -1))`,
				})}
				onTransitionEnd={() => {
					measureColumnClearance()
					measureColumnOverflow()
				}}
			>
				{columnIds.map((columnId) => {
					const column = layout().columns.find((item) => item.id === columnId)
					return column === undefined ? null : renderColumn(column)
				})}
			</tile-track>
		</tile-lane>
	)

	return (
		<tiling-workspace
			ref={(element) => {
				workspace = element
				if (element !== null) clearanceObserver?.observe(element)
			}}
			className={css.class}
			data-management={getManagement() ? "true" : "false"}
			data-dirty={dirty() ? "true" : "false"}
		>
			{getManagement() ? <management-backdrop /> : null}
			{getLeftSlots() === 0 ? (
				renderLane(
					"right",
					ALL_COLUMNS,
					() => 1,
					() => getSelectedColumn() - 1,
				)
			) : (
				<>
					{renderLane("left", LEFT_COLUMNS, getLeftSlots, () =>
						getLeftSlots() === 2 ? 0 : getActiveLeft() - 1,
					)}
					{renderLane("right", RIGHT_COLUMNS, getRightSlots, () =>
						getRightSlots() === 2 ? 0 : getActiveRight() - 3,
					)}
				</>
			)}
			{getManagement() ? (
				<>
					<tile-pool data-focused={getPoolFocused() ? "true" : "false"}>
						<pool-heading>
							<span>Tile pool</span>
						</pool-heading>
						<pool-search>
							<svg.MagnifyingGlass aria-hidden="true" />
							<input
								ref={(element) => {
									poolInput = element
								}}
								type="search"
								role="combobox"
								aria-label="Search tile types"
								aria-controls="tile-pool-results"
								aria-expanded="true"
								aria-activedescendant={
									activeTileDefinition() === undefined
										? undefined
										: `tile-pool-${activeTileDefinition()?.kind}`
								}
								placeholder="Search tiles…"
								value={getPoolQuery()}
								onFocus={() => setPoolFocused(true)}
								onBlur={() => setPoolFocused(false)}
								onInput={(event) => {
									setPoolQuery(event.currentTarget.value)
									setPoolIndex(0)
									if (poolItems !== null) poolItems.scrollTop = 0
								}}
								onKeyDown={(event) => {
									if (event.key === "Escape") {
										event.preventDefault()
										setPoolFocused(false)
										setPoolQuery("")
										event.currentTarget.blur()
										return
									}
									if (event.key === "?") {
										event.preventDefault()
										setHelpOpen(true)
										setPoolFocused(false)
										setPoolQuery("")
										event.currentTarget.blur()
										return
									}
									const definitions = filteredTileDefinitions()
									if (event.key === "ArrowDown" || event.key === "ArrowUp") {
										event.preventDefault()
										if (definitions.length === 0) return
										const direction = event.key === "ArrowDown" ? 1 : -1
										setPoolIndex(
											(getPoolIndex() + direction + definitions.length) %
												definitions.length,
										)
										setPoolScrollRequest((request) => request + 1)
										return
									}
									const definition = definitions[getPoolIndex()]
									if (event.key === "Enter") {
										event.preventDefault()
										if (definition !== undefined)
											addTileToColumn(definition.kind, getSelectedColumn())
										return
									}
									const digit = event.code.startsWith("Digit")
										? Number(event.code.slice("Digit".length))
										: Number.NaN
									if (
										isColumnId(digit) &&
										!event.metaKey &&
										!event.ctrlKey &&
										!event.altKey
									) {
										event.preventDefault()
										if (definition !== undefined)
											addTileToColumn(definition.kind, digit)
									}
								}}
							/>
							<kbd>N</kbd>
						</pool-search>
						<pool-items
							ref={(element) => {
								poolItems = element
							}}
							id="tile-pool-results"
							role="listbox"
						>
							{filteredTileDefinitions().map((definition, index) => (
								<button
									key={definition.kind}
									id={`tile-pool-${definition.kind}`}
									type="button"
									role="option"
									aria-selected={getPoolIndex() === index}
									data-selected={getPoolIndex() === index ? "true" : "false"}
									draggable
									onMouseEnter={() => setPoolIndex(index)}
									onClick={() => {
										setPoolIndex(index)
										addTileToColumn(definition.kind, getSelectedColumn())
									}}
									onDragStart={(event) => {
										dragPayload = { type: "pool", kind: definition.kind }
										setDragging(true)
										if (event.dataTransfer !== null) {
											event.dataTransfer.effectAllowed = "copy"
										}
									}}
									onDragEnd={() => {
										dragPayload = null
										setDragging(false)
									}}
								>
									<svg.Plus aria-hidden="true" />
									<strong>{definition.name}</strong>
									<span>{definition.description}</span>
								</button>
							))}
							{filteredTileDefinitions().length === 0 ? (
								<pool-empty>No tiles match “{getPoolQuery()}”</pool-empty>
							) : null}
						</pool-items>
						<small>
							Enter adds to column {getSelectedColumn()}. Press 1–4 for another
							destination, or drag a result.
						</small>
					</tile-pool>
					{getHelpOpen() ? (
						<tile-help role="dialog" aria-label="Tile management shortcuts">
							<help-heading>
								<help-title>
									<strong>Keyboard commands</strong>
									<span>Tile management</span>
								</help-title>
								<button
									type="button"
									aria-label="Close keyboard help"
									onClick={() => setHelpOpen(false)}
								>
									<svg.Cross aria-hidden="true" />
								</button>
							</help-heading>
							<dl>
								{TILE_SHORTCUTS.filter(
									(shortcut) =>
										props.layoutManagement === undefined ||
										shortcut.keys !== "R",
								).map((shortcut) => (
									<shortcut-command key={shortcut.keys}>
										<dt>
											<kbd>{shortcut.keys}</kbd>
										</dt>
										<dd>{shortcut.action}</dd>
									</shortcut-command>
								))}
							</dl>
						</tile-help>
					) : null}
				</>
			) : null}
			<management-hud
				aria-hidden={getManagement() ? undefined : "true"}
				inert={!getManagement()}
			>
				<column-targets aria-label="Column targets">
					{ALL_COLUMNS.map((columnId) => (
						<button
							key={columnId}
							type="button"
							aria-pressed={getSelectedColumn() === columnId}
							data-drop-active={getDragging() ? "true" : "false"}
							onClick={() => selectColumn(columnId)}
							onDragOver={(event) => event.preventDefault()}
							onDrop={(event) => {
								event.preventDefault()
								dropPayload(columnId)
							}}
						>
							{columnId}
						</button>
					))}
				</column-targets>
				<command-status role="status" aria-live="polite">
					<strong>
						{getPending() === "move"
							? "Move to column…"
							: getPending() === "align"
								? "Align T · B"
								: getPoolFocused()
									? "Choose a tile, then 1–4"
									: `Column ${getSelectedColumn()}`}
					</strong>
					<span>X remove · N new · S save layout · ? help</span>
				</command-status>
				<hud-actions>
					{props.layoutManagement}
					<button
						type="button"
						data-help
						aria-label="Keyboard commands"
						aria-pressed={getHelpOpen()}
						onClick={() => setHelpOpen((open) => !open)}
					>
						<svg.QuestionMarkCircled aria-hidden="true" />
					</button>
					{props.layoutManagement === undefined ? (
						<button type="button" data-save onClick={save} disabled={!dirty()}>
							<svg.BookmarkFilled aria-hidden="true" />
							{dirty() ? "Save" : "Saved"}
						</button>
					) : null}
				</hud-actions>
			</management-hud>
			<mode-entry>
				<button
					type="button"
					aria-label={getManagement() ? "Exit tile management" : "Manage tiles"}
					aria-pressed={getManagement()}
					onClick={toggleManagement}
				>
					{getManagement() ? (
						<svg.ExitFullScreen aria-hidden="true" />
					) : (
						<svg.DragHandleDots aria-hidden="true" />
					)}
					<span>{getManagement() ? "Done" : "Tiles"}</span>
					<kbd>⇧ Space</kbd>
				</button>
			</mode-entry>
		</tiling-workspace>
	)
}
