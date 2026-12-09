import type { Children, SpaElement } from "@atom.io/spa"

import css from "./TileButtonGroup.module.css"

export function TileButtonGroup(
	props: Readonly<{
		"aria-label": string
		children: Children
		compact?: boolean
	}>,
): SpaElement {
	return (
		<tile-button-group
			className={css.class}
			role="group"
			aria-label={props["aria-label"]}
			data-compact={props.compact || undefined}
		>
			{props.children}
		</tile-button-group>
	)
}
