export const dvdWidth = 720
export const dvdHeight = 480
export const subtitleShadowLimit = 8

export type Rect = { x: number; y: number; width: number; height: number }
export type Action =
	| { kind: "menu"; menu: string }
	| { kind: "title" }
	| { kind: "chapter"; chapter: string }

export type Still = number | { frame: number }
export type ProjectFont = { id: string; source: string }
export type SubtitleStyle = {
	font?: string
	size: number
	fill: string
	outline: string
	outlineWidth: number
	shadowX?: number
	shadowY?: number
	background: string
	backgroundOpacity: number
	y: number
	align: "left" | "center" | "right"
}
export const defaultSubtitleStyle: SubtitleStyle = {
	size: 20,
	fill: "#f6eddb",
	outline: "#181522",
	outlineWidth: 0,
	background: "#181522",
	backgroundOpacity: 0.85,
	y: 390,
	align: "center",
}

type LayerBase = { id: string; box: Rect }
export type Layer =
	| (LayerBase & { kind: "art"; still: Still; source?: never })
	| (LayerBase & { kind: "art"; source: string; still?: never })
	| (LayerBase & { kind: "label"; text: string })
	| (LayerBase & { kind: "rect"; fill: string })
	| (LayerBase & {
			kind: "button"
			text: string
			still?: Still
			action: Action
	  })
export type Menu = { id: string; name: string; layers: Layer[] }
export type Project = {
	version: 1
	name: string
	fonts?: ProjectFont[]
	menuFont?: string
	title: {
		source: string
		in: number
		out: number
		chapters: { id: string; name: string; at: number }[]
		subtitles: { language: string; source: string; style?: SubtitleStyle }
	}
	menus: Menu[]
}

export type BuildProgress = { stage: string; encoded?: boolean }
export type WorkspaceStatus = {
	revision: string | null
	playable: { revision: string; build: string; encoded: boolean } | null
	stage: string
	error?: string
	playerError?: string
	webDvd?: boolean
}

export const remoteCommands = [
	"up",
	"down",
	"left",
	"right",
	"enter",
	"menu",
	"subtitles",
	"previous",
	"next",
] as const
export type RemoteCommand = (typeof remoteCommands)[number]

function object(value: unknown, at: string): Record<string, unknown> {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		throw new Error(`${at} must be an object`)
	}
	return value as Record<string, unknown>
}

function list(value: unknown, at: string, max: number): unknown[] {
	if (!Array.isArray(value) || value.length > max) {
		throw new Error(`${at} must be a list with at most ${max} entries`)
	}
	return value
}

function string(value: unknown, at: string, max = 70): string {
	if (
		typeof value !== "string" ||
		!value.trim() ||
		value.length > max ||
		/[\u0000-\u001f]/.test(value)
	) {
		throw new Error(`${at} must be text of 1–${max} characters`)
	}
	return value
}

function id(value: unknown, at: string): string {
	const result = string(value, at, 36)
	if (!/^[a-z][a-z0-9-]*$/.test(result))
		throw new Error(`${at} must be a lowercase identifier`)
	return result
}

function source(value: unknown, at: string): string {
	const result = string(value, at, 200)
	if (!result.split("/").every((part) => /^[\w-][\w.-]*$/.test(part))) {
		throw new Error(`${at} must be a project-relative media path`)
	}
	return result
}

function number(value: unknown, at: string, min: number, max: number): number {
	if (
		typeof value !== "number" ||
		!Number.isFinite(value) ||
		value < min ||
		value > max
	) {
		throw new Error(`${at} must be between ${min} and ${max}`)
	}
	return value
}

function box(value: unknown, at: string): Rect {
	const input = object(value, at)
	const x = number(input.x, `${at}.x`, 0, dvdWidth - 32)
	const y = number(input.y, `${at}.y`, 0, dvdHeight - 24)
	return {
		x: Math.round(x / 2) * 2,
		y: Math.round(y / 2) * 2,
		width:
			Math.round(number(input.width, `${at}.width`, 32, dvdWidth - x) / 2) * 2,
		height:
			Math.round(number(input.height, `${at}.height`, 24, dvdHeight - y) / 2) *
			2,
	}
}

function unique(entries: { id: string }[], at: string) {
	if (new Set(entries.map((entry) => entry.id)).size !== entries.length) {
		throw new Error(`${at} must have unique IDs`)
	}
}

function action(value: unknown, at: string): Action {
	const input = object(value, at)
	switch (input.kind) {
		case "menu":
			return { kind: "menu", menu: id(input.menu, `${at}.menu`) }
		case "title":
			return { kind: "title" }
		case "chapter":
			return { kind: "chapter", chapter: id(input.chapter, `${at}.chapter`) }
		default:
			throw new Error(`${at} must target a menu, title, or chapter`)
	}
}

function color(value: unknown, at: string) {
	if (typeof value !== "string" || !/^#[a-f\d]{6}$/i.test(value))
		throw new Error(`${at} needs a #RRGGBB color`)
	return value.toLowerCase()
}

export function subtitleStyle(
	value: unknown,
	fonts: ProjectFont[],
): SubtitleStyle {
	const input = { ...defaultSubtitleStyle, ...object(value, "Subtitle style") }
	const font = fontReference(input.font, fonts, "Subtitle font")
	const size = number(input.size, "Subtitle size", 12, 34)
	const shadowX = Math.round(
		number(
			input.shadowX ?? 0,
			"Subtitle shadow X",
			-subtitleShadowLimit,
			subtitleShadowLimit,
		),
	)
	const shadowY = Math.round(
		number(
			input.shadowY ?? 0,
			"Subtitle shadow Y",
			-subtitleShadowLimit,
			subtitleShadowLimit,
		),
	)
	const align = input.align
	if (align !== "left" && align !== "center" && align !== "right")
		throw new Error("Subtitle alignment must be left, center, or right")
	return {
		...(font === undefined ? {} : { font }),
		size,
		fill: color(input.fill, "Subtitle text color"),
		outline: color(input.outline, "Subtitle outline color"),
		outlineWidth: number(input.outlineWidth, "Subtitle outline width", 0, 4),
		...(shadowX === 0 ? {} : { shadowX }),
		...(shadowY === 0 ? {} : { shadowY }),
		background: color(input.background, "Subtitle background"),
		backgroundOpacity: number(
			input.backgroundOpacity,
			"Subtitle background opacity",
			0,
			1,
		),
		y:
			Math.round(
				number(
					input.y,
					"Subtitle vertical position",
					0,
					Math.floor((dvdHeight - Math.ceil(2.5 * size + 11)) / 2) * 2,
				) / 2,
			) * 2,
		align,
	}
}

function fontReference(value: unknown, fonts: ProjectFont[], at: string) {
	if (value === undefined) return undefined
	const name = id(value, at)
	if (!fonts.some((font) => font.id === name))
		throw new Error(`${at} refers to an undeclared font: ${name}`)
	return name
}

function layer(value: unknown, at: string): Layer {
	const input = object(value, at)
	const base = {
		id: id(input.id, `${at}.id`),
		box: box(input.box, `${at}.box`),
	}
	const still = (): Still => {
		if (typeof input.still === "number")
			return number(input.still, `${at}.still`, 0, 86400)
		const frame = number(
			object(input.still, `${at}.still`).frame,
			`${at}.still.frame`,
			0,
			10_000_000,
		)
		if (!Number.isInteger(frame))
			throw new Error(`${at}.still.frame needs a whole frame number`)
		return { frame }
	}
	switch (input.kind) {
		case "art": {
			if (input.source === undefined)
				return { ...base, kind: "art", still: still() }
			if (input.still !== undefined)
				throw new Error(`${at} must select an image or a source frame`)
			const path = source(input.source, `${at}.source`)
			if (!/\.(png|jpe?g)$/i.test(path))
				throw new Error(`${at} needs PNG or JPEG artwork`)
			return { ...base, kind: "art", source: path }
		}
		case "rect":
			return { ...base, kind: "rect", fill: color(input.fill, `${at}.fill`) }
		case "label":
			return { ...base, kind: "label", text: string(input.text, `${at}.text`) }
		case "button": {
			if (input.still !== undefined && base.box.height < 38) {
				throw new Error(`${at} needs at least 38 pixels of height for a still`)
			}
			return {
				...base,
				kind: "button",
				text: string(input.text, `${at}.text`),
				...(input.still === undefined ? {} : { still: still() }),
				action: action(input.action, `${at}.action`),
			}
		}
		default:
			throw new Error(
				`${at} must be artwork, a rectangle, a label, or a button`,
			)
	}
}

export function validateProject(value: unknown): Project {
	const input = object(value, "Project")
	if (input.version !== 1) throw new Error("Expected disc project version 1")
	const fonts =
		input.fonts === undefined
			? []
			: list(input.fonts, "Project fonts", 24).map((entry) => {
					const font = object(entry, "Font")
					const file = source(font.source, "Font source")
					if (!/\.(ttf|otf)$/i.test(file))
						throw new Error("Project fonts must be TTF or OTF files")
					return { id: id(font.id, "Font ID"), source: file }
				})
	unique(fonts, "Project fonts")
	const menuFont = fontReference(input.menuFont, fonts, "Menu font")
	const title = object(input.title, "Title")
	const start = number(title.in, "Title in", 0, 86400)
	const end = number(title.out, "Title out", start + 1, 86400)
	const chapters = list(title.chapters, "Chapters", 98)
		.map((entry, index) => {
			const chapter = object(entry, `Chapter ${index + 1}`)
			return {
				id: id(chapter.id, "Chapter ID"),
				name: string(chapter.name, "Chapter name"),
				at: number(chapter.at, "Chapter time", 0, 86400),
			}
		})
		.sort((a, b) => a.at - b.at)
	unique(chapters, "Chapters")
	for (let index = 1; index < chapters.length; index++) {
		if (chapters[index]!.at - chapters[index - 1]!.at < 0.5) {
			throw new Error("Chapter markers must be at least half a second apart")
		}
	}
	const subtitles = object(title.subtitles, "Subtitles")
	const language = string(subtitles.language, "Subtitle language", 2)
	if (!/^[a-z]{2}$/.test(language))
		throw new Error("Use a two-letter subtitle language code")
	const menus = list(input.menus, "Menus", 20).map((entry, index) => {
		const menu = object(entry, `Menu ${index + 1}`)
		const name = string(menu.name, "Menu name")
		const layers = list(menu.layers, `${name} layers`, 72).map((value, i) =>
			layer(value, `${name} layer ${i + 1}`),
		)
		unique(layers, `${name} layers`)
		const buttons = layers.filter((entry) => entry.kind === "button")
		if (buttons.length < 1 || buttons.length > 36) {
			throw new Error(`${name} must contain 1–36 DVD buttons`)
		}
		return { id: id(menu.id, "Menu ID"), name, layers }
	})
	if (!menus.length) throw new Error("A disc needs a root menu")
	unique(menus, "Menus")
	for (const menu of menus) {
		for (const entry of menu.layers) {
			if (entry.kind !== "button") continue
			const target = entry.action
			if (
				target.kind === "menu" &&
				!menus.some(({ id }) => id === target.menu)
			) {
				throw new Error(`${menu.name} / ${entry.text} points to a missing menu`)
			}
			if (target.kind === "chapter") {
				const chapter = chapters.find(({ id }) => id === target.chapter)
				if (!chapter)
					throw new Error(
						`${menu.name} / ${entry.text} points to a missing chapter`,
					)
				if (chapter.at > end - 0.5)
					throw new Error(
						`${menu.name} / ${entry.text} points past the playback range. Move Out later or change the button target.`,
					)
			}
		}
	}
	return {
		version: 1,
		name: string(input.name, "Project name"),
		menus,
		...(input.fonts === undefined ? {} : { fonts }),
		...(menuFont === undefined ? {} : { menuFont }),
		title: {
			source: source(title.source, "Title source"),
			in: start,
			out: end,
			chapters,
			subtitles: {
				language,
				source: source(subtitles.source, "Subtitle source"),
				...(subtitles.style === undefined
					? {}
					: { style: subtitleStyle(subtitles.style, fonts) }),
			},
		},
	}
}

export function stillAt(layer: Layer): Still | undefined {
	return layer.kind === "art" || layer.kind === "button"
		? layer.still
		: undefined
}

export function stillKey(still: Still) {
	return typeof still === "number" ? `at=${still}` : `frame=${still.frame}`
}

export function xml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;")
}

/** The editor and the rasterized DVD background use the same scene. */
export function menuScene(
	menu: Menu,
	stillUrl: (at: Still) => string,
	artworkUrl: (path: string) => string,
	fontFamily = "DejaVu Sans, sans-serif",
): string {
	const layers = menu.layers.map((layer) => {
		const { x, y, width, height } = layer.box
		if (layer.kind === "rect")
			return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${layer.fill}"/>`
		const at = stillAt(layer)
		const asset =
			layer.kind === "art" && layer.source
				? artworkUrl(layer.source)
				: at !== undefined
					? stillUrl(at)
					: undefined
		const image =
			asset === undefined
				? ""
				: `<image x="${x}" y="${y}" width="${width}" height="${height - (layer.kind === "button" ? 30 : 0)}" href="${xml(asset)}" preserveAspectRatio="xMidYMid slice"/>`
		if (layer.kind === "art") return image
		const clip = `clip-${layer.id}`
		const bounds = `<clipPath id="${clip}"><rect x="${x + 2}" y="${y}" width="${width - 4}" height="${height}"/></clipPath>`
		if (layer.kind === "label") {
			return `${bounds}<text clip-path="url(#${clip})" x="${x}" y="${y + height * 0.72}" fill="#f6eddb" font-size="${Math.round(height * 0.67)}" font-weight="700">${xml(layer.text)}</text>`
		}
		const textY = at === undefined ? y + height / 2 + 6 : y + height - 10
		return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#222239" stroke="#737087" stroke-width="2"/>${image}${bounds}<text clip-path="url(#${clip})" x="${x + 11}" y="${textY}" fill="#f6eddb" font-size="17" font-weight="700">${xml(layer.text)}</text>`
	})
	return `<g font-family="${xml(fontFamily)}"><rect width="720" height="480" fill="#151426"/><path d="M0 438H720 M0 442H720" stroke="#332b4b"/>${layers.join("")}</g>`
}
