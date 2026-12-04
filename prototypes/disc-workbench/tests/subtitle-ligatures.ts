import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { defaultSubtitleStyle } from "../project.ts"
import { subtitleBitmap } from "../subtitle-authoring.ts"

const directory = await mkdtemp(join(tmpdir(), "disc-ligature-test-"))
try {
	const style = {
		...defaultSubtitleStyle,
		size: 32,
		outlineWidth: 1.5,
		backgroundOpacity: 0,
	}
	const render = (line: string) =>
		subtitleBitmap(directory, { start: 0, end: 1, lines: [line] }, style)
	const [standard, encoded, unjoined] = await Promise.all([
		render("fi"),
		render("\uFB01"),
		render("f\u200Ci"),
	])
	assert.deepEqual(
		standard,
		encoded,
		"the font's fi substitution matches its fi glyph",
	)
	assert.notDeepEqual(
		standard,
		unjoined,
		"a non-joiner prevents the substitution",
	)
	console.log(
		"PASS standard ligatures survive rasterization into DVD subpictures",
	)
} finally {
	await rm(directory, { recursive: true, force: true })
}
