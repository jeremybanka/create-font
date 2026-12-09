/** Plain helpers for writing JSX attributes. */

/** A snapshot of `props` without `keys`, for forwarding with a JSX spread. */
export function omitProps<P extends object, K extends keyof P>(
	props: P,
	...keys: readonly K[]
): Omit<P, K> {
	const rest: Record<string, unknown> = {}
	for (const key of Object.keys(props))
		if (!(keys as readonly string[]).includes(key))
			rest[key] = (props as Record<string, unknown>)[key]
	return rest as Omit<P, K>
}

const UNITLESS =
	/^(?:aspect-ratio|column-count|columns|fill-opacity|flex|flex-grow|flex-shrink|font-weight|grid-(?:area|column|row)(?:-(?:end|start))?|line-height|opacity|order|orphans|scale|stroke-opacity|tab-size|widows|z-index|zoom)$/

export type StyleValue = string | number | false | null | undefined

/** Serialize a style record to the CSS string SPA expects. */
export function styleString(
	style: Readonly<Record<string, StyleValue>>,
): string {
	let css = ""
	for (const [name, value] of Object.entries(style)) {
		if (value == null || value === false || value === "") continue
		const property = name.startsWith("--")
			? name
			: name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
		const text =
			typeof value === "number" &&
			value !== 0 &&
			!property.startsWith("--") &&
			!UNITLESS.test(property)
				? `${value}px`
				: String(value)
		css += `${property}:${text};`
	}
	return css
}
