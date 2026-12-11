import { Temporal } from "@js-temporal/polyfill"
import { describe, expect, it } from "vite-plus/test"

import {
	createdAtOf,
	createFontEditorState,
	parseCreatedAt,
} from "../src/index.ts"
import { makeGeometricOEditorFont } from "./fixtures/geometric-o.ts"

describe("createdAt", () => {
	it("reads an ISO 8601 UTC time as seconds since 1904", () => {
		expect(parseCreatedAt("1970-01-01T00:00:00Z")).toEqual({
			ok: true,
			value: 2_082_844_800n,
		})
		expect(parseCreatedAt("2020-04-20T16:01:04Z")).toEqual({
			ok: true,
			value: 1_587_398_464n + 2_082_844_800n,
		})
		expect(parseCreatedAt("1904-01-01T00:00:00Z")).toEqual({
			ok: true,
			value: 0n,
		})
	})

	it("rejects other forms, impossible dates, and times before 1904", () => {
		for (const text of [
			"2020-04-20",
			"2020-04-20T16:01:04+01:00",
			"2020-04-20T16:01:04.5Z",
			"2020-02-30T00:00:00Z",
			"2020-04-20T12:34:60Z",
			"1903-12-31T23:59:59Z",
		])
			expect(parseCreatedAt(text).ok, text).toBe(false)
	})

	it("writes a date to the second", () => {
		expect(createdAtOf(Temporal.Instant.from("2026-12-09T10:02:30.999Z"))).toBe(
			"2026-12-09T10:02:30Z",
		)
	})

	it("converts a Date to UTC instead of its local string", () => {
		const written = createdAtOf(new Date("2020-04-20T16:01:04.678Z"))
		expect(written).toBe("2020-04-20T16:01:04Z")
		expect(parseCreatedAt(written).ok).toBe(true)
		expect(() => createdAtOf(new Date(Number.NaN))).toThrow(RangeError)
	})

	it("becomes head.created and the default head.modified", () => {
		const editor = createFontEditorState({ key: "created-at" })
		editor.actions.load(makeGeometricOEditorFont())
		const compilation = editor.read.compilation()
		if (!compilation.ok) throw new Error("compilation failed")
		const seconds = 1_767_225_600n + 2_082_844_800n
		expect(compilation.font.metadata.createdAt).toBe(seconds)
		expect(compilation.font.metadata.modifiedAt).toBe(seconds)
		expect(editor.read.editorSource()?.createdAt).toBe("2026-01-01T00:00:00Z")
	})
})
