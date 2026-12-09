import { describe, expect, it } from "vite-plus/test"

import { legacyFontNames } from "../src/legacy-names.ts"

describe("legacyFontNames", () => {
	it.each([
		["Regular", "Theia", "Regular"],
		["Italic", "Theia", "Italic"],
		["Bold", "Theia", "Bold"],
		["Bold Italic", "Theia", "Bold Italic"],
		["Medium", "Theia Medium", "Regular"],
		["Medium Italic", "Theia Medium", "Italic"],
		["Condensed Bold", "Theia Condensed Bold", "Regular"],
		["Regular Italic", "Theia", "Italic"],
	])("names %s as %s / %s", (style, family, subfamily) => {
		expect(legacyFontNames("Theia", style)).toEqual({ family, subfamily })
	})
})
