import atomIO from "@atom.io/eslint-plugin"
import parser from "@typescript-eslint/parser"
import type { Linter } from "eslint"

const config: Linter.Config[] = [
	{
		files: ["*.{ts,tsx}", "tests/**/*.ts", "webdvd/**/*.ts"],
		languageOptions: {
			parser,
			parserOptions: {
				ecmaFeatures: { jsx: true },
				ecmaVersion: "latest",
				projectService: true,
				sourceType: "module",
				tsconfigRootDir: import.meta.dirname,
			},
		},
		plugins: { "atom.io": atomIO },
		rules: {
			"atom.io/ban-use-effect": "error",
			"atom.io/exact-catch-types": "error",
			"atom.io/explicit-state-types": "error",
			"atom.io/explicit-transaction-types": "error",
			"atom.io/naming-convention": "error",
		},
	},
]

export default config
