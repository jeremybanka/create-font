import { useValue } from "@atom.io/react"
import type { MetricsKeySide, UpdateMetricsResult } from "@create-font/states"
import { useState } from "react"

import type { EditorWorkspace } from "./editor-workspace.ts"
import css from "./GlyphInspector.module.css"
import { NumericInput } from "@create-art/editor"

export interface GlyphInspectorProps {
	readonly workspace: EditorWorkspace
}

export function GlyphInspector({ workspace }: GlyphInspectorProps) {
	const activeGlyphId = useValue(workspace.ui.activeGlyphId)
	const activeMasterId = useValue(workspace.ui.activeMasterId)
	const glyph = useValue(workspace.ui.activeGlyphSource)
	const master = useValue(workspace.font.atoms.master, activeMasterId)
	const selection = useValue(workspace.ui.selection)
	const selectedPointId = selection.at(-1)?.pointId
	const layer = useValue(workspace.ui.activeLayer)
	const validation = useValue(workspace.ui.validation)
	const location = useValue(workspace.ui.previewLocation)
	const axes = useValue(workspace.font.selectors.editorAxesSource) ?? []
	// Alignment membership is not an atom; the revision re-reads it.
	useValue(workspace.font.atoms.documentRevision)
	const sourceLayer = glyph?.layers.find(
		(candidate) => candidate.masterId === activeMasterId,
	)
	const pointIds =
		layer?.contours.flatMap((contour) =>
			contour.nodes.map((point) => point.pointId),
		) ??
		sourceLayer?.contours.flatMap((contour) =>
			contour.points.map((point) => point.id),
		) ??
		[]
	const selectedIndex =
		selectedPointId === undefined ? -1 : pointIds.indexOf(selectedPointId)
	const selectedPoint =
		layer !== null && selectedIndex >= 0
			? layer.contours
					.flatMap((contour) => contour.nodes)
					.find((point) => point.pointId === selectedPointId)
			: undefined
	const projectionIssueCount = validation.issueCount
	const [metricsResult, setMetricsResult] = useState<
		(UpdateMetricsResult & { scope: "glyph" | "font" }) | null
	>(null)
	const keyOf = (side: MetricsKeySide) => {
		const own = sourceLayer?.metricsKeys?.[side]
		return own === undefined
			? { key: glyph?.metricsKeys?.[side] ?? "", master: false }
			: { key: own, master: true }
	}
	// A side keyed by this master stays this master's; otherwise the key is
	// the glyph's, shared by every master.
	const setKey = (side: MetricsKeySide, key: string): void => {
		if (activeGlyphId === null) return
		workspace.font.actions.setMetricsKeys({
			glyphId: activeGlyphId,
			...(keyOf(side).master ? { masterId: activeMasterId } : {}),
			keys: { [side]: key.trim() === "" ? null : key },
		})
		setMetricsResult(null)
	}
	const updateMetrics = (scope: "glyph" | "font"): void => {
		if (activeGlyphId === null && scope === "glyph") return
		const result = workspace.font.actions.updateMetrics(
			scope === "glyph" && activeGlyphId !== null
				? { glyphIds: [activeGlyphId] }
				: {},
		)
		setMetricsResult({ ...result, scope })
	}
	const setWidth = (advanceWidth: number): void => {
		if (layer === null || activeGlyphId === null) return
		workspace.font.actions.setHorizontalMetrics({
			masterId: activeMasterId,
			glyphId: activeGlyphId,
			advanceWidth,
		})
	}
	const setLeftSideBearing = (leftSideBearing: number): void => {
		if (activeGlyphId === null) return
		workspace.font.silo.setState(
			workspace.font.selectors.leftSideBearing,
			[activeMasterId, activeGlyphId],
			leftSideBearing,
		)
	}
	const setRightSideBearing = (rightSideBearing: number): void => {
		if (activeGlyphId === null) return
		workspace.font.silo.setState(
			workspace.font.selectors.rightSideBearing,
			[activeMasterId, activeGlyphId],
			rightSideBearing,
		)
	}

	return (
		<glyph-inspector className={css.class}>
			<inspector-heading>
				<span>Inspector</span>
				<status-dot data-state={validation.ok ? "valid" : "invalid"} />
			</inspector-heading>

			<inspector-section>
				<h2>Layer</h2>
				<dl>
					<dt>Glyph</dt>
					<dd>{glyph?.name ?? "—"}</dd>
					<dt>Master</dt>
					<dd>{master?.name ?? "—"}</dd>
					<dt>Contours</dt>
					<dd>{layer?.contours.length ?? sourceLayer?.contours.length ?? 0}</dd>
					<dt>Points</dt>
					<dd>{pointIds.length}</dd>
					{activeGlyphId === null ||
					(sourceLayer?.components ?? []).length === 0 ? null : (
						<>
							<dt>Components</dt>
							<dd>
								{componentAlignmentLabel(
									workspace.font.read.componentAlignment(
										activeMasterId,
										activeGlyphId,
									),
								)}
							</dd>
						</>
					)}
				</dl>
				{layer === null ? null : (
					<metric-fields>
						<label>
							<span>Width</span>
							<NumericInput
								aria-label="Glyph width"
								value={layer.advanceWidth}
								min={0}
								max={65_535}
								onCommit={setWidth}
							/>
						</label>
						<label>
							<span>LSB</span>
							<NumericInput
								aria-label="Left side bearing"
								value={layer.leftSideBearing}
								min={-32_768}
								max={32_767}
								onCommit={setLeftSideBearing}
							/>
						</label>
						<label>
							<span>RSB</span>
							<NumericInput
								aria-label="Right side bearing"
								value={layer.rightSideBearing}
								min={-layer.xMax}
								max={65_535 - layer.xMax}
								onCommit={setRightSideBearing}
							/>
						</label>
					</metric-fields>
				)}
			</inspector-section>

			{glyph === null ? null : (
				<inspector-section>
					<h2>Metrics keys</h2>
					<metric-fields>
						{(["left", "right", "width"] as const).map((side) => {
							const { key, master } = keyOf(side)
							const label =
								side === "left" ? "Left" : side === "right" ? "Right" : "Width"
							return (
								<label
									key={`${activeGlyphId}:${activeMasterId}:${side}:${key}`}
								>
									<span>
										{label}
										{master ? (
											<em title="This master's own key"> · master</em>
										) : null}
									</span>
									<input
										type="text"
										aria-label={`${label} metrics key`}
										defaultValue={key}
										placeholder="—"
										spellCheck={false}
										onBlur={(event) => {
											if (event.currentTarget.value !== key)
												setKey(side, event.currentTarget.value)
										}}
										onKeyDown={(event) => {
											if (event.key === "Enter") event.currentTarget.blur()
											if (event.key === "Escape") {
												event.currentTarget.value = key
												event.currentTarget.blur()
											}
										}}
									/>
								</label>
							)
						})}
					</metric-fields>
					<metrics-actions>
						<button type="button" onClick={() => updateMetrics("glyph")}>
							Update glyph
						</button>
						<button type="button" onClick={() => updateMetrics("font")}>
							Update all
						</button>
					</metrics-actions>
					{metricsResult === null ? null : (
						<p role="status">{metricsSummary(metricsResult)}</p>
					)}
				</inspector-section>
			)}

			<inspector-section
				data-accent={selectedPoint === undefined ? "false" : "true"}
			>
				<h2>Selection</h2>
				{selectedPoint === undefined ? (
					<p>Select an outline node to inspect its coordinates.</p>
				) : (
					<selection-details>
						<dl>
							<dt>Node</dt>
							<dd>#{selectedIndex + 1}</dd>
							<dt>X</dt>
							<dd>{selectedPoint.x}</dd>
							<dt>Y</dt>
							<dd>{selectedPoint.y}</dd>
							<dt>Incoming</dt>
							<dd>
								{selectedPoint.incoming === undefined
									? "—"
									: `${Math.round(selectedPoint.incoming.x)}, ${Math.round(selectedPoint.incoming.y)}`}
							</dd>
							<dt>Outgoing</dt>
							<dd>
								{selectedPoint.outgoing === undefined
									? "—"
									: `${Math.round(selectedPoint.outgoing.x)}, ${Math.round(selectedPoint.outgoing.y)}`}
							</dd>
						</dl>
						<node-mode role="group" aria-label="Node mode">
							<button
								type="button"
								aria-pressed={selectedPoint.mode === "soft"}
								onClick={() => {
									if (activeGlyphId === null) return
									workspace.font.actions.setNodeMode({
										masterId: activeMasterId,
										glyphId: activeGlyphId,
										pointId: selectedPoint.pointId,
										mode: "soft",
									})
								}}
							>
								Soft
							</button>
							<button
								type="button"
								aria-pressed={selectedPoint.mode === "hard"}
								onClick={() => {
									if (activeGlyphId === null) return
									workspace.font.actions.setNodeMode({
										masterId: activeMasterId,
										glyphId: activeGlyphId,
										pointId: selectedPoint.pointId,
										mode: "hard",
									})
								}}
							>
								Hard
							</button>
						</node-mode>
					</selection-details>
				)}
			</inspector-section>

			<inspector-section>
				<h2>Preview location</h2>
				<dl>
					{axes.flatMap((axis) => [
						<dt key={`${axis.id}:label`}>{axis.tag}</dt>,
						<dd key={`${axis.id}:value`}>
							{location[axis.id] ?? axis.default}
						</dd>,
					])}
				</dl>
			</inspector-section>

			<inspector-section data-status="true">
				<h2>Font validity</h2>
				<validity-card
					role="status"
					aria-live="polite"
					data-state={validation.ok ? "valid" : "invalid"}
				>
					<strong>
						{validation.ok ? "Ready to lower" : "Needs attention"}
					</strong>
					<span>
						{projectionIssueCount === 0
							? "No diagnostics"
							: `${projectionIssueCount} diagnostic${projectionIssueCount === 1 ? "" : "s"}`}
					</span>
				</validity-card>
			</inspector-section>
		</glyph-inspector>
	)
}

function metricsSummary(
	result: UpdateMetricsResult & { scope: "glyph" | "font" },
): string {
	const changed =
		result.changed.length === 0
			? result.scope === "glyph"
				? "Metrics already match their keys."
				: "Every keyed glyph already matches its keys."
			: `Updated ${result.changed.length} glyph${result.changed.length === 1 ? "" : "s"}.`
	if (result.issues.length === 0) return changed
	const unsupported = result.issues.filter(
		(issue) => issue.reason === "unsupported",
	).length
	return `${changed} ${result.issues.length} key${result.issues.length === 1 ? "" : "s"} could not be applied${unsupported === 0 ? "" : `, ${unsupported} in syntax create-font does not evaluate`}.`
}

function componentAlignmentLabel(alignment: {
	positions: boolean
	width: boolean
}): string {
	if (!alignment.positions) return "Placed by hand"
	return alignment.width ? "Aligned" : "Aligned, own width"
}
