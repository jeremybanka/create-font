/** Prints a comparison sheet as HTML: `node studies.ts <a|l|opening|o|g|v|k|appraisal21|text21|capitals20|text20|marks19|code19|specimen18|lines17|seventeen|cv16|sixteen|counters15|a15|fifteen|bowls14|fourteen|spacing13|thirteen|tails12|twelve|bars11|eleven|turns10|ten|x9|ae9|g9|nine|joins|k8|mixed|evened|cuts|corners7|weight7|nips|heft|alphabet|options|weight|latest|corners|family>`. */
import { draft2 } from "./draft-2.ts"
import { draft3 } from "./draft-3.ts"
import { draft4, drawDraft4 } from "./draft-4.ts"
import { barredArms, draft5, drawDraft5, notchedArms } from "./draft-5.ts"
import { draft6, drawDraft6, shapes6, us } from "./draft-6.ts"
import { draft7, options } from "./draft-7.ts"
import { restyle } from "./restyle.ts"
import { arms, draft8, drawDraft8, joins } from "./draft-8.ts"
import { draft9, drawDraft9, ears, shapes9 } from "./draft-9.ts"
import { draft10, drawDraft10, options10 } from "./draft-10.ts"
import { draft11, drawDraft11, options11 } from "./draft-11.ts"
import { draft12, drawDraft12, tails } from "./draft-12.ts"
import { draft13, drawDraft13, insets } from "./draft-13.ts"
import { bowls, draft14, drawDraft14 } from "./draft-14.ts"
import { draft15, draft15a, drawDraft15, systems } from "./draft-15.ts"
import { draft16, drawDraft16, horizontals } from "./draft-16.ts"
import { draft17, draft17a, drawDraft17, stages } from "./draft-17.ts"
import { draft21 } from "./draft-21.ts"
import { draft20 } from "./draft-20.ts"
import { draft19 } from "./draft-19.ts"
import { draft18 } from "./draft-18.ts"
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
			letter === " "
				? []
				: contours(draft, letter, "cut").map((contour) => {
						if (contour.kind !== "polygon")
							throw new Error("Slotted drafts only")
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
/** What draft 21 moves far enough to see. */
const CHANGED = ["JMNXHTILFR", "014BCDEOPZ", "%@*•#=~…“”_", "()[]/\\"]
const TEXT21 = [
	"Minimum Xenon Nylon Hall",
	"ONE Onto TWO Twin FIX fox",
	"Room 104: Level 10, 01:40",
	"“Halt!” (Zone 7) [B-12]",
	"IF x != 0 && y >= 104 {",
	"  Max[n] = 60% * Load; }",
	"HAMBURGEFONTSIV hamburg",
	"Dept_01/Ops@Helm.net #41",
]
const CAPITALS = ["ABCDEFGHI", "JKLMNOPQR", "STUVWXYZ", "0123456789"]
const TEXT = [
	"SECTOR 7: NO ENTRY!",
	"HAZARD LEVEL 04 / 25",
	"Quick Brown Fox Jumps",
	"MAX LOAD 1,380 kg @ 60%",
	"const O0 = [1, 2, 3];",
	"IlI1| B8 S5 Z2 G6 UV DO0",
	"Hangar 9 - Bay 46 (West)",
	"WARNING: KEEP PATH FREE",
]
/** Punctuation among letters. */
const CODE = [
	"halt! who goes there?",
	"stop; wait, look: move.",
	"“no entry” (it’s sealed)",
	"if (a[i] < b && c >= d) {",
	"  x += y * z / w % v;",
	"} // user_name@host.dev",
	"#main > .box { top: -$x }",
	"`${a}` | ~b ^ c \\ 'd' \"e\"",
]
/** Punctuation, in rows. */
const MARKS = [".,:;!?'\"‘’“”", "()[]{}<>/\\|_", "+-=~^`*#$%&@", "–—…·•"]
const theia = (letter: string) =>
	`<text y="1200" font-family="Theia" font-weight="100" font-size="1728" fill="#e4002b" stroke="#e4002b" stroke-width="8">${letter.replace(/[&<]/, (c) => `&#${c.charCodeAt(0)};`)}</text>`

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

/** Marks each corner: red for a cut, orange for its echo, blue for the rest. */
function corners(draft: Draft): string {
	return [...WORD]
		.flatMap((letter, index) => {
			const counter = draft.counters["cut"]?.[letter]
			const slot = counter && "slot" in counter ? counter.slot : []
			return [...draft.outlines[letter]!, ...slot].map(([x, y, cut]) => {
				if (cut === 0 || cut === undefined || cut === draft.nip) return ""
				const echo = cut === 60 && draft === draft4
				const color = cut >= 200 ? "#e4002b" : echo ? "#f2900c" : "#1769ff"
				return `<circle cx="${x + index * 1000}" cy="${1200 - y}" r="${
					30 + cut / 5
				}" fill="none" stroke="${color}" stroke-width="16"/>`
			})
		})
		.join("")
}

const setting = (label: string, draft: Draft) =>
	`<section><h2>${label}</h2>${svg(draft, WORD, 215)}<br>${svg(
		draft,
		"hndgo",
		100,
	)}${svg(draft, WORD, 60)}${svg(draft, WORD, 32)}${svg(draft, WORD, 18)}</section>`

/** A stand-in `u`, to see that `v` stays apart from it. */
const withU = (draft: Draft): Draft => ({
	...draft,
	outlines: {
		...draft.outlines,
		u: [
			[970, 0],
			[970, 864],
			[610, 864],
			[610, 224],
			[390, 224, 60],
			[390, 864],
			[30, 864],
			[30, 0, 240],
		],
	},
})
const shapes = { cut: 320, arms: barredArms, cap: 320, stem: 360 }
const PANGRAM = "quickbrownfoxjumpsoverthelydg"
const lines = (label: string, draft: Draft, big: string, text: string) =>
	`<section><h2>${label}</h2>${svg(draft, big, 215)}<br>${svg(
		draft,
		text,
		80,
	)}${svg(draft, text, 32)}${svg(draft, text, 18)}</section>`

const compare = (words: Partial<Record<keyof typeof options, string>>) =>
	Object.entries(words)
		.map(([letter, word]) =>
			Object.entries(options[letter as keyof typeof options])
				.map(
					([label, draft]) =>
						`<section><h2>${letter}: ${label}</h2>${svg(draft, word, 170)}${svg(
							draft,
							word,
							40,
						)}${svg(draft, word, 18)}</section>`,
				)
				.join(""),
		)
		.join("")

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
	opening: () =>
		[104, 180, 220, 280]
			.map((width) =>
				setting(
					`Openings ${width}, stems ${470 - width / 2}`,
					drawDraft4(width),
				),
			)
			.join(""),
	o: () =>
		[draft4.nip, 110, 150, 240]
			.map((corner) =>
				setting(`Corners of o: ${corner}`, drawDraft4(220, corner)),
			)
			.join(""),
	g: () =>
		setting(
			"Nicked ear",
			drawDraft4(220, 240, [
				[584, 864, 0],
				[760, 1040],
				[970, 1040],
				[970, 968, 0],
				[884, 882, 0],
				[884, 846, 0],
				[970, 760, 0],
			]),
		) +
		setting(
			"Leaning ear, one notch",
			drawDraft4(220, 240, [
				[500, 864, 0],
				[676, 1040],
				[970, 1040],
				[794, 864, 0],
				[970, 864],
			]),
		) +
		setting("Ear flush with the bowl", draft4),
	v: () =>
		[240, 320, 400]
			.map((cut) =>
				lines(
					`Cut ${cut}: u v w`,
					withU(drawDraft5({ ...shapes, cut })),
					"uvwnodgvow",
					"vowelwavenuke",
				),
			)
			.join(""),
	k: () =>
		(
			[
				["Helghast letter, two bars and a spine", barredArms],
				["Flared arms on a flat wall", notchedArms(200, 150)],
				["Notch 170", notchedArms(170)],
				["Notch 250", notchedArms(250)],
				["Notch 300", notchedArms(300)],
			] as const
		)
			.map(([label, arms]) =>
				lines(
					label,
					drawDraft5({ ...shapes, arms }),
					"khawkeaslo",
					"walkawokeskn",
				),
			)
			.join(""),
	corners7: () => compare({ o: "onocodeo", r: "rnrkarmr", g: "gygaging" }),
	weight7: () => compare({ s: "saseszsn", m: "mnmwmumo", z: "zsznazez" }),
	appraisal21: () =>
		`<section>${CHANGED.map(
			(row) =>
				`<h2>Draft 20, then 21</h2>${svg(draft20, row, 170)}<br>${svg(
					draft21,
					row,
					170,
				)}`,
		).join("")}</section>`,
	text21: () =>
		`<section><h2>Draft 21</h2>${TEXT21.map((line) =>
			svg(draft21, line, 84),
		).join(
			"<br>",
		)}<br>${TEXT21.map((line) => svg(draft21, line, 34)).join("<br>")}</section>`,
	capitals20: () =>
		`<section><h2>Over Theia Thin</h2>${CAPITALS.map((row) =>
			[...row]
				.map((letter) =>
					svg(draft20, letter, 150, theia(letter)).replace(
						"<path",
						'<path fill="#c9c9c9"',
					),
				)
				.join(""),
		).join("<br>")}<h2>Draft 20</h2>${CAPITALS.map((row) =>
			svg(draft20, row, 200),
		).join("<br>")}</section>`,
	text20: () =>
		`<section><h2>Draft 20</h2>${TEXT.map((line) =>
			svg(draft20, line, 84),
		).join(
			"<br>",
		)}<br>${TEXT.map((line) => svg(draft20, line, 34)).join("<br>")}</section>`,
	marks19: () =>
		`<section><h2>Over Theia Thin</h2>${MARKS.map((marks) =>
			[...marks]
				.map((mark) =>
					svg(draft19, mark, 150, theia(mark)).replace(
						"<path",
						'<path fill="#c9c9c9"',
					),
				)
				.join(""),
		).join("<br>")}<h2>Draft 19</h2>${MARKS.map((marks) =>
			svg(draft19, marks, 188),
		).join("<br>")}</section>`,
	code19: () =>
		`<section><h2>Draft 19</h2>${CODE.map((line) =>
			svg(draft19, line, 84),
		).join(
			"<br>",
		)}<br>${CODE.map((line) => svg(draft19, line, 34)).join("<br>")}</section>`,
	specimen18: () =>
		`<section><h2>Draft 18</h2>${["abcdefghi", "jklmnopqr", "stuvwxyz"]
			.map((row) => svg(draft18, row, 215))
			.join("<br>")}<br>${[
			"handgloves",
			"minimum",
			"quickbrownfox",
			"blackvinyl",
		]
			.map((word) => svg(draft18, word, 110))
			.join(
				"",
			)}<br>${[64, 40, 26, 18].map((size) => svg(draft18, PANGRAM, size)).join("<br>")}</section>`,
	lines17: () =>
		Object.entries(stages)
			.map(([label, stage]) =>
				lines(
					label,
					drawDraft17(stage),
					"cvnuodgti",
					"coverhungbutwaypaintedfirm",
				),
			)
			.join(""),
	seventeen: () =>
		(
			[
				["Draft 16", draft16],
				["Draft 17: c and v", draft17],
				["Draft 17a: everything on the lines", draft17a],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "handglove", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	cv16: () =>
		[
			["Draft 15a", draft15a] as const,
			...Object.entries(horizontals).map(
				([label, horizontal]) => [label, drawDraft16(horizontal)] as const,
			),
		]
			.map(([label, draft]) =>
				lines(label, draft, "cvuweocav", "vacuumcoverscavecivicvow"),
			)
			.join(""),
	sixteen: () =>
		(
			[
				["Draft 15a", draft15a],
				["Draft 16", draft16],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "cavehouse", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	counters15: () =>
		[
			["Draft 14", draft14] as const,
			...Object.entries(systems).map(
				([label, system]) => [label, drawDraft15(system)] as const,
			),
		]
			.map(([label, draft]) =>
				lines(label, draft, "odpqbgcae", "goodbopcodgecqueueadobe"),
			)
			.join(""),
	a15: () =>
		(
			[
				["Long corner", draft15],
				["Square corner", draft15a],
			] as const
		)
			.map(([label, draft]) =>
				lines(label, draft, "naqasaead", "abanadagalaeasaquavacant"),
			)
			.join(""),
	fifteen: () =>
		(
			[
				["Draft 14", draft14],
				["Draft 15", draft15],
				["Draft 15, square a", draft15a],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "handgocae", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	bowls14: () =>
		[
			["Draft 13", draft13] as const,
			...Object.entries(bowls).map(
				([label, bowl]) => [label, drawDraft14(bowl)] as const,
			),
		]
			.map(([label, draft]) =>
				lines(label, draft, "naeshaged", "agreeablebananasteamed"),
			)
			.join(""),
	fourteen: () =>
		(
			[
				["Draft 13", draft13],
				["Draft 14", draft14],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "handgeaso", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	spacing13: () =>
		Object.entries(insets)
			.map(
				([label, inset]) =>
					`<section><h2>${label}</h2>${svg(
						drawDraft13(inset),
						"nrhtonile",
						215,
					)}<br>${svg(drawDraft13(inset), "minimumfluffcollarrhythm", 84)}<br>${svg(
						drawDraft13(inset),
						"handgloveshullbirdjuicequilt",
						40,
					)}${svg(drawDraft13(inset), "handgloveshullbirdjuice", 18)}</section>`,
			)
			.join(""),
	thirteen: () =>
		(
			[
				["Draft 12, flat", drawDraft13(0)],
				["Draft 13", draft13],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "nhumbdgvk", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	tails12: () =>
		[
			["Draft 11", draft11] as const,
			...Object.entries(tails).map(
				([label, tail]) => [label, drawDraft12(tail)] as const,
			),
		]
			.map(([label, draft]) =>
				lines(label, draft, "iljtxkani", "trilljiltfirfritter"),
			)
			.join(""),
	twelve: () =>
		(
			[
				["Draft 11", draft11],
				["Draft 12", draft12],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "iljtxkani", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	bars11: () =>
		[
			["Draft 10, heaviest", drawDraft10(options10["Thickest"])] as const,
			...Object.entries(options11).map(
				([label, bars]) => [label, drawDraft11(bars)] as const,
			),
		]
			.map(([label, draft]) =>
				lines(label, draft, "ijlrtfnae", "trilljiltfirfritter"),
			)
			.join(""),
	eleven: () =>
		(
			[
				["Draft 10", draft10],
				["Draft 11", draft11],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "ijlrtfang", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	turns10: () =>
		Object.entries(options10)
			.map(([label, weights]) =>
				lines(label, drawDraft10(weights), "jtifnljuy", "jitfillitjustfifty"),
			)
			.join(""),
	ten: () =>
		(
			[
				["Draft 9", draft9],
				["Draft 10", draft10],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "xujtiyfla", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	x9: () =>
		[260, 240, 220, 200, 180]
			.map((nick) =>
				lines(
					`x: notches ${nick}${nick === 260 ? " (draft 8)" : ""}`,
					drawDraft9({ ...shapes9, nick }),
					"xkxnxozxm",
					"foxboxmixerknoxhex",
				),
			)
			.join(""),
	ae9: () =>
		(
			[
				["Corner 320, no join (draft 8)", { corner: 320, foot: false }],
				["Corner 320, join on a", { corner: 320 }],
				["Corner 280, join on a", { corner: 280 }],
				["Corner 240, join on a", { corner: 240 }],
			] as const
		)
			.map(([label, change]) =>
				lines(
					label,
					drawDraft9({ ...shapes9, ...change }),
					"aeaqdseoa",
					"areaeaselaneseadate",
				),
			)
			.join(""),
	g9: () =>
		Object.entries(ears)
			.map(([label, ear]) =>
				lines(
					`g ear: ${label}`,
					drawDraft9({ ...shapes9, ear }),
					"gagqdygem",
					"gauginggaragedogyoga",
				),
			)
			.join(""),
	nine: () =>
		(
			[
				["Draft 8", draft8],
				["Draft 9", draft9],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "aekmxhang", 215)}<br>${[
						"abcdefghijklm",
						"nopqrstuvwxyz",
					]
						.map((row) => svg(draft, row, 140))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	joins: () =>
		Object.entries(joins)
			.map(([label, join]) =>
				lines(
					`Join: ${label}`,
					drawDraft8(join, arms["Diagonal arms"]),
					"hnbdpqrmu",
					"quarterhandplumbednorm",
				),
			)
			.join(""),
	k8: () =>
		Object.entries(arms)
			.map(([label, arm]) =>
				lines(
					label,
					drawDraft8(joins.diagonal, arm),
					"khaekxnko",
					"knockworkshake",
				),
			)
			.join(""),
	mixed: () =>
		(
			[
				["Draft 7", draft7],
				["Draft 8", draft8],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${["abcdefghi", "jklmnopqr", "stuvwxyz"]
						.map((row) => svg(draft, row, 190))
						.join(
							"<br>",
						)}<br>${svg(draft, PANGRAM, 64)}${svg(draft, PANGRAM, 18)}</section>`,
			)
			.join(""),
	evened: () =>
		(
			[
				["Draft 6", draft6],
				["Draft 7", draft7],
			] as const
		)
			.map(
				([label, draft]) =>
					`<section><h2>${label}</h2>${svg(draft, "smzftgoery", 215)}<br>${svg(
						draft,
						"abcdefghijklmnopqrstuvwxyz",
						82,
					)}<br><span style="filter:blur(6px)">${svg(
						draft,
						"abcdefghijklmnopqrstuvwxyz",
						82,
					)}</span><br>${svg(draft, "lazysmugmazestormfizz", 40)}${svg(
						draft,
						"lazysmugmazestormfizz",
						18,
					)}</section>`,
			)
			.join(""),
	cuts: () =>
		(
			[
				["No long cuts", { cut: 30, echo: 30 }],
				["Cut 160", { cut: 160, echo: 30 }],
				["Cut 240 (draft 6)", {}],
				["Cut 320", { cut: 320, echo: 90 }],
			] as const
		)
			.map(([label, style]) =>
				lines(label, restyle(draft6, style), "acdnomevy", PANGRAM),
			)
			.join(""),
	nips: () =>
		(
			[
				["Nip 0", { nip: 0 }],
				["Nip 16", { nip: 16 }],
				["Nip 30 (draft 6)", {}],
				["Nip 48", { nip: 48 }],
			] as const
		)
			.map(([label, style]) =>
				lines(label, restyle(draft6, style), "adkrustmi", PANGRAM),
			)
			.join(""),
	heft: () =>
		(
			[
				["Heavier: slots 76, openings 170", { slot: 76, opening: 170 }],
				["Slots 90, openings 196", { slot: 90, opening: 196 }],
				["Slots 104, openings 220 (draft 6)", {}],
				["Slots 124, openings 250", { slot: 124, opening: 250 }],
				["Lighter: slots 144, openings 280", { slot: 144, opening: 280 }],
			] as const
		)
			.map(([label, style]) =>
				lines(label, restyle(draft6, style), "aeswmkndo", "sawmakendhogwoven"),
			)
			.join(""),
	alphabet: () => {
		const rows = ["abcdefghi", "jklmnopqr", "stuvwxyz"]
		const text = "quickbrownfoxjumpsoverthelazydog"
		return `<section><h2>Draft 6</h2>${rows
			.map((row) => svg(draft6, row, 250))
			.join(
				"<br>",
			)}<br>${svg(draft6, text, 68)}<br>${svg(draft6, text, 32)}${svg(
			draft6,
			text,
			18,
		)}</section>`
	},
	options: () =>
		(
			[
				["u with square corners", { u: us.square }, "uvnuyou", "vulturevuing"],
				["u with a cut", { u: us.cut }, "uvnuyou", "vulturevuing"],
				["u as a turned n", { u: us.notched }, "uvnuyou", "vulturevuing"],
				["m with a short middle", { middle: 224 }, "mnwmumx", "minimumwarm"],
				["m with even legs", { middle: 0 }, "mnwmumx", "minimumwarm"],
				["y with a cut cup, c with arms of 270", {}, "yugycce", "cycleoccupy"],
				[
					"y with a square cup, c with arms of 224",
					{ cup: 30, arm: 224 },
					"yugycce",
					"cycleoccupy",
				],
			] as const
		)
			.map(([label, change, big, text]) =>
				lines(label, drawDraft6({ ...shapes6, ...change }), big, text),
			)
			.join(""),
	weight: () =>
		(
			[
				[460, 400],
				[400, 400],
				[360, 400],
				[360, 360],
				[360, 320],
				[320, 320],
			] as const
		)
			.map(([stem, cap]) => {
				const draft = drawDraft5({ ...shapes, stem, cap })
				const text = "handglovesallkeln"
				return `<section><h2>Stem ${stem}, flag and foot ${cap}</h2>${svg(
					draft,
					text,
					125,
				)}<br><span style="filter:blur(5px)">${svg(draft, text, 64)}</span>${svg(
					draft,
					text,
					26,
				)}</section>`
			})
			.join(""),
	latest: () =>
		lines("Draft 4", draft4, "handgloves", "handgloves") +
		lines("Draft 5", draft5, "handgloves", "handgloveskw") +
		lines("Draft 5", draft5, "walkowvek", "vowelsknowhawks"),
	corners: () =>
		[draft3, draft4]
			.map(
				(draft, index) =>
					`<section><h2>Draft ${index + 3}</h2>${svg(
						draft,
						WORD,
						230,
						corners(draft),
					)}</section>`,
			)
			.join(""),
	family: () =>
		["hnd", "dog", "aes", "gl", WORD]
			.map((text) => {
				const height = text === WORD ? 215 : 330
				return `<section><h2>Draft 3, then draft 4</h2>${svg(draft3, text, height)}${
					text === WORD ? "<br>" : ""
				}${svg(draft4, text, height)}</section>`
			})
			.join(""),
}

const sheet = sheets[process.argv[2] ?? ""]
if (sheet === undefined)
	throw new Error(
		"usage: node studies.ts <a|l|opening|o|g|v|k|appraisal21|text21|capitals20|text20|marks19|code19|specimen18|lines17|seventeen|cv16|sixteen|counters15|a15|fifteen|bowls14|fourteen|spacing13|thirteen|tails12|twelve|bars11|eleven|turns10|ten|x9|ae9|g9|nine|joins|k8|mixed|evened|cuts|corners7|weight7|nips|heft|alphabet|options|weight|latest|corners|family>",
	)
console.log(`<!doctype html><style>
@font-face{font-family:Theia;src:url(theia.ttf);font-weight:100 500}
body{margin:24px;width:1560px;background:#fff}svg{margin-right:28px;overflow:visible}
h2{font:500 20px Theia;margin:18px 0 0}</style>${sheet()}`)
