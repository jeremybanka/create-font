import type { SpaElement } from "@atom.io/spa"
import { useGetter } from "@atom.io/spa"

import type { EditorWorkspace } from "./editor-workspace.ts"
import css from "./KerningTile.module.css"
import { NumericInput } from "@create-art/editor"

export function KerningTile(props: {
	readonly workspace: EditorWorkspace
}): SpaElement {
	const workspace = props.workspace
	const getPair = useGetter(workspace.ui.activeKerningPair)
	const setKerningAndRestoreCanvas = (value: number | null): void => {
		workspace.actions.setActiveKerning(value)
		workspace.actions.restoreTextCanvasFocus()
	}
	const explicit = (): boolean => getPair()?.value != null
	return (
		<kerning-tile
			className={css.class}
			data-state={explicit() ? "explicit" : "absent"}
		>
			<kerning-heading>
				<span>Pair inspector</span>
				<status-dot
					aria-hidden="true"
					data-state={explicit() ? "explicit" : "absent"}
				/>
			</kerning-heading>
			{getPair() === null ? (
				<kerning-section>
					<h2>Pair</h2>
					<p>Place the text cursor between two glyphs to edit their kerning.</p>
				</kerning-section>
			) : (
				<>
					<kerning-section>
						<h2>Pair</h2>
						<dl>
							<dt>Left</dt>
							<dd>{getPair()?.left.slice(6)}</dd>
							<dt>Right</dt>
							<dd>{getPair()?.right.slice(6)}</dd>
							<dt>Status</dt>
							<dd role="status">
								Kerning: {explicit() ? "Explicit" : "Absent"}
							</dd>
						</dl>
					</kerning-section>

					<kerning-section data-accent={explicit() ? "true" : "false"}>
						<h2>Adjustment</h2>
						<kerning-field>
							<label>
								<span>Amount</span>
								<NumericInput
									aria-label="Kerning amount"
									value={getPair()?.value ?? 0}
									min={-32768}
									max={32767}
									step={1}
									arrowStep={1}
									onCommit={setKerningAndRestoreCanvas}
								/>
							</label>
							<button
								type="button"
								disabled={!explicit()}
								onClick={() => setKerningAndRestoreCanvas(null)}
							>
								Remove kerning
							</button>
						</kerning-field>
					</kerning-section>

					<kerning-section>
						<h2>Keyboard</h2>
						<p>
							⌥ + ←/→ nudges by 1; add Shift for 10 or Command/Control for 100.
						</p>
					</kerning-section>
				</>
			)}
		</kerning-tile>
	)
}
