import { CurvatureCombControls } from "@create-art/editor"
import { useSetter, useValue } from "@atom.io/react"

import css from "./CurvatureCombTile.module.css"
import type { EditorWorkspace } from "./editor-workspace.ts"

export function CurvatureCombTile({
	workspace,
}: {
	readonly workspace: EditorWorkspace
}) {
	const editingTextIndex = useValue(workspace.ui.editingTextIndex)
	const enabled = useValue(workspace.ui.showCurvature)
	const size = useValue(workspace.ui.curvatureGain)
	const intensity = useValue(workspace.ui.curvatureOpacity)
	const side = useValue(workspace.ui.curvatureSide)
	const setEnabled = useSetter(workspace.ui.showCurvature)
	const setSize = useSetter(workspace.ui.curvatureGain)
	const setIntensity = useSetter(workspace.ui.curvatureOpacity)
	const setSide = useSetter(workspace.ui.curvatureSide)
	return (
		<curvature-comb-tile className={css.class}>
			<CurvatureCombControls
				enabled={enabled}
				disabledReason={
					editingTextIndex === null
						? "Double-click a glyph to enter outline editing."
						: null
				}
				size={size}
				intensity={intensity}
				side={side}
				onEnabledChange={setEnabled}
				onSizeChange={setSize}
				onIntensityChange={setIntensity}
				onSideChange={setSide}
			/>
		</curvature-comb-tile>
	)
}
