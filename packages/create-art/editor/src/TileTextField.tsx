import type { Children, SpaElement } from "@atom.io/spa"
import { useId } from "@atom.io/spa"
import type { JSX } from "@atom.io/spa/jsx-runtime"

import { omitProps } from "./jsx-utils.ts"
import css from "./TileTextField.module.css"

export type TileTextFieldProps = Omit<
	JSX.IntrinsicElements["input"],
	"children" | "label" | "size"
> &
	Readonly<{
		description?: Children
		error?: Children
		label: Children
	}>

export function TileTextField(props: TileTextFieldProps): SpaElement {
	const generatedId = useId()
	const id = (): string => props.id ?? generatedId
	const annotated = (): boolean =>
		props.description !== undefined || props.error !== undefined
	return (
		<tile-text-field
			className={css.class}
			data-disabled={props.disabled || undefined}
		>
			<label htmlFor={id()}>
				<span>{props.label}</span>
				<input
					{...omitProps(props, "description", "error", "label")}
					id={id()}
					aria-invalid={props.error === undefined ? undefined : true}
					aria-describedby={annotated() ? `${id()}-description` : undefined}
				/>
			</label>
			{annotated() ? (
				<small
					id={`${id()}-description`}
					data-error={props.error === undefined ? undefined : true}
				>
					{props.error ?? props.description}
				</small>
			) : null}
		</tile-text-field>
	)
}
