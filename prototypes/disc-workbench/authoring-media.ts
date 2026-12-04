import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { extname, join } from "node:path"

import { crc32, deflateSync } from "node:zlib"

import { xml } from "./project.ts"
import type { ProjectFont, Still } from "./project.ts"
import { ffmpeg, mediaPath, run } from "./tools.ts"

export function sourceStill(
	source: string,
	still: Still,
	signal?: AbortSignal,
) {
	const time = typeof still === "number" ? ["-ss", String(still)] : []
	const filter =
		typeof still === "number" ? "" : `select=eq(n\\,${still.frame}),`
	return ffmpeg(
		[
			...time,
			"-i",
			source,
			"-map",
			"0:v:0",
			"-frames:v",
			"1",
			"-vf",
			`${filter}scale=640:-2,setsar=1`,
			"-c:v",
			"mjpeg",
			"-q:v",
			"3",
			"-f",
			"image2pipe",
			"pipe:1",
		],
		signal,
	)
}

/** Presentation order, in seconds relative to the start of the selected video stream. */
export async function frameTimes(source: string) {
	const json = await run("ffprobe", [
		"-v",
		"error",
		"-select_streams",
		"v:0",
		"-show_frames",
		"-show_entries",
		"frame=best_effort_timestamp_time",
		"-of",
		"json",
		source,
	])
	const result = JSON.parse(json.toString()) as {
		frames?: { best_effort_timestamp_time?: string }[]
	}
	const times = (result.frames ?? []).map((frame) =>
		Number(frame.best_effort_timestamp_time),
	)
	if (
		!times.length ||
		times.some(
			(time, index) =>
				!Number.isFinite(time) || time < (times[index - 1] ?? time),
		)
	) {
		throw new Error(
			"The source video has no usable presentation-order frame index",
		)
	}
	return times.map((time) => Number((time - times[0]!).toFixed(6)))
}

export type RasterFont = {
	file: string
	family: string
	env: NodeJS.ProcessEnv
	close: () => Promise<void>
}

/** Restrict fontconfig to the exact project file when a font is selected. */
export async function projectFont(
	root: string,
	font: ProjectFont,
	signal?: AbortSignal,
): Promise<RasterFont> {
	const input = await mediaPath(root, font.source)
	const family = (
		await run("fc-scan", ["--format", "%{family[0]}\n", input], { signal })
	)
		.toString()
		.split("\n")[0]
		?.trim()
	if (!family) throw new Error(`Could not load project font ${font.source}`)
	const directory = await mkdtemp(join(tmpdir(), "disc-font-"))
	const close = () => rm(directory, { recursive: true, force: true })
	try {
		const fonts = join(directory, "fonts")
		await mkdir(fonts)
		await symlink(input, join(fonts, `project-font${extname(input)}`))
		const config = join(directory, "fonts.conf")
		await writeFile(
			config,
			`<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig><dir>${xml(fonts)}</dir><cachedir>${xml(directory)}</cachedir></fontconfig>`,
		)
		return {
			file: input,
			family,
			env: { ...process.env, FONTCONFIG_FILE: config },
			close,
		}
	} catch (error) {
		await close()
		throw error
	}
}

export type RGBA = [number, number, number, number]

function pngChunk(name: string, data: Buffer) {
	const header = Buffer.alloc(8)
	header.writeUInt32BE(data.length)
	header.write(name, 4)
	const crc = Buffer.alloc(4)
	crc.writeUInt32BE(crc32(data, crc32(name)))
	return Buffer.concat([header, data, crc])
}

// DVD subpictures use up to four indexed colors, including transparent.
export function subpicture(
	width: number,
	height: number,
	palette: RGBA[],
	pixel: (x: number, y: number) => number,
) {
	const header = Buffer.alloc(13)
	header.writeUInt32BE(width)
	header.writeUInt32BE(height, 4)
	header[8] = 8
	header[9] = 3
	const raw = Buffer.alloc((width + 1) * height)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) raw[y * (width + 1) + x + 1] = pixel(x, y)
	}
	return Buffer.concat([
		Buffer.from("89504e470d0a1a0a", "hex"),
		pngChunk("IHDR", header),
		pngChunk("PLTE", Buffer.from(palette.flatMap(([r, g, b]) => [r, g, b]))),
		pngChunk("tRNS", Buffer.from(palette.map((entry) => entry[3]))),
		pngChunk("IDAT", deflateSync(raw)),
		pngChunk("IEND", Buffer.alloc(0)),
	])
}

export async function svgPng(
	directory: string,
	content: string,
	signal?: AbortSignal,
	env?: NodeJS.ProcessEnv,
) {
	const svg = join(directory, "render.svg")
	const png = join(directory, "render.png")
	await writeFile(svg, content)
	await run("rsvg-convert", ["-o", png, svg], { signal, env })
	return png
}
