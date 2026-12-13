export const SOURCE_FORMAT_CONTRACT_VERSION = 1 as const
export const SOURCE_FORMAT_DPRINT_RANGE = ">=0.55.2 <0.67.0" as const
/** @deprecated Use SOURCE_FORMAT_DPRINT_RANGE when checking compatibility. */
export const SOURCE_FORMAT_DPRINT_VERSION = "0.66.3" as const
export const SOURCE_FORMAT_JSON_PLUGIN_VERSION = "0.28.3" as const
export const SOURCE_FORMAT_FEA_PLUGIN_VERSION = "0.1.1" as const

export const sourceFormatConfiguration = Object.freeze({
	indentWidth: 2,
	lineWidth: 80,
	newLineKind: "lf",
	useTabs: true,
} as const)

export const sourceFormatJsonConfiguration = Object.freeze({
	...sourceFormatConfiguration,
	"array.preferSingleLine": true,
	"object.preferSingleLine": true,
	"packageJson.applyConventions": true,
} as const)

/**
 * Whether a path names a package manifest, whose member order is kept. dprint
 * orders its top-level fields by package.json convention.
 */
export function isPackageManifestPath(filePath: string): boolean {
	return /(?:^|[\\/])package\.json$/u.test(filePath)
}

export const sourceFormatFeaConfiguration = Object.freeze({
	...sourceFormatConfiguration,
	useTabs: false,
} as const)

export type SourceJsonValue =
	| null
	| boolean
	| number
	| string
	| readonly SourceJsonValue[]
	| { readonly [key: string]: SourceJsonValue }

/**
 * Produce the semantic seed supplied to dprint. Object names are recursively
 * sorted while array order, JSON string escaping, and finite number spellings
 * remain authored facts. Negative zero is retained explicitly.
 *
 * With `sortKeys: false`, object member order is an authored fact too. A
 * package manifest needs that: Node and TypeScript take the first matching
 * condition in `exports`, so `types` has to stay ahead of `default`.
 */
export function stringifySourceJson(
	value: SourceJsonValue,
	options: Readonly<{ sortKeys?: boolean }> = {},
): string {
	if (value === null) return "null"
	if (typeof value === "boolean") return value ? "true" : "false"
	if (typeof value === "number") {
		if (!Number.isFinite(value)) {
			throw new TypeError("Source JSON numbers must be finite.")
		}
		return Object.is(value, -0) ? "-0" : JSON.stringify(value)
	}
	if (typeof value === "string") return JSON.stringify(value)
	if (Array.isArray(value)) {
		return `[${value.map((item) => stringifySourceJson(item, options)).join(",")}]`
	}
	const record = value as { readonly [key: string]: SourceJsonValue }
	const keys = Object.keys(record)
	return `{${(options.sortKeys === false ? keys : keys.sort())
		.map(
			(key) =>
				`${JSON.stringify(key)}:${stringifySourceJson(record[key] ?? null, options)}`,
		)
		.join(",")}}`
}
