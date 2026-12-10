import type {
	NamedInstanceSource,
	VariationAxisSource,
} from "@create-font/target"

import type { EditorAxisUserMapEntry } from "./types.ts"
import { quantizeF2Dot14, quantizeFixed16Dot16 } from "./variation-model.ts"

/** An axis in design coordinates, with the user values they appear as. */
export type DesignAxisSource = VariationAxisSource & {
	readonly userMap?: readonly EditorAxisUserMapEntry[]
}

/**
 * Problems that keep a user map from describing a one-to-one mapping. Each
 * entry pairs a design coordinate with its user value; both must strictly
 * increase.
 */
export function axisUserMapIssues(
	userMap: readonly EditorAxisUserMapEntry[],
	hasAvarMap: boolean,
): readonly { readonly index: number | null; readonly message: string }[] {
	const issues: { index: number | null; message: string }[] = []
	if (hasAvarMap)
		issues.push({
			index: null,
			message:
				"An axis can have a user map or a normalized avar map, not both; the user map derives avar.",
		})
	if (userMap.length < 2)
		issues.push({
			index: null,
			message: "A user map needs at least two entries.",
		})
	for (let index = 0; index < userMap.length; index += 1) {
		const entry = userMap[index]
		if (entry === undefined) continue
		if (!Number.isFinite(entry.design) || !Number.isFinite(entry.user)) {
			issues.push({ index, message: "Expected finite design and user values." })
			continue
		}
		const previous = userMap[index - 1]
		if (
			previous !== undefined &&
			(entry.design <= previous.design || entry.user <= previous.user)
		)
			issues.push({
				index,
				message:
					"User map entries must strictly increase in both design and user values.",
			})
	}
	return issues
}

/**
 * The user value of a design coordinate: linear between user map entries,
 * and extended along the first or last segment beyond them.
 */
export function designToUser(
	userMap: readonly EditorAxisUserMapEntry[] | undefined,
	design: number,
): number {
	if (userMap === undefined || userMap.length < 2) return design
	let index = 1
	while (index < userMap.length - 1 && design > (userMap[index]?.design ?? 0))
		index += 1
	const left = userMap[index - 1]!
	const right = userMap[index]!
	return (
		left.user +
		((design - left.design) * (right.user - left.user)) /
			(right.design - left.design)
	)
}

function normalize(
	value: number,
	min: number,
	defaultValue: number,
	max: number,
): number {
	if (value < defaultValue)
		return -(defaultValue - value) / (defaultValue - min)
	if (value > defaultValue) return (value - defaultValue) / (max - defaultValue)
	return 0
}

/**
 * The fvar axis for a design-coordinate axis: user values for its range, and
 * the avar map that takes normalized user values back to normalized design
 * coordinates, so masters keep their design locations.
 */
export function userAxisSource(axis: DesignAxisSource): VariationAxisSource {
	const { userMap, ...rest } = axis
	if (userMap === undefined) return rest
	const user = (design: number) =>
		quantizeFixed16Dot16(designToUser(userMap, design))
	const userMin = user(axis.min)
	const userDefault = user(axis.default)
	const userMax = user(axis.max)
	const designs = [
		...new Set([
			axis.min,
			axis.default,
			axis.max,
			...userMap
				.map((entry) => entry.design)
				.filter((design) => design > axis.min && design < axis.max),
		]),
	].toSorted((left, right) => left - right)
	// avar always carries the -1, 0, and 1 anchors, even where an axis has no
	// range on one side of its default.
	const points = [
		{ from: -1, to: -1 },
		{ from: 0, to: 0 },
		{ from: 1, to: 1 },
		...designs.map((design) => ({
			from: quantizeF2Dot14(
				normalize(user(design), userMin, userDefault, userMax),
			),
			to: quantizeF2Dot14(normalize(design, axis.min, axis.default, axis.max)),
		})),
	].toSorted((left, right) => left.from - right.from)
	const map: { from: number; to: number }[] = []
	for (const point of points) {
		const last = map.at(-1)
		if (last !== undefined && point.from <= last.from) continue
		map.push(point)
	}
	return {
		...rest,
		min: userMin,
		default: userDefault,
		max: userMax,
		...(map.every((entry) => entry.from === entry.to) ? {} : { map }),
	}
}

/** A named instance with its design coordinates turned into user values. */
export function userInstanceSource(
	axes: readonly DesignAxisSource[],
	instance: NamedInstanceSource,
): NamedInstanceSource {
	const coordinates: Record<string, number> = {}
	for (const [tag, design] of Object.entries(instance.coordinates)) {
		const axis = axes.find((candidate) => candidate.tag === tag)
		coordinates[tag] = quantizeFixed16Dot16(designToUser(axis?.userMap, design))
	}
	return { ...instance, coordinates }
}
