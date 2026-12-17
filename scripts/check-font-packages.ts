import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
} from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { pathToFileURL } from "node:url"

// Resolve public imports from outside the workspace. A correct dist/ on its
// own doesn't guarantee that the archive includes the file or exports it.
const root = mkdtempSync(join(tmpdir(), "librefonts-"))
const consumer = createRequire(join(root, "package.json"))
try {
	for (const family of ["manufab", "segnavia", "theia"]) {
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
		assert.equal(rules.length, faces.length)
		for (const [index, face] of faces.entries()) {
			const meta = consumer.resolve(index === 0 ? name : name + "/italic")
			const { default: font } = await import(pathToFileURL(meta).href)
			const style = index === 0 ? "normal" : "italic"
			assert.equal(font.style, style)
			assert.equal(font.family.toLowerCase(), family)
			const asset = name + "/" + face
			const web = consumer.resolve(asset + ".woff2")
			const otf = readFileSync(consumer.resolve(asset + ".otf"))
			assert.throws(() => consumer.resolve(asset + ".ttf"), {
				code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
			})
			assert.equal(otf.toString("ascii", 0, 4), "OTTO")
			const tags = Array.from({ length: otf.readUInt16BE(4) }, (_, i) =>
				otf.toString("ascii", 12 + i * 16, 16 + i * 16),
			)
			assert(tags.includes("CFF2") && tags.includes("fvar"))
			assert.equal(readFileSync(web).toString("ascii", 0, 8), "wOF2OTTO")
			const rule = rules[index]!
			assert(rule.includes(`font-family: "${font.family}";`))
			assert(rule.includes(`font-style: ${style};`))
			assert(rule.includes(`src: url("./${basename(web)}") format("woff2");`))
			console.log("Verified", asset)
		}
	}
} finally {
	rmSync(root, { recursive: true, force: true })
}
