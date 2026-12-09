import spa from "@atom.io/spa/vite"
import { defineConfig } from "vite-plus"

export default defineConfig({
	plugins: [spa()],
	test: {
		fileParallelism: false,
		include: [`tests/**/*.e2e.test.ts`],
		testTimeout: 30_000,
	},
})
