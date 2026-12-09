import type { SpaElement } from "@atom.io/spa"

import { TileCheckbox } from "./TileCheckbox.tsx"
import { TileNumericField } from "./TileNumericField.tsx"
import { TileSelect } from "./TileSelect.tsx"
import css from "./CurvatureCombControls.module.css"
import type { CurvatureSide } from "./curvature-comb.ts"

export interface CurvatureCombControlsProps {
	readonly enabled: boolean
	readonly disabledReason?: string | null
	readonly size: number
	readonly intensity: number
	readonly side: CurvatureSide
	readonly onEnabledChange: (enabled: boolean) => void
	readonly onSizeChange: (size: number) => void
	readonly onIntensityChange: (intensity: number) => void
	readonly onSideChange: (side: CurvatureSide) => void
}

/** Compact, shared control surface for product-local curvature-comb state. */
export function CurvatureCombControls(
	props: CurvatureCombControlsProps,
): SpaElement {
	const unavailable = (): boolean => (props.disabledReason ?? null) !== null
	const settingsDisabled = (): boolean => unavailable() || !props.enabled
	return (
		<curvature-comb-controls className={css.class}>
			<TileCheckbox
				label="Show curvature comb"
				checked={props.enabled}
				disabled={unavailable()}
				description={
					props.disabledReason ??
					(props.enabled
						? "Selected cubic contours are visualized on the canvas."
						: "Enable the diagnostic to adjust its appearance.")
				}
				onChange={(event) => props.onEnabledChange(event.currentTarget.checked)}
			/>
			<curvature-comb-fields>
				<TileNumericField
					label="Size"
					value={props.size}
					min={0.1}
					max={3}
					step={0.1}
					arrowStep={0.1}
					disabled={settingsDisabled()}
					description="0.1–3×"
					onCommit={(size) => props.onSizeChange(size)}
				/>
				<TileNumericField
					label="Intensity"
					value={Math.round(props.intensity * 100)}
					min={10}
					max={100}
					step={5}
					arrowStep={5}
					disabled={settingsDisabled()}
					description="10–100%"
					onCommit={(percent) => props.onIntensityChange(percent / 100)}
				/>
			</curvature-comb-fields>
			<TileSelect
				label="Direction"
				value={props.side}
				disabled={settingsDisabled()}
				description="Outer follows the product's exterior convention; open paths use Signed curvature."
				onChange={(event) =>
					props.onSideChange(event.currentTarget.value as CurvatureSide)
				}
			>
				<option value="outside">Outer</option>
				<option value="signed">Signed</option>
			</TileSelect>
		</curvature-comb-controls>
	)
}
