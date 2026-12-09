import spa from "@atom.io/spa/vite"
import { defineConfig } from "vite-plus"

export default defineConfig({
	plugins: [spa()],
	test: {
		exclude: [`tests/**/*.e2e.test.ts`],
		include: [`tests/**/*.test.ts`],
		testTimeout: 15_000,
	},
})
