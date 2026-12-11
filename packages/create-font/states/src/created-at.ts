import { Temporal } from "@js-temporal/polyfill"

/**
 * An ISO 8601 UTC time to the second, such as `2020-04-20T16:01:04Z`: how
 * create-font writes a font's createdAt.
 */
export type ISO8601 = string & { __brand: `ISO8601` }

/** Seconds from the OpenType epoch, 1904-01-01, to the Unix epoch. */
export const OPENTYPE_EPOCH_OFFSET = 2_082_844_800n

const CREATED_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u

export type CreatedAtResult =
	| { readonly ok: true; readonly value: bigint }
	| { readonly ok: false; readonly message: string }

/**
 * Reads a font's creation time, an ISO 8601 UTC time to the second such as
 * `2020-04-20T16:01:04Z`, as seconds since the OpenType epoch.
 */
export function parseCreatedAt(text: string): CreatedAtResult {
	const invalid = {
		ok: false,
		message: `Expected a UTC time such as 2020-04-20T16:01:04Z, not "${text}".`,
	} as const
	if (!CREATED_AT.test(text)) return invalid
	let instant: Temporal.Instant
	try {
		// Rejects impossible dates such as February 30.
		instant = Temporal.Instant.from(text)
	} catch {
		return invalid
	}
	// Temporal reads second 60 as second 59; only the time as written counts.
	if (createdAtOf(instant) !== text) return invalid
	const seconds =
		instant.epochNanoseconds / 1_000_000_000n + OPENTYPE_EPOCH_OFFSET
	if (seconds < 0n)
		return { ok: false, message: `${text} is before 1904, the OpenType epoch.` }
	return { ok: true, value: seconds }
}

/**
 * The ISO 8601 UTC time of an instant, truncated to the second. A `Date` is
 * converted explicitly; an invalid one throws a RangeError.
 */
export function createdAtOf(time: Temporal.Instant | Date): ISO8601 {
	const instant =
		time instanceof Date
			? Temporal.Instant.fromEpochMilliseconds(time.getTime())
			: time
	return instant.toString({ smallestUnit: "second" }) as ISO8601
}
