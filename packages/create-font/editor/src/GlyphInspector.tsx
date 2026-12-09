import type { SpaElement } from "@atom.io/spa"
import { useGetter } from "@atom.io/spa"

import type { EditorWorkspace } from "./editor-workspace.ts"
import css from "./GlyphInspector.module.css"
import { NumericInput } from "@create-art/editor"

export interface GlyphInspectorProps {
	readonly workspace: EditorWorkspace
}

export function GlyphInspector(props: GlyphInspectorProps): SpaElement {
	const workspace = props.workspace
	const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
	const getActiveMasterId = useGetter(workspace.ui.activeMasterId)
	const getGlyph = useGetter(workspace.ui.activeGlyphSource)
	const getMaster = useGetter(workspace.ui.activeMaster)
	const getLayer = useGetter(workspace.ui.activeLayer)
	const getContourCount = useGetter(workspace.ui.activeContourCount)
	const getPointIds = useGetter(workspace.ui.activePointIds)
	const getSelectedNode = useGetter(workspace.ui.selectedNode)
	const getValidation = useGetter(workspace.ui.validation)
	const getLocation = useGetter(workspace.ui.previewLocation)
	const getAxes = useGetter(workspace.font.selectors.editorAxesSource)
	const validity = (): "valid" | "invalid" =>
		getValidation().ok ? "valid" : "invalid"
	const selectedOrdinal = (): number => {
		const node = getSelectedNode()
		return node === null ? 0 : getPointIds().indexOf(node.pointId) + 1
	}
	const handleLabel = (
		handle: Readonly<{ x: number; y: number }> | undefined,
	): string =>
		handle === undefined
			? "—"
			: `${Math.round(handle.x)}, ${Math.round(handle.y)}`
	const diagnosticsLabel = (): string => {
		const count = getValidation().issueCount
		return count === 0
			? "No diagnostics"
			: `${count} diagnostic${count === 1 ? "" : "s"}`
	}
	const setWidth = (advanceWidth: number): void => {
		const glyphId = getActiveGlyphId()
		if (getLayer() === null || glyphId === null) return
		workspace.font.actions.setHorizontalMetrics({
			masterId: getActiveMasterId(),
			glyphId,
			advanceWidth,
		})
	}
	const setLeftSideBearing = (leftSideBearing: number): void => {
		const glyphId = getActiveGlyphId()
		if (glyphId === null) return
		workspace.font.silo.setState(
			workspace.font.selectors.leftSideBearing,
			[getActiveMasterId(), glyphId],
			leftSideBearing,
		)
	}
	const setRightSideBearing = (rightSideBearing: number): void => {
		const glyphId = getActiveGlyphId()
		if (glyphId === null) return
		workspace.font.silo.setState(
			workspace.font.selectors.rightSideBearing,
			[getActiveMasterId(), glyphId],
			rightSideBearing,
		)
	}
	const setSelectedNodeMode = (mode: "soft" | "hard"): void => {
		const glyphId = getActiveGlyphId()
		const node = getSelectedNode()
		if (glyphId === null || node === null) return
		workspace.font.actions.setNodeMode({
			masterId: getActiveMasterId(),
			glyphId,
			pointId: node.pointId,
			mode,
		})
	}

	return (
		<glyph-inspector className={css.class}>
			<inspector-heading>
				<span>Inspector</span>
				<status-dot data-state={validity()} />
			</inspector-heading>

			<inspector-section>
				<h2>Layer</h2>
				<dl>
					<dt>Glyph</dt>
					<dd>{getGlyph()?.name ?? "—"}</dd>
					<dt>Master</dt>
					<dd>{getMaster()?.name ?? "—"}</dd>
					<dt>Contours</dt>
					<dd>{getContourCount()}</dd>
					<dt>Points</dt>
					<dd>{getPointIds().length}</dd>
				</dl>
				{getLayer() === null ? null : (
					<metric-fields>
						<label>
							<span>Width</span>
							<NumericInput
								aria-label="Glyph width"
								value={getLayer()?.advanceWidth ?? 0}
								min={0}
								max={65_535}
								onCommit={setWidth}
							/>
						</label>
						<label>
							<span>LSB</span>
							<NumericInput
								aria-label="Left side bearing"
								value={getLayer()?.leftSideBearing ?? 0}
								min={-32_768}
								max={32_767}
								onCommit={setLeftSideBearing}
							/>
						</label>
						<label>
							<span>RSB</span>
							<NumericInput
								aria-label="Right side bearing"
								value={getLayer()?.rightSideBearing ?? 0}
								min={-(getLayer()?.xMax ?? 0)}
								max={65_535 - (getLayer()?.xMax ?? 0)}
								onCommit={setRightSideBearing}
							/>
						</label>
					</metric-fields>
				)}
			</inspector-section>

			<inspector-section
				data-accent={getSelectedNode() === null ? "false" : "true"}
			>
				<h2>Selection</h2>
				{getSelectedNode() === null ? (
					<p>Select an outline node to inspect its coordinates.</p>
				) : (
					<selection-details>
						<dl>
							<dt>Node</dt>
							<dd>#{selectedOrdinal()}</dd>
							<dt>X</dt>
							<dd>{getSelectedNode()?.x}</dd>
							<dt>Y</dt>
							<dd>{getSelectedNode()?.y}</dd>
							<dt>Incoming</dt>
							<dd>{handleLabel(getSelectedNode()?.incoming)}</dd>
							<dt>Outgoing</dt>
							<dd>{handleLabel(getSelectedNode()?.outgoing)}</dd>
						</dl>
						<node-mode role="group" aria-label="Node mode">
							<button
								type="button"
								aria-pressed={getSelectedNode()?.mode === "soft"}
								onClick={() => setSelectedNodeMode("soft")}
							>
								Soft
							</button>
							<button
								type="button"
								aria-pressed={getSelectedNode()?.mode === "hard"}
								onClick={() => setSelectedNodeMode("hard")}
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
					{(getAxes() ?? []).flatMap((axis) => [
						<dt key={`${axis.id}:label`}>{axis.tag}</dt>,
						<dd key={`${axis.id}:value`}>
							{getLocation()[axis.id] ?? axis.default}
						</dd>,
					])}
				</dl>
			</inspector-section>

			<inspector-section data-status="true">
				<h2>Font validity</h2>
				<validity-card role="status" aria-live="polite" data-state={validity()}>
					<strong>
						{getValidation().ok ? "Ready to lower" : "Needs attention"}
					</strong>
					<span>{diagnosticsLabel()}</span>
				</validity-card>
			</inspector-section>
		</glyph-inspector>
	)
}
