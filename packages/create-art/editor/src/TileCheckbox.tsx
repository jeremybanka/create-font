import type { Children, SpaElement } from "@atom.io/spa"
import { useId } from "@atom.io/spa"
import type { JSX } from "@atom.io/spa/jsx-runtime"

import { omitProps } from "./jsx-utils.ts"
import css from "./TileCheckbox.module.css"

export type TileCheckboxProps = Omit<
	JSX.IntrinsicElements["input"],
	"children" | "label" | "size" | "type"
> &
	Readonly<{
		description?: Children
		label: Children
	}>

export function TileCheckbox(props: TileCheckboxProps): SpaElement {
	const generatedId = useId()
	const id = (): string => props.id ?? generatedId
	return (
		<tile-checkbox
			className={css.class}
			data-disabled={props.disabled || undefined}
		>
			<label htmlFor={id()}>
				<input
					{...omitProps(props, "description", "label")}
					id={id()}
					type="checkbox"
					aria-describedby={
						props.description === undefined ? undefined : `${id()}-description`
					}
				/>
				<span>{props.label}</span>
			</label>
			{props.description === undefined ? null : (
				<small id={`${id()}-description`}>{props.description}</small>
			)}
		</tile-checkbox>
	)
}
