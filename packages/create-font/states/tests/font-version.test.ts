import { describe, expect, it } from "vite-plus/test"

import {
	fontRevisionOf,
	parseFontVersion,
	uniqueIdOf,
	versionedFontNames,
	versionStringOf,
	type FontVersion,
} from "../src/font-version.ts"
import { projectFontNames } from "../src/version-projection.ts"

function version(text: string): FontVersion {
	const parsed = parseFontVersion(text)
	if (!parsed.ok) throw new Error(parsed.message)
	return parsed.value
}

const theiaNames = {
	family: "Theia Medium",
	subfamily: "Regular",
	fullName: "Theia Medium",
	postScriptName: "Theia-Medium",
	typographicFamily: "Theia",
	typographicSubfamily: "Medium",
}
const theiaSourceNames = { ...theiaNames, vendorId: "NONE" }

describe("parseFontVersion", () => {
	it("reads semantic versions with prerelease and build metadata", () => {
		expect(version("0.4.0-beta.1+sha.5114f85")).toEqual({
			major: 0,
			minor: 4,
			patch: 0,
			prerelease: "beta.1",
			build: "sha.5114f85",
			text: "0.4.0-beta.1+sha.5114f85",
		})
	})

	it.each(["0.4", "v0.4.0", "0.04.0", "1.0.0-", ""])("rejects %j", (text) => {
		expect(parseFontVersion(text).ok).toBe(false)
	})

	it("rejects versions the revision cannot order", () => {
		expect(parseFontVersion("0.100.0")).toMatchObject({ ok: false })
		expect(parseFontVersion("0.4.10")).toMatchObject({ ok: false })
		expect(parseFontVersion("32768.0.0")).toMatchObject({ ok: false })
		expect(parseFontVersion("32767.99.9").ok).toBe(true)
	})
})

describe("revision and version string", () => {
	it.each([
		["0.4.0", 0.04, "Version 0.040; 0.4.0"],
		["0.4.1", 0.041, "Version 0.041; 0.4.1"],
		["1.12.3", 1.123, "Version 1.123; 1.12.3"],
		["2.0.0-beta.1", 2, "Version 2.000; 2.0.0-beta.1"],
	])("encodes %s", (text, revision, versionString) => {
		expect(fontRevisionOf(version(text))).toBe(revision)
		expect(versionStringOf(version(text))).toBe(versionString)
	})

	it("keeps releases in order", () => {
		const ordered = ["0.4.0", "0.4.1", "0.4.9", "0.5.0", "0.10.0", "1.0.0"]
		const revisions = ordered.map((text) => fontRevisionOf(version(text)))
		expect(revisions).toEqual(revisions.toSorted((a, b) => a - b))
		expect(new Set(revisions).size).toBe(ordered.length)
	})
})

describe("versionedFontNames", () => {
	it("adds the version after the typographic family", () => {
		expect(versionedFontNames(theiaNames, version("0.4.0"))).toEqual({
			ok: true,
			value: {
				family: "Theia 0.4.0 Medium",
				fullName: "Theia 0.4.0 Medium",
				postScriptName: "Theia040-Medium",
				typographicFamily: "Theia 0.4.0",
			},
		})
	})

	it("keeps prerelease tags and drops build metadata", () => {
		const result = versionedFontNames(theiaNames, version("0.5.0-beta.2+abc"))
		expect(result).toMatchObject({
			ok: true,
			value: {
				typographicFamily: "Theia 0.5.0-beta.2",
				postScriptName: "Theia050beta2-Medium",
			},
		})
	})

	it("keeps versions apart in the PostScript name", () => {
		const postScriptName = (text: string) => {
			const result = versionedFontNames(theiaNames, version(text))
			return result.ok ? result.value.postScriptName : result.message
		}
		expect(
			["0.4.0", "1.20.0", "12.0.0", "1.2.3", "10.2.3"].map(postScriptName),
		).toEqual([
			"Theia040-Medium",
			"Theia1200-Medium",
			"Theia12000-Medium",
			"Theia1023-Medium",
			"Theia10023-Medium",
		])
	})

	it("needs the legacy names to start with the typographic family", () => {
		expect(
			versionedFontNames(
				{ ...theiaNames, family: "Other Medium" },
				version("0.4.0"),
			),
		).toMatchObject({ ok: false, field: "family" })
	})

	it("builds the unique ID from the version, vendor, and PostScript name", () => {
		expect(uniqueIdOf(version("0.4.0"), "NONE", "Theia040-Medium")).toBe(
			"0.4.0;NONE;Theia040-Medium",
		)
	})

	it("leaves a short vendor ID's padding out of the unique ID", () => {
		expect(uniqueIdOf(version("0.4.0"), "LF  ", "Theia040-Medium")).toBe(
			"0.4.0;LF;Theia040-Medium",
		)
	})
})

describe("projectFontNames", () => {
	it("derives name IDs 3 and 5 from the version", () => {
		const result = projectFontNames(
			{ ...theiaSourceNames, versionInFamilyName: true },
			version("0.4.0"),
		)
		expect(result).toMatchObject({
			ok: true,
			value: {
				family: "Theia 0.4.0 Medium",
				uniqueId: "0.4.0;NONE;Theia040-Medium",
				version: "Version 0.040; 0.4.0",
			},
		})
		expect(result.ok && "versionInFamilyName" in result.value).toBe(false)
		expect(result.ok && "vendorId" in result.value).toBe(false)
	})

	it("keeps the family without versionInFamilyName", () => {
		expect(projectFontNames(theiaSourceNames, version("0.4.0"))).toMatchObject({
			ok: true,
			value: {
				typographicFamily: "Theia",
				uniqueId: "0.4.0;NONE;Theia-Medium",
			},
		})
	})

	it("reports names that cannot take the version", () => {
		expect(
			projectFontNames(
				{ ...theiaSourceNames, fullName: "Other", versionInFamilyName: true },
				version("0.4.0"),
			),
		).toMatchObject({
			ok: false,
			errors: [{ code: "font.version", path: "$.names.fullName" }],
		})
	})
})
