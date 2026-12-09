import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import type { TargetedEvent } from "@atom.io/spa/jsx-runtime"

import type { EditorWorkspace } from "./editor-workspace.ts"
import { EditorIcon, NumericInput } from "@create-art/editor"
import {
	scaleSelectionControls,
	SELECTION_ORIGINS,
	selectionOriginPosition,
	selectionScaleForDimension,
	translateSelectionControls,
	type SelectionOrigin,
	type SelectionOriginPosition,
	type SelectionTransformResult,
} from "./outline-selection.ts"
import css from "./SelectionDimensions.module.css"
import { TooltipButton } from "./TooltipButton.tsx"
import { selectionOriginAtoms } from "./ui-states.ts"

export interface SelectionDimensionsProps {
	readonly workspace: EditorWorkspace
}

const ORIGIN_LABELS: Readonly<Record<SelectionOrigin, string>> = {
	"top-left": "Top left",
	"top-center": "Top center",
	"top-right": "Top right",
	"middle-left": "Middle left",
	center: "Center",
	"middle-right": "Middle right",
	"bottom-left": "Bottom left",
	"bottom-center": "Bottom center",
	"bottom-right": "Bottom right",
}

function roundedTransform(
	result: SelectionTransformResult,
): SelectionTransformResult {
	return {
		points: result.points.map((point) => ({
			...point,
			x: Math.round(point.x),
			y: Math.round(point.y),
		})),
		handles: result.handles.map((handle) => ({
			...handle,
			x: Math.round(handle.x),
			y: Math.round(handle.y),
		})),
	}
}

export function SelectionDimensions(
	props: SelectionDimensionsProps,
): SpaElement {
	const workspace = props.workspace
	const id = useId()
	const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
	const getActiveMasterId = useGetter(workspace.ui.activeMasterId)
	const getControls = useGetter(workspace.ui.selectionControls)
	const getBounds = useGetter(workspace.ui.selectionBounds)
	const getConstrainProportions = useGetter(workspace.ui.constrainProportions)
	const getOrigin = useGetter(selectionOriginAtoms, id)
	const setOrigin = useSetter(selectionOriginAtoms, id)
	// A member exists once it is read, and an empty selection never reads the
	// origin. Read it now: cleanup disposes what exists.
	getOrigin()
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(selectionOriginAtoms, id)
	})
	const position = (): SelectionOriginPosition | null => {
		const bounds = getBounds()
		return bounds === null ? null : selectionOriginPosition(bounds, getOrigin())
	}
	const width = (): number => {
		const bounds = getBounds()
		return bounds === null ? 0 : bounds.maxX - bounds.minX
	}
	const height = (): number => {
		const bounds = getBounds()
		return bounds === null ? 0 : bounds.maxY - bounds.minY
	}
	const proportionsAvailable = (): boolean =>
		getBounds() !== null && width() > 0 && height() > 0
	const commit = (result: SelectionTransformResult): void => {
		const glyphId = getActiveGlyphId()
		if (
			glyphId === null ||
			(result.points.length === 0 && result.handles.length === 0)
		)
			return
		workspace.font.actions.transformControls({
			masterId: getActiveMasterId(),
			glyphId,
			...roundedTransform(result),
		})
	}
	const moveOrigin = (axis: "x" | "y", value: number): void => {
		const current = position()
		if (current === null) return
		commit(
			translateSelectionControls(
				getControls(),
				axis === "x" ? value - current.x : 0,
				axis === "y" ? value - current.y : 0,
			),
		)
	}
	const resize = (dimension: "width" | "height", value: number): void => {
		const bounds = getBounds()
		if (bounds === null) return
		const scale = selectionScaleForDimension(
			bounds,
			getOrigin(),
			dimension,
			value,
			getConstrainProportions() && proportionsAvailable(),
		)
		if (scale !== null) commit(scaleSelectionControls(getControls(), scale))
	}
	const movePickerFocus = (
		event: TargetedEvent<HTMLButtonElement, KeyboardEvent>,
	): void => {
		const index = SELECTION_ORIGINS.indexOf(getOrigin())
		const row = Math.floor(index / 3)
		const column = index % 3
		let nextRow = row
		let nextColumn = column
		if (event.key === "ArrowLeft") nextColumn = Math.max(0, column - 1)
		else if (event.key === "ArrowRight") nextColumn = Math.min(2, column + 1)
		else if (event.key === "ArrowUp") nextRow = Math.max(0, row - 1)
		else if (event.key === "ArrowDown") nextRow = Math.min(2, row + 1)
		else if (event.key === "Home") nextColumn = 0
		else if (event.key === "End") nextColumn = 2
		else return
		event.preventDefault()
		const next = SELECTION_ORIGINS[nextRow * 3 + nextColumn]
		if (next === undefined) return
		setOrigin(next)
		const picker = event.currentTarget.closest("selection-origin-picker")
		picker
			?.querySelector<HTMLButtonElement>(`button[data-origin="${next}"]`)
			?.focus()
	}

	return (
		<selection-dimensions className={css.class}>
			{getBounds() === null ? (
				<>
					<selection-empty>
						<strong>No outline selection</strong>
						<span>Select nodes or handles to inspect and transform them.</span>
					</selection-empty>
					<selection-fields data-empty="true">
						{(["X", "Y", "W", "H"] as const).map((field) => (
							<label key={field}>
								<span>{field}</span>
								<NumericInput
									aria-label={`Selection ${field}`}
									appearance="strong"
									value={0}
									min={-65_535}
									max={65_535}
									disabled
									onCommit={() => undefined}
								/>
							</label>
						))}
					</selection-fields>
					<SelectionConstraint
						workspace={workspace}
						origin={getOrigin()}
						proportionsAvailable={proportionsAvailable()}
					/>
				</>
			) : (
				<>
					<selection-origin-picker
						role="radiogroup"
						aria-label="Transform origin"
					>
						{SELECTION_ORIGINS.map((item) => (
							<button
								key={item}
								type="button"
								role="radio"
								data-origin={item}
								aria-label={ORIGIN_LABELS[item]}
								aria-checked={getOrigin() === item}
								tabIndex={getOrigin() === item ? 0 : -1}
								onClick={() => setOrigin(item)}
								onKeyDown={movePickerFocus}
							>
								<i />
							</button>
						))}
					</selection-origin-picker>
					<selection-origin-status aria-live="polite">
						{ORIGIN_LABELS[getOrigin()]} origin
					</selection-origin-status>
					<selection-fields>
						<label>
							<span>X</span>
							<NumericInput
								aria-label="Selection origin X"
								appearance="strong"
								value={position()?.x ?? 0}
								step="any"
								min={-65_535}
								max={65_535}
								onCommit={(value) => moveOrigin("x", value)}
							/>
						</label>
						<label>
							<span>Y</span>
							<NumericInput
								aria-label="Selection origin Y"
								appearance="strong"
								value={position()?.y ?? 0}
								step="any"
								min={-65_535}
								max={65_535}
								onCommit={(value) => moveOrigin("y", value)}
							/>
						</label>
						<label>
							<span>W</span>
							<NumericInput
								aria-label="Selection width"
								appearance="strong"
								value={width()}
								min={0}
								max={65_535}
								disabled={width() === 0}
								onCommit={(value) => resize("width", value)}
							/>
						</label>
						<label>
							<span>H</span>
							<NumericInput
								aria-label="Selection height"
								appearance="strong"
								value={height()}
								min={0}
								max={65_535}
								disabled={height() === 0}
								onCommit={(value) => resize("height", value)}
							/>
						</label>
					</selection-fields>
					<SelectionConstraint
						workspace={workspace}
						origin={getOrigin()}
						proportionsAvailable={proportionsAvailable()}
					/>
					{width() === 0 || height() === 0 ? (
						<selection-degenerate role="status">
							Zero dimensions cannot be expanded numerically; position and the
							other dimension remain editable.
						</selection-degenerate>
					) : null}
				</>
			)}
		</selection-dimensions>
	)
}

function SelectionConstraint(props: {
	readonly origin: SelectionOrigin
	readonly proportionsAvailable: boolean
	readonly workspace: EditorWorkspace
}): SpaElement {
	const workspace = props.workspace
	const statusId = useId()
	const getConstrainProportions = useGetter(workspace.ui.constrainProportions)
	return (
		<selection-constraint>
			<TooltipButton
				label="Constrain proportions"
				description={
					props.proportionsAvailable
						? "Scale width and height together from the selected origin."
						: "Set the proportional-scaling preference; it applies when both dimensions are nonzero."
				}
				placement="top"
				aria-pressed={getConstrainProportions()}
				aria-describedby={statusId}
				onClick={workspace.actions.toggleConstrainProportions}
			>
				<EditorIcon
					name={getConstrainProportions() ? "Link1Icon" : "LinkBreak1Icon"}
				/>
			</TooltipButton>
			<small id={statusId} aria-live="polite">
				{!props.proportionsAvailable
					? getConstrainProportions()
						? "Linked; proportional scaling resumes for a nondegenerate selection."
						: "Unlinked; proportional scaling is unavailable for this selection."
					: getConstrainProportions()
						? `Width and height scale together from the ${ORIGIN_LABELS[props.origin].toLowerCase()} origin.`
						: "Width and height scale independently."}
			</small>
		</selection-constraint>
	)
}
