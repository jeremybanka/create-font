/** Prints a comparison sheet as HTML: `node studies.ts <a|l|family>`. */
import { draft2 } from "./draft-2.ts"
import { draft3 } from "./draft-3.ts"
import { contours, type Counter, type Draft, type Vertex } from "./geometry.ts"

const WORD = "handgloves"

function vary(letter: string, outline: Vertex[], slot?: Vertex[]): Draft {
	const { [letter]: _, ...cut } = draft3.counters["cut"]!
	const counter: Record<string, Counter> = slot ? { [letter]: { slot } } : {}
	return {
		...draft3,
		outlines: { ...draft3.outlines, [letter]: outline },
		counters: { cut: { ...cut, ...counter } },
	}
}

function svg(draft: Draft, text: string, height: number, extra = ""): string {
	const path = [...text]
		.flatMap((letter, index) =>
			contours(draft, letter, "cut").map((contour) => {
				if (contour.kind !== "polygon") throw new Error("Slotted drafts only")
				return `M${contour.points
					.map(([x, y]) => `${x + index * 1000} ${1200 - y}`)
					.join("L")}Z`
			}),
		)
		.join("")
	const box = `0 0 ${text.length * 1000} 1520`
	return `<svg height="${height}" viewBox="${box}"><path d="${path}"/>${extra}</svg>`
}

/** The five Helghast bands, drawn over a letter. */
const bands = [0, 224, 328, 536, 640, 864]
	.map(
		(y) => `<path d="M0 ${1200 - y}H1000" stroke="#e4002b" stroke-width="5"/>`,
	)
	.join("")
const theia = (letter: string) =>
	`<text y="1200" font-family="Theia" font-weight="100" font-size="1728" fill="#e4002b" stroke="#e4002b" stroke-width="8">${letter}</text>`

const row = (label: string, letter: string, draft: Draft) =>
	`<section><h2>${label}</h2>${svg(draft, letter, 300, bands)}${svg(
		draft,
		letter,
		300,
		theia(letter),
	).replace(
		"<path",
		'<path fill="#c9c9c9"',
	)}${svg(draft, WORD, 150)}${svg(draft, WORD, 32)}${svg(draft, WORD, 18)}</section>`

const flatA: Vertex[] = [
	[970, 0],
	[30, 0, 70],
	[30, 536, 70],
	[730, 536],
	[730, 640],
	[60, 640],
	[60, 864],
	[970, 864, 240],
]
const slopedA: Vertex[] = [
	[970, 0],
	[30, 0, 70],
	[30, 469, 110],
	[730, 595],
	[730, 699],
	[60, 579],
	[60, 864],
	[970, 864, 190],
]
const l = (cap: number): Vertex[] => [
	[30, 1152],
	[730, 1152],
	[730, cap, 50],
	[970, cap],
	[970, 0],
	[270, 0, 240],
	[270, 1152 - cap, 50],
	[30, 1152 - cap],
]

const sheets: Record<string, () => string> = {
	a: () =>
		row("1. Draft 2: wedge and a pinched bowl", "a", draft2) +
		row(
			"2. Flat bands",
			"a",
			vary("a", flatA, [
				[270, 224],
				[270, 328],
				[730, 328],
				[730, 224],
			]),
		) +
		row(
			"3. Even slots, sloped like Theia",
			"a",
			vary("a", slopedA, [
				[270, 201],
				[270, 305],
				[730, 387],
				[730, 283],
			]),
		) +
		row("4. Flat bands, slope becomes the big cut", "a", draft3),
	l: () =>
		[272, 340, 400, 460]
			.map((cap) => row(`Flag and foot ${cap}`, "l", vary("l", l(cap))))
			.join(""),
	family: () =>
		["aes", "hnd", "dog", "gl", WORD]
			.map((text) => {
				const height = text === WORD ? 215 : 330
				return `<section><h2>Draft 2, then draft 3</h2>${svg(draft2, text, height)}${
					text === WORD ? "<br>" : ""
				}${svg(draft3, text, height)}</section>`
			})
			.join(""),
}

const sheet = sheets[process.argv[2] ?? ""]
if (sheet === undefined) throw new Error("usage: node studies.ts <a|l|family>")
console.log(`<!doctype html><style>
@font-face{font-family:Theia;src:url(theia.ttf);font-weight:100 500}
body{margin:24px;width:1560px;background:#fff}svg{margin-right:28px;overflow:visible}
h2{font:500 20px Theia;margin:18px 0 0}</style>${sheet()}`)
