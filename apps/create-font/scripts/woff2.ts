import { deepStrictEqual } from "node:assert"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { compileProject } from "../src/build.ts"
import { describeFontPackage, fontPackageFiles } from "../src/font-package.ts"
import { encodeWoff2 } from "../src/woff2.ts"
import { writeTestFont } from "../tests/test-font.ts"

async function proof(root: string, name: string, hinting: "none" | "auto") {
	const compiled = await compileProject(root, "cff2", hinting)
	if (!compiled.ok) throw new Error(JSON.stringify(compiled.errors))
	const { font, bytes } = compiled
	const web = await encodeWoff2(bytes)
	deepStrictEqual(web, await encodeWoff2(bytes))
	const dir = resolve("artifacts/woff2", hinting, name)
	await mkdir(dir, { recursive: true })
	await writeFile(join(dir, name + ".otf"), bytes)
	await writeFile(join(dir, name + ".woff2"), web)
	const files = fontPackageFiles(
		describeFontPackage(font, bytes, compiled),
		name + ".woff2",
		Number(font.style.weightClass),
	)
	await writeFile(join(dir, "font.css"), files.css)
	console.log(name, hinting, bytes.length, web.length)
}

const fixture = await mkdtemp(join(tmpdir(), "woff2-layout-"))
try {
	await writeTestFont(fixture)
	await writeFile(
		join(fixture, "kerning.json"),
		JSON.stringify([{ left: "glyph:A", right: "glyph:V", value: -80 }]),
	)
	await proof(fixture, "layout", "none")
} finally {
	await rm(fixture, { recursive: true, force: true })
}

for (const name of ["manufab", "segnavia", "segnavia-italic", "theia"]) {
	for (const hinting of ["none", "auto"] as const)
		await proof(resolve("fonts", name), name, hinting)
}
