import { Silo } from "atom.io"

import type { Project } from "./project.ts"

export function createEditorHistory() {
	const silo = new Silo({
		name: "Disc Workbench",
		lifespan: "ephemeral",
		isProduction: false,
	})
	const project = silo.atom<Project | null>({ key: "project", default: null })
	const timeline = silo.timeline({
		key: "project-history",
		scope: [project],
		effects: [
			({ onRecord, cullUndoSteps }) => {
				onRecord(() => cullUndoSteps(100))
			},
		],
	})
	const write = silo.runTransaction(
		silo.transaction<(next: Project) => void>({
			key: "edit-project",
			do: ({ set }, next) => set(project, next),
		}),
	)
	const read = () => silo.getState(project)
	return {
		store: silo.store,
		read,
		commit(next: Project) {
			if (JSON.stringify(read()) === JSON.stringify(next)) return false
			write(next)
			return true
		},
		reset(next: Project) {
			write(next)
			silo.clearTimeline(timeline)
		},
		inspect: () => silo.inspectTimeline(timeline),
		undo: () => silo.undo(timeline),
		redo: () => silo.redo(timeline),
		onProjectChange: (listener: () => void) =>
			silo.subscribe(project, listener),
		onTimelineChange: (listener: () => void) =>
			silo.subscribe(timeline, listener),
	}
}
