import { copyFile, mkdir, readdir, unlink } from "node:fs/promises"
import { basename, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import type { FontPackageDescription } from "../src/font-package.ts"
import { buildProject } from "../src/build.ts"

// The standalone exporter keeps previous builds in each project's dist/static.
// Stage only the files reported by this batch, including any companion faces.
const { default: font }: { default: FontPackageDescription } = await import(
	pathToFileURL(resolve("dist/index.js")).href
)
const files = new Map<string, string>()
for (const root of [".", ...process.argv.slice(2)]) {
	const result = await buildProject(root, "otf", "auto")
	if (!result.ok)
		throw new Error(result.errors.map((e) => e.message).join("\n"))
	for (const path of result.outputs) {
		// Theia embeds the release version in its PostScript family. Keep the
		// import path stable while leaving the font's internal names intact.
		const file = basename(path)
		const split = file.indexOf("-")
		if (!file.startsWith(font.family) || split < 1)
			throw new Error("Expected a family and style in " + file)
		const name = font.family + file.slice(split)
		if (files.has(name)) throw new Error("Duplicate static font " + name)
		files.set(name, path)
	}
}

const dir = "dist/instances"
await mkdir(dir, { recursive: true })
for (const [name, path] of files) await copyFile(path, join(dir, name))
for (const name of await readdir(dir)) {
	if (name.endsWith(".otf") && !files.has(name)) await unlink(join(dir, name))
}
