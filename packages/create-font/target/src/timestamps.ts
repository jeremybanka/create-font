import type { OpenTypeTimestamp, VariableFont } from "./model.ts"
import { markVariableFontValidated } from "./proof.ts"

const MAX_TIMESTAMP = 0x7fff_ffff_ffff_ffffn

/**
 * Returns a validated-font view whose `head.created` and `head.modified` are
 * `timestamp`, in seconds since the OpenType epoch (1904-01-01T00:00:00Z).
 */
export function withFontTimestamps(
	font: VariableFont,
	timestamp: bigint,
): VariableFont {
	if (timestamp < 0n || timestamp > MAX_TIMESTAMP) {
		throw new RangeError(
			"Expected a non-negative signed 64-bit timestamp in the OpenType epoch.",
		)
	}
	const value = Object.freeze({
		...font,
		metadata: Object.freeze({
			...font.metadata,
			createdAt: timestamp as OpenTypeTimestamp,
			modifiedAt: timestamp as OpenTypeTimestamp,
		}),
	}) as VariableFont
	markVariableFontValidated(value)
	return value
}
