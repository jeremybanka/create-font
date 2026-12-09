import { DotsHorizontalIcon, MinusIcon, PlusIcon } from "@create-art/editor"
import type { SpaElement } from "@atom.io/spa"
import { useGetter, useId, useSetter } from "@atom.io/spa"

import { zoomCanvasView } from "./canvas-view.ts"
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

export function CanvasToolbar(props: CanvasToolbarProps): SpaElement {
	const workspace = props.workspace
	const instanceId = useId()
	const getEditingTextIndex = useGetter(workspace.ui.editingTextIndex)
	const getActiveTool = useGetter(workspace.ui.activeTool)
	const getMaster = useGetter(workspace.ui.activeMaster)
	const getGlyph = useGetter(workspace.ui.activeGlyphSource)
	const getAxes = useGetter(workspace.font.selectors.editorAxesSource)
	const getLocation = useGetter(workspace.ui.previewLocation)
	const getShowNodes = useGetter(workspace.ui.showNodes)
	const getShowMeasures = useGetter(workspace.ui.showMeasures)
	const getFontFeaturesEnabled = useGetter(workspace.ui.fontFeaturesEnabled)
	const setShowNodes = useSetter(workspace.ui.showNodes)
	const setShowMeasures = useSetter(workspace.ui.showMeasures)
	const getView = useGetter(workspace.ui.canvasView)
	const setView = useSetter(workspace.ui.canvasView)
	const getViewport = useGetter(workspace.ui.canvasViewport)
	const zoom = (nextZoom: number): void => {
		const viewport = getViewport()
		const focal = {
			x: viewport.width > 0 ? viewport.width / 2 : 400,
			y: viewport.height > 0 ? viewport.height / 2 : 300,
		}
		setView((current) => zoomCanvasView(current, nextZoom, focal))
	}
	const editingOutline = (): boolean => getEditingTextIndex() !== null
	const hint = (): string => {
		if (!editingOutline()) return "Double-click a glyph to edit its outline."
		switch (getActiveTool()) {
			case "pen":
				return "Pen · click for a corner · drag for a curve."
			case "rect":
				return "Rect · drag a box · hold Shift for a square."
			case "ellipse":
				return "Ellipse · drag an oval · hold Shift for a circle."
			case "knife":
				return "Knife · click a path to break it open."
			case "rule":
				return "Rule · click A, then click B to measure."
			default:
				return `${getMaster()?.name ?? "No master"} layer · Escape returns to typing.`
		}
	}

	return (
		<canvas-toolbar className={css.class}>
			<toolbar-context>
				<strong>
					{editingOutline()
						? `Editing ${getGlyph()?.name ?? "glyph"}`
						: "Text canvas"}
				</strong>
				<span>{hint()}</span>
			</toolbar-context>

			{(getAxes() ?? []).length === 0 ? null : (
				<toolbar-section>
					<h2>Design space</h2>
					{(getAxes() ?? []).map((axis) => {
						const coordinate = (): number =>
							getLocation()[axis.id] ?? axis.default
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
									value={coordinate()}
									aria-label={`${axis.name} coordinate`}
									onInput={(event) =>
										workspace.actions.setPreviewCoordinate(
											axis.id,
											event.currentTarget.valueAsNumber,
										)
									}
								/>
								<output>{Math.round(coordinate())}</output>
							</axis-control>
						)
					})}
				</toolbar-section>
			)}

			<toolbar-section>
				<h2>View</h2>
				{editingOutline() ? null : (
					<button
						type="button"
						data-features
						aria-label="Toggle font features"
						aria-pressed={getFontFeaturesEnabled()}
						onClick={workspace.actions.toggleFontFeatures}
					>
						<span>Features</span>
						<small>{getFontFeaturesEnabled() ? "On" : "Off"}</small>
					</button>
				)}
				<zoom-controls aria-label="Canvas zoom">
					<button
						type="button"
						aria-label="Zoom out"
						onClick={() => zoom(getView().zoom / 1.2)}
					>
						<svg.Minus aria-hidden="true" />
					</button>
					<button
						type="button"
						aria-label="Reset canvas view"
						onClick={() => setView({ x: 72, y: 72, zoom: 1 })}
					>
						{Math.round(getView().zoom * 100)}%
					</button>
					<button
						type="button"
						aria-label="Zoom in"
						onClick={() => zoom(getView().zoom * 1.2)}
					>
						<svg.Plus aria-hidden="true" />
					</button>
				</zoom-controls>
				{editingOutline() ? (
					<button
						type="button"
						data-nodes
						aria-pressed={getShowNodes()}
						onClick={() => setShowNodes((visible) => !visible)}
					>
						<svg.DotsHorizontal aria-hidden="true" />
						Nodes
					</button>
				) : null}
				{editingOutline() ? (
					<button
						type="button"
						data-measures
						aria-label="Toggle measures"
						aria-pressed={getShowMeasures()}
						onClick={() => setShowMeasures((visible) => !visible)}
					>
						Measures
						<small>{getShowMeasures() ? "On" : "Off"}</small>
					</button>
				) : null}
			</toolbar-section>
		</canvas-toolbar>
	)
}
