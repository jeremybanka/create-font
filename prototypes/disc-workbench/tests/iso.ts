import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"
import { pathToFileURL } from "node:url"
const [binary, image] = process.argv.slice(2)
if (!binary || !image)
	throw new Error("Usage: iso.ts <native-player-path> <disc-iso-path>")
const uri = pathToFileURL(image).href.replace(/^file:/, "dvd:")
const player = spawn(binary, [uri], { stdio: ["pipe", "pipe", "ignore"] })
let state = { title: -1, chapter: -1 }
let video = 0
let pending: Buffer = Buffer.alloc(0)
player.stdout.on("data", (data) => {
	pending = Buffer.concat([pending, data])
	while (pending.length >= 5 && pending.length >= 5 + pending.readUInt32BE(1)) {
		const end = 5 + pending.readUInt32BE(1)
		if (pending[0] === 0x56) video++
		if (pending[0] === 0x53)
			state = JSON.parse(pending.subarray(5, end).toString())
		pending = pending.subarray(end)
	}
})
try {
	for (let tick = 0; tick < 120 && !(state.title === 0 && video > 4); tick++)
		await sleep(50)
	assert.equal(state.title, 0)
	assert.ok(video > 4)
	player.stdin.write("enter\n")
	for (let tick = 0; tick < 70 && state.title === 0; tick++) await sleep(50)
	assert.equal(state.title, 1)
	player.stdin.write("next\n")
	for (let tick = 0; tick < 70 && state.chapter < 1; tick++) await sleep(50)
	assert.equal(state.chapter, 1)
	player.stdin.write("menu\n")
	for (let tick = 0; tick < 70 && state.title !== 0; tick++) await sleep(50)
	assert.equal(state.title, 0)
	console.log(
		"PASS LibVLC opened the exported ISO directly and navigated menu → title → next chapter → root menu",
	)
} finally {
	player.kill()
}
