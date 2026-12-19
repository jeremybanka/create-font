import { DotsHorizontalIcon, MinusIcon, PlusIcon } from "@radix-ui/react-icons"
import { useSetter, useValue } from "@atom.io/react"
import { useId } from "react"

import { BASE_CANVAS_SCALE, zoomCanvasView } from "./canvas-view.ts"
import css from "./CanvasToolbar.module.css"
import type { EditorWorkspace } from "./editor-workspace.ts"

const svg = {
	DotsHorizontal: DotsHorizontalIcon,
	Minus: MinusIcon,
	Plus: PlusIcon,
}

export interface CanvasToolbarProps {
	readonly workspace: EditorWorkspace
}

export function CanvasToolbar({ workspace }: CanvasToolbarProps) {
	const instanceId = useId()
	const editingTextIndex = useValue(workspace.ui.editingTextIndex)
	const activeTool = useValue(workspace.ui.activeTool)
	const activeGlyphId = useValue(workspace.ui.activeGlyphId)
	const activeMasterId = useValue(workspace.ui.activeMasterId)
	const glyph = useValue(workspace.ui.activeGlyphSource)
	const master = useValue(workspace.font.atoms.master, activeMasterId)
	const axes = useValue(workspace.font.selectors.editorAxesSource) ?? []
	const location = useValue(workspace.ui.previewLocation)
	const showNodes = useValue(workspace.ui.showNodes)
	const metrics =
		useValue(workspace.font.atoms.metrics) ?? workspace.document.metrics
	const debug = useValue(workspace.ui.visualDebug)
	const showPixels = debug["pixel-preview"]
	const showSlant = debug["slant-guides"]
	const slant = useValue(workspace.ui.faceSlant)
	const ppem = useValue(workspace.ui.pixelPpem)
	const setPpem = useSetter(workspace.ui.pixelPpem)
	const offset = useValue(workspace.ui.pixelOffset)
	const setOffset = useSetter(workspace.ui.pixelOffset)
	const showMeasures = useValue(workspace.ui.showMeasures)
	const fontFeaturesEnabled = useValue(workspace.ui.fontFeaturesEnabled)
	const setShowNodes = useSetter(workspace.ui.showNodes)
	const setShowMeasures = useSetter(workspace.ui.showMeasures)
	const view = useValue(workspace.ui.canvasView)
	const setView = useSetter(workspace.ui.canvasView)
	const viewport = useValue(workspace.ui.canvasViewport)
	const cell = metrics.unitsPerEm / ppem
	const zoom = (nextZoom: number): void => {
		const focal = {
			x: viewport.width > 0 ? viewport.width / 2 : 400,
			y: viewport.height > 0 ? viewport.height / 2 : 300,
		}
		setView((current) => zoomCanvasView(current, nextZoom, focal))
	}

	return (
		<canvas-toolbar className={css.class}>
			<toolbar-context>
				<strong>
					{editingTextIndex === null
						? "Text canvas"
						: `Editing ${glyph?.name ?? "glyph"}`}
				</strong>
				<span>
					{editingTextIndex === null
						? "Double-click a glyph to edit its outline."
						: activeTool === "pen"
							? "Pen · click for a corner · drag for a curve."
							: activeTool === "rect"
								? "Rect · drag a box · hold Shift for a square."
								: activeTool === "ellipse"
									? "Ellipse · drag an oval · hold Shift for a circle."
									: activeTool === "knife"
										? "Knife · click a path to break it open."
										: activeTool === "rule"
											? "Rule · click A, then click B to measure."
											: `${master?.name ?? "No master"} layer · Escape returns to typing.`}
				</span>
			</toolbar-context>

			{axes.length === 0 ? null : (
				<toolbar-section>
					<h2>Design space</h2>
					{axes.map((axis) => {
						const coordinate = location[axis.id] ?? axis.default
						return (
							<axis-control key={axis.id}>
								<label htmlFor={`${instanceId}:${axis.id}`}>
									<span>{axis.name}</span>
									<small>{axis.tag}</small>
								</label>
								<input
									id={`${instanceId}:${axis.id}`}
									type="range"
									min={axis.min}
									max={axis.max}
									step={1}
									value={coordinate}
									aria-label={`${axis.name} coordinate`}
									onInput={(event) =>
										workspace.actions.setPreviewCoordinate(
											axis.id,
											event.currentTarget.valueAsNumber,
										)
									}
								/>
								<output>{Math.round(coordinate)}</output>
							</axis-control>
						)
					})}
				</toolbar-section>
			)}

			<toolbar-section>
				<h2>View</h2>
				{editingTextIndex === null ? (
					<button
						type="button"
						data-features
						aria-label="Toggle font features"
						aria-pressed={fontFeaturesEnabled}
						onClick={workspace.actions.toggleFontFeatures}
					>
						<span>Features</span>
						<small>{fontFeaturesEnabled ? "On" : "Off"}</small>
					</button>
				) : null}
				<zoom-controls aria-label="Canvas zoom">
					<button
						type="button"
						aria-label="Zoom out"
						onClick={() => zoom(view.zoom / 1.2)}
					>
						<svg.Minus aria-hidden="true" />
					</button>
					<button
						type="button"
						aria-label="Reset canvas view"
						onClick={() => setView({ x: 72, y: 72, zoom: 1 })}
					>
						{Math.round(view.zoom * 100)}%
					</button>
					<button
						type="button"
						aria-label="Zoom in"
						onClick={() => zoom(view.zoom * 1.2)}
					>
						<svg.Plus aria-hidden="true" />
					</button>
				</zoom-controls>
				{editingTextIndex === null ? null : (
					<button
						type="button"
						data-nodes
						aria-pressed={showNodes}
						onClick={() => setShowNodes((visible) => !visible)}
					>
						<svg.DotsHorizontal aria-hidden="true" />
						Nodes
					</button>
				)}
				{editingTextIndex === null ? null : (
					<button
						type="button"
						data-measures
						aria-label="Toggle measures"
						aria-pressed={showMeasures}
						onClick={() => setShowMeasures((visible) => !visible)}
					>
						Measures
						<small>{showMeasures ? "On" : "Off"}</small>
					</button>
				)}
				{editingTextIndex !== null || showSlant ? (
					<button
						type="button"
						data-slant
						aria-label="Toggle slant guides"
						aria-pressed={showSlant}
						title="Face slant in degrees. Select two nodes or two pairs of stroke edges to compare their angle."
						onClick={() => workspace.actions.toggleVisualDebug("slant-guides")}
					>
						<span>Slant guides</span>
						<small>{Number(slant.toFixed(2))}°</small>
					</button>
				) : null}
				{editingTextIndex !== null || showPixels ? (
					<button
						type="button"
						data-pixels
						aria-label="Toggle pixel preview"
						aria-pressed={showPixels}
						onClick={() => workspace.actions.toggleVisualDebug("pixel-preview")}
					>
						<span>Pixel preview</span>
						<small>{showPixels ? "On" : "Off"}</small>
					</button>
				) : null}
				{showPixels && editingTextIndex !== null ? (
					<>
						<axis-control>
							<label htmlFor={instanceId + "-ppem"}>
								<span>Pixels per em</span>
								<small>ppem</small>
							</label>
							<input
								id={instanceId + "-ppem"}
								type="range"
								aria-label="Pixels per em"
								min={4}
								max={128}
								step={1}
								value={ppem}
								onInput={(event) => setPpem(event.currentTarget.valueAsNumber)}
							/>
							<output>{ppem}</output>
						</axis-control>
						<axis-control>
							<label htmlFor={instanceId + "-offset"}>
								<span>Horizontal offset</span>
								<small>px</small>
							</label>
							<input
								id={instanceId + "-offset"}
								type="range"
								aria-label="Horizontal pixel offset"
								min={0}
								max={1}
								step={0.05}
								value={offset}
								onInput={(event) =>
									setOffset(event.currentTarget.valueAsNumber)
								}
							/>
							<output>{offset.toFixed(2)}</output>
						</axis-control>
						<p>
							{cell * BASE_CANVAS_SCALE * view.zoom < 5
								? "Zoom in to see the pixel grid."
								: `Unhinted coverage · ${Number(cell.toFixed(2))} units per pixel`}
						</p>
					</>
				) : null}
			</toolbar-section>
		</canvas-toolbar>
	)
}
