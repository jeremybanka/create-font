/**
 * A font's semantic version, such as `0.4.0` or `0.4.0-beta.1`. Builds derive
 * `head.fontRevision`, the name ID 5 version string, and the unique ID from
 * it, and may add it to the family name.
 */
export interface FontVersion {
	readonly major: number
	readonly minor: number
	readonly patch: number
	readonly prerelease?: string
	readonly build?: string
	/** The version as written, e.g. `0.4.0-beta.1`. */
	readonly text: string
}

export type FontVersionResult =
	| { readonly ok: true; readonly value: FontVersion }
	| { readonly ok: false; readonly message: string }

const SEMVER =
	/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/u

/** `head.fontRevision` is 16.16 fixed point, so its integer part is signed 16-bit. */
const MAX_MAJOR = 32_767
const MAX_MINOR = 99
const MAX_PATCH = 9

/**
 * Parse a semantic version for a font. The revision encoding packs minor and
 * patch into three decimals (`minor × 10 + patch`), so minor is at most 99 and
 * patch at most 9; larger values are rejected rather than mis-ordered.
 */
export function parseFontVersion(text: string): FontVersionResult {
	const match = SEMVER.exec(text)
	if (match === null) {
		return {
			ok: false,
			message: `${JSON.stringify(text)} is not a semantic version such as "0.4.0".`,
		}
	}
	const major = Number(match[1])
	const minor = Number(match[2])
	const patch = Number(match[3])
	if (major > MAX_MAJOR) {
		return {
			ok: false,
			message: `Major version ${major} exceeds ${MAX_MAJOR}.`,
		}
	}
	if (minor > MAX_MINOR) {
		return {
			ok: false,
			message: `Minor version ${minor} exceeds ${MAX_MINOR}; head.fontRevision holds minor × 10 + patch in three decimals.`,
		}
	}
	if (patch > MAX_PATCH) {
		return {
			ok: false,
			message: `Patch version ${patch} exceeds ${MAX_PATCH}; head.fontRevision holds minor × 10 + patch in three decimals.`,
		}
	}
	return {
		ok: true,
		value: {
			major,
			minor,
			patch,
			...(match[4] === undefined ? {} : { prerelease: match[4] }),
			...(match[5] === undefined ? {} : { build: match[5] }),
			text,
		},
	}
}

/** The three-decimal part of the revision: `minor × 10 + patch`. */
function revisionDecimals(version: FontVersion): string {
	return String(version.minor * 10 + version.patch).padStart(3, "0")
}

/** `head.fontRevision`: 0.4.0 is 0.040 and 1.12.3 is 1.123. */
export function fontRevisionOf(version: FontVersion): number {
	return Number(`${version.major}.${revisionDecimals(version)}`)
}

/**
 * Name ID 5: `Version 0.040; 0.4.0`. The leading number matches
 * `head.fontRevision`; the full semantic version follows the semicolon.
 */
export function versionStringOf(version: FontVersion): string {
	return `Version ${version.major}.${revisionDecimals(version)}; ${version.text}`
}

/** The version as it appears in a family name, without build metadata. */
function familyVersion(version: FontVersion): string {
	return version.prerelease === undefined
		? `${version.major}.${version.minor}.${version.patch}`
		: `${version.major}.${version.minor}.${version.patch}-${version.prerelease}`
}

/**
 * The version in a PostScript name, which allows only letters and digits
 * here. Minor and patch take three digits, as in `head.fontRevision`, after
 * the major unless it is 0: 0.4.0 is `040`, 1.20.0 is `1200` and 12.0.0 is
 * `12000`, so different versions never run together. A prerelease follows
 * with its dots and hyphens dropped: 0.4.0-beta.1 is `040beta1`.
 */
function postScriptVersion(version: FontVersion): string {
	const revision = String(version.minor * 10 + version.patch).padStart(3, "0")
	const numeric = version.major === 0 ? revision : `${version.major}${revision}`
	return `${numeric}${(version.prerelease ?? "").replaceAll(/[^A-Za-z0-9]/gu, "")}`
}

export interface VersionedNamesInput {
	readonly family: string
	readonly fullName: string
	readonly postScriptName: string
	readonly typographicFamily: string
}

interface VersionedNames {
	readonly family: string
	readonly fullName: string
	readonly postScriptName: string
	readonly typographicFamily: string
}

export type VersionedNamesResult =
	| { readonly ok: true; readonly value: VersionedNames }
	| {
			readonly ok: false
			readonly field: keyof VersionedNamesInput
			readonly message: string
	  }

function insertAfterFamily(
	name: string,
	family: string,
	suffix: string,
): string | null {
	if (name === family) return `${family} ${suffix}`
	if (name.startsWith(`${family} `)) {
		return `${family} ${suffix}${name.slice(family.length)}`
	}
	return null
}

/**
 * Add the version to the family: "Theia" becomes "Theia 0.4.0", the legacy
 * family "Theia Medium" becomes "Theia 0.4.0 Medium", and the PostScript name
 * "Theia-Medium" becomes "Theia040-Medium", since PostScript names allow
 * only letters, digits, and hyphens. Each installed version is then its own
 * family, so releases can sit side by side.
 */
export function versionedFontNames(
	names: VersionedNamesInput,
	version: FontVersion,
): VersionedNamesResult {
	const suffix = familyVersion(version)
	const typographicFamily = `${names.typographicFamily} ${suffix}`
	const family = insertAfterFamily(
		names.family,
		names.typographicFamily,
		suffix,
	)
	if (family === null) {
		return {
			ok: false,
			field: "family",
			message: `The legacy family ${JSON.stringify(names.family)} must start with the typographic family ${JSON.stringify(names.typographicFamily)} to add the version to it.`,
		}
	}
	const fullName = insertAfterFamily(
		names.fullName,
		names.typographicFamily,
		suffix,
	)
	if (fullName === null) {
		return {
			ok: false,
			field: "fullName",
			message: `The full name ${JSON.stringify(names.fullName)} must start with the typographic family ${JSON.stringify(names.typographicFamily)} to add the version to it.`,
		}
	}
	const compact = postScriptVersion(version)
	const hyphen = names.postScriptName.indexOf("-")
	const postScriptName =
		hyphen === -1
			? `${names.postScriptName}${compact}`
			: `${names.postScriptName.slice(0, hyphen)}${compact}${names.postScriptName.slice(hyphen)}`
	return {
		ok: true,
		value: { family, fullName, postScriptName, typographicFamily },
	}
}

/**
 * Name ID 3, as fontmake writes it: `0.4.0;NONE;Theia040-Medium`. A vendor
 * ID shorter than four characters is padded with spaces only in the OS/2
 * tag, so `LF  ` appears here as `LF`.
 */
export function uniqueIdOf(
	version: FontVersion,
	vendorId: string,
	postScriptName: string,
): string {
	return `${version.text};${vendorId.trimEnd()};${postScriptName}`
}
