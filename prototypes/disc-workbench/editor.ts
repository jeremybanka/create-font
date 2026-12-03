import {
	dvdHeight,
	dvdWidth,
	menuScene,
	stillAt,
	validateProject,
	xml,
} from "./project.ts"
import type {
	Action,
	Layer,
	Project,
	Rect,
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

const stage = element<SVGSVGElement>("stage")
const menuSelect = element<HTMLSelectElement>("menu-select")
const layerSelect = element<HTMLSelectElement>("layer-select")
const addLayer = element<HTMLSelectElement>("add-layer")
const target = element<HTMLSelectElement>("target")
const artwork = element<HTMLInputElement>("artwork-path")
const layerText = element<HTMLInputElement>("layer-text")
const sourceVideo = element<HTMLVideoElement>("source-video")
const scrub = element<HTMLInputElement>("scrub")
const useFrame = element<HTMLButtonElement>("use-frame")
const removeLayer = element<HTMLButtonElement>("remove-layer")
const inPoint = element<HTMLInputElement>("in-point")
const outPoint = element<HTMLInputElement>("out-point")
const coordinates = ["x", "y", "width", "height"] as const
const canvasMenu = () => project?.menus.find(({ id }) => id === menuId)
const selectedLayer = () =>
	canvasMenu()?.layers.find(({ id }) => id === layerId)
const isFrameLayer = (layer?: Layer) => layer && layer.kind !== "label"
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
	if (layer.kind !== "art") return layer.text
	return layer.source ?? `Artwork · ${layer.still.toFixed(2)} s`
}

function draw() {
	const menu = canvasMenu()
	const selection = selectedLayer()
	if (!menu) return
	const point = (at: number) =>
		`/api/still?at=${at.toFixed(3)}&rev=${snapshot?.revision ?? ""}`
	const hitAreas = menu.layers.map(
		({ id, box }) =>
			`<rect class="hit" data-layer="${xml(id)}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"/>`,
	)
	const handle = selection
		? `<rect class="selection" x="${selection.box.x}" y="${selection.box.y}" width="${selection.box.width}" height="${selection.box.height}"/>
<rect class="resize" aria-hidden="true" data-layer="${xml(selection.id)}" data-resize="true" x="${selection.box.x + selection.box.width - 7}" y="${selection.box.y + selection.box.height - 7}" width="14" height="14"/>`
		: ""
	const artUrl = (source: string) =>
		`/api/artwork?source=${encodeURIComponent(source)}&rev=${snapshot?.revision ?? ""}`
	stage.innerHTML = menuScene(menu, point, artUrl) + hitAreas.join("") + handle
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
		menu.layers.map((entry) => [entry.id, layerName(entry)]),
		layer?.id,
	)
	draw()
	element("layer-settings").hidden = !layer
	element("artwork-row").hidden = layer?.kind !== "art"
	if (layer?.kind === "art") artwork.value = layer.source ?? ""
	element("text-row").hidden = !layer || layer.kind === "art"
	element("target-row").hidden = layer?.kind !== "button"
	useFrame.disabled = !isFrameLayer(layer)
	removeLayer.disabled =
		!layer ||
		(layer.kind === "button" &&
			menu.layers.filter((entry) => entry.kind === "button").length <= 1)
	if (layer && layer.kind !== "art") layerText.value = layer.text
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
		scrub.max = String(project.title.out)
		sourceVideo.src = "/api/source"
	}
}

function adopt(value: Snapshot) {
	snapshot = value
	project = value.project
	menuId = (canvasMenu() ?? project.menus[0]!).id
	layerId =
		(
			selectedLayer() ??
			canvasMenu()!.layers.find((layer) => layer.kind === "button")
		)?.id ?? ""
	render()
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
	if (!pending || saving || !project || !snapshot) return
	saving = true
	pending = false
	try {
		const validated = validateProject(project)
		const next = await request<Snapshot>("/api/project", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ revision: snapshot.revision, project: validated }),
		})
		snapshot = next
		if (!pending && !drag) draw()
	} catch (error) {
		localError = error instanceof Error ? error.message : String(error)
		showErrors()
	} finally {
		saving = false
		if (pending) void save()
	}
}

function edit(change: () => void) {
	change()
	render()
	changed()
}

function seek(at: number) {
	at = range(at, 0, Number(scrub.max))
	scrub.value = String(at)
	element("frame-time").textContent = `${at.toFixed(2)} s`
	if (sourceVideo.readyState >= 1) sourceVideo.currentTime = at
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
	if (!menu || !["art", "label", "button"].includes(kind)) return
	edit(() => {
		const id = `layer-${crypto.randomUUID().slice(0, 8)}`
		const box = { x: 80, y: 330, width: 210, height: 62 }
		if (kind === "art")
			menu.layers.push({ id, box, kind, still: Number(scrub.value) })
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
			layer.still = Number(scrub.value)
		}
	})
})
layerText.addEventListener("change", () => {
	const layer = selectedLayer()
	if (layer && layer.kind !== "art")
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
layerSelect.addEventListener("change", () => {
	const layer = selectedLayer()
	const at = layer && stillAt(layer)
	if (at !== undefined) seek(at)
})
scrub.addEventListener("input", () => seek(Number(scrub.value)))
sourceVideo.addEventListener("loadedmetadata", () => {
	scrub.max = String(Math.max(0, sourceVideo.duration - 0.035))
	seek(Number(scrub.value))
})
useFrame.addEventListener("click", () => {
	const layer = selectedLayer()
	if (layer && layer.kind !== "label")
		edit(() => {
			layer.still = Number(scrub.value)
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
stage.addEventListener("lostpointercapture", () => {
	if (!drag) return
	const { layer, box } = drag
	drag = undefined
	if (coordinates.some((key) => box[key] !== layer.box[key])) changed()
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
