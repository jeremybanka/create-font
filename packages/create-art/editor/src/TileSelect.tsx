import type { Children, SpaElement } from "@atom.io/spa"
import { useId } from "@atom.io/spa"
import type { JSX } from "@atom.io/spa/jsx-runtime"

import { omitProps } from "./jsx-utils.ts"
import css from "./TileSelect.module.css"

export type TileSelectProps = Omit<
	JSX.IntrinsicElements["select"],
	"label" | "size"
> &
	Readonly<{
		description?: Children
		error?: Children
		label: Children
	}>

export function TileSelect(props: TileSelectProps): SpaElement {
	const generatedId = useId()
	const id = (): string => props.id ?? generatedId
	const annotated = (): boolean =>
		props.description !== undefined || props.error !== undefined
	return (
		<tile-select
			className={css.class}
			data-disabled={props.disabled || undefined}
		>
			<label htmlFor={id()}>
				<span>{props.label}</span>
				<select
					{...omitProps(props, "children", "description", "error", "label")}
					id={id()}
					aria-invalid={props.error === undefined ? undefined : true}
					aria-describedby={annotated() ? `${id()}-description` : undefined}
				>
					{props.children}
				</select>
			</label>
			{annotated() ? (
				<small
					id={`${id()}-description`}
					data-error={props.error === undefined ? undefined : true}
				>
					{props.error ?? props.description}
				</small>
			) : null}
		</tile-select>
	)
}
