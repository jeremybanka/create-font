import type { SpaElement } from "@atom.io/spa"
import {
	SourceReviewSurface,
	type SourceReviewAdapter,
} from "@create-art/editor"

import type { DesignTileContext } from "./design-tile-registry.ts"
import type { DesignSourceReviewChange } from "./design-version-control.ts"
import css from "./DesignVersionControlTile.module.css"

const KIND_LABELS: Readonly<Record<string, string>> = {
	artboard: "Artboard",
	asset: "Asset inventory and binary files",
	"asset-index": "Asset inventory",
	document: "Document details",
	object: "Design object",
	palette: "Palette",
	project: "Project format",
	structure: "Coordinated design structure",
}

function designChangeKindLabel(kind: string): string {
	return KIND_LABELS[kind] ?? kind.replaceAll("-", " ")
}

function createDesignSourceReviewAdapter(
	context: Pick<
		DesignTileContext,
		"canReviewSourceChange" | "reviewSourceChange"
	>,
): SourceReviewAdapter<DesignSourceReviewChange> {
	return {
		canReview: (change) => context.canReviewSourceChange?.(change) ?? false,
		review: (change) => context.reviewSourceChange?.(change),
		reviewLabel: (change) =>
			`Review ${designChangeKindLabel(change.kind)}: ${change.label}`,
	}
}

export function DesignVersionControlTile(props: {
	readonly context: DesignTileContext
}): SpaElement {
	return (
		<design-version-control-tile className={css.class}>
			<SourceReviewSurface
				review={createDesignSourceReviewAdapter(props.context)}
				renderChange={(change) =>
					`${change.label} · ${designChangeKindLabel(change.kind)}`
				}
				{...(props.context.versionControl === undefined
					? {}
					: { controller: props.context.versionControl })}
			/>
		</design-version-control-tile>
	)
}
