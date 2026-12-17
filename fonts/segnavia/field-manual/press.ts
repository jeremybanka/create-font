// A separate subset for each cut, built from the actual shaped glyphs.
// Type 3 keeps the interpolated contours intact. ToUnicode restores ligatures.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { deflateSync } from "node:zlib"
import {
	array,
	ascii,
	createPdfObjectBuilder,
	dictionary,
	hexString,
	name,
	serializePdf,
	stream,
	textString,
	type PdfPagesDictionary,
	type PdfPageDictionary,
} from "mondrian.pdf"
import {
	createFontService,
	type FontResult,
	type OutlineCommand,
} from "@create-font/font-service"

const service = createFontService()
function requireValue<T>(result: FontResult<T>): T {
	if (!result.value || result.diagnostics.length)
		throw new Error(JSON.stringify(result.diagnostics))
	return result.value
}
function register(file: string) {
	return requireValue(
		service.registerFont(
			{ source: file, family: "Segnavia", revision: 1 },
			readFileSync(
				new URL(import.meta.resolve("@librefonts/segnavia/" + file)),
			),
		),
	).identity
}
const faces = {
	roman: register("segnavia.otf"),
	italic: register("segnavia-italic.otf"),
}
export const n = (x: number) => Number(x.toFixed(4))
function outline(commands: readonly OutlineCommand[]) {
	let x = 0,
		y = 0
	return commands
		.map((c) => {
			if (c.type === "Z") return "h"
			const p = n(c.x) + " " + n(c.y)
			let op: string
			if (c.type === "Q") {
				const lerp = (a: number, b: number) => n((a + 2 * b) / 3)
				op = [
					lerp(x, c.cx),
					lerp(y, c.cy),
					lerp(c.x, c.cx),
					lerp(c.y, c.cy),
					p,
					"c",
				].join(" ")
			} else if (c.type === "C")
				op = [c.c1x, c.c1y, c.c2x, c.c2y, p, "c"].join(" ")
			else op = p + " " + c.type.toLowerCase()
			x = c.x
			y = c.y
			return op
		})
		.join("\n")
}
const packed = (s: string) =>
	stream({ Filter: name("FlateDecode") }, deflateSync(ascii(s + "\n")))
const hex = (code: number) => code.toString(16).padStart(2, "0")
type Glyph = { id: number; advance: number; unicode: string }
class Cut {
	readonly font
	readonly em
	readonly key
	readonly variations
	readonly glyphs: Glyph[] = []
	constructor(weight: number, italic: boolean) {
		this.font = italic ? faces.italic : faces.roman
		this.key = "Segnavia" + (italic ? "Italic" : "Roman") + weight
		this.variations = { wght: weight }
		this.em = requireValue(
			service.metrics(this.font, this.variations),
		).unitsPerEm
	}
	shape(text: string) {
		const run = requireValue(
			service.shape({ font: this.font, text, variations: this.variations }),
		)
		const codes = run.glyphs.map((g) => {
			assert(
				g.glyphId && !g.xOffset && !g.yOffset,
				"Unexpected glyph in " + text,
			)
			const unicode = text.slice(g.cluster, g.clusterEnd)
			const i = this.glyphs.findIndex(
				(a) =>
					a.id === g.glyphId &&
					a.unicode === unicode &&
					a.advance === g.xAdvance,
			)
			const code =
				i < 0
					? this.glyphs.push({ id: g.glyphId, advance: g.xAdvance, unicode })
					: i + 1
			assert(code <= 255)
			return hex(code)
		})
		return { data: codes.join(""), width: run.lines[0]!.advanceX / this.em }
	}
	embed(objects: ReturnType<typeof createPdfObjectBuilder>) {
		const procs = this.glyphs.map(({ id, advance }, i) => {
			const drawing = requireValue(
				service.outline({
					font: this.font,
					variations: this.variations,
					glyphId: id,
				}),
			)
			const body = outline(drawing.commands)
			return [
				"g" + i,
				objects.add(packed(advance + " 0 d0\n" + body + (body ? "\nf" : ""))),
			] as const
		})
		const mapping = this.glyphs.map(
			({ unicode }, i) =>
				"<" +
				hex(i + 1) +
				"> <" +
				Buffer.from(unicode, "utf16le").swap16().toString("hex") +
				">",
		)
		const cmap = [
			"/CIDInit /ProcSet findresource begin 12 dict begin begincmap",
			"/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
			"/CMapName /" + this.key + " def /CMapType 2 def",
			"1 begincodespacerange <00> <FF> endcodespacerange",
		]
		for (let i = 0; i < mapping.length; i += 100) {
			const chunk = mapping.slice(i, i + 100)
			cmap.push(chunk.length + " beginbfchar", ...chunk, "endbfchar")
		}
		cmap.push("endcmap CMapName currentdict /CMap defineresource pop end end")
		return objects.add(
			dictionary({
				Type: name("Font"),
				Subtype: name("Type3"),
				Name: name(this.key),
				FontBBox: array(-this.em, -this.em, this.em * 2, this.em * 2),
				FontMatrix: array(1 / this.em, 0, 0, 1 / this.em, 0, 0),
				CharProcs: dictionary(Object.fromEntries(procs)),
				Encoding: dictionary({
					Type: name("Encoding"),
					Differences: array(1, ...procs.map(([k]) => name(k))),
				}),
				FirstChar: 1,
				LastChar: this.glyphs.length,
				Widths: array(...this.glyphs.map((g) => g.advance)),
				Resources: dictionary({}),
				ToUnicode: objects.add(packed(cmap.join("\n"))),
			}),
		)
	}
}
const cuts = new Map<string, Cut>()
export function typeset(text: string, weight: number, italic: boolean) {
	const key = String(weight) + String(italic)
	let cut = cuts.get(key)
	if (!cut) {
		cut = new Cut(weight, italic)
		cuts.set(key, cut)
	}
	return { font: cut.key, ...cut.shape(text) }
}
export const width = 306,
	height = 396
export function printBook(
	pages: string[],
	impose: boolean,
	links: readonly { top: number; page: number; title: string }[],
) {
	assert.equal(pages.length, 16)
	const objects = createPdfObjectBuilder()
	const fonts = objects.add(
		dictionary(
			Object.fromEntries(
				[...cuts.values()].map((c) => [c.key, c.embed(objects)]),
			),
		),
	)
	const tree = objects.reserve<PdfPagesDictionary>()
	const sheets: string[] = []
	// Portrait Letter, duplex long edge. Each half sheet is one folded leaf.
	if (impose) {
		for (let sheet = 0; sheet < 2; sheet++) {
			for (const back of [0, 1]) {
				const cells = []
				for (const row of [0, 1]) {
					const leaf = 2 * sheet + row
					const outer = 15 - 2 * leaf - back,
						inner = 2 * leaf + back
					for (const [col, index] of (back
						? [inner, outer]
						: [outer, inner]
					).entries()) {
						cells.push(
							"q 1 0 0 1 " +
								col * width +
								" " +
								(1 - row) * height +
								" cm 0 0 " +
								width +
								" " +
								height +
								" re W n",
							pages[index],
							"Q",
						)
					}
				}
				sheets.push(cells.join("\n"))
			}
		}
	} else sheets.push(...pages)
	const k = impose ? 2 : 1
	const slots = sheets.map(() => objects.reserve<PdfPageDictionary>())
	const kids = slots.map((slot) => slot.ref)
	for (const [i, body] of sheets.entries()) {
		const annotations =
			!impose && i === 2
				? links.map((link) =>
						objects.add(
							dictionary({
								Type: name("Annot"),
								Subtype: name("Link"),
								Contents: textString(link.title),
								Rect: array(21, height - link.top - 38, 285, height - link.top),
								Border: array(0, 0, 0),
								Dest: array(kids[link.page - 1]!, name("Fit")),
							}),
						),
					)
				: []
		slots[i]!.set(
			dictionary({
				...(annotations.length ? { Annots: array(...annotations) } : {}),
				Type: name("Page"),
				Parent: tree.ref,
				MediaBox: array(0, 0, k * width, k * height),
				Resources: dictionary({ Font: fonts }),
				Contents: objects.add(packed(body)),
			}),
		)
	}
	tree.set(
		dictionary({
			Type: name("Pages"),
			Kids: array(...kids),
			Count: kids.length,
		}),
	)
	const root = objects.add(
		dictionary({
			Type: name("Catalog"),
			Pages: tree.ref,
			PageLayout: name(impose ? "SinglePage" : "TwoPageRight"),
			ViewerPreferences: dictionary({
				PrintScaling: name("None"),
				Duplex: name("DuplexFlipLongEdge"),
			}),
		}),
	)
	const info = objects.add(
		dictionary({
			Title: textString(
				"Segnavia / Tipografia per l’orientamento" +
					(impose ? " / Letter" : ""),
			),
			Subject: textString(
				"A field manual for Jeremy Banka’s variable sans serif",
			),
			Producer: textString("mondrian.pdf"),
		}),
	)
	// Hash only what the PDF contains. Font timestamps change between builds.
	const document = objects.build({ version: "1.7", root, info })
	const id = hexString(
		createHash("sha256")
			.update(serializePdf(document))
			.digest()
			.subarray(0, 16),
	)
	return serializePdf({ ...document, id: [id, id] })
}
