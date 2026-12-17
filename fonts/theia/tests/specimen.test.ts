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
describe(`Theia's specimens`, () => {
	let specimens: Specimens

	beforeAll(async () => {
		specimens = await renderProjectSpecimens(
			resolve(import.meta.dirname, `..`),
			{
				theme: { color: `#c9a59c`, word: `Selenogenesis` },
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
			await expect(specimens[name]).toMatchPdfArtifact(name, { resolution: 96 })
		},
		60_000,
	)
})
