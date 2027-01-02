/** Prints a draft's contours as JSON: `node draw.ts <draft> <counters>`. */
import { draft1 } from "./draft-1.ts"
import { draft21 } from "./draft-21.ts"
import { draft20 } from "./draft-20.ts"
import { draft19 } from "./draft-19.ts"
import { draft18 } from "./draft-18.ts"
import { draft17, draft17a } from "./draft-17.ts"
import { draft16 } from "./draft-16.ts"
import { draft15, draft15a } from "./draft-15.ts"
import { draft14 } from "./draft-14.ts"
import { draft13 } from "./draft-13.ts"
import { draft12 } from "./draft-12.ts"
import { draft11 } from "./draft-11.ts"
import { draft2 } from "./draft-2.ts"
import { draft3 } from "./draft-3.ts"
import { draft4 } from "./draft-4.ts"
import { draft5 } from "./draft-5.ts"
import { draft6 } from "./draft-6.ts"
import { draft7 } from "./draft-7.ts"
import { draft8 } from "./draft-8.ts"
import { draft10 } from "./draft-10.ts"
import { draft9 } from "./draft-9.ts"
import { contours, type Draft } from "./geometry.ts"

const drafts: Readonly<Record<string, Draft>> = {
	1: draft1,
	2: draft2,
	3: draft3,
	4: draft4,
	5: draft5,
	6: draft6,
	7: draft7,
	8: draft8,
	9: draft9,
	10: draft10,
	11: draft11,
	12: draft12,
	13: draft13,
	14: draft14,
	15: draft15,
	"15a": draft15a,
	16: draft16,
	17: draft17,
	"17a": draft17a,
	18: draft18,
	19: draft19,
	20: draft20,
	21: draft21,
}

const [number = "", counters = ""] = process.argv.slice(2)
const draft = drafts[number]
if (draft?.counters[counters] === undefined) {
	throw new Error(
		"usage: node draw.ts <1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|15a|16|17|17a|18|19|20|21> <round|cut>",
	)
}
const letters = [
	...Object.keys(draft.outlines),
	...Object.keys(draft.marks ?? {}),
].map((letter) => [letter, contours(draft, letter, counters)])
console.log(JSON.stringify(Object.fromEntries(letters)))
