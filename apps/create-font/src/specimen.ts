import {
	array,
	ascii,
	asciiTextString,
	createPdfObjectBuilder,
	dictionary,
	hexString,
	name,
	serializePdf,
	stream,
	type PdfCatalogDictionary,
	type PdfInfoDictionary,
	type PdfPageDictionary,
	type PdfPagesDictionary,
	type PdfReference,
} from "mondrian.pdf"

import {
	applyGsub,
	instantiateGlyph,
	type GlyphId,
	type InstantiatedPoint,
	type ShapingGlyph,
	type VariableFont,
} from "@create-font/target"

import { compileProject } from "./build.ts"

/**
 * A font's specimen: a cover with a weight waterfall and shaped sample text,
 * then every glyph at each end of every axis. Glyphs are drawn as paths from
 * the model the build serializes, evaluated at each location, so the
 * specimen shows the outlines and substitutions the font ships without
 * depending on how a PDF renderer handles variable fonts.
 *
 * The same font always produces the same bytes, so a checked-in rendering of
 * it changes only when the font does.
 */
export type SpecimenOptions = Readonly<{
	family: string
	version: string
}>

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN = 36
const CELL_WIDTH = 36
const CELL_HEIGHT = 44
const GRID_SIZE = 24
const GRID_COLUMNS = Math.floor((PAGE_WIDTH - 2 * MARGIN) / CELL_WIDTH)
const GRID_ROWS = Math.floor((PAGE_HEIGHT - 2 * MARGIN - 28) / CELL_HEIGHT)

const PANGRAM = `Sphinx of black quartz, judge my vow.`
const SAMPLES = [
	`ABCDEFGHIJKLMNOPQRSTUVWXYZ`,
	`abcdefghijklmnopqrstuvwxyz`,
	`0123456789 !?&@#$%*+-=/\\|_`,
	`<!-- --> => -> <= >= != === !== |> <>`,
	`[] () ~~> :: == <!-- <-> >>= <<=`,
] as const

type Location = Readonly<Record<string, number>>

/** Compile the font project at `root` and render its specimen PDF. */
export async function renderProjectSpecimen(root: string): Promise<Uint8Array> {
	const compiled = await compileProject(root)
	if (!compiled.ok)
		throw new Error(
			compiled.errors
				.map(({ code, message }) => `${code}: ${message}`)
				.join(`\n`),
		)
	return renderSpecimen(compiled.font, {
		family: compiled.family,
		version: compiled.version,
	})
}

export function renderSpecimen(
	font: VariableFont,
	options: SpecimenOptions,
): Uint8Array {
	const typesetter = new Typesetter(font)
	const defaults: Location = Object.fromEntries(
		font.axes.map((axis) => [String(axis.tag), Number(axis.default)]),
	)
	const pages: string[] = [cover(typesetter, font, options, defaults)]
	for (const location of gridLocations(font, defaults)) {
		const label = Object.entries(location)
			.map(([tag, value]) => `${tag} ${value}`)
			.join(`  `)
		const perPage = GRID_COLUMNS * GRID_ROWS
		for (let first = 0; first < font.glyphs.length; first += perPage) {
			const last = Math.min(first + perPage, font.glyphs.length) - 1
			pages.push(glyphGrid(typesetter, location, defaults, first, last, label))
		}
	}
	return serializePages(pages, `${options.family} ${options.version} specimen`)
}

/** Each axis at its minimum and maximum, the others at their defaults. */
function gridLocations(font: VariableFont, defaults: Location): Location[] {
	const locations = new Map<string, Location>()
	for (const axis of font.axes) {
		for (const value of [Number(axis.min), Number(axis.max)]) {
			const location = { ...defaults, [String(axis.tag)]: value }
			locations.set(JSON.stringify(location), location)
		}
	}
	return [...locations.values()]
}

function cover(
	typesetter: Typesetter,
	font: VariableFont,
	options: SpecimenOptions,
	defaults: Location,
): string {
	const operations: string[] = []
	let y = PAGE_HEIGHT - MARGIN - 56
	operations.push(typesetter.line(options.family, MARGIN, y, 64, defaults))
	y -= 28
	const ranges = font.axes
		.map((axis) => `${axis.tag} ${axis.min}-${axis.max}`)
		.join(`  `)
	operations.push(
		typesetter.line(
			`${options.version}  ${font.glyphs.length} glyphs  ${ranges}`,
			MARGIN,
			y,
			11,
			defaults,
		),
	)
	y -= 40
	for (const instance of font.instances) {
		const location: Location = Object.fromEntries(
			font.axes.map((axis, index) => [
				String(axis.tag),
				Number(instance.coordinates[index]),
			]),
		)
		operations.push(
			typesetter.line(String(instance.name), MARGIN, y + 20, 8, location),
			typesetter.line(PANGRAM, MARGIN, y, 17, location),
		)
		y -= 40
	}
	y -= 8
	for (const location of gridLocations(font, defaults)) {
		for (const sample of SAMPLES) {
			operations.push(typesetter.line(sample, MARGIN, y, 15, location))
			y -= 22
		}
		y -= 12
	}
	return operations.join(`\n`)
}

function glyphGrid(
	typesetter: Typesetter,
	location: Location,
	defaults: Location,
	first: number,
	last: number,
	label: string,
): string {
	const operations = [
		typesetter.line(
			`${label}  glyphs ${first}-${last}`,
			MARGIN,
			PAGE_HEIGHT - MARGIN - 10,
			9,
			defaults,
		),
		`0.8 G 0.25 w`,
	]
	const top = PAGE_HEIGHT - MARGIN - 28
	const scale = GRID_SIZE / typesetter.unitsPerEm
	const glyphs: string[] = []
	for (let glyph = first; glyph <= last; glyph++) {
		const index = glyph - first
		const x = MARGIN + (index % GRID_COLUMNS) * CELL_WIDTH
		const y = top - (Math.floor(index / GRID_COLUMNS) + 1) * CELL_HEIGHT
		operations.push(`${x} ${y} ${CELL_WIDTH} ${CELL_HEIGHT} re S`)
		const advance = typesetter.advance(glyph, location) * scale
		glyphs.push(
			typesetter.glyphPath(
				glyph,
				x + (CELL_WIDTH - advance) / 2,
				y + CELL_HEIGHT * 0.3,
				scale,
				location,
			),
		)
	}
	operations.push(`0 g`, fill(glyphs))
	return operations.join(`\n`)
}

/** Shapes and draws text with the font, at any location in its design space. */
class Typesetter {
	readonly unitsPerEm: number
	readonly #font: VariableFont
	readonly #cmap: ReadonlyMap<number, number>
	readonly #instances = new Map<string, ReturnType<typeof instantiateGlyph>>()

	constructor(font: VariableFont) {
		this.#font = font
		this.unitsPerEm = Number(font.metadata.unitsPerEm)
		this.#cmap = new Map(
			font.cmap.map((entry) => [Number(entry.codePoint), Number(entry.glyph)]),
		)
	}

	line(
		text: string,
		x: number,
		baseline: number,
		size: number,
		location: Location,
	): string {
		// One glyph per code point; the samples are plain text, so no grapheme
		// cluster spans more than one.
		const glyphs: ShapingGlyph[] = []
		for (let offset = 0; offset < text.length;) {
			const codePoint = text.codePointAt(offset)!
			const end = offset + (codePoint > 0xffff ? 2 : 1)
			glyphs.push({
				glyph: this.#cmap.get(codePoint) ?? 0,
				textStart: offset,
				textEnd: end,
			})
			offset = end
		}
		const shaped =
			this.#font.layout === undefined
				? glyphs
				: applyGsub(this.#font.layout, glyphs, { script: [`latn`, `DFLT`] })
		const scale = size / this.unitsPerEm
		const paths: string[] = []
		let pen = x
		for (const { glyph } of shaped) {
			paths.push(this.glyphPath(glyph, pen, baseline, scale, location))
			pen += this.advance(glyph, location) * scale
		}
		return fill(paths)
	}

	advance(glyph: number, location: Location): number {
		return this.#instance(glyph, location).advanceWidth
	}

	/** A glyph's contours as path construction operators, without a fill. */
	glyphPath(
		glyph: number,
		x: number,
		baseline: number,
		scale: number,
		location: Location,
	): string {
		return this.#instance(glyph, location)
			.contours.map((contour) => contourPath(contour, x, baseline, scale))
			.join(`\n`)
	}

	#instance(glyph: number, location: Location) {
		const key = `${glyph} ${JSON.stringify(location)}`
		let instance = this.#instances.get(key)
		if (instance === undefined) {
			instance = instantiateGlyph(this.#font, glyph as GlyphId, location)
			this.#instances.set(key, instance)
		}
		return instance
	}
}

/**
 * Fill many glyphs as one path. pdfium snaps a path that is a lone rectangle
 * to whole pixels without antialiasing, so a thin hyphen or underscore filled
 * on its own would render a full pixel thick. Glyphs never overlap here, so
 * the nonzero rule fills each as it would alone.
 */
function fill(paths: readonly string[]): string {
	const path = paths.filter((part) => part !== ``).join(`\n`)
	return path === `` ? `` : `${path}\nf`
}

/**
 * A TrueType contour as PDF path operators. Quadratic segments become cubic
 * ones, and an on-curve point is implied between consecutive off-curve
 * points, as TrueType specifies.
 */
function contourPath(
	contour: readonly InstantiatedPoint[],
	x: number,
	baseline: number,
	scale: number,
): string {
	if (contour.length === 0) return ``
	const point = (p: { x: number; y: number }) =>
		`${number(x + p.x * scale)} ${number(baseline + p.y * scale)}`
	const midpoint = (a: InstantiatedPoint, b: InstantiatedPoint) => ({
		x: (a.x + b.x) / 2,
		y: (a.y + b.y) / 2,
		onCurve: true,
	})
	// Start on an on-curve point, or on the one implied before the first.
	const firstOn = contour.findIndex((p) => p.onCurve)
	const points =
		firstOn === -1
			? [midpoint(contour.at(-1)!, contour[0]!), ...contour]
			: [...contour.slice(firstOn), ...contour.slice(0, firstOn)]
	const start = points[0]!
	const operations = [`${point(start)} m`]
	let current = start
	let control: InstantiatedPoint | undefined
	const curveTo = (end: { x: number; y: number }) => {
		const c = control!
		const c1 = {
			x: current.x + ((c.x - current.x) * 2) / 3,
			y: current.y + ((c.y - current.y) * 2) / 3,
		}
		const c2 = {
			x: end.x + ((c.x - end.x) * 2) / 3,
			y: end.y + ((c.y - end.y) * 2) / 3,
		}
		operations.push(`${point(c1)} ${point(c2)} ${point(end)} c`)
	}
	for (const next of [...points.slice(1), start]) {
		if (next.onCurve) {
			if (control === undefined) operations.push(`${point(next)} l`)
			else curveTo(next)
			current = next
			control = undefined
		} else if (control === undefined) {
			control = next
		} else {
			const implied = midpoint(control, next)
			curveTo(implied)
			current = implied
			control = next
		}
	}
	operations.push(`h`)
	return operations.join(`\n`)
}

function number(value: number): string {
	const rounded = Math.round(value * 1000) / 1000
	return Object.is(rounded, -0) ? `0` : String(rounded)
}

function serializePages(
	contents: readonly string[],
	title: string,
): Uint8Array {
	const objects = createPdfObjectBuilder()
	const pages = objects.reserve<PdfPagesDictionary>()
	const kids: PdfReference<PdfPageDictionary>[] = contents.map((content) =>
		objects.add(
			dictionary({
				Type: name(`Page`),
				Parent: pages.ref,
				MediaBox: array(0, 0, PAGE_WIDTH, PAGE_HEIGHT),
				Resources: dictionary({}),
				Contents: objects.add(stream({}, ascii(`${content}\n`))),
			}) satisfies PdfPageDictionary,
		),
	)
	pages.set(
		dictionary({
			Type: name(`Pages`),
			Kids: array(...kids),
			Count: kids.length,
		}) satisfies PdfPagesDictionary,
	)
	const root = objects.add(
		dictionary({
			Type: name(`Catalog`),
			Pages: pages.ref,
		}) satisfies PdfCatalogDictionary,
	)
	const info = objects.add(
		dictionary({
			Title: asciiTextString(title),
			Creator: asciiTextString(`create-font`),
			Producer: asciiTextString(`mondrian.pdf`),
		}) satisfies PdfInfoDictionary,
	)
	// A fixed ID keeps the bytes a function of the font alone.
	const id = hexString(new Uint8Array(16))
	return serializePdf(
		objects.build({ version: `1.7`, root, info, id: [id, id] }),
	)
}
