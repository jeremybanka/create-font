import { CurvatureCombControls } from "@create-art/editor"
import type { SpaElement } from "@atom.io/spa"
import { useGetter, useSetter } from "@atom.io/spa"

import css from "./CurvatureCombTile.module.css"
import type { EditorWorkspace } from "./editor-workspace.ts"

export function CurvatureCombTile(props: {
	readonly workspace: EditorWorkspace
}): SpaElement {
	const { ui } = props.workspace
	const getEditingTextIndex = useGetter(ui.editingTextIndex)
	const getEnabled = useGetter(ui.showCurvature)
	const getSize = useGetter(ui.curvatureGain)
	const getIntensity = useGetter(ui.curvatureOpacity)
	const getSide = useGetter(ui.curvatureSide)
	const setEnabled = useSetter(ui.showCurvature)
	const setSize = useSetter(ui.curvatureGain)
	const setIntensity = useSetter(ui.curvatureOpacity)
	const setSide = useSetter(ui.curvatureSide)
	return (
		<curvature-comb-tile className={css.class}>
			<CurvatureCombControls
				enabled={getEnabled()}
				disabledReason={
					getEditingTextIndex() === null
						? "Double-click a glyph to enter outline editing."
						: null
				}
				size={getSize()}
				intensity={getIntensity()}
				side={getSide()}
				onEnabledChange={setEnabled}
				onSizeChange={setSize}
				onIntensityChange={setIntensity}
				onSideChange={setSide}
			/>
		</curvature-comb-tile>
	)
}
