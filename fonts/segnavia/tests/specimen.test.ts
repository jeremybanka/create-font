import { resolve } from "node:path"

import {
	renderProjectSpecimens,
	type SpecimenName,
	type Specimens,
} from "create-font/specimen"
import "mondrian.pdf/vitest"
import { beforeAll, describe, expect, it } from "vite-plus/test"

// The checked-in pages under __pdf_artifacts__ are the font as it renders
// now. Running the tests locally redraws them; in CI a page that differs
// fails, so a change to the font lands with its new specimens.
describe.each(["segnavia", "segnavia-italic"])(`%s specimens`, (project) => {
	let specimens: Specimens

	beforeAll(async () => {
		specimens = await renderProjectSpecimens(
			resolve(import.meta.dirname, `../..`, project),
			{
				theme: { color: `#d49862`, word: `Segnavia` },
			},
		)
	}, 120_000)

	const names: readonly SpecimenName[] = [
		`sample`,
		`pangram`,
		`nato`,
		`cicero`,
		`glyphs`,
	]
	it.each(names)(
		`match the checked-in %s specimen`,
		async (name) => {
			await expect(specimens[name]).toMatchPdfArtifact(
				project === "segnavia" ? name : `italic-${name}`,
				{ resolution: 96 },
			)
		},
		60_000,
	)
})
