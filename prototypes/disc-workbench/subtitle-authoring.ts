import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { dvdHeight, dvdWidth } from "./project.ts"
import type { SubtitleStyle } from "./project.ts"
import { subpicture } from "./authoring-media.ts"
import type { RasterFont, RGBA } from "./authoring-media.ts"
import { ffmpeg, run } from "./tools.ts"

export type SubtitleCue = { start: number; end: number; lines: string[] }

export function parseCues(text: string): SubtitleCue[] {
	const parseTime = (h: string, m: string, s: string, ms: string) =>
		Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000
	return text
		.replace(/^\uFEFF/, "")
		.replaceAll("\r", "")
		.trim()
		.split(/\n[ \t]*\n/)
		.map((block, index) => {
			const lines = block.split("\n")
			const timeLine = lines.findIndex((line) => line.includes("-->"))
			const times = lines[timeLine]?.match(
				/^(\d+):(\d\d):(\d\d)[,.](\d{3})\s+-->\s+(\d+):(\d\d):(\d\d)[,.](\d{3})/,
			)
			if (!times) throw new Error(`Invalid SRT timing for cue ${index + 1}`)
			const cue = {
				start: parseTime(times[1]!, times[2]!, times[3]!, times[4]!),
				end: parseTime(times[5]!, times[6]!, times[7]!, times[8]!),
				lines: lines.slice(timeLine + 1),
			}
			if (
				cue.end <= cue.start ||
				!cue.lines.length ||
				cue.lines.length > 2 ||
				cue.lines.some((line) => line.length > 62)
			) {
				throw new Error(
					`SRT cue ${index + 1} needs a positive duration and one or two lines of up to 62 characters`,
				)
			}
			return cue
		})
}

function rgb(hex: string, opacity: number): RGBA {
	return [
		Number.parseInt(hex.slice(1, 3), 16),
		Number.parseInt(hex.slice(3, 5), 16),
		Number.parseInt(hex.slice(5, 7), 16),
		Math.round(opacity * 255),
	]
}

let defaultFontPath: string | undefined

async function defaultSubtitleFont(signal?: AbortSignal) {
	if (defaultFontPath) return defaultFontPath
	const path = (
		await run("fc-match", ["--format", "%{file}", "DejaVu Sans:style=Bold"], {
			signal,
		})
	).toString()
	if (!path)
		throw new Error("Could not find DejaVu Sans Bold for DVD subtitles")
	return (defaultFontPath = path)
}

async function subtitleInk(
	directory: string,
	cue: SubtitleCue,
	style: SubtitleStyle,
	font: RasterFont | undefined,
	signal: AbortSignal | undefined,
) {
	const scratch = await mkdtemp(join(directory, "subtitle-"))
	try {
		// Fixed relative filenames keep cue text and asset paths out of FFmpeg filter syntax.
		await symlink(
			font?.file ?? (await defaultSubtitleFont(signal)),
			join(scratch, "font.otf"),
		)
		const scale = 2
		const { align, outlineWidth, shadowX = 0, shadowY = 0, size, y } = style
		const x =
			align === "left"
				? String(36 * scale)
				: align === "right"
					? `w-${44 * scale}-tw`
					: "(w-tw)/2"
		const filters = await Promise.all(
			cue.lines.map(async (line, row) => {
				const file = `line-${row}.txt`
				await writeFile(join(scratch, file), line)
				const baseline = Math.round((y + size * 1.25 * (row + 1)) * scale)
				return [
					"drawtext=fontfile=font.otf",
					`textfile=${file}`,
					"expansion=none",
					"fontcolor=blue",
					"bordercolor=lime",
					`borderw=${Math.round(outlineWidth * scale)}`,
					"shadowcolor=lime",
					`shadowx=${shadowX * scale}`,
					`shadowy=${shadowY * scale}`,
					`fontsize=${size * scale}`,
					"y_align=baseline",
					`y=${baseline}`,
					`x=${x}`,
				].join(":")
			}),
		)
		filters.push(`scale=${dvdWidth}:${dvdHeight}:flags=area`)
		return await ffmpeg(
			[
				"-f",
				"lavfi",
				"-i",
				`color=black:s=${dvdWidth * scale}x${dvdHeight * scale},format=rgb24`,
				"-vf",
				filters.join(","),
				"-frames:v",
				"1",
				"-f",
				"rawvideo",
				"-pix_fmt",
				"rgb24",
				"pipe:1",
			],
			signal,
			scratch,
		)
	} finally {
		await rm(scratch, { recursive: true, force: true })
	}
}

function inPlate(x: number, y: number, top: number, height: number) {
	const radius = 4
	const dx = Math.max(28 + radius - (x + 0.5), x + 0.5 - (692 - radius), 0)
	const dy = Math.max(
		top + radius - (y + 0.5),
		y + 0.5 - (top + height - radius),
		0,
	)
	return dx * dx + dy * dy <= radius * radius
}

/** Both the styling canvas and the compiler use HarfBuzz-shaped, indexed bitmaps. */
export async function subtitleBitmap(
	directory: string,
	cue: SubtitleCue,
	style: SubtitleStyle,
	font?: RasterFont,
	signal?: AbortSignal,
) {
	const ink = await subtitleInk(directory, cue, style, font, signal)
	const { y, backgroundOpacity, size } = style
	const plateHeight = Math.ceil(cue.lines.length * size * 1.25 + 9)
	return subpicture(
		dvdWidth,
		dvdHeight,
		[
			[0, 0, 0, 0],
			rgb(style.background, backgroundOpacity),
			rgb(style.outline, 1),
			rgb(style.fill, 1),
		],
		(x, row) => {
			const at = (row * dvdWidth + x) * 3
			const green = ink[at + 1]!
			const blue = ink[at + 2]!
			if (x >= 30 && x < 690 && Math.max(green, blue) >= 128)
				return blue >= green ? 3 : 2
			return backgroundOpacity > 0 && inPlate(x, row, y + 2, plateHeight)
				? 1
				: 0
		},
	)
}
