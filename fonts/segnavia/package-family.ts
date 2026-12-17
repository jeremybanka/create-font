import { copyFile, readFile, writeFile } from "node:fs/promises"

// The two projects share a release. Keep both files beside the stylesheet
// so a bundler resolves their URLs relative to the package.
const italic = "../segnavia-italic/dist"
const [upright, italicCss] = await Promise.all([
	readFile("dist/font.css", "utf8"),
	readFile(`${italic}/font.css`, "utf8"),
])
await Promise.all([
	...["ttf", "otf", "woff2"].map((extension) =>
		copyFile(
			`${italic}/segnavia-italic.${extension}`,
			`dist/Segnavia-Italic.${extension}`,
		),
	),
	copyFile(`${italic}/index.js`, "dist/italic.js"),
	copyFile(`${italic}/index.d.ts`, "dist/italic.d.ts"),
	writeFile(
		"dist/font.css",
		[
			upright,
			italicCss.replace("segnavia-italic.woff2", "Segnavia-Italic.woff2"),
		].join("\n"),
	),
])
