import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
} from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { pathToFileURL } from "node:url"

function tables(otf: Buffer) {
	assert.equal(otf.toString("ascii", 0, 4), "OTTO")
	const result = new Map<string, Buffer>()
	for (let i = 0; i < otf.readUInt16BE(4); i++) {
		const record = 12 + 16 * i
		const start = otf.readUInt32BE(record + 8)
		result.set(
			otf.toString("ascii", record, record + 4),
			otf.subarray(start, start + otf.readUInt32BE(record + 12)),
		)
	}
	return result
}

// Resolve public imports from outside the workspace. A correct dist/ on its
// own doesn't guarantee that the archive includes the file or exports it.
const root = realpathSync(mkdtempSync(join(tmpdir(), "librefonts-")))
const consumer = createRequire(join(root, "package.json"))
try {
	for (const family of ["ferox", "manufab", "segnavia", "theia"]) {
		const name = "@librefonts/" + family
		const dir = join(root, "node_modules", name)
		mkdirSync(dir, { recursive: true })
		execFileSync("pnpm", ["pack", "--pack-destination", dir], {
			cwd: join("fonts", family),
		})
		const [archive] = readdirSync(dir)
		assert(archive && archive.endsWith(".tgz"))
		execFileSync("tar", ["-xzf", archive, "--strip-components=1"], { cwd: dir })

		// The standalone CLI can leave a TTF in dist/ before a package build.
		assert(
			!readdirSync(dir, { recursive: true, encoding: "utf8" }).some((file) =>
				/\.ttf$/i.test(file),
			),
		)
		const css = readFileSync(consumer.resolve(name + "/font.css"), "utf8")
		const rules = css.split("@font-face").slice(1)
		const faces = family === "segnavia" ? [family, "segnavia-italic"] : [family]
		const expected = new Set<string>()
		assert.equal(rules.length, faces.length)
		for (const [index, face] of faces.entries()) {
			const meta = consumer.resolve(index === 0 ? name : name + "/italic")
			const { default: font } = await import(pathToFileURL(meta).href)
			const style = index === 0 ? "normal" : "italic"
			assert.equal(font.style, style)
			assert.equal(font.family.toLowerCase(), family)
			const asset = name + "/" + face
			const web = consumer.resolve(asset + ".woff2")
			const desktop = consumer.resolve(asset + ".otf")
			expected.add(desktop)
			const otf = readFileSync(desktop)
			assert.throws(() => consumer.resolve(asset + ".ttf"), {
				code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
			})
			const tags = tables(otf)
			assert(tags.has("CFF2") && tags.has("fvar"))
			for (const instance of font.instances) {
				const file =
					font.family + "-" + instance.name.replaceAll(" ", "") + ".otf"
				const path = consumer.resolve(name + "/static/" + file)
				assert(!expected.has(path), "Duplicate static export " + file)
				expected.add(path)
				const cut = tables(readFileSync(path))
				assert.equal(cut.get("CFF ")?.[0], 1, file)
				for (const tag of ["fvar", "CFF2", "HVAR", "gvar"])
					assert(!cut.has(tag), file)
				const os2 = cut.get("OS/2")
				assert(os2)
				assert.equal(
					os2.readUInt16BE(4),
					// A font with one weight hides its axis and states it in the CSS.
					Math.round(
						instance.coordinates.wght ??
							Number(/font-weight: (\d+);/.exec(rules[index]!)?.[1]),
					),
					file,
				)
				assert.equal(
					Boolean(os2.readUInt16BE(62) & 1),
					style === "italic",
					file,
				)
			}
			assert.equal(readFileSync(web).toString("ascii", 0, 8), "wOF2OTTO")
			const rule = rules[index]!
			assert(rule.includes(`font-family: "${font.family}";`))
			assert(rule.includes(`font-style: ${style};`))
			assert(rule.includes(`src: url("./${basename(web)}") format("woff2");`))
			console.log(
				"Verified",
				asset,
				"and",
				font.instances.length,
				"static styles",
			)
		}
		// Reject stale CLI builds and extras in either of the Segnavia faces.
		const packed = readdirSync(dir, { recursive: true, encoding: "utf8" })
			.filter((file) => file.endsWith(".otf"))
			.map((file) => join(dir, file))
		assert.deepEqual(new Set(packed), expected)
	}
} finally {
	rmSync(root, { recursive: true, force: true })
}
