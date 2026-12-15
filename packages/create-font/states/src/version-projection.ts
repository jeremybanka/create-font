import type { FontNamesSource } from "@create-font/target"

import {
	type FontVersion,
	uniqueIdOf,
	versionedFontNames,
	versionStringOf,
} from "./font-version.ts"
import {
	projectionError,
	projectionFailure,
	projectionSuccess,
} from "./projection.ts"
import type { EditorFontNamesSource, ProjectionResult } from "./types.ts"

/**
 * The font's names as the build writes them: name IDs 3 and 5 come from the
 * version, and `versionInFamilyName` adds the version to the family names.
 */
export function projectFontNames(
	names: EditorFontNamesSource,
	version: FontVersion,
): ProjectionResult<FontNamesSource> {
	const { vendorId, versionInFamilyName, ...authored } = names
	let named = authored
	if (versionInFamilyName === true) {
		const versioned = versionedFontNames(named, version)
		if (!versioned.ok) {
			return projectionFailure([
				projectionError(
					"font.version",
					`$.names.${versioned.field}`,
					versioned.message,
				),
			])
		}
		named = { ...named, ...versioned.value }
	}
	return projectionSuccess({
		...named,
		uniqueId: uniqueIdOf(version, vendorId, named.postScriptName),
		version: versionStringOf(version),
	})
}
