import { writeFileSync } from "node:fs"

import { proof } from "./proof.ts"
import { height as H, width as W, n, printBook, typeset } from "./press.ts"

const ink = "151d1c",
	paper = "faf8f0",
	red = "e43921",
	scarlet = "bf2d18",
	pine = "004e46",
	mint = "cce0ce"
const pages: string[] = []
const links: { top: number; page: number; title: string }[] = []
let ops: string[] = []
const push = (...s: string[]) => ops.push(...s)
function color(c: string, stroke = false) {
	return (
		c
			.match(/../g)!
			.map((v) => n(parseInt(v, 16) / 255))
			.join(" ") + (stroke ? " RG" : " rg")
	)
}
function rect(x: number, y: number, w: number, h: number, c: string) {
	push(color(c), [x, H - y - h, w, h, "re f"].join(" "))
}
function begin(c = paper) {
	ops = []
	rect(0, 0, W, H, c)
}
function end() {
	pages.push(ops.join("\n"))
}
function path(d: string, c: string, thickness = 0) {
	push(
		"q 1 0 0 -1 0 " + H + " cm",
		color(c, !!thickness),
		thickness ? thickness + " w" : "",
		d,
		thickness ? "S" : "f",
		"Q",
	)
}
function rule(
	x: number,
	y: number,
	x2: number,
	y2: number,
	c = ink,
	thick = 0.6,
) {
	path([x, y, "m", x2, y2, "l"].join(" "), c, thick)
}
function dot(x: number, y: number, r: number, c: string, stroke = 0) {
	const q = 0.552285 * r
	const arc = (...coords: number[]) => coords.join(" ") + " c"
	path(
		[
			[x + r, y, "m"].join(" "),
			arc(x + r, y + q, x + q, y + r, x, y + r),
			arc(x - q, y + r, x - r, y + q, x - r, y),
			arc(x - r, y - q, x - q, y - r, x, y - r),
			arc(x + q, y - r, x + r, y - q, x + r, y),
			"h",
		].join(" "),
		c,
		stroke,
	)
}
function arrow(x: number, y: number, size: number, degrees: number, c: string) {
	const a = (degrees * Math.PI) / 180
	const u = n(Math.cos(a) * size),
		v = n(Math.sin(a) * size)
	path(
		[
			u,
			v,
			-v,
			u,
			x,
			y,
			"cm",
			"-0.5 -0.078 m 0.21 -0.078 l -0.06 -0.35 l 0.05 -0.46 l 0.51 0 l 0.05 0.46 l -0.06 0.35 l 0.21 0.078 l -0.5 0.078 l h",
		].join(" "),
		c,
	)
}
// Coordinates use the top left as origin. Negative weights select the italic.
function type(
	s: string,
	x: number,
	y: number,
	pt: number,
	weight = 400,
	c = ink,
	fit = 0,
	align: "left" | "right" | "center" = "left",
) {
	const run = typeset(s, Math.abs(weight), weight < 0)
	const size = fit ? Math.min(pt, fit / run.width) : pt
	const length = run.width * size
	const left =
		x - (align === "right" ? length : align === "center" ? length / 2 : 0)
	if (left < 0 || left + length > W + 0.1)
		throw Error("Overflow on " + (pages.length + 1) + ": " + s)
	push(
		color(c),
		"BT /" +
			run.font +
			" " +
			n(size) +
			" Tf " +
			n(left) +
			" " +
			n(H - y) +
			" Td <" +
			run.data +
			"> Tj ET",
	)
}
function right(
	s: string,
	x: number,
	y: number,
	size: number,
	w = 400,
	c = ink,
) {
	type(s, x, y, size, w, c, 0, "right")
}
function lines(
	copy: string[],
	x: number,
	y: number,
	size: number,
	leading: number,
	w = 400,
	c = ink,
) {
	for (const [i, s] of copy.entries()) type(s, x, y + i * leading, size, w, c)
}
function running(label: string, c = ink) {
	const folio = String(pages.length + 1).padStart(2, "0")
	type(label, 21, 27, 10, 600, c)
	right(folio, 285, 27, 10, 450, c)
	rule(22, 36, 284, 36, c, 0.65)
}
function marker(x: number, y: number, h: number) {
	const w = h * 1.875
	rect(x - w / 2, y - h / 2, w, h, paper)
	for (const dx of [-w / 2, w / 2 - h * 0.4])
		rect(x + dx, y - h / 2, h * 0.4, h, red)
	type("520", x, y + 0.19 * h, 0.56 * h, 700, ink, h, "center")
}
// Off-axis ridges from the specimen. Move the summit, keeping the irregular
// nested rings continuous as they cross the edge of the paper.
function terrain(
	cx: number,
	cy: number,
	step: number,
	count: number,
	c: string,
	stroke = 0.45,
	angle = 0,
) {
	push("q 1 0 0 -1 0 " + H + " cm", color(c, true), stroke + " w 1 j")
	const cos = Math.cos(angle),
		sin = Math.sin(angle)
	const scale = step / 12
	for (let i = 0; i < count; i++) {
		const r = step * (i + 1.3)
		const pts = []
		for (let j = 0; j < 240; j++) {
			const t = (Math.PI * 2 * j) / 240
			const d =
				r *
				(1 +
					0.14 * Math.sin(t * 3 + 0.8) +
					0.06 * Math.sin(t * 6 - 0.72) +
					0.033 * Math.cos(t * 9 + 0.31) +
					0.025 * Math.sin(t * 12 + 0.3))
			const u = 1.27 * d * Math.cos(t) - 0.52 * d * Math.sin(t)
			const v =
				0.78 * d * Math.sin(t) + 15 * scale * Math.sin((u / scale + 44) * 0.025)
			pts.push(
				n(cx + u * cos - v * sin),
				n(cy + u * sin + v * cos),
				j ? "l" : "m",
			)
		}
		push(pts.join(" ") + " h S")
	}
	push("Q")
}
function chapter(
	k: number,
	title: string[],
	translation: string,
	size: number,
	c = ink,
) {
	running("Segnavia     /     " + String(k).padStart(2, "0"), c)
	lines(title, 19, 57 + size * 0.64, size, size * 0.92, 225, c)
	type(translation, 22, 57 + size * (title.length - 0.36) + 24, 17, -400, c)
}

// 01 / Cover
begin()
terrain(294, 348, 5.4, 33, "aab8ad", 0.46, -0.22)
rect(0, 0, W, 57, red)
arrow(31, 29, 27, -45, paper)
type("Segnavia", 56, 39, 32, 600, paper)
type("Tipografia per", 20, 106, 20, -400)
type("l’orientamento", 17, 149, 44, 200, ink, 271)
type("Overlake Village", 19, 236, 13, 600)
path(
	"0 254 m 91 254 l 97 254 100 255 104 259 c 155 310 l 159 314 161 315 167 315 c 221 315 l",
	red,
	5,
)
dot(26, 254, 6, paper)
dot(26, 254, 6, ink, 2.25)
path(
	"221 315 m 242 315 235 292 253 291 c 286 289 270 280 259 272 c 241 259 256 254 271 257 c 293 261 293 232 312 234 c",
	red,
	3,
)
rect(160, 284, 69, 16, paper)
type("SR 520 Trail", 163, 296, 11, 600)
marker(191, 315, 21)
end()

// 02-03 / Endpaper and contents
begin()
running("Vocabolario")
type("segnavia", 19, 98, 53, 250)
type("se•gna•vì•a", 22, 125, 15, -450, scarlet)
right("Italian    /    noun", 284, 125, 10, 500)
rule(22, 141, 284, 141)
lines(
	[
		"A mark on a rock or a tree that shows",
		"where a trail goes. Sometimes a number,",
		"sometimes just two strokes of paint.",
	],
	22,
	167,
	13.5,
	17.5,
	400,
)
lines(
	["On a map of the Northwest, the name", "sounds like a place you could go."],
	22,
	242,
	13.5,
	17.5,
	400,
)
type("Cascadia", 21, 309, 27, 250)
type("Portlandia", 21, 338, 27, -350)
type("Segnavia", 21, 367, 27, 600, scarlet)
end()

begin(red)
running("Indice", paper)
type("A field manual", 19, 84, 37, 350, paper, 266)
type("Four questions on the way out of town", 22, 107, 12, -400, paper)
rule(35, 153, 35, 412, paper, 2.2)
const stops = [
	"Dove sono?",
	"Da che parte?",
	"Quanto manca?",
	"Sono sulla strada giusta?",
	"Caratteri",
	"Alfabeto",
]
for (const [i, label] of stops.entries()) {
	const y = 154 + i * 41
	links.push({ top: y - 19, page: 4 + 2 * i, title: label })
	dot(35, y, 6, red)
	dot(35, y, 6, paper, 2.2)
	type(label, 55, y + 5, 17, 500, paper, 194)
	right(String(4 + 2 * i).padStart(2, "0"), 284, y + 5, 13, 500, paper)
}
end()

// 04–05 / Locate
begin()
chapter(1, ["Dove sono?"], "Where am I?", 47)
lines(
	[
		"The train slows. Through a window",
		"streaked with rain you catch the word",
		"Village. Then the whole name appears",
		"again, one carriage farther along.",
	],
	22,
	164,
	13.5,
	17.5,
)
rule(0, 290, W, 290, red, 7)
for (const x of [39, 150, 262]) {
	dot(x, 290, 9, paper)
	dot(x, 290, 9, ink, 3)
}
dot(150, 290, 4, red)
type("Overlake Village", 150, 262, 15, 600, ink, 0, "center")
type("BelRed", 21, 322, 12, 400)
right("Redmond Technology", 285, 322, 12, 400)
type("Read at a glance", 22, 373, 11, -400, scarlet)
right("600    SemiBold", 284, 373, 10, 500)
end()

begin(ink)
rect(0, 0, W, 51, red)
type("Overlake Village", 19, 35, 29, 600, paper)
dot(44, 94, 23, paper)
type("2", 44, 104, 30, 600, ink, 0, "center")
type("Line", 78, 104, 30, 350, paper)
arrow(261, 93, 36, 0, paper)
rule(22, 135, 284, 135, paper)
lines(["Redmond", "Technology"], 19, 181, 46, 45, 350, paper)
type("Next stop", 22, 258, 14, -400, paper)
rule(22, 285, 284, 285, paper)
arrow(41, 323, 38, -45, paper)
type("Exit", 78, 334, 35, 600, paper)
type("SR 520 Trail", 79, 366, 20, 350, paper)
end()

// 06–07 / Turn
begin(red)
chapter(2, ["Da che", "parte?"], "Which way?", 53, paper)
arrow(226, 265, 103, -45, paper)
lines(
	["At the fork, the arrow turns first.", "The letters follow."],
	22,
	349,
	14,
	17,
	-400,
	paper,
)
end()

begin()
running("Indicazioni     /     Italic")
const turns = [
	["Dritto", "Straight ahead", -90],
	["A destra", "Turn right", 0],
	["A sinistra", "Turn left", 180],
	["In salita", "Uphill", -45],
	["In discesa", "Downhill", 45],
] as const
for (const [i, [it, en, angle]] of turns.entries()) {
	const y = 78 + i * 66
	arrow(40, y - 3, 31, angle, scarlet)
	type(it, 78, y, 29, -(300 + i * 100))
	type(en, 79, y + 18, 11, 400)
	right(String(300 + i * 100), 284, y + 18, 10, 500)
	if (i < 4) rule(22, y + 32, 284, y + 32, "a9ada4", 0.5)
}
end()

// 08–09 / Count
begin()
chapter(3, ["Quanto", "manca?"], "How much farther?", 51)
lines(
	[
		"On the platform, you count minutes.",
		"Across the bridge, you count steps.",
		"By the time you reach the trail, you’ve",
		"lost count.",
	],
	22,
	214,
	13.5,
	17.5,
)
type("08:07", 18, 348, 89, 200, scarlet, 268)
type("Time of departure", 22, 374, 11, -400)
right("200    ExtraLight", 284, 374, 10, 500)
end()

begin(ink)
running("Partenze     /     Departures", paper)
type("Overlake Village", 19, 83, 30, 400, paper)
type("Weekday service", 21, 109, 13, -400, paper)
for (const [i, s] of [
	"08:07",
	"08:19",
	"08:31",
	"08:43",
	"08:55",
	"09:07",
].entries()) {
	const y = 153 + i * 32
	rule(22, y - 21, 284, y - 21, "53605d", 0.5)
	type(s, 21, y, 21, 500, paper)
	type(i % 2 ? "Seattle" : "Redmond", 115, y, 16, 350, paper)
	arrow(273, y - 6, 17, i % 2 ? 180 : 0, i ? paper : red)
}
rule(22, 332, 284, 332, "53605d", 0.5)
type("0123456789", 21, 359, 19, 500, paper)
right("Tabular figures", 284, 358, 11, 450, paper)
type("Illustrative timetable", 22, 378, 10, -350, paper)
end()

// 10–11 / Confirm
begin(pine)
terrain(238, 344, 6.6, 22, "438176", 0.52, -0.2)
chapter(
	4,
	["Sono sulla", "strada giusta?"],
	"Am I on the right path?",
	38,
	paper,
)
path(
	"18 401 m 28 316 95 383 95 321 c 95 286 53 321 55 276 c 56 247 108 252 147 252 c 197 252 166 204 208 202 c 248 201 289 238 317 176 c",
	mint,
	2.8,
)
marker(147, 252, 37)
end()

begin()
running("Taccuino     /     Field notes")
type("Dopo la curva", 20, 84, 34, -350)
type("Around the bend", 22, 109, 14, 450, scarlet)
lines(
	[
		"Per un po’ non si vede più la città.",
		"Il rumore del traffico si confonde",
		"con quello della pioggia. Poi, sul",
		"tronco scuro di un albero, due",
		"pennellate. Una bianca, una rossa.",
	],
	22,
	151,
	14.5,
	19,
	-400,
)
rule(22, 252, 284, 252)
lines(
	[
		"For a while the city disappears.",
		"Traffic and rain sound much the same.",
		"Then, on the dark trunk of a tree, two",
		"strokes of paint. One white, one red.",
	],
	22,
	280,
	13.5,
	18,
	350,
)
type("14.5 pt Italic", 22, 374, 10, 500)
right("13.5 pt Book", 284, 374, 10, 500)
end()

// 12–13 / Facing pages compare identical words at identical sizes.
const weights = [100, 200, 300, 350, 400, 500, 600, 700]
const cuts = [
	"Thin",
	"ExtraLight",
	"Light",
	"Book",
	"Regular",
	"Medium",
	"SemiBold",
	"Bold",
]
for (const italic of [false, true]) {
	begin()
	running(italic ? "Caratteri     /     Italic" : "Caratteri     /     Upright")
	for (const [i, weight] of weights.entries()) {
		const y = 74 + i * 42
		type("Segnavia", 20, y, 32, italic ? -weight : weight)
		type(String(weight), 176, y, 10, 500, scarlet)
		right(italic && weight === 400 ? "Italic" : cuts[i]!, 284, y, 10, 450)
		if (i < 7) rule(22, y + 12, 284, y + 12, "c2c8bd", 0.4)
	}
	end()
}

// 14–15 / Character proof and colophon
begin()
running("Alfabeto     /     Latin")
lines(["ABCDEFGHI", "JKLMNOPQR", "STUVWXYZ"], 20, 80, 29, 33, 500)
lines(["abcdefghijklm", "nopqrstuvwxyz"], 20, 196, 31, 34, 350)
lines(["À È É Ì Ò Ù", "à è é ì ò ù"], 20, 275, 24, 28, -400, scarlet)
rule(22, 324, 284, 324)
type("fi   fj   ft   tt   !?   4:30", 20, 363, 23, 450)
end()

begin()
running("Colophon")
type("Segnavia", 19, 96, 49, 250)
type("A typeface by Jeremy Banka", 22, 124, 15, -400, scarlet)
lines(
	[
		"Two variable fonts, upright and italic.",
		"Each has eight named weights from",
		"Thin to Bold. Book sits halfway",
		"between Light and Regular.",
	],
	22,
	172,
	13,
	17,
	350,
)
lines(
	[
		"This field manual is set entirely in",
		"Segnavia. The diagrams borrow their",
		"red and white from Italian trail marks",
		"and their station names from the",
		"Eastside of Lake Washington.",
	],
	22,
	258,
	13,
	17,
	350,
)
rule(22, 345, 284, 345)
type("@librefonts/segnavia", 22, 370, 11, 550)
right("mondrian.pdf", 284, 370, 11, 400)
end()

begin(red)
dot(153, 165, 10, paper, 1.8)
type("Sei qui.", 153, 223, 46, 115, paper, 0, "center")
end()

const reader = printBook(pages, false, links)
const letter = printBook(pages, true, links)
const check = process.argv.includes("--check")
await proof(reader, letter, check)
if (!check) {
	writeFileSync(new URL("./Segnavia.pdf", import.meta.url), reader)
	writeFileSync(new URL("./Segnavia-Letter.pdf", import.meta.url), letter)
}
