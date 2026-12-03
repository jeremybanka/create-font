import { dvdHeight, dvdWidth, xml } from "./project.ts"
import type { SubtitleStyle } from "./project.ts"
import { subpicture, svgPng } from "./authoring-media.ts"
import type { RasterFont, RGBA } from "./authoring-media.ts"
import { ffmpeg } from "./tools.ts"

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

/** Both the styling canvas and the compiler request these exact indexed bitmap pixels. */
export async function subtitleBitmap(
	directory: string,
	cue: SubtitleCue,
	style: SubtitleStyle,
	font?: RasterFont,
	signal?: AbortSignal,
) {
	const { y, size, align, backgroundOpacity, outlineWidth } = style
	const x = align === "center" ? 360 : align === "left" ? 44 : 676
	const anchor =
		align === "center" ? "middle" : align === "left" ? "start" : "end"
	const plateHeight = Math.ceil(cue.lines.length * size * 1.25 + 9)
	const plate =
		backgroundOpacity > 0
			? `<rect x="28" y="${y + 2}" width="664" height="${plateHeight}" rx="4" fill="#ff0000"/>`
			: ""
	const rows = cue.lines
		.map(
			(line, row) =>
				`<text x="${x}" y="${y + size * (1.25 + 1.25 * row)}">${xml(line)}</text>`,
		)
		.join("")
	const stroke = outlineWidth
		? ` stroke="#00ff00" stroke-width="${outlineWidth * 2}" paint-order="stroke" stroke-linejoin="round"`
		: ""
	const png = await svgPng(
		directory,
		`<svg width="720" height="480" xmlns="http://www.w3.org/2000/svg">
${plate}<defs><clipPath id="subtitle-bounds"><rect x="30" width="660" height="480"/></clipPath></defs>
<g clip-path="url(#subtitle-bounds)" fill="#0000ff"${stroke} text-anchor="${anchor}"
font-family="${xml(font?.family ?? "DejaVu Sans, sans-serif")}" font-size="${size}" font-weight="bold">${rows}</g></svg>`,
		signal,
		font?.env,
	)
	const rgba = await ffmpeg(
		[
			"-i",
			png,
			"-frames:v",
			"1",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"pipe:1",
		],
		signal,
	)
	return subpicture(
		dvdWidth,
		dvdHeight,
		[
			[0, 0, 0, 0],
			rgb(style.background, backgroundOpacity),
			rgb(style.outline, 1),
			rgb(style.fill, 1),
		],
		(x, y) => {
			const at = (y * dvdWidth + x) * 4
			if (rgba[at + 3]! < 128) return 0
			const [r, g, b] = [rgba[at]!, rgba[at + 1]!, rgba[at + 2]!]
			return b >= g && b >= r ? 3 : g >= r ? 2 : 1
		},
	)
}
