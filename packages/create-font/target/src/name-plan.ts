import type { CanonicalEncodingInput } from "./encoding.ts"

export const optionalNameIds = {
	copyright: 0,
	designer: 9,
	description: 10,
	designerUrl: 12,
	license: 13,
	licenseUrl: 14,
} as const

const NAME_ID_START = 256

interface NameRecordPlan {
	readonly id: number
	readonly value: string
}

export interface NamePlan {
	readonly featureNameIds: ReadonlyMap<string, number>
	readonly records: readonly NameRecordPlan[]
	readonly axisNameIds: readonly number[]
	readonly romanNameId: number | null
	readonly italicNameId: number | null
	readonly weightNameIds: readonly number[]
	readonly instanceNameIds: readonly number[]
	readonly instancePostScriptNameIds: readonly (number | null)[]
}

export function createNamePlan(
	font: Pick<
		CanonicalEncodingInput,
		"names" | "axes" | "instances" | "style" | "layout"
	>,
): NamePlan {
	const records: NameRecordPlan[] = [
		{ id: 1, value: String(font.names.family) },
		{ id: 2, value: String(font.names.subfamily) },
		{ id: 3, value: String(font.names.uniqueId) },
		{ id: 4, value: String(font.names.fullName) },
		{ id: 5, value: String(font.names.version) },
		{ id: 6, value: String(font.names.postScriptName) },
		{ id: 16, value: String(font.names.typographicFamily) },
		{ id: 17, value: String(font.names.typographicSubfamily) },
	]
	for (const key of Object.keys(
		optionalNameIds,
	) as (keyof typeof optionalNameIds)[]) {
		const value = font.names[key]
		if (value !== undefined) records.push({ id: optionalNameIds[key], value })
	}
	records.sort((a, b) => a.id - b.id)
	let nextId = NAME_ID_START
	// Allocate feature labels before instance names so static and variable
	// layout tables refer to the same IDs, even with different instance lists.
	const featureNameIds = new Map<string, number>()
	const labels = font.layout?.stylisticSetNames ?? {}
	for (const tag of Object.keys(labels).sort()) {
		const value = labels[tag]!
		if (!/^ss(?:0[1-9]|1[0-9]|20)$/u.test(tag) || !value.trim())
			throw new RangeError("Invalid stylistic set label for " + tag)
		featureNameIds.set(tag, nextId)
		records.push({ id: nextId++, value })
	}
	const axisNameIds = font.axes.map((axis) => {
		const id = nextId
		nextId += 1
		records.push({ id, value: String(axis.name) })
		return id
	})
	const instanceNameIds = font.instances.map((instance) => {
		const id = nextId
		nextId += 1
		records.push({ id, value: String(instance.name) })
		return id
	})
	const instancePostScriptNameIds = font.instances.map((instance) => {
		if (instance.postScriptName === null) return null
		const id = nextId
		nextId += 1
		records.push({ id, value: String(instance.postScriptName) })
		return id
	})
	// In weight-only files, both styles need a matching ital axis in STAT.
	// Keep full instance names in fvar and label weights separately in STAT.
	let romanNameId: number | null = null
	let italicNameId: number | null = null
	let weightNameIds = instanceNameIds
	if (
		!font.style.oblique &&
		font.axes.length === 1 &&
		font.axes[0]?.tag === "wght"
	) {
		italicNameId = nextId++
		records.push({ id: italicNameId, value: "Italic" })
		if (!font.style.italic) {
			romanNameId = nextId++
			records.push({ id: romanNameId, value: "Roman" })
		} else
			weightNameIds = font.instances.map((instance, index) => {
				const value =
					String(instance.name).replace(/(?:^|\s+)Italic$/iu, "") || "Regular"
				if (value === instance.name) return instanceNameIds[index]!
				const id = nextId++
				records.push({ id, value })
				return id
			})
	}
	return {
		records,
		featureNameIds,
		axisNameIds,
		instanceNameIds,
		instancePostScriptNameIds,
		romanNameId,
		italicNameId,
		weightNameIds,
	}
}
