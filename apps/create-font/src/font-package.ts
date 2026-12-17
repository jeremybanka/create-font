import type { VariableFont } from "@create-font/target"

/**
 * What a font package's `dist/` holds besides the font itself: an
 * `@font-face` stylesheet that bundlers resolve and hash like any other
 * asset, and a typed description of the font for code that sets features,
 * axes or fallback metrics.
 */
export type FontPackageFiles = Readonly<{
	css: string
	/** Lets TypeScript check `import "<package>/font.css"` on its own. */
	cssDts: string
	js: string
	dts: string
}>

export type FontPackageDescription = Readonly<{
	family: string
	version: string
	style: `normal` | `italic`
	monospaced: boolean
	axes: Readonly<
		Record<
			string,
			Readonly<{ name: string; min: number; default: number; max: number }>
		>
	>
	instances: readonly Readonly<{
		name: string
		coordinates: Readonly<Record<string, number>>
	}>[]
	features: readonly string[]
	metrics: Readonly<{
		unitsPerEm: number
		ascender: number
		descender: number
		lineGap: number
		capHeight: number
		xHeight: number
	}>
}>

export function describeFontPackage(
	font: VariableFont,
	bytes: Uint8Array,
	options: Readonly<{ family: string; version: string }>,
): FontPackageDescription {
	const axes = font.axes.filter((axis) => !axis.hidden)
	return {
		family: options.family,
		version: options.version,
		style: font.style.italic ? `italic` : `normal`,
		monospaced: font.style.monospaced,
		axes: Object.fromEntries(
			axes.map((axis) => [
				String(axis.tag),
				{
					name: String(axis.name),
					min: Number(axis.min),
					default: Number(axis.default),
					max: Number(axis.max),
				},
			]),
		),
		instances: font.instances.map((instance) => ({
			name: String(instance.name),
			coordinates: Object.fromEntries(
				font.axes.flatMap((axis, index) =>
					axis.hidden
						? []
						: [[String(axis.tag), Number(instance.coordinates[index])]],
				),
			),
		})),
		features: layoutFeatureTags(bytes),
		metrics: {
			unitsPerEm: Number(font.metadata.unitsPerEm),
			ascender: Number(font.metrics.ascender),
			descender: Number(font.metrics.descender),
			lineGap: Number(font.metrics.lineGap),
			capHeight: Number(font.metrics.capHeight),
			xHeight: Number(font.metrics.xHeight),
		},
	}
}

export function fontPackageFiles(
	description: FontPackageDescription,
	fontFile: string,
	weightClass: number,
): FontPackageFiles {
	const weight = description.axes[`wght`]
	const width = description.axes[`wdth`]
	const format = fontFile.endsWith(".woff2")
		? "woff2"
		: fontFile.endsWith(".otf")
			? "opentype"
			: "truetype"
	const css = [
		`@font-face {`,
		`\tfont-family: ${JSON.stringify(description.family)};`,
		`\tsrc: url(${JSON.stringify(`./${fontFile}`)}) format("${format}");`,
		`\tfont-weight: ${weight === undefined ? weightClass : `${weight.min} ${weight.max}`};`,
		...(width === undefined
			? []
			: [`\tfont-stretch: ${width.min}% ${width.max}%;`]),
		`\tfont-style: ${description.style};`,
		`\tfont-display: swap;`,
		`}`,
		``,
	].join(`\n`)
	const literal = JSON.stringify(description, null, `\t`)
	return {
		css,
		cssDts: `export {}\n`,
		js: `export default ${literal}\n`,
		dts: `declare const font: ${typeLiteral(description, ``)}\nexport default font\n`,
	}
}

/** A deeply readonly TypeScript type whose values are the literal values. */
function typeLiteral(value: unknown, indent: string): string {
	const inner = `${indent}\t`
	if (Array.isArray(value)) {
		if (value.length === 0) return `readonly []`
		return `readonly [\n${value.map((item) => `${inner}${typeLiteral(item, inner)},`).join(`\n`)}\n${indent}]`
	}
	if (typeof value === `object` && value !== null) {
		const entries = Object.entries(value)
		if (entries.length === 0) return `{}`
		return `{\n${entries
			.map(
				([key, item]) =>
					`${inner}readonly ${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${typeLiteral(item, inner)}`,
			)
			.join(`\n`)}\n${indent}}`
	}
	return JSON.stringify(value)
}

/**
 * The distinct GSUB and GPOS feature tags in a built font, sorted.
 *
 * @internal Exported for implementation tests.
 */
export function layoutFeatureTags(bytes: Uint8Array): readonly string[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const tag = (offset: number) =>
		String.fromCharCode(...bytes.subarray(offset, offset + 4))
	const tables = new Map<string, number>()
	const numTables = view.getUint16(4)
	for (let index = 0; index < numTables; index++) {
		const record = 12 + index * 16
		tables.set(tag(record), view.getUint32(record + 8))
	}
	const tags = new Set<string>()
	for (const name of [`GSUB`, `GPOS`]) {
		const table = tables.get(name)
		if (table === undefined) continue
		const featureList = table + view.getUint16(table + 6)
		const count = view.getUint16(featureList)
		for (let index = 0; index < count; index++)
			tags.add(tag(featureList + 2 + index * 6))
	}
	return [...tags].toSorted()
}
