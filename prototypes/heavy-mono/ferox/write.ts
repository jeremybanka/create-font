/**
 * Writes the masters, glyphs and character map of `fonts/ferox`.
 *
 * Theia decides which glyphs there are, their order, and which of them are
 * exported. Draft 21 and the drawings here decide what they look like.
 *
 *     node --conditions=development prototypes/heavy-mono/ferox/write.ts
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"

import { formatSourceUnit } from "../../../packages/create-font/source/src/index.ts"
import { draft21 } from "../draft-21.ts"
import type { Point } from "../geometry.ts"
import { compose, glyphs, lift } from "./glyphs.ts"
import { drawn, type Drawing, polygons, type Use } from "./shapes.ts"

const root = resolve(import.meta.dirname, "../../..")
const from = resolve(root, "fonts/theia")
const to = resolve(root, "fonts/ferox")
const THEIA = "master:7B6A6B4E-EFCA-423F-B1F3-F70C1AFA501E"
const MASTER = "master:Black"

interface Component {
	readonly glyphId: string
	readonly x: number
	readonly y: number
}
interface Anchor {
	readonly name: string
	readonly x: number
	readonly y: number
}
interface TheiaGlyph {
	readonly id: string
	readonly name: string
	readonly export?: boolean
	readonly category?: string
	readonly layers: readonly {
		readonly masterId: string
		readonly advanceWidth: number
		readonly components?: readonly Component[]
		readonly contours?: readonly {
			readonly points: readonly { readonly x: number; readonly y: number }[]
		}[]
		readonly anchors?: readonly Anchor[]
	}[]
}
interface Entry {
	readonly path: string
}

const read = async <T>(path: string): Promise<T> =>
	JSON.parse(await readFile(resolve(from, path), "utf8")) as T

const index = await read<Entry[]>("glyphs/index.json")
const theia = await Promise.all(index.map(({ path }) => read<TheiaGlyph>(path)))
const codes = await read<Entry[]>("cmap/index.json")
const characters = new Map<string, string>()
for (const { path } of codes) {
	const { glyphId, codePoint } = await read<{
		glyphId: string
		codePoint: number
	}>(path)
	const character = String.fromCodePoint(codePoint)
	if (!characters.has(glyphId)) characters.set(glyphId, character)
}

/** Shapes that tile, which only depend on the size of the cell. */
const TILES = /Block$|^shade|Trigram$|^box|^uniE0[AB][0-3]$|^shiftkeysymbol$/
const name = (id: string) => id.replace("glyph:", "")
const inDraft = (character: string) =>
	draft21.marks?.[character] !== undefined ||
	draft21.outlines[character] !== undefined

type Result = Readonly<{
	contours: readonly (readonly Point[])[]
	uses: readonly Use[]
}>

function resolveGlyph(glyph: TheiaGlyph): Result {
	const layer = glyph.layers.find(({ masterId }) => masterId === THEIA)!
	const result = (drawing: Drawing): Result => ({
		contours: polygons(drawing),
		uses: drawing.uses ?? [],
	})
	const own = glyphs[glyph.name]
	if (own !== undefined) return result(own)
	const { components = [], contours = [] } = layer
	if (TILES.test(glyph.name)) {
		return {
			contours: contours.map(({ points }) =>
				points.map(({ x, y }): Point => [x, y]),
			),
			uses: components.map(({ glyphId }) => ({ glyph: name(glyphId) })),
		}
	}
	const character = characters.get(glyph.id)
	if (character !== undefined && inDraft(character)) {
		return result(drawn(character))
	}
	if (contours.length === 0) {
		if (components.length === 0) return { contours: [], uses: [] }
		const [base, mark, ...rest] = components.map(({ glyphId }) => name(glyphId))
		if (mark === undefined) return result({ uses: [{ glyph: base! }] })
		if (rest.length === 0 && (mark.endsWith("comb") || mark === "tonos.case")) {
			return result(compose(base!, mark))
		}
	}
	throw new Error(`Nothing draws "${glyph.name}"`)
}

const results = new Map(theia.map((glyph) => [glyph.name, resolveGlyph(glyph)]))
for (const drawing of Object.keys(glyphs)) {
	if (!results.has(drawing)) throw new Error(`Theia has no "${drawing}"`)
}

/** The outlines of a glyph with those of its components. */
export function flatten(glyph: string): Point[][] {
	const { contours, uses } = results.get(glyph)!
	return [
		...contours.map((contour) => [...contour]),
		...uses.flatMap(
			({ glyph, x = 0, y = 0, scaleX = 1, scaleY = 1, angle = 0 }) =>
				flatten(glyph).map((contour) =>
					contour.map(([px, py]): Point => {
						const radians = (angle * Math.PI) / 180
						const [sx, sy] = [px * scaleX, py * scaleY]
						return [
							Math.round(x + sx * Math.cos(radians) - sy * Math.sin(radians)),
							Math.round(y + sx * Math.sin(radians) + sy * Math.cos(radians)),
						]
					}),
				),
		),
	]
}

/** Keeps Theia's anchors, at the heights of these letters. */
function anchors(glyph: TheiaGlyph, layer: TheiaGlyph["layers"][number]) {
	return layer.anchors?.map(({ name, x, y }) => {
		const id = `anchor:${glyph.name}:Black:${name}`
		if (name === "top") return { id, name, x: 500, y: 864 + lift(glyph.name) }
		if (name === "_top") return { id, name, x: 500, y: 864 }
		if (name === "bottom" || name === "_bottom") {
			return { id, name, x: 500, y: 0 }
		}
		// the ogonek is drawn where it belongs
		if (name === "ogonek" || name === "_ogonek") {
			return { id, name, x: 760, y: 0 }
		}
		return { id, name, x, y }
	})
}

async function write(
	kind: Parameters<typeof formatSourceUnit>[0],
	path: string,
	value: unknown,
) {
	const file = resolve(to, path)
	const formatted = formatSourceUnit(kind, value, path)
	if (!formatted.ok) {
		throw new Error(`${path}: ${JSON.stringify(formatted.errors)}`)
	}
	await mkdir(dirname(file), { recursive: true })
	await writeFile(file, formatted.value)
}

await rm(resolve(to, "glyphs"), { recursive: true, force: true })
await rm(resolve(to, "cmap"), { recursive: true, force: true })
await write("glyph-index", "glyphs/index.json", index)
await write("cmap-index", "cmap/index.json", codes)
for (const { path } of codes) await write("cmap-entry", path, await read(path))
for (const [at, glyph] of theia.entries()) {
	const layer = glyph.layers.find(({ masterId }) => masterId === THEIA)!
	const { contours, uses } = results.get(glyph.name)!
	const xs = flatten(glyph.name).flatMap((contour) => contour.map(([x]) => x))
	const marked = anchors(glyph, layer)
	await write("glyph", index[at]!.path, {
		id: glyph.id,
		name: glyph.name,
		...(glyph.export === undefined ? {} : { export: glyph.export }),
		...(glyph.category === undefined ? {} : { category: glyph.category }),
		layers: [
			{
				masterId: MASTER,
				advanceWidth: layer.advanceWidth,
				leftSideBearing: xs.length === 0 ? 0 : Math.min(...xs),
				...(marked === undefined ? {} : { anchors: marked }),
				...(uses.length === 0
					? {}
					: {
							components: uses.map(
								({ glyph: used, x = 0, y = 0, ...more }, i) => ({
									id: `component:${glyph.name}:Black:${i}`,
									glyphId: `glyph:${used}`,
									x,
									y,
									...more,
								}),
							),
						}),
				contours: contours.map((contour, i) => ({
					id: `contour:${glyph.name}:Black:${i}`,
					closed: true,
					points: contour.map(([x, y], j) => ({
						id: `point:${glyph.name}:Black:${i}:${j}`,
						mode: "hard",
						x,
						y,
					})),
				})),
			},
		],
	})
}
const drawnGlyphs = [...results.keys()].filter((glyph) => flatten(glyph).length)
console.log(
	`${results.size} glyphs, ${drawnGlyphs.length} with outlines, ${codes.length} characters`,
)
