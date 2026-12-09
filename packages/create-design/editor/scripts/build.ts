import { rm } from "node:fs/promises"
import { resolve } from "node:path"

import spa from "@atom.io/spa/vite"
import { build } from "vite"

const packageRoot = resolve(import.meta.dirname, "..")
const outdir = resolve(packageRoot, "dist/browser")
await rm(resolve(packageRoot, "dist"), { force: true, recursive: true })
await build({
	configFile: false,
	plugins: [spa()],
	define: { "process.env.NODE_ENV": JSON.stringify("production") },
	build: {
		emptyOutDir: true,
		lib: {
			cssFileName: "editor",
			entry: resolve(packageRoot, "src/browser.ts"),
			fileName: "editor",
			formats: ["es"],
		},
		minify: true,
		outDir: outdir,
		reportCompressedSize: false,
		// HarfBuzz's universal wrapper dynamically imports this only in Node.
		// Keep it external in this browser-only build so Vite does not shim it.
		rolldownOptions: { external: ["module"] },
		sourcemap: true,
		target: "es2024",
	},
})
