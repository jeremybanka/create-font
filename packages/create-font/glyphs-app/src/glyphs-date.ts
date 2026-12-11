import { createdAtOf, type ISO8601 } from "@create-font/states"
import { Temporal } from "@js-temporal/polyfill"

const GLYPHS_DATE =
	/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/u

/**
 * Glyphs' `date`, such as `2020-04-20 16:01:04 +0000`, as create-font's
 * createdAt, an ISO 8601 UTC time such as `2020-04-20T16:01:04Z`.
 */
export function createdAtOfGlyphsDate(text: string): ISO8601 | undefined {
	const match = GLYPHS_DATE.exec(text.trim())
	if (match === null) return undefined
	const [, date, time, offsetHours, offsetMinutes] = match
	try {
		return createdAtOf(
			Temporal.Instant.from(`${date}T${time}${offsetHours}:${offsetMinutes}`),
		)
	} catch {
		return undefined
	}
}

/** create-font's createdAt as Glyphs' `date`, in UTC. */
export function glyphsDateOf(createdAt: string): string {
	return `${createdAt.slice(0, 10)} ${createdAt.slice(11, 19)} +0000`
}
