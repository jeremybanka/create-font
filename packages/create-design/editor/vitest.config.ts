import spa from "@atom.io/spa/vite"
import { defineConfig } from "vite-plus"

export default defineConfig({
	plugins: [spa()],
	test: {
		include: ["tests/**/*.test.{ts,tsx}"],
	},
})
