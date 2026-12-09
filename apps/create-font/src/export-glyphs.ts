import {
	mkdir,
	readFile,
	readdir,
	rename,
	rm,
	writeFile,
} from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"

import {
	exportGlyphsSource,
	GLYPHS_INTERCHANGE_DIRECTORY,
	readGlyphsInterchangeFiles,
	type GlyphsExportDiagnostic,
} from "@create-font/glyphs-app"

import { loadEditorFontSourceDirectory } from "./source-service.ts"

async function collectFiles(
	root: string,
	directory: string,
): Promise<Map<string, string>> {
	const files = new Map<string, string>()
	for (const entry of await readdir(directory, { withFileTypes: true }).catch(
		() => [],
	)) {
		const absolute = join(directory, entry.name)
		if (entry.isDirectory())
			for (const [path, text] of await collectFiles(root, absolute))
				files.set(path, text)
		else if (entry.isFile() && entry.name.endsWith(`.json`))
			files.set(
				relative(root, absolute).split(sep).join(`/`),
				await readFile(absolute, `utf8`),
			)
	}
	return files
}

export interface ExportedGlyphsFile {
	readonly path: string
	readonly warnings: readonly GlyphsExportDiagnostic[]
}

/**
 * Write a font project imported from Glyphs.app back to a `.glyphs` file,
 * combining its create-font source with the Glyphs interchange kept beside it.
 */
export async function exportGlyphsProject(
	projectRoot: string,
	outPath: string,
): Promise<ExportedGlyphsFile> {
	const source = await loadEditorFontSourceDirectory(projectRoot)
	const interchange = readGlyphsInterchangeFiles(
		await collectFiles(
			projectRoot,
			join(projectRoot, GLYPHS_INTERCHANGE_DIRECTORY),
		),
	)
	const featureFiles = new Map<string, string>()
	const featurePath = interchange.font.featurePath
	if (featurePath !== undefined) {
		const text = await readFile(join(projectRoot, featurePath), `utf8`).catch(
			() => undefined,
		)
		if (text !== undefined) featureFiles.set(featurePath, text)
	}
	const { text, warnings } = exportGlyphsSource({
		source,
		featureFiles,
		interchange,
	})
	const destination = resolve(outPath)
	await mkdir(dirname(destination), { recursive: true })
	const temporary = `${destination}.${process.pid}.tmp`
	try {
		await writeFile(temporary, text, `utf8`)
		await rename(temporary, destination)
	} catch (error) {
		await rm(temporary, { force: true })
		throw error
	}
	return { path: destination, warnings }
}
