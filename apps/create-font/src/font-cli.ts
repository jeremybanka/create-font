#!/usr/bin/env node

import {
	cli,
	completionResponse,
	type CompletionHints,
	help,
	options,
	optional,
	parseBooleanOption,
	parseNumberOption,
	parseStringOption,
} from "comline"
import { z } from "zod/v4"

import { CREATE_FONT_CLI_DEV_PORT } from "../../../scripts/dev-ports.ts"
import { installServerShutdown } from "../../../scripts/server-shutdown.ts"
import { buildProject } from "./build.ts"
import { checkFontProject, formatStylishCheck } from "./check.ts"
import { exportGlyphsProject } from "./export-glyphs.ts"
import { type CliIo, defaultIo, writeLine, writeWarnings } from "./cli-io.ts"
import { startCreateFontServer } from "./server.ts"
import { createFileSystemSourceService } from "./source-service.ts"
import { isMainModule } from "./runtime.ts"
import {
	discoverFontProjects,
	isFontProjectAvailable,
	selectFontProject,
} from "./workspace.ts"
import { buildFeaVsix, installFeaVsix } from "./vsix.ts"

const diagnosticFormats = [`stylish`, `json`] as const
const helpSchema = { help: z.boolean().optional() }
const helpConfig = {
	help: {
		completion: { repeatable: false },
		description: `Show command help.`,
		example: `--help`,
		flag: `h`,
		parse: parseBooleanOption,
		required: false,
	},
} as const

const buildOptions = options(
	`Build a font project.`,
	z.object({
		...helpSchema,
		root: z.string().optional(),
		instance: z.string().min(1).optional(),
		hinting: z
			.enum(["none", "auto"], { error: "Hinting must be none or auto." })
			.optional(),
		format: z
			.enum(["ttf", "cff2", "woff2", "otf"], {
				error: "Format must be ttf, cff2, woff2 or otf.",
			})
			.optional(),
	}),
	{
		...helpConfig,
		instance: {
			completion: { repeatable: false },
			description:
				"Build only this named style with --format=otf (default: all styles).",
			example: "--instance=Regular",
			required: false,
			parse: parseStringOption,
		},
		hinting: {
			completion: { repeatable: false },
			description:
				"Embed automatic CFF or CFF2 hints (auto) or leave unhinted (none, default).",
			example: "--hinting=auto",
			required: false,
		},
		format: {
			completion: { repeatable: false },
			description:
				"Variable TrueType (ttf, default), cubic OpenType (cff2), a matching webfont and OpenType pair (woff2), or static named styles (otf).",
			example: "--format=cff2",
			flag: "f",
			required: false,
		},
		root: {
			completion: { fileSystem: `directories`, repeatable: false },
			description: `Font workspace root.`,
			example: `--root=.`,
			flag: `r`,
			parse: parseStringOption,
			required: false,
		},
	},
)

const checkOptions = options(
	`Check a font project's Adobe feature sources without writing artifacts.`,
	z.object({
		...helpSchema,
		format: z
			.enum(diagnosticFormats, {
				error: `Format must be stylish or json.`,
			})
			.optional(),
		root: z.string().optional(),
	}),
	{
		...helpConfig,
		format: {
			completion: { repeatable: false },
			description: `Diagnostic output format: stylish or json.`,
			example: `--format=json`,
			flag: `f`,
			required: false,
		},
		root: {
			completion: { fileSystem: `directories`, repeatable: false },
			description: `Font workspace root.`,
			example: `--root=.`,
			flag: `r`,
			parse: parseStringOption,
			required: false,
		},
	},
)

const exportOptions = options(
	`Export a font project imported from Glyphs.app back to a .glyphs file.`,
	z.object({
		...helpSchema,
		glyphs: z.string({ error: `Pass --glyphs=<file.glyphs>.` }),
		root: z.string().optional(),
	}),
	{
		...helpConfig,
		glyphs: {
			completion: { fileSystem: `files`, repeatable: false },
			description: `Glyphs file to write; an existing file is replaced.`,
			example: `--glyphs=MyFont.glyphs`,
			flag: `g`,
			parse: parseStringOption,
			required: true,
		},
		root: {
			completion: { fileSystem: `directories`, repeatable: false },
			description: `Font workspace root.`,
			example: `--root=.`,
			flag: `r`,
			parse: parseStringOption,
			required: false,
		},
	},
)

const devOptions = options(
	`Start the interactive font workspace server.`,
	z.object({
		...helpSchema,
		hostname: z.string().optional(),
		port: z.number().int().min(1).max(65_535).optional(),
		root: z.string().optional(),
	}),
	{
		...helpConfig,
		hostname: {
			completion: { repeatable: false },
			description: `Address to bind. Loopback is the default.`,
			example: `--hostname=127.0.0.1`,
			parse: parseStringOption,
			required: false,
		},
		port: {
			completion: { repeatable: false },
			description: `TCP port. Defaults to ${CREATE_FONT_CLI_DEV_PORT}.`,
			example: `--port=${CREATE_FONT_CLI_DEV_PORT}`,
			flag: `p`,
			parse: parseNumberOption,
			required: false,
		},
		root: {
			completion: { fileSystem: `directories`, repeatable: false },
			description: `Font workspace root.`,
			example: `--root=.`,
			flag: `r`,
			parse: parseStringOption,
			required: false,
		},
	},
)

const vsixOptions = options(
	`Build and optionally install the Create Font Features VS Code extension.`,
	z.object({
		...helpSchema,
		"build-only": z.boolean().optional(),
		out: z.string().optional(),
		target: z.string().optional(),
	}),
	{
		...helpConfig,
		"build-only": {
			completion: { repeatable: false },
			description: `Build the universal VSIX without installing it.`,
			example: `--build-only`,
			parse: parseBooleanOption,
			required: false,
		},
		out: {
			completion: { fileSystem: `directories`, repeatable: false },
			description: `Directory for the VSIX.`,
			example: `--out=artifacts`,
			flag: `o`,
			parse: parseStringOption,
			required: false,
		},
		target: {
			completion: {
				choices: [`code`, `code-insiders`, `codium`],
				repeatable: false,
			},
			description: `VS Code-compatible editor command used for installation.`,
			example: `--target=code-insiders`,
			flag: `t`,
			parse: parseStringOption,
			required: false,
		},
	},
)

const completeFontProjects: Exclude<
	CompletionHints["provide"],
	undefined
> = async ({ options: occurrences }) => {
	const root = occurrences.findLast(({ key }) => key === `root`)?.value
	return (await discoverFontProjects(root || process.cwd())).map((project) => ({
		description: project.path,
		value: project.name,
	}))
}

export const fontCli = cli({
	cliName: `font`,
	cliDescription: `Build and interactively edit fonts in a create-font workspace.`,
	routes: optional({
		build: optional({ $font: null }),
		check: optional({ $font: null }),
		dev: optional({ $font: null }),
		export: optional({ $font: null }),
		serve: optional({ $font: null }),
		vsix: null,
	}),
	positionalCompletions: {
		"build/$font": { provide: completeFontProjects },
		"check/$font": { provide: completeFontProjects },
		"dev/$font": { provide: completeFontProjects },
		"export/$font": { provide: completeFontProjects },
		"serve/$font": { provide: completeFontProjects },
	},
	routeOptions: {
		"": options(`Show font help.`, z.object(helpSchema), helpConfig),
		build: buildOptions,
		"build/$font": buildOptions,
		check: checkOptions,
		"check/$font": checkOptions,
		dev: devOptions,
		"dev/$font": devOptions,
		export: exportOptions,
		"export/$font": exportOptions,
		serve: devOptions,
		"serve/$font": devOptions,
		vsix: vsixOptions,
	},
})

export async function runFontCli(
	args: string[] = process.argv,
	io: CliIo = defaultIo,
): Promise<number> {
	try {
		const completion = await completionResponse(fontCli.definition, args)
		if (completion !== undefined) {
			io.stdout.write(completion)
			return 0
		}
		const { inputs, warnings } = fontCli(args)
		writeWarnings(io.stderr, warnings)
		if (inputs.opts.help || inputs.case === ``) {
			writeLine(io.stdout, help(fontCli.definition))
			return 0
		}
		if (inputs.case === `vsix`) {
			const result = await buildFeaVsix({
				outdir: inputs.opts.out ?? `artifacts`,
			})
			writeLine(io.stdout, result.vsixPath)
			if (!inputs.opts[`build-only`])
				await installFeaVsix(
					result.vsixPath,
					inputs.opts.target ?? `code`,
					process.cwd(),
				)
			return 0
		}
		const project = await selectFontProject(inputs.opts.root, inputs.path[1])
		if (inputs.case === `check` || inputs.case === `check/$font`) {
			const result = await checkFontProject(project.root)
			writeLine(
				inputs.opts.format === `json` ? io.stdout : io.stderr,
				inputs.opts.format === `json`
					? JSON.stringify(result.diagnostics, null, 2)
					: await formatStylishCheck(result),
			)
			return result.ok ? 0 : 1
		}
		if (inputs.case === `export` || inputs.case === `export/$font`) {
			const result = await exportGlyphsProject(project.root, inputs.opts.glyphs)
			for (const warning of result.warnings)
				writeLine(io.stderr, `${warning.code}: ${warning.message}`)
			writeLine(io.stdout, result.path)
			return 0
		}
		if (inputs.case === `build` || inputs.case === `build/$font`) {
			const result = await buildProject(
				project.root,
				inputs.opts.format,
				inputs.opts.hinting,
				inputs.opts.instance,
			)
			if (result.ok) {
				for (const warning of result.warnings)
					writeLine(io.stderr, `${warning.code}: ${warning.message}`)
				for (const output of result.outputs) writeLine(io.stdout, output)
				return 0
			}
			for (const diagnostic of result.errors) {
				writeLine(
					io.stderr,
					`${diagnostic.code}: ${diagnostic.message} (${diagnostic.path})`,
				)
			}
			return 1
		}

		const { hostname, port } = inputs.opts
		const workspaceRoot = inputs.opts.root ?? process.cwd()
		const discovered = await discoverFontProjects(workspaceRoot)
		const mounted = (
			await Promise.all(
				discovered.map(async (candidate) => {
					try {
						return {
							available: () => isFontProjectAvailable(candidate.root),
							id: candidate.name,
							name: candidate.name,
							path: candidate.path,
							root: candidate.root,
							source: await createFileSystemSourceService(candidate.root),
						}
					} catch (error) {
						if (candidate.root === project.root) throw error
						return null
					}
				}),
			)
		).filter((candidate) => candidate !== null)
		const active = mounted.find(({ root }) => root === project.root)
		if (active === undefined)
			throw new Error(`The selected font could not be mounted.`)
		const server = startCreateFontServer({
			...(hostname === undefined ? {} : { hostname }),
			activeProjectId: active.id,
			port: port ?? CREATE_FONT_CLI_DEV_PORT,
			projects: mounted,
			root: active.root,
			source: active.source,
			workspaceRoot,
		})
		installServerShutdown({ stop: () => server.app.stop(true) })
		writeLine(io.stdout, `font is serving ${project.path} at ${server.url}`)
		return 0
	} catch (error) {
		writeLine(io.stderr, error instanceof Error ? error.message : String(error))
		return 1
	}
}

if (isMainModule(import.meta.url)) {
	const exitCode = await runFontCli()
	process.exitCode ??= exitCode
}
