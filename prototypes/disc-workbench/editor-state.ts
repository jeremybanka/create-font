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
	const savedRevisionAtom = silo.atom<string | null>({
		key: "savedRevision",
		default: null,
	})
	const buildStatusAtom = silo.atom<Omit<WorkspaceStatus, "error">>({
		key: "buildStatus",
		default: { revision: null, playable: null, stage: "Opening workspace" },
	})
	const buildErrorAtom = silo.atom<string | null>({
		key: "buildError",
		default: null,
	})
	const editorErrorAtom = silo.atom<string | null>({
		key: "editorError",
		default: null,
	})
	const connectionErrorAtom = silo.atom<string | null>({
		key: "connectionError",
		default: null,
	})
	const workspaceErrorSelector = silo.selector<string | null>({
		key: "workspaceError",
		get: ({ get }) =>
			get(editorErrorAtom) ?? get(connectionErrorAtom) ?? get(buildErrorAtom),
	})
	const selectionAtom = silo.atom<Selection | null>({
		key: "selection",
		default: null,
	})
	const sourceFramesAtom = silo.atom<SourceFrames>({
		key: "sourceFrames",
		default: { source: "", times: [], index: 0, time: 0, max: 18, error: null },
	})
	const subtitleCuesAtom = silo.atom<CueTrack>({
		key: "subtitleCues",
		default: { key: "", cues: [], index: 0, error: null },
	})
	const selectedCueSelector = silo.selector<SubtitleCue | null>({
		key: "selectedCue",
		get: ({ get }) => {
			const { cues, index } = get(subtitleCuesAtom)
			return cues[index] ?? null
		},
	})
	const geometryGestureAtom = silo.atom<Gesture | null>({
		key: "geometryGesture",
		default: null,
	})
	const editorModeAtom = silo.atom<"menu" | "subtitle">({
		key: "editorMode",
		default: "menu",
	})
	const activePaneAtom = silo.atom<"editor" | "preview">({
		key: "activePane",
		default: "editor",
	})

	const activeMenuSelector = silo.selector<Menu | null>({
		key: "activeMenu",
		get: ({ get }) => {
			const project = get(projectAtom)
			return project ? findMenu(project, get(selectionAtom)) : null
		},
	})
	const selectedLayerSelector = silo.selector<Layer | null>({
		key: "selectedLayer",
		get: ({ get }) => {
			const menu = get(activeMenuSelector)
			return menu ? (findLayer(menu, get(selectionAtom)) ?? null) : null
		},
	})
	const menuWithGestureSelector = silo.selector<Menu | null>({
		key: "menuWithGesture",
		get: ({ get }) => {
			const menu = get(activeMenuSelector)
			const gesture = get(geometryGestureAtom)
			if (!menu || gesture?.menuId !== menu.id) return menu
			return {
				...menu,
				layers: menu.layers.map((layer) =>
					layer.id === gesture.layerId ? { ...layer, box: gesture.box } : layer,
				),
			}
		},
	})

	const projectHistoryTimeline = silo.timeline({
		key: "projectHistory",
		scope: [projectAtom],
		effects: [
			({ onRecord, cullUndoSteps }) => {
				onRecord(() => cullUndoSteps(100))
			},
		],
	})
	const editProjectTransaction = silo.transaction<
		(change: EditProject) => boolean
	>({
		key: "editProject",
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
	})

	function publishBuildStatus({ error, ...status }: WorkspaceStatus) {
		if (
			JSON.stringify(silo.getState(buildStatusAtom)) !== JSON.stringify(status)
		)
			silo.setState(buildStatusAtom, status)
		const message = error ?? null
		if (silo.getState(buildErrorAtom) !== message)
			silo.setState(buildErrorAtom, message)
	}

	function reportConnectionError(message: string | null) {
		if (silo.getState(connectionErrorAtom) !== message)
			silo.setState(connectionErrorAtom, message)
	}

	function reportEditorError(message: string | null) {
		if (silo.getState(editorErrorAtom) !== message)
			silo.setState(editorErrorAtom, message)
	}

	return {
		silo,
		projectAtom,
		projectHistoryTimeline,
		savedRevisionAtom,
		buildStatusAtom,
		buildErrorAtom,
		editorErrorAtom,
		workspaceErrorSelector,
		selectionAtom,
		sourceFramesAtom,
		subtitleCuesAtom,
		selectedCueSelector,
		geometryGestureAtom,
		activeMenuSelector,
		selectedLayerSelector,
		menuWithGestureSelector,
		editorModeAtom,
		activePaneAtom,
		editProject: silo.runTransaction(editProjectTransaction),
		publishBuildStatus,
		reportConnectionError,
		reportEditorError,
	}
}

export type EditorState = ReturnType<typeof createEditorState>
