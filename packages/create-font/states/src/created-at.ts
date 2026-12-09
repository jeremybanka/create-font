/** Seconds from the OpenType epoch, 1904-01-01, to the Unix epoch. */
export const OPENTYPE_EPOCH_OFFSET = 2_082_844_800n

const CREATED_AT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/u

export type CreatedAtResult =
	| { readonly ok: true; readonly value: bigint }
	| { readonly ok: false; readonly message: string }

/**
 * Reads a font's creation time, an ISO 8601 UTC time to the second such as
 * `2020-04-20T16:01:04Z`, as seconds since the OpenType epoch.
 */
export function parseCreatedAt(text: string): CreatedAtResult {
	const match = CREATED_AT.exec(text)
	const milliseconds = match === null ? Number.NaN : Date.parse(text)
	// Date.parse rolls over impossible dates such as February 30.
	if (
		match === null ||
		Number.isNaN(milliseconds) ||
		new Date(milliseconds).toISOString() !== text.replace("Z", ".000Z")
	)
		return {
			ok: false,
			message: `Expected a UTC time such as 2020-04-20T16:01:04Z, not "${text}".`,
		}
	const seconds = BigInt(milliseconds / 1000) + OPENTYPE_EPOCH_OFFSET
	if (seconds < 0n)
		return { ok: false, message: `${text} is before 1904, the OpenType epoch.` }
	return { ok: true, value: seconds }
}

/** The ISO 8601 UTC time, to the second, of a JavaScript date. */
export function createdAtOf(date: Date): string {
	return date.toISOString().replace(/\.\d{3}Z$/u, "Z")
}
