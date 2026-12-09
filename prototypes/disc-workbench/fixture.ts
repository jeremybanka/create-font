import { constants } from "node:fs"
import {
	access,
	copyFile,
	mkdir,
	mkdtemp,
	rm,
	writeFile,
} from "node:fs/promises"
import { join } from "node:path"

import { ffmpeg, run } from "./tools.ts"
import type { Project } from "./project.ts"

export const fixtureProject: Project = {
	version: 1,
	name: "Signal Archive",
	title: {
		source: "assets/signal.mp4",
		in: 0,
		out: 18,
		chapters: [
			{ id: "low-orbit", name: "Low Orbit", at: 0 },
			{ id: "afterglow", name: "Afterglow", at: 6 },
			{ id: "night-transit", name: "Night Transit", at: 12 },
		],
		subtitles: { language: "en", source: "assets/signal.srt" },
	},
	menus: [
		{
			id: "main",
			name: "Main menu",
			layers: [
				{
					id: "heading",
					kind: "label",
					text: "SIGNAL ARCHIVE",
					box: { x: 46, y: 42, width: 620, height: 72 },
				},
				{
					id: "hero",
					kind: "art",
					source: "assets/low-orbit.png",
					box: { x: 46, y: 140, width: 372, height: 262 },
				},
				{
					id: "play",
					kind: "button",
					text: "Play feature",
					box: { x: 446, y: 158, width: 216, height: 56 },
					action: { kind: "title" },
				},
				{
					id: "scenes",
					kind: "button",
					text: "Scene selection",
					box: { x: 446, y: 234, width: 216, height: 56 },
					action: { kind: "menu", menu: "scenes" },
				},
			],
		},
		{
			id: "scenes",
			name: "Scene selection",
			layers: [
				{
					id: "heading",
					kind: "label",
					text: "SCENE SELECTION",
					box: { x: 46, y: 42, width: 620, height: 72 },
				},
				{
					id: "first",
					kind: "button",
					text: "01  Low Orbit",
					still: 1,
					box: { x: 46, y: 158, width: 192, height: 152 },
					action: { kind: "chapter", chapter: "low-orbit" },
				},
				{
					id: "second",
					kind: "button",
					text: "02  Afterglow",
					still: 7,
					box: { x: 264, y: 158, width: 192, height: 152 },
					action: { kind: "chapter", chapter: "afterglow" },
				},
				{
					id: "third",
					kind: "button",
					text: "03  Night Transit",
					still: 13,
					box: { x: 482, y: 158, width: 192, height: 152 },
					action: { kind: "chapter", chapter: "night-transit" },
				},
				{
					id: "back",
					kind: "button",
					text: "Main menu",
					box: { x: 46, y: 352, width: 192, height: 50 },
					action: { kind: "menu", menu: "main" },
				},
			],
		},
	],
}

export async function createFixture(root: string) {
	await mkdir(root, { recursive: true })
	if (
		await access(join(root, "disc.json")).then(
			() => true,
			() => false,
		)
	) {
		throw new Error(
			"The destination already contains a disc project. Choose a new directory.",
		)
	}
	const staging = await mkdtemp(join(root, ".fixture-"))
	try {
		const assets = join(root, "assets")
		await mkdir(assets, { recursive: true })
		const scenes = [
			{
				name: "LOW ORBIT",
				base: "#472361",
				accent: "#f69979",
				light: "#fbd398",
				frequency: 130,
			},
			{
				name: "AFTERGLOW",
				base: "#643e62",
				accent: "#f66f48",
				light: "#ffe098",
				frequency: 164,
			},
			{
				name: "NIGHT TRANSIT",
				base: "#16334c",
				accent: "#347b9c",
				light: "#a9e0dd",
				frequency: 196,
			},
		]
		for (const [index, scene] of scenes.entries()) {
			const { name, base, accent, light, frequency } = scene
			const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs><linearGradient id="sky" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="${base}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>
<rect width="1280" height="720" fill="url(#sky)"/><circle cx="${790 + index * 90}" cy="${235 - index * 32}" r="132" fill="${light}"/>
<path fill="#231d38" d="M0 489L236 376 393 446 613 327 853 497 1053 382 1280 512V720H0Z"/>
<path fill="#372849" d="M0 555L263 470 498 546 757 445 1077 551 1280 467V720H0Z"/>
<g fill="none" stroke="${light}" opacity=".48"><path d="M140 234h240 M140 252h180 M140 270h108 M0 611h1280 M0 620h1280 M0 634h1280"/><circle cx="${790 + index * 90}" cy="${235 - index * 32}" r="152"/></g>
<text x="140" y="168" fill="${light}" font-size="55" font-weight="bold" font-family="DejaVu Sans, sans-serif">${name}</text>
<text x="140" y="205" fill="${light}" font-size="21" font-family="DejaVu Sans, sans-serif">SIGNAL ARCHIVE   /   0${index + 1}</text>
</svg>`
			await writeFile(join(staging, "frame.svg"), svg)
			await run("rsvg-convert", [
				"-o",
				join(staging, "frame.png"),
				join(staging, "frame.svg"),
			])
			if (index === 0)
				await copyFile(
					join(staging, "frame.png"),
					join(assets, "low-orbit.png"),
					constants.COPYFILE_EXCL,
				)
			await ffmpeg([
				"-i",
				join(staging, "frame.png"),
				"-f",
				"lavfi",
				"-i",
				`sine=frequency=${frequency}:sample_rate=48000`,
				"-vf",
				"zoompan=z=1+on*0.0006:x=iw/2-iw/zoom/2:y=ih/2-ih/zoom/2:d=180:s=960x540:fps=30,format=yuv420p",
				"-af",
				"volume=0.22,afade=d=0.35,afade=t=out:st=5.45:d=0.55",
				"-t",
				"6",
				"-threads",
				"2",
				"-c:v",
				"libx264",
				"-preset",
				"fast",
				"-c:a",
				"aac",
				join(staging, `scene-${index}.mp4`),
			])
		}
		await writeFile(
			join(staging, "concat.txt"),
			scenes.map((_, index) => `file 'scene-${index}.mp4'\n`).join(""),
		)
		await ffmpeg([
			"-f",
			"concat",
			"-safe",
			"1",
			"-i",
			join(staging, "concat.txt"),
			"-map",
			"0",
			"-c",
			"copy",
			"-movflags",
			"+faststart",
			join(staging, "signal.mp4"),
		])
		await copyFile(
			join(staging, "signal.mp4"),
			join(assets, "signal.mp4"),
			constants.COPYFILE_EXCL,
		)
		await writeFile(
			join(assets, "signal.srt"),
			"1\n00:00:00,700 --> 00:00:04,800\nLow Orbit: carrier acquired.\n\n2\n00:00:06,700 --> 00:00:11,000\nAfterglow: thermal signature stable.\n\n3\n00:00:12,700 --> 00:00:17,000\nNight Transit: signal fading.\n",
			{ flag: "wx" },
		)
		await writeFile(
			join(root, "disc.json"),
			`${JSON.stringify(fixtureProject, null, "\t")}\n`,
			{ flag: "wx" },
		)
	} finally {
		await rm(staging, { recursive: true, force: true })
	}
}
