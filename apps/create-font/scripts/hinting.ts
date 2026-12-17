import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { deepStrictEqual } from "node:assert"
import { serializeVariableFont } from "@create-font/target"
import { compileProject } from "../src/build.ts"
import { staticFiles } from "../src/static-otf.ts"
import { encodeWoff2 } from "../src/woff2.ts"

const output = "artifacts/hinting"
await mkdir(output, { recursive: true })
for (const face of ["segnavia", "segnavia-italic", "theia", "manufab"]) {
	const root = resolve("fonts", face)
	const ttf = await compileProject(root, "ttf")
	if (!ttf.ok) throw new Error(JSON.stringify(ttf.errors))
	await writeFile(resolve(output, face + ".ttf"), ttf.bytes)
	const result = await compileProject(root, "cff2")
	if (!result.ok) throw new Error(JSON.stringify(result.errors))
	const { font, version, bytes } = result
	const hinted = serializeVariableFont(font, { hinting: "auto" })
	deepStrictEqual(hinted, serializeVariableFont(font, { hinting: "auto" }))
	await writeFile(resolve(output, face + ".otf"), bytes)
	await writeFile(resolve(output, face + "-hinted.otf"), hinted)
	await writeFile(
		resolve(output, face + "-hinted.woff2"),
		await encodeWoff2(hinted),
	)
	const cuts = await staticFiles(font, version, "auto")
	deepStrictEqual(cuts, await staticFiles(font, version, "auto"))
	for (const { file, bytes } of cuts)
		await writeFile(
			resolve(output, "static-" + file.replace(/\.otf$/, "-hinted.otf")),
			bytes,
		)
	for (const { file, bytes } of await staticFiles(font, version, "none"))
		await writeFile(resolve(output, "static-" + file), bytes)
	console.log(
		"Verified repeat build for",
		face,
		"and",
		cuts.length,
		"static styles",
	)
}
