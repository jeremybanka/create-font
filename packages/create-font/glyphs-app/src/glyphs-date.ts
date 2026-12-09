import { createdAtOf } from "@create-font/states"

const GLYPHS_DATE =
	/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/u

/**
 * Glyphs' `date`, such as `2020-04-20 16:01:04 +0000`, as create-font's
 * createdAt, an ISO 8601 UTC time such as `2020-04-20T16:01:04Z`.
 */
export function createdAtOfGlyphsDate(text: string): string | undefined {
	const match = GLYPHS_DATE.exec(text.trim())
	if (match === null) return undefined
	const [year, month, day, hour, minute, second, offsetHours, offsetMinutes] = [
		1, 2, 3, 4, 5, 6, 8, 9,
	].map((group) => Number(match[group]))
	const offset =
		(match[7] === "-" ? -1 : 1) * (offsetHours! * 60 + offsetMinutes!) * 60_000
	const utc =
		Date.UTC(year!, month! - 1, day!, hour!, minute!, second!) - offset
	return Number.isNaN(utc) ? undefined : createdAtOf(new Date(utc))
}

/** create-font's createdAt as Glyphs' `date`, in UTC. */
export function glyphsDateOf(createdAt: string): string {
	return `${createdAt.slice(0, 10)} ${createdAt.slice(11, 19)} +0000`
}
