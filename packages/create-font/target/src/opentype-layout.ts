import type { OpenTypeLayout } from "./layout.ts"
import type { VariableFont } from "./model.ts"
import { markVariableFontValidated } from "./proof.ts"

/** Returns a validated-font view carrying a resolved OpenType layout. */
export function withVariableFontLayout(
	font: VariableFont,
	layout: OpenTypeLayout,
): VariableFont {
	const value = Object.freeze({ ...font, layout }) as VariableFont
	markVariableFontValidated(value)
	return value
}
