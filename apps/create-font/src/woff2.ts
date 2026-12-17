import { promisify } from "node:util"
import { brotliCompress, constants } from "node:zlib"

const compress = promisify(brotliCompress)

// WOFF 2.0 §4.1. The index occupies six bits. 63 introduces a literal tag.
// Both "cvt " and "CFF " include a trailing space. CFF2 is a literal.
const knownTags = [
	"cmap",
	"head",
	"hhea",
	"hmtx",
	"maxp",
	"name",
	"OS/2",
	"post",
	"cvt ",
	"fpgm",
	"glyf",
	"loca",
	"prep",
	"CFF ",
	"VORG",
	"EBDT",
	"EBLC",
	"gasp",
	"hdmx",
	"kern",
	"LTSH",
	"PCLT",
	"VDMX",
	"vhea",
	"vmtx",
	"BASE",
	"GDEF",
	"GPOS",
	"GSUB",
	"EBSC",
	"JSTF",
	"MATH",
	"CBDT",
	"CBLC",
	"COLR",
	"CPAL",
	"SVG ",
	"sbix",
	"acnt",
	"avar",
	"bdat",
	"bloc",
	"bsln",
	"cvar",
	"fdsc",
	"feat",
	"fmtx",
	"fvar",
	"gvar",
	"hsty",
	"just",
	"lcar",
	"mort",
	"morx",
	"opbd",
	"prop",
	"trak",
	"Zapf",
	"Silf",
	"Glat",
	"Gloc",
	"Feat",
	"Sill",
]

function writeBase128(bytes: number[], value: number) {
	// Most significant group first, with no leading zero groups.
	let shift = 28
	while (shift > 0 && value >>> shift === 0) shift -= 7
	for (; shift > 0; shift -= 7) bytes.push(((value >>> shift) & 127) | 128)
	bytes.push(value & 127)
}

// Package one completed OpenType/CFF font. The null transform leaves the
// tables (including outlines, variations, hints and layout) intact.
export async function encodeWoff2(sfnt: Uint8Array): Promise<Uint8Array> {
	const input = Buffer.from(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength)
	if (input.length < 12 || input.toString("latin1", 0, 4) !== "OTTO")
		throw new Error("Expected a single OpenType/CFF font.")
	const count = input.readUInt16BE(4)
	const end = 12 + count * 16
	if (end > input.length) throw new Error("Truncated OpenType table directory.")
	const directory: number[] = []
	const tables: Buffer[] = []
	let head: Buffer | undefined
	let size = 12
	let previousEnd = end
	// The target serializes the tables in directory order with four-byte padding.
	for (let i = 12; i < end; i += 16) {
		const tag = input.toString("latin1", i, i + 4)
		const start = input.readUInt32BE(i + 8)
		const length = input.readUInt32BE(i + 12)
		if (start < previousEnd || start + length > input.length)
			throw new Error("Invalid OpenType table range for " + tag + ".")
		previousEnd = start + length
		if (tag === "DSIG") continue
		if (tag === "glyf" || tag === "loca")
			throw new Error("Expected OpenType/CFF outlines.")
		const table = input.subarray(start, start + length)
		const index = knownTags.indexOf(tag)
		if (index < 0) directory.push(63, ...input.subarray(i, i + 4))
		else directory.push(index)
		writeBase128(directory, length)
		size += 16 + Math.ceil(length / 4) * 4
		if (tag === "head") {
			if (length < 54) throw new Error("Truncated head table.")
			// §5 requires bit 11. Don't mutate the companion OTF. The decoder
			// recomputes checkSumAdjustment when reconstructing the sfnt.
			head = Buffer.from(table)
			head.writeUInt16BE(head.readUInt16BE(16) | 0x0800, 16)
			tables.push(head)
		} else tables.push(table)
	}
	if (!head) throw new Error("Missing head table.")
	const stream = Buffer.concat(tables)
	const compressed = await compress(stream, {
		params: {
			[constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
			[constants.BROTLI_PARAM_QUALITY]: 11,
			[constants.BROTLI_PARAM_SIZE_HINT]: stream.length,
		},
	})
	const header = Buffer.alloc(48)
	header.write("wOF2")
	input.copy(header, 4, 0, 4)
	// Align the container for browser decoders. The compressed stream
	// length excludes the trailing zero bytes.
	const length = header.length + directory.length + compressed.length
	const padding = Buffer.alloc((4 - (length % 4)) % 4)
	header.writeUInt32BE(length + padding.length, 8)
	header.writeUInt16BE(tables.length, 12)
	header.writeUInt32BE(size, 16)
	header.writeUInt32BE(compressed.length, 20)
	head.copy(header, 24, 4, 8) // fontRevision
	return Buffer.concat([header, Buffer.from(directory), compressed, padding])
}
