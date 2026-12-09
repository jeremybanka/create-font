import type { Children, SpaElement } from "@atom.io/spa"
import { useId } from "@atom.io/spa"

import { NumericInput, type NumericInputProps } from "./NumericInput.tsx"
import { omitProps } from "./jsx-utils.ts"
import css from "./TileNumericField.module.css"

export type TileNumericFieldProps = Omit<NumericInputProps, "aria-label"> &
	Readonly<{
		description?: Children
		disabled?: boolean
		error?: Children
		id?: string
		label: Children
	}>

export function TileNumericField(props: TileNumericFieldProps): SpaElement {
	const generatedId = useId()
	const id = (): string => props.id ?? generatedId
	const annotated = (): boolean =>
		props.description !== undefined || props.error !== undefined
	return (
		<tile-numeric-field
			className={css.class}
			data-disabled={props.disabled || undefined}
		>
			<label htmlFor={id()}>
				<span>{props.label}</span>
				<NumericInput
					{...omitProps(props, "description", "error", "label")}
					id={id()}
					aria-label={
						typeof props.label === "string" ? props.label : "Numeric value"
					}
					{...(annotated()
						? { "aria-describedby": `${id()}-description` }
						: {})}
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
		</tile-numeric-field>
	)
}
