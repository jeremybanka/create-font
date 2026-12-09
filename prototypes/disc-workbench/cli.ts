import { mkdir, readFile, realpath } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"

import { compileDisc } from "./compile.ts"
import { createFixture } from "./fixture.ts"
import { validateProject } from "./project.ts"

const [command, source, output, port] = process.argv.slice(2)
try {
	if (
		!source ||
		(command !== "fixture" &&
			(!output || !["build", "serve"].includes(command ?? "")))
	) {
		throw new Error(
			"Usage: node cli.ts fixture <project-dir> | build <project-dir> <new-output-dir> | serve <project-dir> <artifact-dir> [port]",
		)
	}
	if (command === "fixture") {
		await createFixture(resolve(source))
	} else {
		const root = await realpath(source)
		const destination = resolve(output!)
		if (command === "build") {
			await mkdir(dirname(destination), { recursive: true })
			const project = validateProject(
				JSON.parse(await readFile(join(root, "disc.json"), "utf8")),
			)
			const build = await compileDisc({
				root,
				project,
				destination,
				cache: join(dirname(destination), ".disc-cache"),
				progress: ({ stage }) => console.log(stage),
			})
			console.log(JSON.stringify(build, null, 2))
		} else {
			const { serve } = await import("./workspace.ts")
			await serve(root, destination, Number(port ?? 3111))
		}
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error)
	process.exitCode = 1
}
