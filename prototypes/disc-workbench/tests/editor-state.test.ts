import assert from "node:assert/strict"
import { test } from "node:test"

import { createEditorState } from "../editor-state.ts"

test("status polling emits updates only for changed build state and errors", () => {
	const state = createEditorState()
	const statuses: string[] = []
	const errors: (string | null)[] = []
	state.silo.getState(state.workspaceErrorSelector)
	state.silo.subscribe(state.buildStatusAtom, ({ newValue }) => {
		statuses.push(newValue.stage)
	})
	state.silo.subscribe(state.workspaceErrorSelector, ({ newValue }) => {
		errors.push(newValue)
	})

	const status = { revision: null, playable: null, stage: "Ready" }
	for (let poll = 0; poll < 3; poll++) {
		state.publishBuildStatus(status)
		state.reportConnectionError(null)
	}
	state.publishBuildStatus({ ...status, stage: "Rendering DVD menus" })
	assert.deepEqual(statuses, ["Ready", "Rendering DVD menus"])
	assert.deepEqual(errors, [])

	for (let poll = 0; poll < 3; poll++) {
		state.publishBuildStatus({
			...status,
			stage: "Build failed",
			error: "Invalid title range",
		})
	}
	assert.deepEqual(errors, ["Invalid title range"])

	state.publishBuildStatus(status)
	for (let poll = 0; poll < 3; poll++) {
		state.reportConnectionError("Workspace unavailable")
	}
	state.reportConnectionError(null)
	state.reportConnectionError(null)
	assert.deepEqual(errors, [
		"Invalid title range",
		null,
		"Workspace unavailable",
		null,
	])
})
