import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { deepStrictEqual } from "node:assert"
import { compileProject } from "../src/build.ts"

const output = "artifacts/hinting"
await mkdir(output, { recursive: true })
for (const face of ["segnavia", "segnavia-italic", "theia", "manufab"]) {
	const root = resolve("fonts", face)
	async function compile(
		format: "ttf" | "cff2",
		hinting: "none" | "auto" = "none",
	) {
		const result = await compileProject(root, format, hinting)
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		return result.bytes
	}
	const hinted = await compile("cff2", "auto")
	deepStrictEqual(hinted, await compile("cff2", "auto"))
	await writeFile(resolve(output, face + ".ttf"), await compile("ttf"))
	await writeFile(resolve(output, face + ".otf"), await compile("cff2"))
	await writeFile(resolve(output, face + "-hinted.otf"), hinted)
	console.log("Verified repeat build for", face)
}
