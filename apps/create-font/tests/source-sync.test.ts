import { resolve } from "node:path"

import { describe, expect, it } from "vite-plus/test"

import {
	applySourceSyncDelta,
	assembleSourceSyncState,
	sourceSyncStateFromSnapshot,
	sourceUnitWrites,
} from "../public/source-sync.ts"
import { createFileSystemSourceService } from "../src/source-service.ts"

describe(`direct source synchronization`, () => {
	it(`applies ordered changed and removed units without replacing the snapshot`, () => {
		const names = {
			path: `names.json`,
			revision: `names-1`,
			value: { family: `Workbench Sans` },
		}
		const obsolete = {
			path: `features/obsolete.fea`,
			revision: `obsolete-1`,
			value: `feature liga {} liga;\n`,
		}
		const state = sourceSyncStateFromSnapshot({
			revision: `manifest-1`,
			units: [names, obsolete],
		})

		const result = applySourceSyncDelta(state, {
			type: `source.changed`,
			previousRevision: `manifest-1`,
			removedPaths: [obsolete.path],
			revision: `manifest-2`,
			units: [
				{
					path: names.path,
					revision: `names-2`,
					value: { family: `Workbench Delta Sans` },
				},
			],
		})

		expect(result.status).toBe(`applied`)
		expect(result.state.revision).toBe(`manifest-2`)
		expect(result.state.units.get(names.path)).toEqual(
			expect.objectContaining({
				revision: `names-2`,
				value: { family: `Workbench Delta Sans` },
			}),
		)
		expect(result.state.units.has(obsolete.path)).toBe(false)
		expect(state.units.get(names.path)).toBe(names)
		expect(state.units.has(obsolete.path)).toBe(true)
	})

	it(`ignores duplicate delivery and reports a revision gap`, () => {
		const state = sourceSyncStateFromSnapshot({
			revision: `manifest-2`,
			units: [],
		})
		const duplicate = applySourceSyncDelta(state, {
			type: `source.changed`,
			previousRevision: `manifest-1`,
			removedPaths: [],
			revision: `manifest-2`,
			units: [],
		})
		const gap = applySourceSyncDelta(state, {
			type: `source.changed`,
			previousRevision: `manifest-3`,
			removedPaths: [],
			revision: `manifest-4`,
			units: [],
		})

		expect(duplicate).toEqual({ status: `duplicate`, state })
		expect(gap).toEqual({ status: `gap`, state })
	})

	it(`writes package.json only when the version changes, keeping its other fields`, async () => {
		const source = await createFileSystemSourceService(
			resolve(import.meta.dirname, `../../../fonts/theia`),
		)
		const state = sourceSyncStateFromSnapshot(await source.readSnapshot())
		const { source: font } = assembleSourceSyncState(state)
		// Units whose keys come back in another order are unchanged.
		expect(sourceUnitWrites(state, font)).toEqual([])

		const version = font.version === `1.0.0` ? `1.0.1` : `1.0.0`
		const writes = sourceUnitWrites(state, { ...font, version })
		expect(writes.map(({ path }) => path)).toEqual([`package.json`])
		const current = state.units.get(`package.json`)?.value as object
		expect(writes[0]?.value).toEqual({ ...current, version })
		expect(Object.keys(writes[0]?.value as object)).toEqual(
			Object.keys(current),
		)
	})
})
