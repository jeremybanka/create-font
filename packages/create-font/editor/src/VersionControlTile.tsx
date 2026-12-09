import type { SpaElement } from "@atom.io/spa"
import type { GlyphId } from "@create-font/states"

import { FontDiffViewControl } from "./FontDiffViewControl.tsx"
import { SourceReviewSurface } from "@create-art/editor"
import css from "./VersionControlTile.module.css"
import {
	createFontSourceReviewAdapter,
	type EditorVersionControl,
} from "./version-control.ts"

export interface VersionControlTileProps {
	readonly diffView: boolean
	readonly onDiffViewChange: (enabled: boolean) => void
	readonly onReviewGlyph: (glyphId: GlyphId) => void
	readonly versionControl?: EditorVersionControl
}

/**
 * Font-owned tile wrapper. Shared review behavior receives a font navigation
 * adapter while Diff View remains explicitly coupled to glyph rendering here.
 */
export function VersionControlTile(props: VersionControlTileProps): SpaElement {
	const review = createFontSourceReviewAdapter((glyphId) =>
		props.onReviewGlyph(glyphId),
	)
	return (
		<version-control-tile className={css.class}>
			<SourceReviewSurface
				review={review}
				visualComparison={
					<FontDiffViewControl
						diffView={props.diffView}
						disabled={props.versionControl?.comparison === undefined}
						onDiffViewChange={(enabled) => props.onDiffViewChange(enabled)}
					/>
				}
				{...(props.versionControl === undefined
					? {}
					: { controller: props.versionControl })}
			/>
		</version-control-tile>
	)
}
