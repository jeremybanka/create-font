import { resolve } from "node:path"

import { renderProjectSpecimen } from "create-font/specimen"
import "mondrian.pdf/vitest"
import { expect, it } from "vitest"

// The checked-in pages under __pdf_artifacts__/specimen are the font as it
// renders now. Running the tests locally redraws them; in CI a page that
// differs fails, so a change to the font lands with its new specimen.
it(`matches the checked-in specimen`, async () => {
	const pdf = await renderProjectSpecimen(resolve(import.meta.dirname, `..`))
	await expect(pdf).toMatchPdfArtifact(`specimen`, { resolution: 96 })
}, 120_000)
