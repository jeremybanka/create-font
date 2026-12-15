// The four quadrants of each printed side, read left to right from the top.
// Compare to the corresponding reader pages at the same physical scale.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { renderPdf } from "mondrian.pdf/testing"

async function render(bytes: Uint8Array, file: string, check: boolean) {
	const options = { resolution: 96 }
	const { pages } = await renderPdf(bytes, options)
	if (check) {
		const expected = await renderPdf(
			readFileSync(new URL(file, import.meta.url)),
			options,
		)
		assert.equal(pages.length, expected.pages.length)
		for (const [i, page] of pages.entries()) {
			const original = expected.pages[i]!
			assert(
				page.width === original.width &&
					page.height === original.height &&
					Buffer.from(page.pixels).equals(Buffer.from(original.pixels)),
				file +
					" page " +
					(i + 1) +
					" changed. Run pnpm --filter @librefonts/segnavia field-manual and review both PDFs.",
			)
		}
	}
	return pages
}
export async function proof(
	reading: Uint8Array,
	letter: Uint8Array,
	check: boolean,
) {
	const reader = await render(reading, "Segnavia.pdf", check)
	const sheets = await render(letter, "Segnavia-Letter.pdf", check)
	assert.equal(reader.length, 16)
	assert.equal(sheets.length, 4)
	const order = [
		[16, 1, 14, 3],
		[2, 15, 4, 13],
		[12, 5, 10, 7],
		[6, 11, 8, 9],
	]
	for (const [side, sheet] of sheets.entries()) {
		for (const [slot, page] of order[side]!.entries()) {
			const { pixels, width, height } = reader[page - 1]!
			assert.equal(width, 408)
			assert.equal(height, 528)
			assert.equal(sheet.width, width * 2)
			assert.equal(sheet.height, height * 2)
			const x = (slot % 2) * width,
				y = Math.floor(slot / 2) * height
			let changed = 0
			for (let j = 0; j < height; j++) {
				const start = ((y + j) * sheet.width + x) * 4
				for (let i = 0; i < width * 4; i += 4) {
					const k = j * width * 4 + i
					if (
						[0, 1, 2].some(
							(c) =>
								Math.abs(sheet.pixels[start + i + c]! - pixels[k + c]!) > 8,
						)
					)
						changed++
				}
			}
			// PDFium antialiases slightly differently at different page offsets.
			assert(
				changed < width * height * 0.005,
				"Unexpected pixel differences on page " + page + ": " + changed,
			)
		}
	}
	console.log("All 16 pages match their positions on the two duplex sheets.")
}
