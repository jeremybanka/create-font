import { createHash } from "node:crypto"
import {
	access,
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rename,
	rm,
	writeFile,
} from "node:fs/promises"
import { join, resolve } from "node:path"

import {
	defaultSubtitleStyle,
	dvdHeight,
	dvdWidth,
	menuScene,
	stillAt,
	stillKey,
	validateProject,
	xml,
} from "./project.ts"
import type { Action, BuildProgress, Layer, Menu, Project } from "./project.ts"
import { digestFile, ffmpeg, mediaPath, readArtwork, run } from "./tools.ts"
import {
	projectFont,
	sourceStill,
	subpicture,
	svgPng,
} from "./authoring-media.ts"
import type { RasterFont } from "./authoring-media.ts"
import { parseCues, subtitleBitmap } from "./subtitle-authoring.ts"

type Button = Extract<Layer, { kind: "button" }>

export type DiscBuild = {
	disc: string
	iso: string
	encoded: boolean
	footageKey: string
}

const encodeOptions = [
	"-target",
	"ntsc-dvd",
	"-aspect",
	"16:9",
	"-g",
	"15",
	"-threads",
	"2",
]
const exists = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	)

function dvdTime(time: number) {
	const millis = Math.round(time * 1000)
	const seconds = (millis % 60_000) / 1000
	return `${Math.floor(millis / 3_600_000)}:${String(Math.floor(millis / 60_000) % 60).padStart(2, "0")}:${seconds.toFixed(3).padStart(6, "0")}`
}

function pictureXml(content: string) {
	return `<subpictures format="NTSC"><stream>${content}</stream></subpictures>`
}

async function subtitleMux(
	source: string,
	encoded: string,
	title: Project["title"],
	directory: string,
	font: RasterFont | undefined,
	signal?: AbortSignal,
) {
	const clips: string[] = []
	for (const cue of parseCues(await readFile(source, "utf8"))) {
		const start = Math.max(0, cue.start - title.in)
		const end = Math.min(title.out - title.in, cue.end - title.in)
		if (end - start < 0.07) continue
		const image = join(directory, `subtitle-${clips.length}.png`)
		await writeFile(
			image,
			await subtitleBitmap(
				directory,
				cue,
				title.subtitles.style ?? defaultSubtitleStyle,
				font,
				signal,
			),
		)
		clips.push(
			`<spu start="${dvdTime(start)}" end="${dvdTime(end)}" image="${xml(image)}" xoffset="0" yoffset="0"/>`,
		)
	}
	if (!clips.length)
		throw new Error(
			"The playback range needs at least one overlapping subtitle cue",
		)
	const control = join(directory, "subtitles.xml")
	await writeFile(control, pictureXml(clips.join("\n")))
	const output = join(directory, "title-subs.mpg")
	await run("spumux", [control], { input: encoded, output, signal })
	return output
}

function neighbor(
	buttons: Button[],
	from: Button,
	axis: "x" | "y",
	direction: number,
) {
	const center = (button: Button, dimension: "x" | "y") =>
		button.box[dimension] +
		button.box[dimension === "x" ? "width" : "height"] / 2
	const crossAxis = axis === "x" ? "y" : "x"
	let closest = from.id
	let cost = Infinity
	for (const candidate of buttons) {
		const forward = (center(candidate, axis) - center(from, axis)) * direction
		if (forward <= 4) continue
		const across = Math.abs(
			center(candidate, crossAxis) - center(from, crossAxis),
		)
		const distance = forward + across * 2
		if (distance >= cost) continue
		closest = candidate.id
		cost = distance
	}
	return closest
}

async function renderMenu(
	menu: Menu,
	source: string,
	root: string,
	directory: string,
	font: RasterFont | undefined,
	signal?: AbortSignal,
) {
	await mkdir(directory)
	const stills = new Map<string, string>()
	const artwork = new Map<string, string>()
	for (const layer of menu.layers) {
		if (layer.kind === "art" && layer.source && !artwork.has(layer.source)) {
			const { image, type } = await readArtwork(root, layer.source)
			artwork.set(
				layer.source,
				`data:${type};base64,${image.toString("base64")}`,
			)
		}
		const at = stillAt(layer)
		if (at === undefined || stills.has(stillKey(at))) continue
		const frame = await sourceStill(source, at, signal)
		if (!frame.length)
			throw new Error(`${menu.name}: no source frame for ${stillKey(at)}`)
		stills.set(
			stillKey(at),
			`data:image/jpeg;base64,${frame.toString("base64")}`,
		)
	}
	const png = await svgPng(
		directory,
		`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480">${menuScene(
			menu,
			(at) => stills.get(stillKey(at))!,
			(path) => artwork.get(path)!,
			font?.family,
		)}</svg>`,
		signal,
		font?.env,
	)
	const video = join(directory, "menu.mpg")
	await ffmpeg(
		[
			"-loop",
			"1",
			"-framerate",
			"30000/1001",
			"-i",
			png,
			"-f",
			"lavfi",
			"-i",
			"anullsrc=r=48000:cl=stereo",
			"-t",
			"0.8",
			...encodeOptions,
			video,
		],
		signal,
	)
	const buttons = menu.layers.filter((layer) => layer.kind === "button")
	const highlight = join(directory, "highlight.png")
	const select = join(directory, "select.png")
	const outline = (x: number, y: number) => {
		for (const button of buttons) {
			const { box } = button
			const dx = x - box.x
			const dy = y - box.y
			if (
				dx >= 0 &&
				dy >= 0 &&
				dx < box.width &&
				dy < box.height &&
				Math.min(dx, dy, box.width - 1 - dx, box.height - 1 - dy) < 4
			)
				return 1
		}
		return 0
	}
	await writeFile(
		highlight,
		subpicture(
			dvdWidth,
			dvdHeight,
			[
				[0, 0, 0, 0],
				[255, 215, 118, 255],
			],
			outline,
		),
	)
	await writeFile(
		select,
		subpicture(
			dvdWidth,
			dvdHeight,
			[
				[0, 0, 0, 0],
				[253, 140, 100, 255],
			],
			outline,
		),
	)
	const controls = buttons.map((button) => {
		const { x, y, width, height } = button.box
		return `<button name="${button.id}" x0="${x}" y0="${y}" x1="${x + width}" y1="${y + height}" up="${neighbor(buttons, button, "y", -1)}" down="${neighbor(buttons, button, "y", 1)}" left="${neighbor(buttons, button, "x", -1)}" right="${neighbor(buttons, button, "x", 1)}"/>`
	})
	const control = join(directory, "menu.xml")
	await writeFile(
		control,
		pictureXml(
			`<spu start="00:00:00.00" highlight="${xml(highlight)}" select="${xml(select)}" force="yes">${controls.join("\n")}</spu>`,
		),
	)
	const output = join(directory, "menu-buttons.mpg")
	await run("spumux", [control], { input: video, output, signal })
	return output
}

function discXml(
	project: Project,
	disc: string,
	title: string,
	menus: string[],
) {
	const { chapters, in: start, out: end } = project.title
	const authoredTime = (at: number) => (at - start < 0.5 ? start : at)
	const times = [
		...new Set([
			start,
			...chapters
				.filter(({ at }) => at <= end - 0.5)
				.map(({ at }) => authoredTime(at)),
		]),
	]
	function command(action: Action) {
		switch (action.kind) {
			case "menu":
				return `jump menu ${project.menus.findIndex(({ id }) => id === action.menu) + 1};`
			case "title":
				return "jump title 1;"
			case "chapter": {
				const chapter = chapters.find(({ id }) => id === action.chapter)!
				return `jump title 1 chapter ${times.indexOf(authoredTime(chapter.at)) + 1};`
			}
		}
	}
	return `<dvdauthor dest="${xml(disc)}">
<vmgm><fpc>jump titleset 1 menu entry root;</fpc><menus><video format="ntsc" aspect="16:9"/></menus></vmgm>
<titleset>
<menus><video format="ntsc" aspect="16:9" widescreen="nopanscan"/><audio format="ac3"/>${project.menus
		.map(
			(menu, index) => `
<pgc${index === 0 ? ' entry="root"' : ""}><pre>button = 1024;</pre>
<vob file="${xml(menus[index]!)}" pause="inf"/>
${menu.layers
	.filter((layer) => layer.kind === "button")
	.map(
		(layer) => `<button name="${layer.id}">${command(layer.action)}</button>`,
	)
	.join("\n")}
</pgc>`,
		)
		.join("")}</menus>
<titles><video format="ntsc" aspect="16:9" widescreen="nopanscan"/><audio format="ac3"/><subpicture lang="${project.title.subtitles.language}"/>
<pgc><vob file="${xml(title)}" chapters="${times.map((at) => dvdTime(at - start)).join(",")}"/><post>call menu entry root;</post></pgc>
</titles></titleset></dvdauthor>`
}

/** Both the workspace and headless CLI author the same DVD assets. A build destination must be new. */
export async function compileDisc(options: {
	root: string
	project: Project
	destination: string
	cache: string
	signal?: AbortSignal
	progress?: (progress: BuildProgress) => void
}): Promise<DiscBuild> {
	const project = validateProject(options.project)
	const { signal, progress } = options
	const root = await realpath(options.root)
	const destination = resolve(options.destination)
	const cache = resolve(options.cache)
	const title = project.title
	progress?.({ stage: "Checking source" })
	const [source, subtitles] = await Promise.all([
		mediaPath(root, title.source),
		mediaPath(root, title.subtitles.source),
	])
	const [videoHash, subtitleHash, probe] = await Promise.all([
		digestFile(source, signal),
		digestFile(subtitles, signal),
		run(
			"ffprobe",
			[
				"-v",
				"error",
				"-show_entries",
				"format=duration:stream=codec_type",
				"-of",
				"json",
				source,
			],
			{ signal },
		),
	])
	const media = JSON.parse(probe.toString()) as {
		format?: { duration?: string }
		streams?: { codec_type: string }[]
	}
	const duration = Number(media.format?.duration)
	if (
		!media.streams?.some(({ codec_type }) => codec_type === "video") ||
		!Number.isFinite(duration)
	) {
		throw new Error(
			"The title source must be seekable video with a known duration",
		)
	}
	if (title.out > duration + 0.02)
		throw new Error(`Playback out exceeds the ${duration.toFixed(2)}s source`)
	if (
		project.menus.some(({ layers }) =>
			layers.some((layer) => {
				const at = stillAt(layer)
				return typeof at === "number" && at >= duration
			}),
		)
	) {
		throw new Error(
			`Choose a still before the end of the ${duration.toFixed(2)}s source`,
		)
	}
	const footageKey = createHash("sha256")
		.update(
			JSON.stringify([
				"disc-title-2",
				encodeOptions,
				videoHash,
				title.in,
				title.out,
			]),
		)
		.digest("hex")
	const subtitleFont = project.fonts?.find(
		({ id }) => id === title.subtitles.style?.font,
	)
	const menuFont = project.fonts?.find(({ id }) => id === project.menuFont)
	const subtitleFontHash = subtitleFont
		? await digestFile(await mediaPath(root, subtitleFont.source), signal)
		: undefined
	const subtitleKey = createHash("sha256")
		.update(
			JSON.stringify([
				"disc-cues-3",
				footageKey,
				subtitleHash,
				title.subtitles.style,
				subtitleFontHash,
			]),
		)
		.digest("hex")
	await mkdir(cache, { recursive: true })
	await mkdir(destination)
	let completed = false
	let cacheStage: string | undefined
	let titleRasterFont: RasterFont | undefined
	let menuRasterFont: RasterFont | undefined
	try {
		if (subtitleFont)
			titleRasterFont = await projectFont(root, subtitleFont, signal)
		if (menuFont)
			menuRasterFont =
				menuFont.id === subtitleFont?.id
					? titleRasterFont
					: await projectFont(root, menuFont, signal)
		cacheStage = await mkdtemp(join(cache, ".pending-"))
		async function store(input: string, target: string) {
			const staging = join(cacheStage!, "title.mpg")
			await copyFile(input, staging)
			signal?.throwIfAborted()
			await rename(staging, target)
		}
		const work = await mkdtemp(join(destination, ".compile-"))
		const footage = join(cache, `${footageKey}.mpg`)
		const encoded = !(await exists(footage))
		if (encoded) {
			progress?.({ stage: "Encoding title" })
			const temporary = join(work, "footage.mpg")
			const hasAudio = media.streams.some(
				({ codec_type }) => codec_type === "audio",
			)
			await ffmpeg(
				[
					"-ss",
					String(title.in),
					"-i",
					source,
					...(hasAudio
						? ["-map", "0:v:0", "-map", "0:a:0"]
						: [
								"-f",
								"lavfi",
								"-i",
								"anullsrc=r=48000:cl=stereo",
								"-map",
								"0:v:0",
								"-map",
								"1:a:0",
							]),
					"-vf",
					"scale=720:480,setsar=32/27",
					"-af",
					"asetpts=N/SR/TB",
					"-t",
					String(title.out - title.in),
					...encodeOptions,
					temporary,
				],
				signal,
			)
			await store(temporary, footage)
		}
		const titleMpg = join(cache, `${subtitleKey}.mpg`)
		if (!(await exists(titleMpg))) {
			progress?.({ stage: "Multiplexing subtitles", encoded })
			await store(
				await subtitleMux(
					subtitles,
					footage,
					title,
					work,
					titleRasterFont,
					signal,
				),
				titleMpg,
			)
		}
		progress?.({ stage: "Rendering DVD menus", encoded })
		const menuVideos: string[] = []
		for (const menu of project.menus) {
			menuVideos.push(
				await renderMenu(
					menu,
					source,
					root,
					join(work, menu.id),
					menuRasterFont,
					signal,
				),
			)
		}
		progress?.({ stage: "Authoring DVD navigation", encoded })
		const disc = join(destination, "disc")
		const control = join(work, "disc.xml")
		await writeFile(control, discXml(project, disc, titleMpg, menuVideos))
		await run("dvdauthor", ["-x", control], { signal })
		progress?.({ stage: "Writing disc image", encoded })
		const iso = join(destination, "disc.iso")
		await run(
			"genisoimage",
			["-dvd-video", "-udf", "-V", "DISC_PROJECT", "-o", iso, disc],
			{ signal },
		)
		await rm(work, { recursive: true })
		completed = true
		return { disc, iso, encoded, footageKey }
	} finally {
		await menuRasterFont?.close()
		if (titleRasterFont !== menuRasterFont) await titleRasterFont?.close()
		if (cacheStage) await rm(cacheStage, { recursive: true, force: true })
		if (!completed) await rm(destination, { recursive: true, force: true })
	}
}
