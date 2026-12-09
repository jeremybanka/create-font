import type { GlyphId } from "@create-font/states"
import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	useGetter,
	useSetter,
	useTimeline,
} from "@atom.io/spa"

import {
	ActionHotbar,
	assignPaletteCommandToHotbar,
	isCommandPaletteKeyboardEvent,
	MagnifyingGlassIcon,
	type HotbarSlots,
	type PaletteCommand,
	UiLayoutControl,
	type TilingLayout,
	type UiLayoutControlHandle,
	type UiLayoutRecordV1,
} from "@create-art/editor"
import { AppAnchor } from "./AppAnchor.tsx"
import { CommandPalette } from "@create-art/editor"
import { useEditorDocumentMetadata } from "./document-metadata.ts"
import { isCurvatureShortcut } from "./curvature-comb.ts"
import type { EditorWorkspace } from "./editor-workspace.ts"
import {
	formatHotkey,
	IS_MAC_LIKE,
	MOD_KEY_LABEL,
	type TimelineMeta,
	type ToolContext,
	TOOLS,
	toolDisabledReason,
	useHotkeys,
} from "./editor-tools-and-hotkeys.ts"
import css from "./AppShell.module.css"
import { FontInfo } from "./FontInfo.tsx"
import {
	DEFAULT_FONT_TILING_LAYOUT,
	FONT_TILE_REGISTRY,
	FONT_TILING_STORAGE_KEY,
	parseFontTilingLayout,
	type FontTileContext,
	type FontTileKind,
} from "./font-tile-registry.ts"
import { GlyphCanvas } from "./GlyphCanvas.tsx"
import { GlyphLibrary } from "./GlyphLibrary.tsx"
import { masterPaletteCommands } from "./master-commands.ts"
import { selectionProportionPaletteCommand } from "./selection-proportions.ts"
import { TilingWorkspace, type TilingWorkspaceStatus } from "@create-art/editor"
import { tileRegistryCommands } from "@create-art/editor"
import { visualDebugPaletteCommands } from "./visual-debug.ts"
import type { EditorVersionControl } from "./version-control.ts"
import type { EditorWorkspaceProject } from "./browser-api.ts"

const svg = {
	MagnifyingGlass: MagnifyingGlassIcon,
}

export interface AppShellProps {
	readonly workspace: EditorWorkspace
	readonly versionControl?: EditorVersionControl
	readonly workspaceProject?: EditorWorkspaceProject
}

function readInitialTilingLayout(): TilingLayout<FontTileKind> {
	if (typeof window === "undefined") return DEFAULT_FONT_TILING_LAYOUT
	try {
		return (
			(parseFontTilingLayout(
				localStorage.getItem(`${FONT_TILING_STORAGE_KEY}:draft:v1`),
			) as TilingLayout<FontTileKind> | null) ?? DEFAULT_FONT_TILING_LAYOUT
		)
	} catch {
		return DEFAULT_FONT_TILING_LAYOUT
	}
}

const KERNING_HISTORY = "kerning"
/** Names the timeline undo and redo act on: kerning, or one glyph's. */
type HistoryKey = GlyphId | typeof KERNING_HISTORY

/**
 * Publishes the position of the timeline named by its key. The shell keys it
 * by the timeline in use, so a change of glyph replaces only this instance.
 */
function HistoryPosition(props: {
	readonly key: HistoryKey
	readonly workspace: EditorWorkspace
}): null {
	const workspace = props.workspace
	const history =
		props.key === KERNING_HISTORY
			? useTimeline(workspace.font.kerningTimeline)
			: useTimeline(workspace.font.glyphHistoryTimelines, props.key)
	const setCursor = useSetter(workspace.ui.historyCursor)
	const setLength = useSetter(workspace.ui.historyLength)
	onCommit(
		() => history.getCursor(),
		(cursor) => {
			setCursor(cursor)
		},
	)
	onCommit(
		() => history.getLength(),
		(length) => {
			setLength(length)
		},
	)
	// eslint-disable-next-line lasertag/render-tag-with-own-name -- This binding renders nothing.
	return null
}

export function AppShell(props: AppShellProps): SpaElement {
	const workspace = props.workspace
	const font = workspace.font
	const getAddingGlyphs = useGetter(workspace.ui.addingGlyphs)
	const setAddingGlyphs = useSetter(workspace.ui.addingGlyphs)
	const getCommandPaletteOpen = useGetter(workspace.ui.commandPaletteOpen)
	const setCommandPaletteOpen = useSetter(workspace.ui.commandPaletteOpen)
	const getHotbarSlots = useGetter(workspace.ui.hotbarSlots)
	const setHotbarSlots = useSetter(workspace.ui.hotbarSlots)
	const getAlternateHotbarSlots = useGetter(workspace.ui.alternateHotbarSlots)
	const setAlternateHotbarSlots = useSetter(workspace.ui.alternateHotbarSlots)
	const getDiffView = useGetter(workspace.ui.diffView)
	const setDiffView = useSetter(workspace.ui.diffView)
	const getAppliedTilingLayout = useGetter(workspace.ui.tilingLayout)
	const setTilingLayout = useSetter(workspace.ui.tilingLayout)
	const getTilingDirty = useGetter(workspace.ui.tilingDirty)
	const setTilingDirty = useSetter(workspace.ui.tilingDirty)
	const getTilingManagement = useGetter(workspace.ui.tilingManagement)
	const setTilingManagement = useSetter(workspace.ui.tilingManagement)
	const getTileCommandRequest = useGetter(workspace.ui.tileCommandRequest)
	const setTileCommandRequest = useSetter(workspace.ui.tileCommandRequest)
	const initialTilingLayout = readInitialTilingLayout()
	let uiLayoutControl: UiLayoutControlHandle | null = null
	let tileCommandSequence = 0
	let commandCenter: HTMLButtonElement | null = null
	const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
	const getActiveMasterId = useGetter(workspace.ui.activeMasterId)
	const getMasterIds = useGetter(font.atoms.masterIds)
	const getGlyph = useGetter(workspace.ui.activeGlyphSource)
	const getMaster = useGetter(workspace.ui.activeMaster)
	const getNames = useGetter(font.atoms.names)
	const getValidation = useGetter(workspace.ui.validation)
	const getActiveLayer = useGetter(workspace.ui.activeLayer)
	const getActiveTool = useGetter(workspace.ui.activeTool)
	const getEditingTextIndex = useGetter(workspace.ui.editingTextIndex)
	const getSelection = useGetter(workspace.ui.selection)
	const getRouteName = useGetter(workspace.ui.routeName)
	const getPreviewText = useGetter(workspace.ui.previewText)
	const getFaviconPreview = useGetter(workspace.ui.faviconPreview)
	const getVisualDebug = useGetter(workspace.ui.visualDebug)
	const getConstrainProportions = useGetter(workspace.ui.constrainProportions)
	const getShowCurvature = useGetter(workspace.ui.showCurvature)
	const getActiveKerningPair = useGetter(workspace.ui.activeKerningPair)
	const getHistoryCursor = useGetter(workspace.ui.historyCursor)
	const getHistoryLength = useGetter(workspace.ui.historyLength)

	const tilingLayout = (): TilingLayout<FontTileKind> =>
		getAppliedTilingLayout() ?? initialTilingLayout
	const uiLayout = (): UiLayoutRecordV1 => ({
		version: 1,
		id: "local",
		name: "My layout",
		product: "create-font",
		state: {
			tiling: tilingLayout(),
			hotbars: {
				primary: getHotbarSlots(),
				alternate: getAlternateHotbarSlots(),
			},
			preferences: { diffView: getDiffView() },
		},
	})
	const applyUiLayout = (record: UiLayoutRecordV1): void => {
		if (record.product !== "create-font") return
		setTilingLayout(record.state.tiling as TilingLayout<FontTileKind>)
		setHotbarSlots(record.state.hotbars.primary as HotbarSlots)
		setAlternateHotbarSlots(record.state.hotbars.alternate as HotbarSlots)
		setDiffView(record.state.preferences.diffView)
	}
	const updateTilingStatus = (status: TilingWorkspaceStatus): void => {
		setTilingDirty(status.dirty)
		setTilingManagement(status.management)
	}
	const openCommandPalette = (): void => {
		setAddingGlyphs(false)
		setCommandPaletteOpen(true)
	}
	const closeCommandPalette = (): void => {
		setCommandPaletteOpen(false)
		requestAnimationFrame(() => commandCenter?.focus())
	}
	const onReviewGlyph = (glyphId: GlyphId): void => {
		workspace.actions.reviewGlyph(glyphId)
		setDiffView(true)
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>("glyph-canvas")?.focus(),
		)
	}

	const historyKey = (): HistoryKey | null =>
		getActiveKerningPair() === null ? getActiveGlyphId() : KERNING_HISTORY
	const historyPosition = (): SpaElement | null => {
		const key = historyKey()
		return key === null ? null : (
			<HistoryPosition key={key} workspace={workspace} />
		)
	}
	/** The timeline in use, found when asked: its position and its commands. */
	const history = (): TimelineMeta | null => {
		const key = historyKey()
		if (key === null) return null
		const position = { at: getHistoryCursor(), length: getHistoryLength() }
		return key === KERNING_HISTORY
			? {
					...position,
					undo: () => font.silo.undo(font.kerningTimeline),
					redo: () => font.silo.redo(font.kerningTimeline),
					clear: () => font.silo.clearTimeline(font.kerningTimeline),
				}
			: {
					...position,
					undo: () => font.silo.undo(font.glyphHistoryTimelines, key),
					redo: () => font.silo.redo(font.glyphHistoryTimelines, key),
					clear: () => font.silo.clearTimeline(font.glyphHistoryTimelines, key),
				}
	}
	const toolContext = (): ToolContext => ({
		activeGlyphId: getActiveGlyphId(),
		activeLayer: getActiveLayer(),
		activeMasterId: getActiveMasterId(),
		activeTool: getActiveTool(),
		editingTextIndex: getEditingTextIndex(),
		history: history(),
		selection: getSelection(),
		workspace,
	})
	const fontTileContext = (): FontTileContext => ({
		diffView: getDiffView(),
		onDiffViewChange: setDiffView,
		onReviewGlyph,
		...(props.versionControl === undefined
			? {}
			: { versionControl: props.versionControl }),
		workspace,
	})
	const commands = (): readonly PaletteCommand[] => {
		const context = toolContext()
		return [
			{
				id: "toggle-curvature-comb",
				displayName: "Toggle Curvature Comb",
				category: "View",
				description:
					"Show a perpendicular, color-mapped visualization of cubic curvature.",
				icon: "Half2Icon",
				keywords: ["speed punk", "bezier", "continuity", "comb"],
				shortcut: `${MOD_KEY_LABEL}+Shift+X`,
				checked: getShowCurvature(),
				disabled: getRouteName() !== "canvas" || getEditingTextIndex() === null,
				disabledReason:
					getRouteName() !== "canvas"
						? "Open the canvas to use the curvature comb."
						: "Double-click a glyph to enter outline editing.",
				do: workspace.actions.toggleCurvature,
			},
			{
				id: "toggle-diff-view",
				displayName: "Toggle Diff View",
				category: "Version Control",
				description: "Compare the active glyph with the selected baseline.",
				icon: "CircleIcon",
				keywords: ["git", "changes", "review", "baseline"],
				checked: getDiffView(),
				disabled: props.versionControl?.comparison === undefined,
				disabledReason: "Load a version-control comparison first.",
				do: () => setDiffView((enabled) => !enabled),
			},
			{
				id: "add-glyphs",
				displayName: "Add glyphs",
				category: "Glyphs",
				description: "Add one or more glyphs to the font.",
				icon: "PlusIcon",
				keywords: ["new", "create", "character"],
				do: () => {
					workspace.actions.navigate("/glyphs")
					setAddingGlyphs(true)
				},
			},
			...masterPaletteCommands(
				getMasterIds().length,
				workspace.actions.selectPreviousMaster,
				workspace.actions.selectNextMaster,
			),
			...Object.values(TOOLS).map((tool) => {
				const editingTool = [
					"select",
					"pen",
					"rect",
					"ellipse",
					"knife",
					"transform",
				].includes(tool.id)
				return {
					id: tool.id,
					displayName: editingTool
						? `${tool.displayName} tool`
						: tool.displayName,
					category: editingTool ? "Tools" : "Edit",
					description: tool.description,
					icon: tool.icon,
					keywords: [tool.id],
					shortcut: formatHotkey(tool.hotkey).join("+"),
					checked: tool.status(context) === "active",
					disabled:
						getRouteName() !== "canvas" || tool.status(context) === "disabled",
					disabledReason:
						getRouteName() !== "canvas"
							? "Open the canvas to use this editor command."
							: toolDisabledReason(tool, context),
					do: () => tool.do(toolContext()),
				}
			}),
			selectionProportionPaletteCommand(
				getConstrainProportions(),
				workspace.actions.toggleConstrainProportions,
			),
			...visualDebugPaletteCommands(getVisualDebug(), (id) =>
				workspace.actions.toggleVisualDebug(id),
			),
			...tileRegistryCommands(FONT_TILE_REGISTRY, fontTileContext()).map(
				(command): PaletteCommand => ({
					...command,
					do: () => {
						tileCommandSequence += 1
						setTileCommandRequest({
							id: tileCommandSequence,
							kind: command.kind,
						})
					},
				}),
			),
		]
	}
	const familyName = (): string => {
		const names = getNames() ?? workspace.document.names
		return names.typographicFamily ?? names.family ?? "Untitled font"
	}
	const hasProjectChoice = (): boolean =>
		(props.workspaceProject?.projects.length ?? 0) >= 2
	const keyboardHelp = (): string =>
		getRouteName() === "canvas"
			? getTilingManagement()
				? "Tile management · 1–4 columns · J/K tiles · M move · A align · N new · S save · Shift+Space done"
				: `1–= Hotbar · Shift+1–4 Columns · Q Pen · R Rect · O Ellipse · K Knife · V Select · T Transform · Shift+A Align · Shift+R Reverse · Shift+H/V Invert · Shift+F Make First · Shift+Space Tiles${getTilingDirty() ? " (unsaved)" : ""} · ${MOD_KEY_LABEL}+Shift+P Commands`
			: `${MOD_KEY_LABEL}+Shift+P Commands · Modified click opens a view in a new tab`

	useEditorDocumentMetadata(getFaviconPreview, getRouteName, getPreviewText)
	useHotkeys(
		toolContext,
		() => getRouteName() === "canvas" && !getTilingManagement(),
	)
	onMount(() => {
		const handleKeyDown = (event: KeyboardEvent): void => {
			if (getTilingManagement()) return
			if (isCurvatureShortcut(event, IS_MAC_LIKE)) {
				event.preventDefault()
				workspace.actions.toggleCurvature()
				return
			}
			if (isCommandPaletteKeyboardEvent(event, IS_MAC_LIKE)) {
				event.preventDefault()
				openCommandPalette()
			}
		}
		window.addEventListener("keydown", handleKeyDown)
		onCleanup(() => window.removeEventListener("keydown", handleKeyDown))
	})

	return (
		<app-shell className={css.class}>
			{historyPosition()}
			<header>
				<brand-lockup>
					<brand-mark aria-hidden="true">
						<i />
						<i />
						<i />
					</brand-mark>
					<project-name>
						{hasProjectChoice() ? (
							<label>
								<select
									aria-label="Active workspace font"
									value={props.workspaceProject?.id}
									onChange={(event) => {
										const select = event.currentTarget
										const workspaceProject = props.workspaceProject
										const source = font.read.editorSource()
										if (source !== null && workspaceProject !== undefined)
											void Promise.resolve(
												workspaceProject.onChange(select.value, source),
											).then((switched) => {
												if (!switched) select.value = workspaceProject.id
											})
									}}
								>
									{props.workspaceProject?.projects.map((project) => (
										<option
											key={project.id}
											value={project.id}
											selected={project.id === props.workspaceProject?.id}
										>
											{project.name}
										</option>
									))}
								</select>
							</label>
						) : (
							<strong>create-font</strong>
						)}
						<span>{familyName()}</span>
					</project-name>
				</brand-lockup>
				<command-center>
					<button
						ref={(node) => {
							commandCenter = node
						}}
						type="button"
						aria-label="Open Command Palette"
						aria-keyshortcuts="Meta+Shift+P Control+Shift+P"
						onClick={openCommandPalette}
					>
						<svg.MagnifyingGlass aria-hidden="true" />
						<strong>Commands</strong>
						<kbd>{MOD_KEY_LABEL}+Shift+P</kbd>
					</button>
				</command-center>
				<header-actions>
					<document-status
						role="status"
						aria-live="polite"
						data-state={getValidation().ok ? "valid" : "invalid"}
					>
						<i />
						<span>
							{getValidation().ok ? "Technically valid" : "Needs attention"}
						</span>
					</document-status>
					<view-tabs aria-label="Application views">
						<AppAnchor
							href="/"
							aria-current={getRouteName() === "canvas" ? "page" : undefined}
						>
							Canvas
						</AppAnchor>
						<AppAnchor
							href="/glyphs"
							aria-current={getRouteName() === "glyphs" ? "page" : undefined}
						>
							Glyphs
						</AppAnchor>
						<AppAnchor
							href="/info"
							aria-current={getRouteName() === "info" ? "page" : undefined}
						>
							Font Info
						</AppAnchor>
					</view-tabs>
				</header-actions>
			</header>
			<main data-view={getRouteName()}>
				{getRouteName() === "canvas" ? (
					<editor-workspace>
						<GlyphCanvas
							workspace={workspace}
							disabled={getTilingManagement()}
							diffView={getDiffView()}
							{...(props.versionControl === undefined
								? {}
								: { versionControl: props.versionControl })}
						/>
						<ActionHotbar
							alternateSlots={getAlternateHotbarSlots()}
							commands={commands()}
							enabled={!getTilingManagement() && !getCommandPaletteOpen()}
							paletteOpen={getCommandPaletteOpen()}
							slots={getHotbarSlots()}
							onAssignCommand={(commandId, slotIndex) => {
								setHotbarSlots(
									(current) =>
										assignPaletteCommandToHotbar(
											current,
											slotIndex,
											commandId,
											"drag",
										).slots,
								)
							}}
							onAlternateAssignCommand={(commandId, slotIndex) => {
								setAlternateHotbarSlots(
									(current) =>
										assignPaletteCommandToHotbar(
											current,
											slotIndex,
											commandId,
											"drag",
										).slots,
								)
							}}
							onAlternateSlotsChange={setAlternateHotbarSlots}
							onOpenCommands={openCommandPalette}
							onSlotsChange={setHotbarSlots}
						/>
						<TilingWorkspace
							context={fontTileContext()}
							registry={FONT_TILE_REGISTRY}
							defaultLayout={DEFAULT_FONT_TILING_LAYOUT}
							storageKey={FONT_TILING_STORAGE_KEY}
							parseLayout={parseFontTilingLayout}
							commandRequest={getTileCommandRequest()}
							enabled={!getCommandPaletteOpen()}
							onStatusChange={updateTilingStatus}
							layout={tilingLayout()}
							onLayoutChange={setTilingLayout}
							layoutManagement={
								<UiLayoutControl
									handleRef={(handle) => {
										uiLayoutControl = handle
									}}
									product="create-font"
									current={uiLayout()}
									onApply={applyUiLayout}
								/>
							}
							onSaveLayout={() => void uiLayoutControl?.save()}
						/>
					</editor-workspace>
				) : getRouteName() === "glyphs" ? (
					<GlyphLibrary
						workspace={workspace}
						addingGlyphs={getAddingGlyphs()}
						onAddingGlyphsChange={setAddingGlyphs}
						{...(props.versionControl === undefined
							? {}
							: { versionControl: props.versionControl })}
					/>
				) : getRouteName() === "info" ? (
					<FontInfo workspace={workspace} />
				) : (
					<not-found-view>
						<strong>View not found</strong>
						<AppAnchor href="/">Return to the canvas</AppAnchor>
					</not-found-view>
				)}
			</main>
			<footer>
				<active-context>
					<strong>
						{getRouteName() === "canvas"
							? (getGlyph()?.name ?? "—")
							: getRouteName() === "glyphs"
								? "Glyph library"
								: getRouteName() === "info"
									? "Font info"
									: "Unknown view"}
					</strong>
					<span>
						{getRouteName() === "canvas"
							? (getMaster()?.name ?? "—")
							: familyName()}
					</span>
				</active-context>
				<keyboard-help>{keyboardHelp()}</keyboard-help>
				<format-label>
					create-font editor v{workspace.document.editorVersion}
				</format-label>
			</footer>
			{getCommandPaletteOpen() ? (
				<CommandPalette
					commands={commands()}
					onCancel={closeCommandPalette}
					onExecute={(command) => {
						setCommandPaletteOpen(false)
						command.do()
					}}
					onAssign={(command, slotIndex) => {
						const assignment = assignPaletteCommandToHotbar(
							getHotbarSlots(),
							slotIndex,
							command.id,
							"keyboard",
						)
						setHotbarSlots(assignment.slots)
						if (assignment.closePalette) closeCommandPalette()
					}}
				/>
			) : null}
		</app-shell>
	)
}
