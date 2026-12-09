import { resolve } from "node:path"

import spa from "@atom.io/spa/vite"
import { build } from "vite"

export async function buildBrowserApplication(
	outdir: string,
	options: Readonly<{
		development?: boolean
		workspaceSources?: boolean
	}> = {},
): Promise<void> {
	const packageRoot = resolve(import.meta.dirname, `..`)
	const publicRoot = resolve(packageRoot, `public`)
	const development = options.development ?? false
	const workspaceSources = options.workspaceSources ?? false

	await build({
		configFile: false,
		plugins: [spa()],
		define: {
			__CREATE_FONT_DEVELOPMENT__: JSON.stringify(development),
		},
		publicDir: false,
		resolve: workspaceSources
			? {
					alias: {
						"@create-font/editor/browser": resolve(
							packageRoot,
							`../../packages/create-font/editor/src/browser.ts`,
						),
					},
					conditions: [`development`],
				}
			: {},
		root: publicRoot,
		build: {
			assetsDir: ``,
			emptyOutDir: true,
			outDir: outdir,
			reportCompressedSize: false,
			rolldownOptions: {
				input: {
					glyphs: resolve(publicRoot, `glyphs/index.html`),
					index: resolve(publicRoot, `index.html`),
					info: resolve(publicRoot, `info/index.html`),
				},
				output: {
					assetFileNames: `[name].[ext]`,
					chunkFileNames: `chunks/[name]-[hash].js`,
					entryFileNames: `[name].js`,
				},
			},
		},
	})
}
