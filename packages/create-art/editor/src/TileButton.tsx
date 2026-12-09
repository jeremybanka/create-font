import type { SpaElement } from "@atom.io/spa"
import type { JSX } from "@atom.io/spa/jsx-runtime"

import { omitProps } from "./jsx-utils.ts"
import css from "./TileButton.module.css"

export type TileButtonTone = "default" | "primary" | "danger"

export type TileButtonProps = Omit<JSX.IntrinsicElements["button"], "size"> &
	Readonly<{
		compact?: boolean
		iconOnly?: boolean
		tone?: TileButtonTone
	}>

export function TileButton(props: TileButtonProps): SpaElement {
	return (
		<tile-button className={css.class}>
			<button
				{...omitProps(props, "compact", "iconOnly", "tone")}
				data-compact={props.compact || undefined}
				data-icon-only={props.iconOnly || undefined}
				data-tone={props.tone ?? "default"}
				type={props.type ?? "button"}
			/>
		</tile-button>
	)
}
