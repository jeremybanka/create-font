import assert from "node:assert/strict"
import { setTimeout as sleep } from "node:timers/promises"
const [host] = process.argv.slice(2)
if (!host) throw new Error("Usage: revisions.ts <workspace-url>")
const get = async (route: string) => (await fetch(host + route)).json()
async function put(revision: string, project: object) {
	const response = await fetch(host + "/api/project", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ revision, project }),
	})
	assert.equal(response.status, 200, await response.clone().text())
	return response.json()
}
const before = await get("/api/status")
const { revision, project } = await get("/api/project")
const superseded = structuredClone(project)
superseded.title.out = 16.9
const stale = await put(revision, superseded)
let began = false
for (let attempt = 0; attempt < 150; attempt++) {
	const state = await get("/api/status")
	assert.equal(state.playable.build, before.playable.build)
	if (state.stage === "Encoding title") {
		began = true
		break
	}
	await sleep(10)
}
assert.equal(began, true, "the old build began encoding before the later edit")
project.menus[0].layers[1].box.x = 48
const latest = await put(stale.revision, project)
for (let attempt = 0; attempt < 250; attempt++) {
	const state = await get("/api/status")
	assert.notEqual(
		state.playable.revision,
		stale.revision,
		"stale build was never published",
	)
	if (state.stage === "Ready" && state.playable.revision === latest.revision) {
		assert.equal(state.playable.encoded, false)
		console.log(
			"PASS an in-flight revision was superseded, previous preview remained playable, and the latest revision published with cached title footage",
		)
		process.exit(0)
	}
	await sleep(50)
}
throw new Error("The latest build did not publish")
