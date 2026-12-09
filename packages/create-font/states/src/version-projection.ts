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
 * A field the build derives from the font's version must be absent when the
 * font has one and present when it does not, so there is never a second
 * value to disagree with.
 */
export function authoredVersionField<Value>(
	version: FontVersion | null,
	value: Value | undefined,
	path: string,
	label: string,
): ProjectionResult<Value | null> {
	if (version !== null) {
		return value === undefined
			? projectionSuccess(null)
			: projectionFailure([
					projectionError(
						"font.version_field",
						path,
						`The font's version (${version.text}) sets ${label}; remove this value.`,
					),
				])
	}
	return value === undefined
		? projectionFailure([
				projectionError(
					"document.missing_field",
					path,
					`${label} is required when the font has no version.`,
				),
			])
		: projectionSuccess(value)
}

/**
 * The font's names as the build writes them: name IDs 3 and 5 come from the
 * version when there is one, and `versionInFamilyName` adds the version to
 * the family names.
 */
export function projectFontNames(
	names: EditorFontNamesSource,
	version: FontVersion | null,
	vendorId: string,
): ProjectionResult<FontNamesSource> {
	const uniqueId = authoredVersionField(
		version,
		names.uniqueId,
		"$.names.uniqueId",
		"The unique ID (name ID 3)",
	)
	const versionString = authoredVersionField(
		version,
		names.version,
		"$.names.version",
		"The version string (name ID 5)",
	)
	const errors = [
		...(uniqueId.ok ? [] : uniqueId.errors),
		...(versionString.ok ? [] : versionString.errors),
	]
	if (names.versionInFamilyName === true && version === null) {
		errors.push(
			projectionError(
				"font.version",
				"$.names.versionInFamilyName",
				"Adding the version to the family name requires a version, such as the version in the font's package.json.",
			),
		)
	}
	if (!uniqueId.ok || !versionString.ok || errors.length > 0) {
		return projectionFailure(errors)
	}

	const base = {
		family: names.family,
		subfamily: names.subfamily,
		fullName: names.fullName,
		postScriptName: names.postScriptName,
		typographicFamily: names.typographicFamily,
		typographicSubfamily: names.typographicSubfamily,
	}
	if (version === null) {
		return projectionSuccess({
			...base,
			uniqueId: uniqueId.value ?? "",
			version: versionString.value ?? "",
		})
	}
	let named = base
	if (names.versionInFamilyName === true) {
		const versioned = versionedFontNames(base, version)
		if (!versioned.ok) {
			return projectionFailure([
				projectionError(
					"font.version",
					`$.names.${versioned.field}`,
					versioned.message,
				),
			])
		}
		named = { ...base, ...versioned.value }
	}
	return projectionSuccess({
		...named,
		uniqueId: uniqueIdOf(version, vendorId, named.postScriptName),
		version: versionStringOf(version),
	})
}
