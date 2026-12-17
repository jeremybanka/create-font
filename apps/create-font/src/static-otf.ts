import { readFile } from "node:fs/promises"
import { legacyFontNames } from "@create-font/states"
import {
	serializeStaticOtf,
	type PointSource,
	type StaticOtfOptions,
	type VariableFont,
} from "@create-font/target"

type Point = PointSource
type XY = Pick<Point, "x" | "y">
const mid = (a: XY, b: XY) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// Simplify returns even-odd paths. Sample only to determine containment and
// direction. The emitted contours keep the actual cubic controls from Skia.
function polygon(contour: Point[]) {
	const result: XY[] = []
	function curve(a: XY, b: XY, c: XY, d: XY) {
		// Bound deviation from the chord by the distance of the two controls
		// from the chord's one-third and two-thirds points. Long straight
		// sections need no extra samples. Only the winding test uses this path.
		const tolerance = 0.01
		if (
			Math.max(
				Math.abs(3 * b.x - 2 * a.x - d.x),
				Math.abs(3 * b.y - 2 * a.y - d.y),
				Math.abs(3 * c.x - a.x - 2 * d.x),
				Math.abs(3 * c.y - a.y - 2 * d.y),
			) <
			3 * tolerance
		) {
			result.push(d)
			return
		}
		const ab = mid(a, b),
			bc = mid(b, c),
			cd = mid(c, d)
		const left = mid(ab, bc),
			right = mid(bc, cd)
		const center = mid(left, right)
		curve(a, ab, left, center)
		curve(center, right, cd, d)
	}
	for (let i = 0; i < contour.length; i++) {
		const p = contour[i]!
		if (p.onCurve) result.push(p)
		else {
			curve(contour[i - 1]!, p, contour[i + 1]!, contour[i + 2] ?? contour[0]!)
			i += 2
		}
	}
	return result
}

function inside(p: XY, poly: XY[]) {
	let hit = false
	let a = poly.at(-1)!
	for (const b of poly) {
		if (
			a.y > p.y !== b.y > p.y &&
			p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)
		)
			hit = !hit
		a = b
	}
	return hit
}

function wind(contours: Point[][]) {
	const polygons = contours.map(polygon)
	for (const [i, poly] of polygons.entries()) {
		let area = 0
		let prev = poly.at(-1)!
		for (const p of poly) {
			area += prev.x * p.y - prev.y * p.x
			prev = p
		}
		const probe = mid(poly[0]!, poly[1]!)
		let hole = false
		for (const [j, other] of polygons.entries())
			if (j !== i && inside(probe, other)) hole = !hole
		if (area < 0 !== hole) {
			const contour = contours[i]!
			contours[i] = [contour[0]!, ...contour.slice(1).reverse()]
		}
	}
	return contours
}

async function createResolver(): Promise<StaticOtfOptions["resolveOverlaps"]> {
	const { default: init } = await import("pathkit-wasm")
	const kit = await init({
		wasmBinary: await readFile(
			new URL(import.meta.resolve("pathkit-wasm/bin/pathkit.wasm")),
		),
	})
	return (contours) => {
		if (!contours.length) return []
		const path = kit.NewPath()
		try {
			for (const c of contours) {
				path.moveTo(c[0]!.x, c[0]!.y)
				for (let i = 1; i < c.length; i++) {
					const p = c[i]!
					if (p.onCurve) path.lineTo(p.x, p.y)
					else {
						const q = c[i + 1]!,
							end = c[i + 2] ?? c[0]!
						path.cubicTo(p.x, p.y, q.x, q.y, end.x, end.y)
						i += 2
					}
				}
				path.close()
			}
			if (!path.simplify()) throw new Error("Could not resolve cubic overlaps.")
			const result: Point[][] = []
			let points: Point[] = []
			const add = (x: number, y: number, onCurve = true) =>
				points.push({ x, y, onCurve })
			for (const cmd of path.toCmds()) {
				const op = cmd[0]
				if (op === kit.MOVE_VERB || op === kit.LINE_VERB) add(cmd[1]!, cmd[2]!)
				else if (op === kit.CUBIC_VERB) {
					add(cmd[1]!, cmd[2]!, false)
					add(cmd[3]!, cmd[4]!, false)
					add(cmd[5]!, cmd[6]!)
				} else if (op === kit.QUAD_VERB) {
					const p = points.at(-1)!
					add((p.x + 2 * cmd[1]!) / 3, (p.y + 2 * cmd[2]!) / 3, false)
					add((cmd[3]! + 2 * cmd[1]!) / 3, (cmd[4]! + 2 * cmd[2]!) / 3, false)
					add(cmd[3]!, cmd[4]!)
				} else if (op === kit.CLOSE_VERB) {
					const p = points[0]!,
						q = points.at(-1)!
					if (p.x === q.x && p.y === q.y) points.pop()
					if (points.length >= 3) result.push(points)
					points = []
				} else throw new Error("Unexpected path verb " + op)
			}
			return wind(result)
		} finally {
			path.delete()
		}
	}
}

let resolver: ReturnType<typeof createResolver> | undefined

export async function staticFiles(
	font: VariableFont,
	version: string,
	hinting: "none" | "auto",
	style?: string,
) {
	const files = new Set<string>()
	const menus = new Set<string>()
	const plan = font.instances.map((instance) => {
		const stem = instance.name.replaceAll(/[^A-Za-z0-9]/g, "")
		const postScriptName =
			instance.postScriptName ??
			font.names.postScriptName.split("-")[0] + "-" + stem
		if (
			!/^[A-Za-z0-9._-]+$/.test(postScriptName) ||
			/^\.|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(postScriptName)
		)
			throw new Error("Unsafe filename for " + instance.name)
		const file = postScriptName + ".otf"
		const legacy = legacyFontNames(font.names.typographicFamily, instance.name)
		const menu = JSON.stringify([legacy.family, legacy.subfamily])
			.normalize()
			.toLowerCase()
		if (files.has(file.toLowerCase()) || menus.has(menu))
			throw new Error("Static style or filename collision for " + file)
		files.add(file.toLowerCase())
		menus.add(menu)
		return {
			file,
			instance,
			names: {
				...legacy,
				postScriptName,
				uniqueId:
					version +
					";" +
					font.metadata.vendorId.trimEnd() +
					";" +
					postScriptName,
			},
		}
	})
	if (!plan.length) throw new Error("This project has no named instances.")
	const selected =
		style === undefined ? plan : plan.filter((p) => p.instance.name === style)
	if (!selected.length)
		throw new Error(
			"Unknown instance " +
				JSON.stringify(style) +
				". Choose " +
				plan.map((p) => p.instance.name).join(", ") +
				".",
		)
	const resolveOverlaps = await (resolver ??= createResolver())
	return selected.map(({ file, instance, names }) => ({
		file,
		bytes: serializeStaticOtf(font, {
			instance,
			names,
			hinting,
			resolveOverlaps,
		}),
	}))
}
