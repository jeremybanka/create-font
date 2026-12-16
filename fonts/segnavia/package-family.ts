import { copyFile, readFile, writeFile } from "node:fs/promises"

// The two projects share a release. Keep both files beside the stylesheet
// so a bundler resolves their URLs relative to the package.
const italic = "../segnavia-italic/dist"
const styles = await Promise.all(
	["dist", italic].map((dir) => readFile(`${dir}/font.css`, "utf8")),
)
const file = "Segnavia-Italic.ttf"
await Promise.all([
	copyFile(`${italic}/segnavia-italic.ttf`, `dist/${file}`),
	copyFile(`${italic}/index.js`, "dist/italic.js"),
	copyFile(`${italic}/index.d.ts`, "dist/italic.d.ts"),
	writeFile(
		"dist/font.css",
		styles.join("\n").replace("segnavia-italic.ttf", file),
	),
])
