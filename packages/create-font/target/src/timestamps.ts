import type { OpenTypeTimestamp, VariableFont } from "./model.ts"
import { markVariableFontValidated } from "./proof.ts"

const MAX_TIMESTAMP = 0x7fff_ffff_ffff_ffffn

/**
 * Returns a validated-font view whose `head.created` and `head.modified` are
 * the given times, in seconds since the OpenType epoch (1904-01-01T00:00:00Z).
 */
export function withFontTimestamps(
	font: VariableFont,
	{ createdAt, modifiedAt }: { createdAt: bigint; modifiedAt: bigint },
): VariableFont {
	for (const timestamp of [createdAt, modifiedAt])
		if (timestamp < 0n || timestamp > MAX_TIMESTAMP)
			throw new RangeError(
				"Expected a non-negative signed 64-bit timestamp in the OpenType epoch.",
			)
	if (modifiedAt < createdAt)
		throw new RangeError("A font can't be modified before it was created.")
	const value = Object.freeze({
		...font,
		metadata: Object.freeze({
			...font.metadata,
			createdAt: createdAt as OpenTypeTimestamp,
			modifiedAt: modifiedAt as OpenTypeTimestamp,
		}),
	}) as VariableFont
	markVariableFontValidated(value)
	return value
}
