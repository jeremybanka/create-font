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
 * A font's standard specimens, each its own PDF:
 *
 * - `sample`: a Wikipedia-style sample, the theme word in the theme color
 *   over the alphabet and figures, on grey;
 * - `pangram`: "The five boxing wizards jump quickly." at each named instance;
 * - `nato`: the NATO phonetic alphabet;
 * - `cicero`: Rackham's 1914 translation of the passage of Cicero that
 *   Lorem ipsum comes from;
 * - `glyphs`: every glyph at each end of every axis.
 *
 * Glyphs are drawn as paths from the model the build serializes, evaluated at
 * each location, so the specimens show the outlines and substitutions the font
 * ships without depending on how a PDF renderer handles variable fonts. Text
 * is shaped with GSUB but not GPOS, so it shows no kerning or mark
 * positioning.
 *
 * The same font always produces the same bytes, so a checked-in rendering of
 * a specimen changes only when the font does.
 */
export type Specimens = Readonly<Record<SpecimenName, Uint8Array>>

export type SpecimenName = `sample` | `pangram` | `nato` | `cicero` | `glyphs`

/** The font developer's choices for the Wikipedia-style sample. */
export type SpecimenTheme = Readonly<{
	/** A `#rrggbb` color for the sample's lower band. */
	color: string
	/** The sample word, right-aligned in grey under the letter pairs. */
	word: string
}>

export type SpecimenOptions = Readonly<{
	family: string
	version: string
	theme: SpecimenTheme
}>

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN = 36
const CELL_WIDTH = 36
const CELL_HEIGHT = 44
const GRID_SIZE = 24
const GRID_COLUMNS = Math.floor((PAGE_WIDTH - 2 * MARGIN) / CELL_WIDTH)
const GRID_ROWS = Math.floor((PAGE_HEIGHT - 2 * MARGIN - 28) / CELL_HEIGHT)

/** Width of the text specimens, whose height follows their content. */
const SPECIMEN_WIDTH = 720
const TEXT = `0.13 g`
const CAPTION = `0.45 g`
const PANGRAM = `The five boxing wizards jump quickly.`

const NATO = [
	`Alfa`,
	`Bravo`,
	`Charlie`,
	`Delta`,
	`Echo`,
	`Foxtrot`,
	`Golf`,
	`Hotel`,
	`India`,
	`Juliett`,
	`Kilo`,
	`Lima`,
	`Mike`,
	`November`,
	`Oscar`,
	`Papa`,
	`Quebec`,
	`Romeo`,
	`Sierra`,
	`Tango`,
	`Uniform`,
	`Victor`,
	`Whiskey`,
	`X-ray`,
	`Yankee`,
	`Zulu`,
] as const

/**
 * De finibus bonorum et malorum 1.10.32-33, translated by H. Rackham for the
 * 1914 Loeb edition, as quoted by Wikipedia's article on Lorem ipsum.
 */
const CICERO = [
	`But I must explain to you how all this mistaken idea of reprobating pleasure and extolling pain arose. To do so, I will give you a complete account of the system and expound the teachings of the great explorer of the truth, the master-builder of human happiness. No one rejects, dislikes or avoids pleasure itself, because it is pleasure, but because those who do not know how to pursue pleasure rationally encounter extremely painful consequences. Nor again is there anyone who loves or pursues or desires to obtain pain of itself, because it is pain, but occasionally circumstances occur in which toil and pain can procure him some great pleasure. To take a trivial example, which of us ever undertakes laborious physical exercise, except to obtain some advantage? But who has any right to find fault with a man who chooses to enjoy a pleasure that has no annoying consequences, or one who avoids a pain that produces no resultant pleasure?`,
	`On the other hand, we denounce with righteous indignation and dislike men who are so beguiled and demoralized by the charms of pleasure of the moment, so blinded by desire, that they cannot foresee the pain and trouble that are bound to ensue; and equal blame belongs to those who fail in their duty through weakness of will, which is the same as saying through shrinking from toil and pain. These cases are perfectly simple and easy to distinguish. In a free hour, when our power of choice is untrammeled and nothing prevents us from being what we like best, every pleasure is welcomed and every pain avoided. But in certain circumstances and owing to the claims of duty or the obligations of business it will frequently occur that pleasures must be repudiated and annoyances accepted. The wise man, therefore, always holds in these matters to this principle of selection: he rejects pleasures to secure other greater pleasures, or else he endures pains to avoid worse pains.`,
] as const

const CICERO_SOURCE = `Cicero, De finibus bonorum et malorum 1.10.32\u201333, translated by H. Rackham (1914)`

type Location = Readonly<Record<string, number>>

type Page = Readonly<{ width: number; height: number; content: string }>

/** Compile the font project at `root` and render its specimens. */
export async function renderProjectSpecimens(
	root: string,
	options: Readonly<{ theme: SpecimenTheme }>,
): Promise<Specimens> {
	const compiled = await compileProject(root)
	if (!compiled.ok)
		throw new Error(
			compiled.errors
				.map(({ code, message }) => `${code}: ${message}`)
				.join(`\n`),
		)
	return renderSpecimens(compiled.font, {
		family: compiled.family,
		version: compiled.version,
		theme: options.theme,
	})
}

export function renderSpecimens(
	font: VariableFont,
	options: SpecimenOptions,
): Specimens {
	const typesetter = new Typesetter(font)
	const defaults: Location = Object.fromEntries(
		font.axes.map((axis) => [String(axis.tag), Number(axis.default)]),
	)
	const regular = regularLocation(font, defaults)
	const title = (name: SpecimenName) =>
		`${options.family} ${options.version} ${name}`
	return {
		sample: serializePages(
			[sample(typesetter, font, options, regular)],
			title(`sample`),
		),
		pangram: serializePages(
			[pangram(typesetter, font, defaults)],
			title(`pangram`),
		),
		nato: serializePages([nato(typesetter, regular)], title(`nato`)),
		cicero: serializePages([cicero(typesetter, regular)], title(`cicero`)),
		glyphs: serializePages(
			glyphPages(typesetter, font, defaults),
			title(`glyphs`),
		),
	}
}

function instanceLocation(
	font: VariableFont,
	instance: VariableFont[`instances`][number],
): Location {
	return Object.fromEntries(
		font.axes.map((axis, index) => [
			String(axis.tag),
			Number(instance.coordinates[index]),
		]),
	)
}

/** The Regular instance's location, or the default one without it. */
function regularLocation(font: VariableFont, defaults: Location): Location {
	const instance = font.instances.find(
		(candidate) => String(candidate.name) === `Regular`,
	)
	return instance === undefined ? defaults : instanceLocation(font, instance)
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

/**
 * Wikipedia's typeface specimen layout, on its 198 by 234 canvas: the family
 * name, "Aa Qq Rr" in two styles and a large "a" on grey, the theme word
 * right-aligned below them, then a band in the theme color with the
 * lowercase letter-spaced across it and the figures in white. Sizes shrink
 * where a wide font would overrun the layout.
 */
function sample(
	typesetter: Typesetter,
	font: VariableFont,
	options: SpecimenOptions,
	regular: Location,
): Page {
	const scale = 3
	const left = 15.5
	const right = 182
	const operations: string[] = []
	const draw = (
		text: string,
		x: number,
		baseline: number,
		size: number,
		location: Location,
		color: string,
	) => {
		operations.push(
			`q\n${color}\n${typesetter.line(text, x * scale, (234 - baseline) * scale, size * scale, location)}\nQ`,
		)
	}
	const width = (text: string, size: number, location: Location) =>
		typesetter.width(text, size, location)
	const fit = (text: string, size: number, room: number, location: Location) =>
		Math.min(size, room / Math.max(width(text, 1, location), Number.EPSILON))

	operations.push(
		`${rgb(`#dbdcde`)}\n0 0 ${198 * scale} ${234 * scale} re f`,
		`${rgb(options.theme.color)}\n0 0 ${198 * scale} ${78 * scale} re f`,
	)
	draw(
		options.family,
		left,
		33,
		fit(options.family, 24, right - left, regular),
		regular,
		rgb(`#414142`),
	)

	// The large "a" sits against the right margin; the pairs keep clear of it.
	const a = 117
	const aLeft = right - width(`a`, a, regular)
	draw(`a`, aLeft, 107.5, a, regular, `1 g`)
	const pairs = `Aa Qq Rr`
	const contrast = contrastLocation(font, regular)
	const pairSize = Math.min(
		...[regular, contrast].map((location) =>
			fit(pairs, 24, aLeft - 6 - left, location),
		),
	)
	draw(pairs, left, 72, pairSize, regular, `0 g`)
	draw(pairs, left, 102, pairSize, contrast, `0 g`)

	const word = fit(options.theme.word, 21, right - left, regular)
	draw(
		options.theme.word,
		right - width(options.theme.word, word, regular),
		137.7,
		word,
		regular,
		rgb(`#929497`),
	)

	// The lowercase spreads across the band, a letter at a time.
	const rows = [`abcdefghijklm`, `nopqrstuvwxyz`] as const
	const letterSize = Math.min(
		...rows.map((row) => fit(row, 22, (right - left) * 0.85, regular)),
	)
	rows.forEach((row, index) => {
		const letters = row.split(``)
		const gap =
			(right - left - width(row, letterSize, regular)) / (letters.length - 1)
		let x = left
		for (const letter of letters) {
			draw(letter, x, 178 + index * 21.5, letterSize, regular, `0 g`)
			x += width(letter, letterSize, regular) + gap
		}
	})
	const figures = `0123456789`
	const figureSize = fit(figures, 22, right - left, regular)
	draw(
		figures,
		right - 10 - width(figures, figureSize, regular),
		219,
		figureSize,
		regular,
		`1 g`,
	)

	return {
		width: 198 * scale,
		height: 234 * scale,
		content: operations.join(`\n`),
	}
}

/**
 * The second style in the sample's pairs. Wikipedia shows the italic; a font
 * without one shows the end of its weight axis farther from the Regular, or
 * the Regular again without a weight axis.
 */
function contrastLocation(font: VariableFont, regular: Location): Location {
	const weight = font.axes.find((axis) => String(axis.tag) === `wght`)
	if (weight === undefined) return regular
	const current = regular[`wght`] ?? Number(weight.default)
	const [min, max] = [Number(weight.min), Number(weight.max)]
	return {
		...regular,
		wght: Math.abs(max - current) >= Math.abs(current - min) ? max : min,
	}
}

function pangram(
	typesetter: Typesetter,
	font: VariableFont,
	defaults: Location,
): Page {
	const column = new Column(typesetter)
	const instances =
		font.instances.length === 0
			? [{ name: ``, location: defaults }]
			: font.instances.map((instance) => ({
					name: String(instance.name),
					location: instanceLocation(font, instance),
				}))
	const size = Math.min(
		...instances.map(({ location }) => column.fit(PANGRAM, 40, location)),
	)
	instances.forEach(({ name, location }, index) => {
		if (index > 0) column.space(10)
		if (name !== ``)
			column.line(name, 10, defaults, { color: CAPTION, leading: 1.6 })
		column.line(PANGRAM, size, location)
	})
	return column.page()
}

function nato(typesetter: Typesetter, location: Location): Page {
	const column = new Column(typesetter)
	column.paragraph(NATO.join(` `), 30, location, { leading: 1.4 })
	return column.page()
}

function cicero(typesetter: Typesetter, location: Location): Page {
	const column = new Column(typesetter)
	CICERO.forEach((paragraph, index) => {
		if (index > 0) column.space(10)
		column.paragraph(paragraph, 14, location, { leading: 1.5 })
	})
	column.space(14)
	column.line(CICERO_SOURCE, 10, location, { color: CAPTION })
	return column.page()
}

function glyphPages(
	typesetter: Typesetter,
	font: VariableFont,
	defaults: Location,
): Page[] {
	const pages: Page[] = []
	for (const location of gridLocations(font, defaults)) {
		const label = Object.entries(location)
			.map(([tag, value]) => `${tag} ${value}`)
			.join(`  `)
		const perPage = GRID_COLUMNS * GRID_ROWS
		for (let first = 0; first < font.glyphs.length; first += perPage) {
			const last = Math.min(first + perPage, font.glyphs.length) - 1
			pages.push({
				width: PAGE_WIDTH,
				height: PAGE_HEIGHT,
				content: glyphGrid(typesetter, location, defaults, first, last, label),
			})
		}
	}
	return pages
}

/**
 * Lays out lines of text from the top of a page down, so the page can be as
 * tall as its content.
 */
class Column {
	readonly #typesetter: Typesetter
	readonly #measure = SPECIMEN_WIDTH - 2 * MARGIN
	readonly #draws: ((height: number) => string)[] = []
	#y = MARGIN

	constructor(typesetter: Typesetter) {
		this.#typesetter = typesetter
	}

	/** The largest size up to `size` at which `text` fits the measure. */
	fit(text: string, size: number, location: Location): number {
		const width = this.#typesetter.width(text, 1, location)
		return width === 0 ? size : Math.min(size, this.#measure / width)
	}

	line(
		text: string,
		size: number,
		location: Location,
		{ color = TEXT, leading = 1.25 }: LineStyle = {},
	): void {
		const height = size * leading
		// Center an em box of 0.8 ascent and 0.2 descent in the line.
		const fromTop = this.#y + (height - size) / 2 + size * 0.8
		this.#draws.push(
			(pageHeight) =>
				`q\n${color}\n${this.#typesetter.line(text, MARGIN, pageHeight - fromTop, size, location)}\nQ`,
		)
		this.#y += height
	}

	/** `text` broken greedily at spaces into lines that fit the measure. */
	paragraph(
		text: string,
		size: number,
		location: Location,
		style: LineStyle = {},
	): void {
		let line = ``
		for (const word of text.split(` `)) {
			const candidate = line === `` ? word : `${line} ${word}`
			if (
				line !== `` &&
				this.#typesetter.width(candidate, size, location) > this.#measure
			) {
				this.line(line, size, location, style)
				line = word
			} else {
				line = candidate
			}
		}
		if (line !== ``) this.line(line, size, location, style)
	}

	space(points: number): void {
		this.#y += points
	}

	page(): Page {
		const height = Math.ceil(this.#y + MARGIN)
		const content = this.#draws.map((draw) => draw(height))
		return { width: SPECIMEN_WIDTH, height, content: content.join(`\n`) }
	}
}

type LineStyle = Readonly<{ color?: string; leading?: number }>

/** A `#rrggbb` color as a PDF fill color operator. */
function rgb(color: string): string {
	const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color)
	if (match === null)
		throw new Error(`The theme color ${color} isn't a #rrggbb color.`)
	const channels = match
		.slice(1)
		.map((channel) => number(Number.parseInt(channel, 16) / 255))
	return `${channels.join(` `)} rg`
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
		const scale = size / this.unitsPerEm
		const paths: string[] = []
		let pen = x
		for (const glyph of this.#shape(text)) {
			paths.push(this.glyphPath(glyph, pen, baseline, scale, location))
			pen += this.advance(glyph, location) * scale
		}
		return fill(paths)
	}

	/** The advance width of `text` shaped and set at `size`. */
	width(text: string, size: number, location: Location): number {
		let width = 0
		for (const glyph of this.#shape(text))
			width += this.advance(glyph, location)
		return (width * size) / this.unitsPerEm
	}

	#shape(text: string): number[] {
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
		return shaped.map(({ glyph }) => glyph)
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

function serializePages(contents: readonly Page[], title: string): Uint8Array {
	const objects = createPdfObjectBuilder()
	const pages = objects.reserve<PdfPagesDictionary>()
	const kids: PdfReference<PdfPageDictionary>[] = contents.map((page) =>
		objects.add(
			dictionary({
				Type: name(`Page`),
				Parent: pages.ref,
				MediaBox: array(0, 0, page.width, page.height),
				Resources: dictionary({}),
				Contents: objects.add(stream({}, ascii(`${page.content}\n`))),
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
