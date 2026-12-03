import { readFile } from "node:fs/promises"

import { run } from "../tools.ts"

const sectorSize = 2048
const pgcTablePointer = 204
const paletteOffset = 164
const commandBytes = [0, 0, 0, 2, 2, 6, 4]

/** This workspace authors one title and one title program chain per disc. */
function titlePalette(ifo: Buffer) {
	const table = ifo.readUInt32BE(pgcTablePointer) * sectorSize
	if (!table || table + 16 > ifo.length || ifo.readUInt16BE(table) !== 1) {
		throw new Error("Expected one title program chain in the DVD IFO")
	}
	const palette = table + ifo.readUInt32BE(table + 12) + paletteOffset
	if (palette + 64 > ifo.length)
		throw new Error("Missing DVD title subpicture palette")
	return Array.from({ length: 16 }, (_, index) =>
		ifo.readUInt32BE(palette + index * 4),
	)
}

function packetBytes(dump: string) {
	// ffprobe prints groups of hex bytes, then two spaces and the ASCII column.
	const hex = dump
		.split("\n")
		.map((line) => line.slice(10).split("  ")[0]!.replaceAll(" ", ""))
		.join("")
	return Buffer.from(hex, "hex")
}

/** Display-control dates are offsets from the packet PTS in units of 1024 ticks. */
function displayBounds(packet: Buffer, pts: number) {
	if (packet.length < 4 || packet.readUInt16BE(0) !== packet.length) return null
	let start: number | undefined
	let end: number | undefined
	let sequence = packet.readUInt16BE(2)
	while (sequence >= 4 && sequence + 4 < packet.length) {
		const time = pts + packet.readUInt16BE(sequence) * 1024
		const next = packet.readUInt16BE(sequence + 2)
		const limit =
			next > sequence ? Math.min(next, packet.length) : packet.length
		let cursor = sequence + 4
		while (cursor < limit) {
			const command = packet[cursor++]!
			const size = commandBytes[command]
			if (size === undefined || cursor + size > limit) break
			if (command === 0 || command === 1) start ??= time
			if (command === 2) end ??= time
			cursor += size
		}
		if (next < sequence + 4) break
		sequence = next
	}
	return start !== undefined && end !== undefined && end > start
		? { start, end }
		: null
}

export async function readTitleSubpictures(ifo: string, vob: string) {
	const [ifoBytes, result] = await Promise.all([
		readFile(ifo),
		run("ffprobe", [
			"-v",
			"error",
			"-f",
			"mpeg",
			"-select_streams",
			"s:0",
			"-show_packets",
			"-show_data",
			"-show_entries",
			"packet=pts,data",
			"-of",
			"json",
			vob,
		]),
	])
	const { packets = [] } = JSON.parse(result.toString()) as {
		packets?: { pts?: number; data?: string }[]
	}
	const cues = []
	for (const { pts, data } of packets) {
		if (typeof pts !== "number" || data === undefined) continue
		const packet = packetBytes(data)
		const interval = displayBounds(packet, pts)
		if (interval) cues.push({ ...interval, packet: packet.toString("base64") })
	}
	cues.sort((a, b) => a.start - b.start)
	return { palette: titlePalette(ifoBytes), cues }
}
