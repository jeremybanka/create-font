import type { ContourId, EditorLayerNode, MasterId } from "@create-font/states"
import type { SpaElement } from "@atom.io/spa"
import { useGetter, useSetter } from "@atom.io/spa"
import { styleString } from "@create-art/editor"

import type { EditorWorkspace } from "./editor-workspace.ts"
import { editorContourToPath } from "./geometry.ts"
import { contourSelectionTargets, selectionKey } from "./outline-selection.ts"
import { compatibilityPathColor } from "./visual-debug.ts"
import css from "./CompatibilityTile.module.css"

export interface CompatibilityTileProps {
	readonly workspace: EditorWorkspace
}

const OFFSET_MIN = -96
const OFFSET_MAX = 96

interface ContourThumbnailGeometry {
	readonly viewBox: string
	readonly transform: string
}

function contourThumbnailGeometry(
	nodes: readonly EditorLayerNode[],
): ContourThumbnailGeometry {
	if (nodes.length === 0) {
		return { viewBox: "0 0 1 1", transform: "translate(0 1) scale(1 -1)" }
	}
	const xs = nodes.flatMap((node) => [
		node.x,
		...(node.incoming === undefined ? [] : [node.x + node.incoming.x]),
		...(node.outgoing === undefined ? [] : [node.x + node.outgoing.x]),
	])
	const ys = nodes.flatMap((node) => [
		node.y,
		...(node.incoming === undefined ? [] : [node.y + node.incoming.y]),
		...(node.outgoing === undefined ? [] : [node.y + node.outgoing.y]),
	])
	const minX = Math.min(...xs)
	const maxX = Math.max(...xs)
	const minY = Math.min(...ys)
	const maxY = Math.max(...ys)
	const padding = Math.max(maxX - minX, maxY - minY, 1) * 0.12
	return {
		viewBox: `${minX - padding} ${minY - padding} ${Math.max(maxX - minX + padding * 2, 1)} ${Math.max(maxY - minY + padding * 2, 1)}`,
		transform: `translate(0 ${minY + maxY}) scale(1 -1)`,
	}
}

export function CompatibilityTile(props: CompatibilityTileProps): SpaElement {
	const workspace = props.workspace
	const getEditingTextIndex = useGetter(workspace.ui.editingTextIndex)
	const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
	const getActiveMasterId = useGetter(workspace.ui.activeMasterId)
	const getComparisonMasterId = useGetter(workspace.ui.comparisonMasterId)
	const getMasterIds = useGetter(workspace.font.atoms.masterIds)
	const getLayer = useGetter(workspace.ui.activeLayer)
	const getVisualDebug = useGetter(workspace.ui.visualDebug)
	const getOffset = useGetter(workspace.ui.compatibilityGhostOffset)
	const setOffset = useSetter(workspace.ui.compatibilityGhostOffset)
	const getSelection = useGetter(workspace.ui.selection)
	const setSelection = useSetter(workspace.ui.selection)
	const setShowNodes = useSetter(workspace.ui.showNodes)
	const getCompatibility = useGetter(workspace.ui.activeGlyphCompatibility)
	// Drag bookkeeping is never rendered, so it stays out of the store.
	let draggedContourId: ContourId | null = null
	let suppressDragClick = false
	const contours = () => getLayer()?.contours ?? []
	const editing = (): boolean =>
		getEditingTextIndex() !== null &&
		getActiveGlyphId() !== null &&
		getLayer() !== null
	const comparisonMasterIds = (): readonly MasterId[] =>
		getMasterIds().filter((masterId) => masterId !== getActiveMasterId())
	const diagnostics = () => getCompatibility()?.diagnostics ?? []
	const compatibilityLabel = (): string => {
		const compatibility = getCompatibility()
		if (compatibility === null) return "Checking compatibility…"
		if (compatibility.compatible) return "Compatible by path and node order"
		const count = compatibility.diagnostics.length
		return `${count} compatibility issue${count === 1 ? "" : "s"}`
	}
	const isSelected = (nodes: readonly EditorLayerNode[]): boolean => {
		const targets = contourSelectionTargets(nodes)
		const selectedKeys = new Set(getSelection().map(selectionKey))
		return (
			selectedKeys.size === targets.length &&
			targets.every((target) => selectedKeys.has(selectionKey(target)))
		)
	}
	const setOffsetAxis = (axis: "x" | "y", value: number): void => {
		if (!Number.isFinite(value)) return
		setOffset((current) => ({ ...current, [axis]: value }))
	}
	const reorderContour = (contourId: ContourId, toIndex: number): void => {
		const glyphId = getActiveGlyphId()
		const count = contours().length
		if (glyphId === null || count === 0) return
		workspace.font.actions.reorderContour({
			masterId: getActiveMasterId(),
			glyphId,
			contourId,
			toIndex: Math.max(0, Math.min(count - 1, toIndex)),
		})
	}
	const selectContour = (nodes: readonly EditorLayerNode[]): void => {
		setSelection(Object.freeze(contourSelectionTargets(nodes)))
		setShowNodes(true)
	}

	return (
		<compatibility-tile
			className={css.class}
			role="region"
			aria-label="Master compatibility and path order"
			onKeyDown={(event) => event.stopPropagation()}
		>
			<compatibility-controls>
				<label>
					<span>Compare with</span>
					<select
						aria-label="Comparison master"
						value={getComparisonMasterId()}
						disabled={comparisonMasterIds().length === 0}
						onChange={(event) =>
							workspace.actions.selectComparisonMaster(
								event.currentTarget.value as MasterId,
							)
						}
					>
						{comparisonMasterIds().map((masterId) => (
							<option
								key={masterId}
								value={masterId}
								selected={masterId === getComparisonMasterId()}
							>
								{workspace.document.masters.find(
									(master) => master.id === masterId,
								)?.name ?? masterId}
							</option>
						))}
					</select>
				</label>
				<label data-kind="toggle">
					<span>Show overlay</span>
					<input
						type="checkbox"
						checked={getVisualDebug().compatibility}
						onChange={(event) => {
							if (
								event.currentTarget.checked !== getVisualDebug().compatibility
							) {
								workspace.actions.toggleVisualDebug("compatibility")
							}
						}}
					/>
				</label>
			</compatibility-controls>

			<offset-controls>
				<h2>Overlay offset</h2>
				<label>
					<span>Horizontal</span>
					<input
						type="range"
						aria-label="Compatibility horizontal offset"
						min={OFFSET_MIN}
						max={OFFSET_MAX}
						step={1}
						value={getOffset().x}
						onInput={(event) =>
							setOffsetAxis("x", event.currentTarget.valueAsNumber)
						}
					/>
					<output>{getOffset().x}px</output>
				</label>
				<label>
					<span>Vertical</span>
					<input
						type="range"
						aria-label="Compatibility vertical offset"
						min={OFFSET_MIN}
						max={OFFSET_MAX}
						step={1}
						value={getOffset().y}
						onInput={(event) =>
							setOffsetAxis("y", event.currentTarget.valueAsNumber)
						}
					/>
					<output>{getOffset().y}px</output>
				</label>
			</offset-controls>

			{!editing() ? (
				<compatibility-empty>
					<strong>Edit a glyph to compare masters.</strong>
					<span>Double-click a glyph on the canvas to inspect its paths.</span>
				</compatibility-empty>
			) : (
				<>
					<p
						data-state={getCompatibility()?.compatible ? "ok" : "error"}
						role="status"
					>
						{compatibilityLabel()}
					</p>
					{getCompatibility()?.diagnostics.length === 0 ? null : (
						<ul>
							{diagnostics().map((diagnostic, index) => (
								<li key={`${diagnostic.code}:${index}`}>
									{diagnostic.message}
								</li>
							))}
						</ul>
					)}
					<h2>Path order</h2>
					<ol role="listbox" aria-label="Path order">
						{contours().map((contour, pathIndex) => {
							const thumbnail = contourThumbnailGeometry(contour.nodes)
							return (
								<li
									key={contour.id}
									role="option"
									aria-label={`Select path ${pathIndex + 1}`}
									aria-selected={isSelected(contour.nodes)}
									tabIndex={0}
									draggable
									onClick={(event) => {
										if (suppressDragClick) return
										if (
											event.target instanceof Element &&
											event.target.closest("button") !== null
										)
											return
										selectContour(contour.nodes)
									}}
									onDragStart={(event) => {
										suppressDragClick = true
										draggedContourId = contour.id
										if (event.dataTransfer !== null) {
											event.dataTransfer.effectAllowed = "move"
										}
									}}
									onDragEnd={() => {
										draggedContourId = null
										setTimeout(() => {
											suppressDragClick = false
										}, 0)
									}}
									onDragOver={(event) => {
										if (draggedContourId !== null) event.preventDefault()
									}}
									onDrop={(event) => {
										event.preventDefault()
										if (draggedContourId !== null) {
											reorderContour(draggedContourId, pathIndex)
										}
										draggedContourId = null
									}}
									onKeyDown={(event) => {
										if (event.target !== event.currentTarget) return
										if (event.key === "Enter" || event.key === " ") {
											event.preventDefault()
											selectContour(contour.nodes)
											return
										}
										if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
											return
										event.preventDefault()
										reorderContour(
											contour.id,
											pathIndex + (event.key === "ArrowUp" ? -1 : 1),
										)
									}}
								>
									<path-ordinal
										style={styleString({
											background: compatibilityPathColor(pathIndex),
										})}
									>
										{pathIndex + 1}
									</path-ordinal>
									<svg viewBox={thumbnail.viewBox} aria-hidden="true">
										<g transform={thumbnail.transform}>
											<path
												d={editorContourToPath(contour.nodes, contour.closed)}
												fill={
													contour.closed
														? compatibilityPathColor(pathIndex)
														: "none"
												}
												stroke={compatibilityPathColor(pathIndex)}
												vector-effect="non-scaling-stroke"
											/>
										</g>
									</svg>
									<path-name>Path {pathIndex + 1}</path-name>
									<path-buttons>
										<button
											type="button"
											disabled={pathIndex === 0}
											aria-label={`Move path ${pathIndex + 1} up`}
											onClick={() => reorderContour(contour.id, pathIndex - 1)}
										>
											↑
										</button>
										<button
											type="button"
											disabled={pathIndex === contours().length - 1}
											aria-label={`Move path ${pathIndex + 1} down`}
											onClick={() => reorderContour(contour.id, pathIndex + 1)}
										>
											↓
										</button>
									</path-buttons>
								</li>
							)
						})}
					</ol>
				</>
			)}
		</compatibility-tile>
	)
}
