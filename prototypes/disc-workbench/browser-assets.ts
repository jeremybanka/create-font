import { build } from "@voidzero-dev/vite-plus-core"
import { fileURLToPath } from "node:url"

export async function buildEditorAssets() {
	const bundle = await build({
		configFile: false,
		publicDir: false,
		logLevel: "warn",
		root: import.meta.dirname,
		define: { "process.env.NODE_ENV": JSON.stringify("production") },
		build: {
			write: false,
			chunkSizeWarningLimit: 1000,
			lib: {
				entry: fileURLToPath(new URL("./editor.ts", import.meta.url)),
				formats: ["es"],
				fileName: () => "editor.js",
				cssFileName: "devtools",
			},
		},
	})
	const outputs = (Array.isArray(bundle) ? bundle : [bundle]).flatMap(
		(result) => ("output" in result ? result.output : []),
	)
	if (!outputs.some((item) => item.fileName === "editor.js"))
		throw new Error("Expected a browser editor bundle")
	return new Map(
		outputs.map((item) => [
			`/editor-assets/${item.fileName}`,
			{
				body: item.type === "chunk" ? item.code : item.source,
				type:
					item.type === "chunk"
						? "text/javascript; charset=utf-8"
						: "text/css; charset=utf-8",
			},
		]),
	)
}
