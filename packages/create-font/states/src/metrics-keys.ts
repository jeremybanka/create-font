/**
 * Glyphs metrics keys.
 *
 * A key is a glyph name (`H`), or a formula after `=`: a glyph name (`=H`),
 * its opposite side (`=|H`), the glyph's own opposite side (`=|`), a number
 * (`=40`), or one of those with one arithmetic step (`=H+10`, `=|n*0.5`).
 * Keys this subset cannot read, such as measurement heights (`=H@200`), are
 * reported as unsupported and never applied.
 */

import type { EditorMetricsKeys } from "./types.ts"

export type MetricsKeySide = keyof EditorMetricsKeys

export type MetricsKeyTerm =
	| Readonly<{ kind: "number"; value: number }>
	| Readonly<{
			kind: "glyph"
			/** Undefined for the glyph's own opposite side, `=|`. */
			name?: string
			opposite: boolean
	  }>

export interface ParsedMetricsKey {
	readonly term: MetricsKeyTerm
	readonly operation?: Readonly<{
		operator: "+" | "-" | "*" | "/"
		operand: number
	}>
}

const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)`
const NAME = String.raw`[A-Za-z_.][A-Za-z0-9_.-]*?`
const FORMULA = new RegExp(
	String.raw`^(?:(${NUMBER})|(\|)?(${NAME})?)\s*(?:([+\-*/])\s*(${NUMBER}))?$`,
	"u",
)

export function parseMetricsKey(text: string): ParsedMetricsKey | null {
	const trimmed = text.trim()
	if (trimmed.length === 0) return null
	if (!trimmed.startsWith("="))
		return /^[A-Za-z_.][A-Za-z0-9_.-]*$/u.test(trimmed)
			? { term: { kind: "glyph", name: trimmed, opposite: false } }
			: null
	const match = FORMULA.exec(trimmed.slice(1).trim())
	if (match === null) return null
	const [, number, bar, name, operator, operand] = match
	let term: MetricsKeyTerm
	if (number !== undefined) term = { kind: "number", value: Number(number) }
	else if (bar === undefined && name === undefined) return null
	else
		term = {
			kind: "glyph",
			...(name === undefined ? {} : { name }),
			opposite: bar !== undefined,
		}
	if (operator === undefined) return { term }
	const value = Number(operand)
	if (operator === "/" && value === 0) return null
	return {
		term,
		operation: {
			operator: operator as "+" | "-" | "*" | "/",
			operand: value,
		},
	}
}

/** Glyph names a key reads; empty for numbers and the glyph's own sides. */
export function metricsKeyReferences(text: string): readonly string[] {
	const parsed = parseMetricsKey(text)
	return parsed?.term.kind === "glyph" && parsed.term.name !== undefined
		? [parsed.term.name]
		: []
}

export interface MetricsKeyMeasure {
	readonly leftSideBearing: number
	readonly rightSideBearing: number
	readonly advanceWidth: number
}

/**
 * The value a key gives one side, rounded to a whole unit, or null when the
 * key is unsupported or names a glyph with no measure.
 */
export function evaluateMetricsKey(
	text: string,
	side: MetricsKeySide,
	self: MetricsKeyMeasure,
	measure: (name: string) => MetricsKeyMeasure | undefined,
): number | null {
	const parsed = parseMetricsKey(text)
	if (parsed === null) return null
	let value: number
	const { term } = parsed
	if (term.kind === "number") value = term.value
	else {
		if (term.name === undefined && (!term.opposite || side === "width"))
			return null
		const source = term.name === undefined ? self : measure(term.name)
		if (source === undefined) return null
		const read: MetricsKeySide =
			side === "width"
				? "width"
				: term.opposite
					? side === "left"
						? "right"
						: "left"
					: side
		value =
			read === "width"
				? source.advanceWidth
				: read === "left"
					? source.leftSideBearing
					: source.rightSideBearing
	}
	const { operation } = parsed
	if (operation !== undefined)
		value =
			operation.operator === "+"
				? value + operation.operand
				: operation.operator === "-"
					? value - operation.operand
					: operation.operator === "*"
						? value * operation.operand
						: value / operation.operand
	return Number.isFinite(value) ? Math.round(value) : null
}

/** The keys in force for one layer: the layer's own, then the glyph's. */
export function layerMetricsKeys(
	glyphKeys: EditorMetricsKeys | undefined,
	layerKeys: EditorMetricsKeys | undefined,
): EditorMetricsKeys {
	return { ...glyphKeys, ...layerKeys }
}
