import "@atom.io/devtools/css"

import { mountAtomIODevtools } from "@atom.io/devtools"
import { render as renderSpa } from "@atom.io/spa"

import { DiscWorkbench } from "./DiscWorkbench.tsx"
import { createEditorHistory } from "./editor-history.ts"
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
import type {
	Action,
	Layer,
	Project,
	Rect,
	Still,
	SubtitleStyle,
	WorkspaceStatus,
} from "./project.ts"
import { startRemote } from "./remote.ts"
import { createWebDvdPreview } from "./webdvd-preview.ts"

function element<T extends Element = HTMLElement>(id: string) {
	return document.querySelector<T>(`#${id}`)!
}

function options(
	select: HTMLSelectElement,
	entries: [string, string][],
	selected?: string,
) {
	select.replaceChildren(
		...entries.map(
			([value, text]) => new Option(text, value, false, value === selected),
		),
	)
}

type Snapshot = { project: Project; revision: string }
const history = createEditorHistory()
renderSpa(() => DiscWorkbench(), element("workbench-host"), {
	store: history.store,
}).flush()
let loadingExternal = false
let snapshot: Snapshot | undefined
let project: Project | undefined
let menuId = ""
let layerId = ""
let pending = false
let saving = false
let saveTimer: number | undefined
let localError: string | undefined
let buildError: string | undefined
let media = ""
let frames: number[] = []
let currentFrame = 0
let framePreviewTimer: number | undefined
let mode: "menu" | "subtitle" = "menu"
let cues: { start: number; end: number; lines: string[] }[] = []
let cueSource: string | undefined
let cueIndex = 0
let menuFontFace: FontFace | undefined
let menuFontKey = ""
let viewBuild = ""

const undoEdit = element<HTMLButtonElement>("undo-edit")
const redoEdit = element<HTMLButtonElement>("redo-edit")
const stage = element<SVGSVGElement>("stage")
const menuSelect = element<HTMLSelectElement>("menu-select")
const layerSelect = element<HTMLSelectElement>("layer-select")
const addLayer = element<HTMLSelectElement>("add-layer")
const target = element<HTMLSelectElement>("target")
const artwork = element<HTMLInputElement>("artwork-path")
const layerText = element<HTMLInputElement>("layer-text")
const sourceVideo = element<HTMLVideoElement>("source-video")
const exactStill = element<HTMLImageElement>("source-still")
const frameNumber = element<HTMLInputElement>("frame-number")
const menuFont = element<HTMLSelectElement>("menu-font")
const subtitleFont = element<HTMLSelectElement>("subtitle-font")
const cueSelect = element<HTMLSelectElement>("subtitle-cue")
const subtitleFields = [
	"size",
	"fill",
	"outline",
	"outlineWidth",
	"background",
	"backgroundOpacity",
	"y",
	"align",
] as const
const scrub = element<HTMLInputElement>("scrub")
const useFrame = element<HTMLButtonElement>("use-frame")
const removeLayer = element<HTMLButtonElement>("remove-layer")
const inPoint = element<HTMLInputElement>("in-point")
const outPoint = element<HTMLInputElement>("out-point")
const coordinates = ["x", "y", "width", "height"] as const
const canvasMenu = () => project?.menus.find(({ id }) => id === menuId)
const selectedLayer = () =>
	canvasMenu()?.layers.find(({ id }) => id === layerId)
const isFrameLayer = (
	layer?: Layer,
): layer is Extract<Layer, { kind: "art" | "button" }> =>
	layer?.kind === "art" || layer?.kind === "button"
const range = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value))
const even = (value: number) => Math.round(value / 2) * 2

function setMessage(element: HTMLElement, message?: string) {
	element.hidden = !message
	element.textContent = message ?? ""
}

function showErrors() {
	setMessage(element("workspace-error"), localError ?? buildError)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(path, init)
	const result = await response.json()
	if (!response.ok) throw new Error(result.error ?? response.statusText)
	return result as T
}

function actionValue(action: Action) {
	switch (action.kind) {
		case "title":
			return "title"
		case "menu":
			return `menu:${action.menu}`
		case "chapter":
			return `chapter:${action.chapter}`
	}
}

function layerName(layer: Layer) {
	if (layer.kind === "rect") return `Rectangle · ${layer.fill}`
	if (layer.kind !== "art") return layer.text
	if (layer.source !== undefined) return layer.source
	return typeof layer.still === "number"
		? `Thumbnail · ${layer.still.toFixed(2)} s`
		: `Thumbnail · Frame ${layer.still.frame}`
}

function stillUrl(still: Still) {
	return `/api/still?${stillKey(still)}&rev=${snapshot?.revision ?? ""}&build=${viewBuild}`
}

function loadMenuFont() {
	const id = project?.menuFont
	const key = id
		? `${id}:${viewBuild}:${project?.fonts?.find((font) => font.id === id)?.source}`
		: ""
	if (key === menuFontKey) return
	menuFontKey = key
	if (menuFontFace) document.fonts.delete(menuFontFace)
	menuFontFace = undefined
	if (!id) return
	const face = new FontFace(
		"Disc project font",
		`url(/api/font?id=${encodeURIComponent(id)}&build=${viewBuild})`,
		{ weight: "700" },
	)
	void face
		.load()
		.then(() => {
			if (menuFontKey !== key) return
			document.fonts.add(face)
			menuFontFace = face
			draw()
		})
		.catch(() => {
			if (menuFontKey === key) {
				localError = `Could not load project font ${id}`
				showErrors()
			}
		})
}

function fontOptions(select: HTMLSelectElement, selected?: string) {
	options(
		select,
		[
			["", "DejaVu Sans"],
			...(project?.fonts ?? []).map(({ id }): [string, string] => [id, id]),
		],
		selected ?? "",
	)
}

function draw() {
	const menu = canvasMenu()
	const selection = selectedLayer()
	if (!menu) return
	const hitAreas = menu.layers.map(
		({ id, box }) =>
			`<rect data-overlay="hit" data-layer="${xml(id)}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"/>`,
	)
	const handle = selection
		? `<rect data-overlay="selection" x="${selection.box.x}" y="${selection.box.y}" width="${selection.box.width}" height="${selection.box.height}"/>
<rect aria-hidden="true" data-layer="${xml(selection.id)}" data-resize="true" x="${selection.box.x + selection.box.width - 7}" y="${selection.box.y + selection.box.height - 7}" width="14" height="14"/>`
		: ""
	const artUrl = (source: string) =>
		`/api/artwork?source=${encodeURIComponent(source)}&rev=${snapshot?.revision ?? ""}`
	stage.innerHTML =
		menuScene(
			menu,
			stillUrl,
			artUrl,
			menuFontFace ? "Disc project font" : undefined,
		) +
		hitAreas.join("") +
		handle
}

function showGeometry() {
	const layer = selectedLayer()
	for (const key of coordinates) {
		const input = element<HTMLInputElement>(key)
		input.value = layer ? String(layer.box[key]) : ""
	}
}

function render() {
	if (!project) return
	const menu = canvasMenu()
	if (!menu) return
	const layer = selectedLayer()
	element("project-name").textContent = project.name
	options(
		menuSelect,
		project.menus.map(({ id, name }) => [id, name]),
		menu.id,
	)
	options(
		layerSelect,
		menu.layers.toReversed().map((entry) => [entry.id, layerName(entry)]),
		layer?.id,
	)
	fontOptions(menuFont, project.menuFont)
	loadMenuFont()
	draw()
	const layerIndex = menu.layers.findIndex(({ id }) => id === layerId)
	element<HTMLButtonElement>("layer-front").disabled =
		layerIndex < 0 || layerIndex >= menu.layers.length - 1
	element<HTMLButtonElement>("layer-back").disabled = layerIndex <= 0
	element("layer-settings").hidden = !layer
	element("artwork-row").hidden = layer?.kind !== "art"
	if (layer?.kind === "art") artwork.value = layer.source ?? ""
	element("text-row").hidden =
		layer?.kind !== "button" && layer?.kind !== "label"
	element("fill-row").hidden = layer?.kind !== "rect"
	if (layer?.kind === "rect")
		element<HTMLInputElement>("layer-fill").value = layer.fill
	element("target-row").hidden = layer?.kind !== "button"
	useFrame.disabled = !isFrameLayer(layer)
	removeLayer.disabled =
		!layer ||
		(layer.kind === "button" &&
			menu.layers.filter((entry) => entry.kind === "button").length <= 1)
	if (layer?.kind === "label" || layer?.kind === "button")
		layerText.value = layer.text
	if (layer?.kind === "button") {
		options(
			target,
			[
				["title", "Play title from the start"],
				...project.title.chapters.map(({ id, name }): [string, string] => [
					`chapter:${id}`,
					`Chapter · ${name}`,
				]),
				...project.menus.map(({ id, name }): [string, string] => [
					`menu:${id}`,
					`Menu · ${name}`,
				]),
			],
			actionValue(layer.action),
		)
	}
	showGeometry()
	inPoint.value = String(project.title.in)
	outPoint.value = String(project.title.out)
	element("chapter-list").replaceChildren(
		...project.title.chapters.map(({ at, name }) => {
			const button = document.createElement("button")
			button.type = "button"
			button.textContent = `${name} · ${at.toFixed(1)} s`
			button.addEventListener("click", () => seek(at))
			return button
		}),
	)
	if (project.title.source !== media) {
		media = project.title.source
		frames = []
		exactStill.hidden = true
		updateFrames()
		scrub.max = String(project.title.out)
		sourceVideo.src = "/api/source"
		loadFrames()
	}
	if (mode === "subtitle") {
		showSubtitleFields()
		loadCues()
	}
}

function syncHistoryControls() {
	const { at, length } = history.inspect()
	undoEdit.disabled = Boolean(drag) || at === 0
	redoEdit.disabled = Boolean(drag) || at >= length
}

function replaceDraft(value: Project) {
	project = structuredClone(value)
	menuId = (canvasMenu() ?? project.menus[0]!).id
	layerId =
		(
			selectedLayer() ??
			canvasMenu()!.layers.find((layer) => layer.kind === "button")
		)?.id ?? ""
	render()
}

function adopt(value: Snapshot) {
	snapshot = value
	loadingExternal = true
	try {
		history.reset(value.project)
		replaceDraft(value.project)
	} finally {
		loadingExternal = false
		syncHistoryControls()
	}
}

function changed() {
	pending = true
	localError = undefined
	showErrors()
	clearTimeout(saveTimer)
	saveTimer = window.setTimeout(() => {
		void save()
	}, 140)
}

async function save() {
	if (!pending || saving || !snapshot) return
	const committed = history.read()
	if (!committed) return
	saving = true
	pending = false
	try {
		const validated = validateProject(committed)
		const next = await request<Snapshot>("/api/project", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ revision: snapshot.revision, project: validated }),
		})
		snapshot = next
		if (!pending && !drag) {
			draw()
			if (mode === "subtitle") paintCue()
		}
	} catch (error) {
		localError = error instanceof Error ? error.message : String(error)
		showErrors()
	} finally {
		saving = false
		if (pending) void save()
	}
}

function commitEdit() {
	if (!project) return
	try {
		if (!history.commit(validateProject(project))) render()
	} catch (error) {
		const previous = history.read()
		if (previous) replaceDraft(previous)
		localError = error instanceof Error ? error.message : String(error)
		showErrors()
	}
}

function edit(change: () => void) {
	if (drag) return
	change()
	commitEdit()
}

function moveHistory(direction: "undo" | "redo") {
	if (drag || (direction === "undo" ? undoEdit.disabled : redoEdit.disabled))
		return
	history[direction]()
}

undoEdit.addEventListener("click", () => moveHistory("undo"))
redoEdit.addEventListener("click", () => moveHistory("redo"))
document.addEventListener("keydown", (event) => {
	if (
		event.defaultPrevented ||
		event.altKey ||
		!(event.metaKey || event.ctrlKey)
	)
		return
	const target = event.target
	if (
		target instanceof Element &&
		target.closest("input, textarea, [contenteditable=true], #state-inspector")
	)
		return
	const key = event.key.toLowerCase()
	if (key !== "z" && key !== "y") return
	event.preventDefault()
	moveHistory(key === "y" || event.shiftKey ? "redo" : "undo")
})

function updateFrames() {
	frameNumber.disabled = !frames.length
	element<HTMLButtonElement>("frame-prev").disabled =
		!frames.length || currentFrame <= 0
	element<HTMLButtonElement>("frame-next").disabled =
		!frames.length || currentFrame + 1 >= frames.length
	if (frames.length) {
		frameNumber.value = String(currentFrame)
		frameNumber.max = String(frames.length - 1)
	}
}

function showFrame(index: number) {
	if (!frames.length) return
	currentFrame = range(Math.round(index), 0, frames.length - 1)
	const at = frames[currentFrame]!
	scrub.value = String(at)
	element("frame-time").textContent = `${at.toFixed(3)} s`
	updateFrames()
	clearTimeout(framePreviewTimer)
	framePreviewTimer = window.setTimeout(() => {
		exactStill.src = stillUrl({ frame: currentFrame })
	}, 85)
}

function seek(at: number) {
	at = range(at, 0, Number(scrub.max))
	if (frames.length) {
		let low = 0
		let high = frames.length - 1
		while (low < high) {
			const mid = Math.ceil((low + high) / 2)
			if (frames[mid]! <= at) low = mid
			else high = mid - 1
		}
		const closest =
			frames[low + 1] !== undefined && frames[low + 1]! - at < at - frames[low]!
				? low + 1
				: low
		showFrame(closest)
		return
	}
	scrub.value = String(at)
	element("frame-time").textContent = `${at.toFixed(2)} s`
	if (sourceVideo.readyState >= 1) sourceVideo.currentTime = at
}

function loadFrames() {
	const requested = media
	void request<number[]>("/api/frames")
		.then((values) => {
			if (media !== requested) return
			frames = values
			scrub.max = String(frames.at(-1)!)
			selectLayerFrame()
		})
		.catch((error: Error) => {
			if (requested === media)
				setMessage(element("frame-index-error"), error.message)
		})
}

function selectLayerFrame() {
	const layer = selectedLayer()
	const at = layer && stillAt(layer)
	if (typeof at === "object") showFrame(at.frame)
	else seek(at ?? Number(scrub.value))
}

const selectedStill = (): Still =>
	frames.length ? { frame: currentFrame } : Number(scrub.value)
exactStill.addEventListener("load", () => {
	exactStill.hidden = false
})
frameNumber.addEventListener("change", () => {
	if (Number.isFinite(frameNumber.valueAsNumber))
		showFrame(frameNumber.valueAsNumber)
})
element("frame-prev").addEventListener("click", () =>
	showFrame(currentFrame - 1),
)
element("frame-next").addEventListener("click", () =>
	showFrame(currentFrame + 1),
)

menuFont.addEventListener("change", () => {
	if (!project) return
	edit(() => {
		if (menuFont.value) project!.menuFont = menuFont.value
		else delete project!.menuFont
	})
})
element("layer-fill").addEventListener("change", (event) => {
	const layer = selectedLayer()
	if (layer?.kind === "rect")
		edit(() => {
			layer.fill = (event.target as HTMLInputElement).value
		})
})
for (const [control, direction] of [
	["layer-front", 1],
	["layer-back", -1],
] as const) {
	element(control).addEventListener("click", () => {
		const menu = canvasMenu()
		const layer = selectedLayer()
		if (!menu || !layer) return
		const index = menu.layers.indexOf(layer)
		edit(() => {
			menu.layers.splice(index, 1)
			menu.layers.splice(index + direction, 0, layer)
		})
	})
}

function showSubtitleFields() {
	const style = project?.title.subtitles.style ?? defaultSubtitleStyle
	fontOptions(subtitleFont, style.font)
	for (const name of subtitleFields) {
		const field = element<HTMLInputElement | HTMLSelectElement>(
			`subtitle-${name}`,
		)
		field.value = String(style[name])
	}
	element<HTMLInputElement>("subtitle-y").max = String(
		Math.floor((dvdHeight - Math.ceil(2.5 * style.size + 11)) / 2) * 2,
	)
}

function paintCue() {
	const cue = cues[cueIndex]
	if (!cue || mode !== "subtitle") return
	element("subtitle-cue-text").textContent = cue.lines.join(" ")
	element<HTMLImageElement>("subtitle-video-frame").src = stillUrl(
		(cue.start + cue.end) / 2,
	)
	element<HTMLImageElement>("subtitle-bitmap").src =
		`/api/subtitle-bitmap?cue=${cueIndex}&rev=${snapshot?.revision ?? ""}&build=${viewBuild}`
}

function loadCues() {
	const source = project?.title.subtitles.source
	const key = `${source}:${viewBuild}`
	if (!source || key === cueSource) return
	cueSource = key
	void request<typeof cues>("/api/cues")
		.then((result) => {
			if (cueSource !== key) return
			setMessage(element("subtitle-error"))
			cues = result
			cueIndex = range(cueIndex, 0, cues.length - 1)
			options(
				cueSelect,
				cues.map((cue, i) => [
					String(i),
					`${cue.start.toFixed(2)} s · ${cue.lines.join(" ").slice(0, 35)}`,
				]),
				String(cueIndex),
			)
			paintCue()
		})
		.catch((error: Error) => {
			if (cueSource === key)
				setMessage(element("subtitle-error"), error.message)
		})
}

function changeSubtitle(change: (style: SubtitleStyle) => void) {
	if (!project) return
	edit(() => {
		const track = project!.title.subtitles
		const style = { ...defaultSubtitleStyle, ...track.style }
		change(style)
		style.y = Math.min(
			style.y,
			Math.floor((dvdHeight - Math.ceil(2.5 * style.size + 11)) / 2) * 2,
		)
		track.style = style
	})
}

for (const name of subtitleFields) {
	const field = element<HTMLInputElement | HTMLSelectElement>(
		`subtitle-${name}`,
	)
	field.addEventListener("change", () =>
		changeSubtitle((style) => {
			if (name === "align") style.align = field.value as SubtitleStyle["align"]
			else if (name === "fill" || name === "outline" || name === "background")
				style[name] = field.value
			else if (
				field instanceof HTMLInputElement &&
				Number.isFinite(field.valueAsNumber)
			)
				style[name] = field.valueAsNumber
		}),
	)
}
subtitleFont.addEventListener("change", () =>
	changeSubtitle((style) => {
		if (subtitleFont.value) style.font = subtitleFont.value
		else delete style.font
	}),
)
cueSelect.addEventListener("change", () => {
	cueIndex = Number(cueSelect.value)
	paintCue()
})
element("subtitle-bitmap").addEventListener("error", () =>
	setMessage(
		element("subtitle-error"),
		"The DVD preview could not render this cue. Check the selected font and style.",
	),
)
element("subtitle-bitmap").addEventListener("load", () =>
	setMessage(element("subtitle-error")),
)

for (const name of ["menu", "subtitle"] as const) {
	element(`${name}-mode`).addEventListener("click", () => {
		mode = name
		element("menu-mode").setAttribute("aria-pressed", String(mode === "menu"))
		element("subtitle-mode").setAttribute(
			"aria-pressed",
			String(mode === "subtitle"),
		)
		element("menu-authoring").hidden = mode !== "menu"
		element("subtitle-authoring").hidden = mode !== "subtitle"
		element("editor-heading").textContent =
			mode === "menu" ? "Menu editor" : "Subtitle editor"
		render()
		paintCue()
	})
}

menuSelect.addEventListener("change", () => {
	menuId = menuSelect.value
	layerId =
		canvasMenu()?.layers.find((layer) => layer.kind === "button")?.id ?? ""
	render()
})
layerSelect.addEventListener("change", () => {
	layerId = layerSelect.value
	render()
})
addLayer.addEventListener("change", () => {
	const menu = canvasMenu()
	const kind = addLayer.value
	addLayer.value = ""
	if (!menu || !["art", "rect", "label", "button"].includes(kind)) return
	edit(() => {
		const id = `layer-${crypto.randomUUID().slice(0, 8)}`
		const box = { x: 80, y: 330, width: 210, height: 62 }
		if (kind === "art")
			menu.layers.push({ id, box, kind, still: selectedStill() })
		else if (kind === "rect")
			menu.layers.push({ id, box, kind, fill: "#534476" })
		else if (kind === "label")
			menu.layers.push({ id, box, kind, text: "New label" })
		else
			menu.layers.push({
				id,
				box,
				kind: "button",
				text: "New button",
				action: { kind: "title" },
			})
		layerId = id
	})
})
removeLayer.addEventListener("click", () => {
	const menu = canvasMenu()
	if (!menu || removeLayer.disabled) return
	edit(() => {
		menu.layers = menu.layers.filter(({ id }) => id !== layerId)
		layerId = menu.layers.find(({ kind }) => kind === "button")?.id ?? ""
	})
})
artwork.addEventListener("change", () => {
	const layer = selectedLayer()
	if (layer?.kind !== "art") return
	edit(() => {
		const path = artwork.value.trim()
		if (path) {
			delete layer.still
			layer.source = path
		} else {
			delete layer.source
			layer.still = selectedStill()
		}
	})
})
layerText.addEventListener("change", () => {
	const layer = selectedLayer()
	if (layer?.kind === "label" || layer?.kind === "button")
		edit(() => {
			layer.text = layerText.value
		})
})
target.addEventListener("change", () => {
	const layer = selectedLayer()
	if (layer?.kind !== "button") return
	const [kind, id] = target.value.split(":")
	edit(() => {
		if (kind === "chapter") layer.action = { kind, chapter: id! }
		else if (kind === "menu") layer.action = { kind, menu: id! }
		else layer.action = { kind: "title" }
	})
})
layerSelect.addEventListener("change", selectLayerFrame)
scrub.addEventListener("input", () => seek(Number(scrub.value)))
sourceVideo.addEventListener("loadedmetadata", () => {
	if (!frames.length)
		scrub.max = String(Math.max(0, sourceVideo.duration - 0.035))
	seek(Number(scrub.value))
})
useFrame.addEventListener("click", () => {
	const layer = selectedLayer()
	if (isFrameLayer(layer))
		edit(() => {
			layer.still = selectedStill()
			if (layer.kind === "button") {
				layer.box.height = Math.max(38, layer.box.height)
				layer.box = constrain(layer, layer.box)
			} else delete layer.source
		})
})
inPoint.addEventListener("change", () => {
	if (project && Number.isFinite(inPoint.valueAsNumber))
		edit(() => {
			project!.title.in = inPoint.valueAsNumber
		})
})
outPoint.addEventListener("change", () => {
	if (project && Number.isFinite(outPoint.valueAsNumber))
		edit(() => {
			project!.title.out = outPoint.valueAsNumber
		})
})

function constrain(layer: Layer, box: Rect): Rect {
	const x = range(even(box.x), 0, dvdWidth - 32)
	const minimumHeight =
		layer.kind === "button" && layer.still !== undefined ? 38 : 24
	const y = range(even(box.y), 0, dvdHeight - minimumHeight)
	return {
		x,
		y,
		width: range(even(box.width), 32, dvdWidth - x),
		height: range(even(box.height), minimumHeight, dvdHeight - y),
	}
}

for (const key of coordinates) {
	const input = element<HTMLInputElement>(key)
	input.addEventListener("change", () => {
		const layer = selectedLayer()
		if (layer && Number.isFinite(input.valueAsNumber)) {
			edit(() => {
				layer.box = constrain(layer, {
					...layer.box,
					[key]: input.valueAsNumber,
				})
			})
		}
	})
}

let drag:
	| {
			layer: Layer
			box: Rect
			x: number
			y: number
			resize: boolean
			pointer: number
	  }
	| undefined
stage.addEventListener("pointerdown", (event) => {
	if (event.button !== 0 || drag) return
	const target = (event.target as Element).closest<SVGElement>("[data-layer]")
	const layer = canvasMenu()?.layers.find(
		({ id }) => id === target?.dataset.layer,
	)
	if (!layer) return
	layerId = layer.id
	drag = {
		layer,
		box: { ...layer.box },
		x: event.clientX,
		y: event.clientY,
		resize: target?.dataset.resize === "true",
		pointer: event.pointerId,
	}
	stage.setPointerCapture(event.pointerId)
	syncHistoryControls()
	render()
})
stage.addEventListener("pointermove", (event) => {
	if (!drag || event.pointerId !== drag.pointer) return
	const { layer, box, x, y, resize } = drag
	const stageBox = stage.getBoundingClientRect()
	const dx = ((event.clientX - x) * dvdWidth) / stageBox.width
	const dy = ((event.clientY - y) * dvdHeight) / stageBox.height
	layer.box = constrain(
		layer,
		resize
			? { ...box, width: box.width + dx, height: box.height + dy }
			: {
					...box,
					x: range(box.x + dx, 0, dvdWidth - box.width),
					y: range(box.y + dy, 0, dvdHeight - box.height),
				},
	)
	draw()
	showGeometry()
})
stage.addEventListener("pointercancel", () => {
	if (!drag) return
	drag.layer.box = drag.box
	drag = undefined
	render()
	syncHistoryControls()
})
stage.addEventListener("lostpointercapture", () => {
	if (!drag) return
	const { layer, box } = drag
	drag = undefined
	if (coordinates.some((key) => box[key] !== layer.box[key])) commitEdit()
	syncHistoryControls()
})

const tabs = ["editor", "preview"] as const
function selectPane(name: (typeof tabs)[number]) {
	document.querySelector("main")!.dataset.tab = name
	for (const tab of tabs) {
		const button = element<HTMLButtonElement>(`${tab}-tab`)
		button.setAttribute("aria-selected", String(tab === name))
		button.tabIndex = tab === name ? 0 : -1
	}
}
for (const name of tabs) {
	const tab = element<HTMLButtonElement>(`${name}-tab`)
	tab.addEventListener("click", () => selectPane(name))
	tab.addEventListener("keydown", (event) => {
		if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
		const next =
			event.key === "Home"
				? "editor"
				: event.key === "End"
					? "preview"
					: name === "editor"
						? "preview"
						: "editor"
		event.preventDefault()
		selectPane(next)
		element<HTMLButtonElement>(`${next}-tab`).focus()
	})
}

history.onProjectChange(() => {
	if (loadingExternal) return
	const committed = history.read()
	try {
		const restored = validateProject(committed)
		const previousFrame = selectedLayer()
		const previousStill = previousFrame ? stillAt(previousFrame) : undefined
		if (drag) {
			const { pointer } = drag
			drag = undefined
			if (stage.hasPointerCapture(pointer)) stage.releasePointerCapture(pointer)
		}
		replaceDraft(restored)
		const layer = selectedLayer()
		const nextStill = layer ? stillAt(layer) : undefined
		if (
			mode === "menu" &&
			nextStill !== undefined &&
			(previousStill === undefined ||
				stillKey(previousStill) !== stillKey(nextStill))
		)
			selectLayerFrame()
		changed()
	} catch (error) {
		localError = error instanceof Error ? error.message : String(error)
		showErrors()
	}
})
history.onTimelineChange(() => queueMicrotask(syncHistoryControls))
mountAtomIODevtools(element("state-inspector"), {
	store: history.store,
	hideByDefault: true,
})
element("inspect-state").addEventListener("click", () => {
	document.dispatchEvent(
		new KeyboardEvent("keydown", {
			code: "KeyA",
			key: "A",
			ctrlKey: true,
			shiftKey: true,
		}),
	)
})

const playback = startRemote()
const webDvd = createWebDvdPreview()
async function refresh() {
	try {
		const status = await request<WorkspaceStatus>("/api/status")
		const buildStatus = element<HTMLOutputElement>("build-status")
		buildStatus.dataset.stage = status.error
			? "error"
			: status.stage === "Ready"
				? "ready"
				: "queued"
		buildStatus.textContent =
			status.stage === "Ready"
				? status.playable?.encoded
					? "Ready · title encoded"
					: "Ready · title reused"
				: status.stage
		element("download").hidden = !status.playable
		element("preview-revision").textContent = status.playable
			? `Build ${status.playable.build.slice(0, 6)}`
			: ""
		buildError = status.error
		playback.report(status.playerError)
		webDvd(status.webDvd === true, status.playable?.build)
		if (status.playable && status.playable.build !== viewBuild) {
			viewBuild = status.playable.build
			loadMenuFont()
			if (mode === "subtitle") loadCues()
		}
		showErrors()
		if (
			(!snapshot ||
				(status.revision && snapshot.revision !== status.revision)) &&
			!pending &&
			!saving &&
			!drag &&
			!localError
		) {
			const next = await request<Snapshot>("/api/project")
			if (!pending && !saving && !drag) adopt(next)
		}
	} catch (error) {
		buildError = error instanceof Error ? error.message : String(error)
		showErrors()
	} finally {
		window.setTimeout(() => {
			void refresh()
		}, 350)
	}
}
void refresh()
