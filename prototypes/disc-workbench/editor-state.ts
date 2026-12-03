import { Silo } from "atom.io"

import { validateProject } from "./project.ts"
import type { Layer, Menu, Project, Rect, WorkspaceStatus } from "./project.ts"
import type { SubtitleCue } from "./subtitle-authoring.ts"

type Selection = { menuId: string; layerId: string }
type Gesture = Selection & {
	pointer: number
	x: number
	y: number
	resize: boolean
	start: Rect
	box: Rect
}
type SourceFrames = {
	source: string
	times: number[]
	index: number
	time: number
	max: number
	error: string | null
}
type CueTrack = {
	key: string
	cues: SubtitleCue[]
	index: number
	error: string | null
}
type EditProject = (
	project: Project,
	menu: Menu,
	layer: Layer | undefined,
) => string | void

function findMenu(project: Project, selection: Selection | null) {
	return (
		project.menus.find(({ id }) => id === selection?.menuId) ??
		project.menus[0]!
	)
}

function findLayer(menu: Menu, selection: Selection | null) {
	return (
		(menu.id === selection?.menuId
			? menu.layers.find(({ id }) => id === selection.layerId)
			: undefined) ?? menu.layers.find(({ kind }) => kind === "button")
	)
}

export function createEditorState() {
	const silo = new Silo({
		name: "Disc Workbench",
		lifespan: "ephemeral",
		isProduction: false,
	})
	const projectAtom = silo.atom<Project | null>({
		key: "project",
		default: null,
	})
	const revisionAtom = silo.atom<string | null>({
		key: "saved-revision",
		default: null,
	})
	const statusAtom = silo.atom<WorkspaceStatus>({
		key: "build-status",
		default: { revision: null, playable: null, stage: "Opening workspace" },
	})
	const localErrorAtom = silo.atom<string | null>({
		key: "editor-error",
		default: null,
	})
	const connectionErrorAtom = silo.atom<string | null>({
		key: "connection-error",
		default: null,
	})
	const workspaceErrorSelector = silo.selector<string | null>({
		key: "workspace-error",
		get: ({ get }) =>
			get(localErrorAtom) ??
			get(connectionErrorAtom) ??
			get(statusAtom).error ??
			null,
	})
	const selectionAtom = silo.atom<Selection | null>({
		key: "selection",
		default: null,
	})
	const sourceFramesAtom = silo.atom<SourceFrames>({
		key: "source-frames",
		default: { source: "", times: [], index: 0, time: 0, max: 18, error: null },
	})
	const cueTrackAtom = silo.atom<CueTrack>({
		key: "subtitle-cues",
		default: { key: "", cues: [], index: 0, error: null },
	})
	const cueSelector = silo.selector<SubtitleCue | null>({
		key: "selected-cue",
		get: ({ get }) => {
			const { cues, index } = get(cueTrackAtom)
			return cues[index] ?? null
		},
	})
	const gestureAtom = silo.atom<Gesture | null>({
		key: "geometry-gesture",
		default: null,
	})
	const modeAtom = silo.atom<"menu" | "subtitle">({
		key: "editor-mode",
		default: "menu",
	})
	const paneAtom = silo.atom<"editor" | "preview">({
		key: "active-pane",
		default: "editor",
	})

	const menuSelector = silo.selector<Menu | null>({
		key: "active-menu",
		get: ({ get }) => {
			const project = get(projectAtom)
			return project ? findMenu(project, get(selectionAtom)) : null
		},
	})
	const layerSelector = silo.selector<Layer | null>({
		key: "selected-layer",
		get: ({ get }) => {
			const menu = get(menuSelector)
			return menu ? (findLayer(menu, get(selectionAtom)) ?? null) : null
		},
	})
	const previewMenuSelector = silo.selector<Menu | null>({
		key: "menu-with-gesture",
		get: ({ get }) => {
			const menu = get(menuSelector)
			const gesture = get(gestureAtom)
			if (!menu || gesture?.menuId !== menu.id) return menu
			return {
				...menu,
				layers: menu.layers.map((layer) =>
					layer.id === gesture.layerId ? { ...layer, box: gesture.box } : layer,
				),
			}
		},
	})

	const projectTimeline = silo.timeline({
		key: "project-history",
		scope: [projectAtom],
		effects: [
			({ onRecord, cullUndoSteps }) => {
				onRecord(() => cullUndoSteps(100))
			},
		],
	})
	const editProject = silo.runTransaction(
		silo.transaction<(change: EditProject) => boolean>({
			key: "edit-project",
			do: ({ get, set }, change) => {
				const current = get(projectAtom)
				if (!current) return false
				const draft = structuredClone(current)
				const selection = get(selectionAtom)
				const menu = findMenu(draft, selection)
				const layerId = change(draft, menu, findLayer(menu, selection))
				const next = validateProject(draft)
				if (JSON.stringify(current) === JSON.stringify(next)) return false
				set(projectAtom, next)
				if (layerId !== undefined)
					set(selectionAtom, { menuId: menu.id, layerId })
				return true
			},
		}),
	)

	return {
		silo,
		projectAtom,
		projectTimeline,
		revisionAtom,
		statusAtom,
		localErrorAtom,
		connectionErrorAtom,
		workspaceErrorSelector,
		selectionAtom,
		sourceFramesAtom,
		cueTrackAtom,
		cueSelector,
		gestureAtom,
		menuSelector,
		layerSelector,
		previewMenuSelector,
		modeAtom,
		paneAtom,
		editProject,
	}
}

export type EditorState = ReturnType<typeof createEditorState>
