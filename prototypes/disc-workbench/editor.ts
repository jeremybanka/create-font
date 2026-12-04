import "@atom.io/devtools/css"

import { mountAtomIODevtools } from "@atom.io/devtools"
import { render as renderSpa } from "@atom.io/spa"
import { jsx } from "@atom.io/spa/jsx-runtime"

import { DiscWorkbench } from "./DiscWorkbench.tsx"
import { createEditorState } from "./editor-state.ts"
import type { EditorState } from "./editor-state.ts"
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

type Snapshot = { project: Project; revision: string }
const state = createEditorState()
const {
	silo,
	projectAtom,
	projectHistoryTimeline,
	savedRevisionAtom,
	sourceFramesAtom,
	subtitleCuesAtom,
	buildStatusAtom,
	editorErrorAtom,
	activeMenuSelector,
	selectedLayerSelector,
	menuWithGestureSelector,
	selectionAtom,
	geometryGestureAtom,
	editorModeAtom,
} = state
renderSpa(
	() => jsx(DiscWorkbench, { state, seekSource: seek }),
	element("workbench-host"),
	{
		store: silo.store,
	},
).flush()
const getFrames = () => silo.getState(sourceFramesAtom)
const getCueTrack = () => silo.getState(subtitleCuesAtom)
const getProject = () => silo.getState(projectAtom)
const getMode = () => silo.getState(editorModeAtom)
const getGesture = () => silo.getState(geometryGestureAtom)
const getBuild = () => silo.getState(buildStatusAtom).playable?.build ?? ""
const getRevision = () => silo.getState(savedRevisionAtom)
const reportEditError = state.reportEditorError
let adoptingProject = false
let pending = false
let saving = false
let saveTimer: number | undefined
let framePreviewTimer: number | undefined
let menuFontFace: FontFace | undefined
let menuFontKey = ""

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
const subtitleFields = [
	"size",
	"fill",
	"outline",
	"outlineWidth",
	"shadowX",
	"shadowY",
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
const canvasMenu = () => silo.getState(activeMenuSelector)
const selectedLayer = () => silo.getState(selectedLayerSelector)
const isFrameLayer = (
	layer?: Layer,
): layer is Extract<Layer, { kind: "art" | "button" }> =>
	layer?.kind === "art" || layer?.kind === "button"
const range = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value))
const even = (value: number) => Math.round(value / 2) * 2

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(path, init)
	const result = await response.json()
	if (!response.ok) throw new Error(result.error ?? response.statusText)
	return result as T
}

function stillUrl(still: Still) {
	return `/api/still?${stillKey(still)}&rev=${getRevision() ?? ""}&build=${getBuild()}`
}

function loadMenuFont() {
	const project = getProject()
	const id = project?.menuFont
	const key = id
		? `${id}:${getBuild()}:${project?.fonts?.find((font) => font.id === id)?.source}`
		: ""
	if (key === menuFontKey) return
	menuFontKey = key
	if (menuFontFace) document.fonts.delete(menuFontFace)
	menuFontFace = undefined
	if (!id) return
	const face = new FontFace(
		"Disc project font",
		`url(/api/font?id=${encodeURIComponent(id)}&build=${getBuild()})`,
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
				reportEditError(`Could not load project font ${id}`)
			}
		})
}

function draw() {
	const menu = silo.getState(menuWithGestureSelector)
	const selectedId = selectedLayer()?.id
	if (!menu) return
	const selection = menu.layers.find(({ id }) => id === selectedId)
	const hitAreas = menu.layers.map(
		({ id, box }) =>
			`<rect data-overlay="hit" data-layer="${xml(id)}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"/>`,
	)
	const handle = selection
		? `<rect data-overlay="selection" x="${selection.box.x}" y="${selection.box.y}" width="${selection.box.width}" height="${selection.box.height}"/>
<rect aria-hidden="true" data-layer="${xml(selection.id)}" data-resize="true" x="${selection.box.x + selection.box.width - 7}" y="${selection.box.y + selection.box.height - 7}" width="14" height="14"/>`
		: ""
	const artUrl = (source: string) =>
		`/api/artwork?source=${encodeURIComponent(source)}&rev=${getRevision() ?? ""}`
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

function syncMedia() {
	const project = getProject()
	if (!project) return
	loadMenuFont()
	draw()
	if (project.title.source !== getFrames().source) {
		clearTimeout(framePreviewTimer)
		exactStill.hidden = true
		silo.setState(sourceFramesAtom, {
			source: project.title.source,
			index: 0,
			time: 0,
			times: [],
			max: project.title.out,
			error: null,
		})
		sourceVideo.src = "/api/source"
		loadFrames(project.title.source)
	}
	if (getMode() === "subtitle") loadCues()
}

function adopt(value: Snapshot) {
	adoptingProject = true
	try {
		silo.setState(savedRevisionAtom, value.revision)
		silo.setState(projectAtom, value.project)
		silo.clearTimeline(projectHistoryTimeline)
	} finally {
		adoptingProject = false
	}
}

function changed() {
	pending = true
	reportEditError(null)
	clearTimeout(saveTimer)
	saveTimer = window.setTimeout(() => {
		void save()
	}, 140)
}

async function save() {
	const revision = getRevision()
	const committed = getProject()
	if (!pending || saving || !revision || !committed) return
	saving = true
	pending = false
	try {
		const next = await request<Snapshot>("/api/project", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ revision, project: validateProject(committed) }),
		})
		silo.setState(savedRevisionAtom, next.revision)
		if (!pending && !getGesture()) {
			draw()
		}
	} catch (error) {
		reportEditError(error instanceof Error ? error.message : String(error))
	} finally {
		saving = false
		if (pending) void save()
	}
}

function edit(change: Parameters<EditorState["editProject"]>[0]) {
	if (getGesture()) return
	try {
		state.editProject(change)
	} catch (error) {
		reportEditError(error instanceof Error ? error.message : String(error))
	}
}

function showFrame(index: number) {
	const state = getFrames()
	if (!state.times.length) return
	const frame = range(Math.round(index), 0, state.times.length - 1)
	silo.setState(sourceFramesAtom, {
		...state,
		index: frame,
		time: state.times[frame]!,
	})
	clearTimeout(framePreviewTimer)
	framePreviewTimer = window.setTimeout(() => {
		exactStill.src = stillUrl({ frame })
	}, 85)
}

function seek(at: number) {
	const state = getFrames()
	const { times } = state
	at = range(at, 0, state.max)
	if (times.length) {
		let low = 0
		let high = times.length - 1
		while (low < high) {
			const mid = Math.ceil((low + high) / 2)
			if (times[mid]! <= at) low = mid
			else high = mid - 1
		}
		const closest =
			times[low + 1] !== undefined && times[low + 1]! - at < at - times[low]!
				? low + 1
				: low
		showFrame(closest)
		return
	}
	silo.setState(sourceFramesAtom, { ...state, time: at })
	if (sourceVideo.readyState >= 1) sourceVideo.currentTime = at
}

function loadFrames(source: string) {
	void request<number[]>("/api/frames")
		.then((times) => {
			const state = getFrames()
			if (state.source !== source || !times.length) return
			silo.setState(sourceFramesAtom, {
				...state,
				times,
				max: times.at(-1)!,
				error: null,
			})
			selectLayerFrame()
		})
		.catch((error: Error) => {
			const state = getFrames()
			if (state.source === source)
				silo.setState(sourceFramesAtom, { ...state, error: error.message })
		})
}

function selectLayerFrame() {
	const layer = selectedLayer()
	const at = layer ? stillAt(layer) : undefined
	if (typeof at === "object" && getFrames().times.length) showFrame(at.frame)
	else seek(typeof at === "number" ? at : getFrames().time)
}

function selectedStill(): Still {
	const { times, index, time } = getFrames()
	return times.length ? { frame: index } : time
}

exactStill.addEventListener("load", () => {
	exactStill.hidden = false
})
frameNumber.addEventListener("change", () => {
	if (Number.isFinite(frameNumber.valueAsNumber))
		showFrame(frameNumber.valueAsNumber)
})
element("frame-prev").addEventListener("click", () =>
	showFrame(getFrames().index - 1),
)
element("frame-next").addEventListener("click", () =>
	showFrame(getFrames().index + 1),
)

menuFont.addEventListener("change", () =>
	edit((project) => {
		if (menuFont.value) project.menuFont = menuFont.value
		else delete project.menuFont
	}),
)
element<HTMLInputElement>("layer-fill").addEventListener("change", (event) => {
	const color = (event.target as HTMLInputElement).value
	edit((_project, _menu, layer) => {
		if (layer?.kind === "rect") layer.fill = color
	})
})
for (const [control, direction] of [
	["layer-front", 1],
	["layer-back", -1],
] as const) {
	element(control).addEventListener("click", () =>
		edit((_project, menu, layer) => {
			if (!layer) return
			const index = menu.layers.indexOf(layer)
			if (index + direction < 0 || index + direction >= menu.layers.length)
				return
			menu.layers.splice(index, 1)
			menu.layers.splice(index + direction, 0, layer)
		}),
	)
}

function loadCues() {
	const source = getProject()?.title.subtitles.source
	const key = `${source}:${getBuild()}`
	const track = getCueTrack()
	if (!source || key === track.key) return
	silo.setState(subtitleCuesAtom, { ...track, key })
	void request<typeof track.cues>("/api/cues")
		.then((cues) => {
			const current = getCueTrack()
			if (current.key === key)
				silo.setState(subtitleCuesAtom, {
					key,
					cues,
					index: range(current.index, 0, cues.length - 1),
					error: null,
				})
		})
		.catch((error: Error) => {
			const current = getCueTrack()
			if (current.key === key)
				silo.setState(subtitleCuesAtom, { ...current, error: error.message })
		})
}

function changeSubtitle(change: (style: SubtitleStyle) => void) {
	edit((project) => {
		const track = project.title.subtitles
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
menuSelect.addEventListener("change", () => {
	silo.setState(selectionAtom, { menuId: menuSelect.value, layerId: "" })
})
layerSelect.addEventListener("change", () => {
	const menu = canvasMenu()
	if (menu)
		silo.setState(selectionAtom, {
			menuId: menu.id,
			layerId: layerSelect.value,
		})
	selectLayerFrame()
})
addLayer.addEventListener("change", () => {
	const kind = addLayer.value
	addLayer.value = ""
	if (!["art", "rect", "label", "button"].includes(kind)) return
	edit((_project, menu) => {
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
		return id
	})
})
removeLayer.addEventListener("click", () =>
	edit((_project, menu, layer) => {
		if (
			!layer ||
			(layer.kind === "button" &&
				menu.layers.filter(({ kind }) => kind === "button").length < 2)
		)
			return
		menu.layers = menu.layers.filter(({ id }) => id !== layer.id)
		return ""
	}),
)
artwork.addEventListener("change", () =>
	edit((_project, _menu, layer) => {
		if (layer?.kind !== "art") return
		const path = artwork.value.trim()
		if (path) {
			delete layer.still
			layer.source = path
		} else {
			delete layer.source
			layer.still = selectedStill()
		}
	}),
)
layerText.addEventListener("change", () =>
	edit((_project, _menu, layer) => {
		if (layer?.kind === "label" || layer?.kind === "button")
			layer.text = layerText.value
	}),
)
target.addEventListener("change", () =>
	edit((_project, _menu, layer) => {
		if (layer?.kind !== "button") return
		const [kind, id] = target.value.split(":")
		if (kind === "chapter") layer.action = { kind, chapter: id! }
		else if (kind === "menu") layer.action = { kind, menu: id! }
		else layer.action = { kind: "title" }
	}),
)
scrub.addEventListener("input", () => seek(Number(scrub.value)))
sourceVideo.addEventListener("loadedmetadata", () => {
	const frames = getFrames()
	if (!frames.times.length)
		silo.setState(sourceFramesAtom, {
			...frames,
			max: Math.max(0, sourceVideo.duration - 0.035),
		})
	seek(frames.time)
})
useFrame.addEventListener("click", () =>
	edit((_project, _menu, layer) => {
		if (!isFrameLayer(layer)) return
		layer.still = selectedStill()
		if (layer.kind === "button") {
			layer.box.height = Math.max(38, layer.box.height)
			layer.box = constrain(layer, layer.box)
		} else delete layer.source
	}),
)
inPoint.addEventListener("change", () => {
	if (Number.isFinite(inPoint.valueAsNumber))
		edit((project) => {
			project.title.in = inPoint.valueAsNumber
		})
})
outPoint.addEventListener("change", () => {
	if (Number.isFinite(outPoint.valueAsNumber))
		edit((project) => {
			project.title.out = outPoint.valueAsNumber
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
		const value = input.valueAsNumber
		if (Number.isFinite(value))
			edit((_project, _menu, layer) => {
				if (layer) layer.box = constrain(layer, { ...layer.box, [key]: value })
			})
	})
}

stage.addEventListener("pointerdown", (event) => {
	if (event.button !== 0 || getGesture()) return
	const target = (event.target as Element).closest<SVGElement>("[data-layer]")
	const menu = canvasMenu()
	const layer = menu?.layers.find(({ id }) => id === target?.dataset.layer)
	if (!menu || !layer) return
	stage.setPointerCapture(event.pointerId)
	silo.setState(selectionAtom, { menuId: menu.id, layerId: layer.id })
	silo.setState(geometryGestureAtom, {
		menuId: menu.id,
		layerId: layer.id,
		start: layer.box,
		box: layer.box,
		x: event.clientX,
		y: event.clientY,
		resize: target?.dataset.resize === "true",
		pointer: event.pointerId,
	})
})
stage.addEventListener("pointermove", (event) => {
	const gesture = getGesture()
	const layer = selectedLayer()
	if (!gesture || !layer || event.pointerId !== gesture.pointer) return
	const { start, x, y, resize } = gesture
	const stageBox = stage.getBoundingClientRect()
	const dx = ((event.clientX - x) * dvdWidth) / stageBox.width
	const dy = ((event.clientY - y) * dvdHeight) / stageBox.height
	const box = constrain(
		layer,
		resize
			? { ...start, width: start.width + dx, height: start.height + dy }
			: {
					...start,
					x: range(start.x + dx, 0, dvdWidth - start.width),
					y: range(start.y + dy, 0, dvdHeight - start.height),
				},
	)
	silo.setState(geometryGestureAtom, { ...gesture, box })
})
stage.addEventListener("pointercancel", (event) => {
	if (getGesture()?.pointer === event.pointerId)
		silo.setState(geometryGestureAtom, null)
})
stage.addEventListener("lostpointercapture", (event) => {
	const gesture = getGesture()
	if (!gesture || gesture.pointer !== event.pointerId) return
	silo.setState(geometryGestureAtom, null)
	if (coordinates.some((key) => gesture.start[key] !== gesture.box[key]))
		edit((_project, menu) => {
			const layer =
				menu.id === gesture.menuId
					? menu.layers.find(({ id }) => id === gesture.layerId)
					: undefined
			if (layer) layer.box = gesture.box
		})
})

silo.subscribe(geometryGestureAtom, draw)
silo.subscribe(selectionAtom, draw)
silo.subscribe(editorModeAtom, ({ newValue }) => {
	if (newValue === "subtitle") loadCues()
})
silo.subscribe(projectAtom, ({ oldValue, newValue }) => {
	const gesture = getGesture()
	if (gesture) {
		silo.setState(geometryGestureAtom, null)
		if (stage.hasPointerCapture(gesture.pointer))
			stage.releasePointerCapture(gesture.pointer)
	}
	syncMedia()
	if (adoptingProject) return
	const layer = selectedLayer()
	const previousLayer = oldValue?.menus
		.find(({ id }) => id === canvasMenu()?.id)
		?.layers.find(({ id }) => id === layer?.id)
	const previousStill = previousLayer && stillAt(previousLayer)
	const nextStill = layer ? stillAt(layer) : undefined
	if (
		getMode() === "menu" &&
		nextStill !== undefined &&
		(previousStill === undefined ||
			stillKey(previousStill) !== stillKey(nextStill))
	)
		selectLayerFrame()
	if (newValue) changed()
})

mountAtomIODevtools(element("state-inspector"), {
	store: silo.store,
	hideByDefault: true,
})
const playback = startRemote()
const webDvd = createWebDvdPreview()
async function refresh() {
	try {
		const status = await request<WorkspaceStatus>("/api/status")
		const oldBuild = getBuild()
		state.publishBuildStatus(status)
		playback.report(status.playerError)
		webDvd(status.webDvd === true, status.playable?.build)
		if (status.playable && status.playable.build !== oldBuild) {
			loadMenuFont()
			if (getMode() === "subtitle") loadCues()
		}
		const revision = getRevision()
		const project = getProject()
		if (
			(!revision || (status.revision && revision !== status.revision)) &&
			!pending &&
			!saving &&
			!getGesture() &&
			!silo.getState(editorErrorAtom)
		) {
			const next = await request<Snapshot>("/api/project")
			if (
				!pending &&
				!saving &&
				!getGesture() &&
				project === getProject() &&
				revision === getRevision()
			)
				adopt(next)
		}
		state.reportConnectionError(null)
	} catch (error) {
		state.reportConnectionError(
			error instanceof Error ? error.message : String(error),
		)
	} finally {
		window.setTimeout(() => {
			void refresh()
		}, 350)
	}
}
void refresh()
