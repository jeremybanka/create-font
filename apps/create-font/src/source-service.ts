import {
	mkdir,
	readFile,
	readdir,
	realpath,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises"
import { watch } from "node:fs"
import { createHash, randomUUID } from "node:crypto"
import { dirname, join, relative, resolve, sep } from "node:path"

import {
	SourceUnitConflictError,
	SourceUnitNotFoundError,
	SourceValidationError,
	type JsonValue,
	type SourceManifest,
	type SourceChangedEvent,
	type SourceProjectSnapshot,
	type SourceUnitSnapshot,
	type CreateFontSourceService,
	type WriteSourceUnitInput,
	type WriteSourceUnitsInput,
	type WriteSourceUnitsResult,
} from "@create-font/server"
import { formatSourceFea } from "@create-art/source-format"
import {
	assembleEditorFontSource,
	formatSourceUnit,
	parseSourceUnitText,
	sourceUnitDescriptors,
	sourceUnitKindForPath,
	type FontSourceDirectoryFiles,
	type SourceDiagnostic,
} from "@create-font/source"
import type { GlyphsInterchangeFont } from "@create-font/glyphs-app"
import type { EditorFontSource } from "@create-font/states"

import {
	glyphsAutomaticFeatureOverrides,
	readGlyphsProjectFont,
} from "./glyphs-features.ts"
import {
	AUTOMATIC_FEATURES_PATH,
	analyzeFontSourceFeatures,
	sourceAutomaticFeatures,
} from "./fea-project.ts"
import { nodeRuntimeAdapter, type RuntimeAdapter } from "./runtime.ts"
import { createSourceVersionControl } from "./source-version-control.ts"

type LoadedProject = Readonly<{
	manifest: SourceManifest
	revisions: ReadonlyMap<string, string>
	source: EditorFontSource
	texts: ReadonlyMap<string, string>
	values: FontSourceDirectoryFiles
}>

type SourceProjectLoadTrigger =
	| `initialization`
	| `read-compiled-features`
	| `read-manifest`
	| `read-snapshot`
	| `read-unit`
	| `standalone-load`
	| `watch-refresh`
	| `write-before`

/** @internal Used by implementation tests. */
export type SourceProjectLoadDiagnostic = Readonly<{
	assembleDuration: number
	collectPathsDuration: number
	readParseDuration: number
	totalDuration: number
	trigger: SourceProjectLoadTrigger
	unitCount: number
}>

export type FileSystemSourceServiceOptions = Readonly<{
	onProjectLoad?: (diagnostic: SourceProjectLoadDiagnostic) => void
	runtime?: RuntimeAdapter
}>

type TransactionEntry = Readonly<{
	existed: boolean
	path: string
}>

type TransactionJournal = Readonly<{
	entries: readonly TransactionEntry[]
}>

function revisionForText(text: string): string {
	return `sha256:${createHash(`sha256`).update(text).digest(`hex`)}`
}

function manifestRevision(
	units: readonly { readonly path: string; readonly revision: string }[],
): string {
	return revisionForText(
		units.map((unit) => `${unit.path}\0${unit.revision}\n`).join(``),
	)
}

function asValidationIssues(
	errors: readonly [SourceDiagnostic, ...SourceDiagnostic[]],
) {
	return errors.map(({ code, message, path, unitPath }) => ({
		code,
		message,
		path,
		...(unitPath === undefined ? {} : { unitPath }),
	})) as [
		{
			code: string
			message: string
			path: string
			unitPath?: string
		},
		...{
			code: string
			message: string
			path: string
			unitPath?: string
		}[],
	]
}

function validationError(
	errors: readonly [SourceDiagnostic, ...SourceDiagnostic[]],
): SourceValidationError {
	return new SourceValidationError(
		asValidationIssues(errors),
		`The proposed font source is not valid.`,
	)
}

function validateFeatureReferences(
	values: FontSourceDirectoryFiles,
	source: EditorFontSource,
	glyphsFont: GlyphsInterchangeFont | undefined,
): void {
	const analysis = analyzeFontSourceFeatures(values, source, glyphsFont)
	if (analysis.ok) return
	throw validationError(
		analysis.diagnostics
			.filter((diagnostic) => diagnostic.severity === `error`)
			.map((diagnostic) => ({
				severity: `error`,
				code: diagnostic.code,
				unitPath: diagnostic.path,
				path: `$:${diagnostic.range.line}:${diagnostic.range.column}`,
				message: diagnostic.message,
			})) as [SourceDiagnostic, ...SourceDiagnostic[]],
	)
}

function normalizeUnitPath(path: string): string {
	if (
		path.length === 0 ||
		path.includes(`\0`) ||
		path.includes(`\\`) ||
		path.startsWith(`/`)
	) {
		throw new SourceUnitNotFoundError(path)
	}
	const segments = path.split(`/`)
	if (
		segments.some(
			(segment) => segment.length === 0 || segment === `.` || segment === `..`,
		)
	) {
		throw new SourceUnitNotFoundError(path)
	}
	return segments.join(`/`)
}

/**
 * Project directories that hold data for other tools rather than create-font
 * source units, such as the Glyphs.app interchange written by `--from`.
 */
/**
 * The top-level directories the source format defines. A font project is also
 * a workspace package, so anything else at its root (node_modules, dist, tests,
 * interchange data) is not source.
 */
const SOURCE_DIRECTORIES: ReadonlySet<string> = new Set(
	Object.values(sourceUnitDescriptors).flatMap((descriptor) => {
		const path =
			descriptor.cardinality === `collection`
				? descriptor.directory
				: descriptor.path
		const [first, ...rest] = path.split(`/`)
		return descriptor.cardinality === `collection` || rest.length > 0
			? [first!]
			: []
	}),
)

function isForeignDirectory(root: string, directory: string, name: string) {
	return (
		name === `.create-font` ||
		(directory === root && !SOURCE_DIRECTORIES.has(name))
	)
}

async function collectSourcePaths(
	root: string,
	directory = root,
): Promise<readonly string[]> {
	const paths: string[] = []
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		if (entry.isDirectory() && isForeignDirectory(root, directory, entry.name))
			continue
		const absolute = join(directory, entry.name)
		if (entry.isSymbolicLink()) {
			throw new Error(`Font source cannot contain symbolic links: ${absolute}`)
		}
		if (entry.isDirectory()) {
			paths.push(...(await collectSourcePaths(root, absolute)))
			continue
		}
		if (!entry.isFile()) continue
		const path = relative(root, absolute).split(sep).join(`/`)
		if (
			!entry.name.endsWith(`.json`) &&
			!(path.startsWith(`features/`) && path.endsWith(`.fea`))
		)
			continue
		paths.push(path)
	}
	return paths.toSorted()
}

async function collectDirectories(
	directory: string,
	root = directory,
): Promise<readonly string[]> {
	const directories = [directory]
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		if (isForeignDirectory(root, directory, entry.name) || !entry.isDirectory())
			continue
		directories.push(
			...(await collectDirectories(join(directory, entry.name), root)),
		)
	}
	return directories
}

function resolveInside(root: string, path: string): string {
	const normalized = normalizeUnitPath(path)
	const absolute = resolve(root, normalized)
	const relativePath = relative(root, absolute)
	if (
		relativePath === `` ||
		relativePath === `..` ||
		relativePath.startsWith(`..${sep}`) ||
		relativePath.includes(`\0`)
	) {
		throw new SourceUnitNotFoundError(path)
	}
	return absolute
}

async function pathExists(path: string): Promise<boolean> {
	return (await stat(path).catch(() => undefined)) !== undefined
}

async function rollbackTransaction(
	projectRoot: string,
	transactionRoot: string,
	journal: TransactionJournal,
): Promise<void> {
	for (const entry of journal.entries.toReversed()) {
		const target = resolveInside(projectRoot, entry.path)
		const backup = join(transactionRoot, `backup`, entry.path)
		const staged = join(transactionRoot, `staged`, entry.path)
		if (await pathExists(backup)) {
			await rm(target, { force: true })
			await mkdir(dirname(target), { recursive: true })
			await rename(backup, target)
		} else if (!entry.existed && !(await pathExists(staged))) {
			await rm(target, { force: true })
		}
	}
	await rm(transactionRoot, { force: true, recursive: true })
}

async function recoverTransactions(projectRoot: string): Promise<void> {
	const transactionsRoot = join(projectRoot, `.create-font`, `transactions`)
	const entries = await readdir(transactionsRoot, {
		withFileTypes: true,
	}).catch(() => [])
	for (const entry of entries) {
		if (!entry.isDirectory()) continue
		const transactionRoot = join(transactionsRoot, entry.name)
		const journal = await readFile(
			join(transactionRoot, `transaction.json`),
			`utf8`,
		)
			.then((text) => JSON.parse(text) as TransactionJournal)
			.catch(() => undefined)
		if (journal === undefined) {
			await rm(transactionRoot, { force: true, recursive: true })
			continue
		}
		await rollbackTransaction(projectRoot, transactionRoot, journal)
	}
}

async function loadProjectDirectory(
	projectRoot: string,
	trigger: SourceProjectLoadTrigger,
	onProjectLoad?: (diagnostic: SourceProjectLoadDiagnostic) => void,
): Promise<LoadedProject> {
	const startedAt = onProjectLoad === undefined ? undefined : performance.now()
	const values: Record<string, unknown> = {}
	const revisions = new Map<string, string>()
	const texts = new Map<string, string>()
	const paths = await collectSourcePaths(projectRoot)
	const collectedAt =
		onProjectLoad === undefined ? undefined : performance.now()
	for (const path of paths) {
		if (path.startsWith(`features/`) && path.endsWith(`.fea`)) {
			const text = await readFile(resolveInside(projectRoot, path), `utf8`)
			values[path] = text
			texts.set(path, text)
			revisions.set(path, revisionForText(text))
			continue
		}
		const kind = sourceUnitKindForPath(path)
		if (kind === null) {
			throw validationError([
				{
					severity: `error`,
					code: `directory.unknown_file`,
					unitPath: path,
					path: `$`,
					message: `Source unit ${JSON.stringify(path)} is not part of the create-font directory contract.`,
				},
			])
		}
		const absolute = resolveInside(projectRoot, path)
		const canonical = await realpath(absolute)
		if (
			canonical !== absolute &&
			relative(projectRoot, canonical).startsWith(`..`)
		) {
			throw new Error(`Source unit escapes its font project: ${path}`)
		}
		const text = await readFile(absolute, `utf8`)
		const parsed = parseSourceUnitText(kind, text, path)
		if (!parsed.ok) throw validationError(parsed.errors)
		values[path] = parsed.value
		texts.set(path, text)
		revisions.set(path, revisionForText(text))
	}
	const readAt = onProjectLoad === undefined ? undefined : performance.now()
	const assembled = assembleEditorFontSource(values)
	if (!assembled.ok) throw validationError(assembled.errors)
	const assembledAt =
		onProjectLoad === undefined ? undefined : performance.now()
	validateFeatureReferences(
		values,
		assembled.value,
		await readGlyphsProjectFont(projectRoot),
	)
	const units = paths.map((path) => ({
		path,
		revision: revisions.get(path) ?? revisionForText(``),
	}))
	const project = {
		manifest: {
			revision: manifestRevision(units),
			units,
		},
		revisions,
		source: assembled.value,
		texts,
		values,
	}
	if (
		onProjectLoad !== undefined &&
		startedAt !== undefined &&
		collectedAt !== undefined &&
		readAt !== undefined &&
		assembledAt !== undefined
	) {
		try {
			onProjectLoad(
				Object.freeze({
					assembleDuration: assembledAt - readAt,
					collectPathsDuration: collectedAt - startedAt,
					readParseDuration: readAt - collectedAt,
					totalDuration: performance.now() - startedAt,
					trigger,
					unitCount: paths.length,
				}),
			)
		} catch {
			// Diagnostic observers must not affect source-service behavior.
		}
	}
	return project
}

/** Loads one validated directory project without starting filesystem watchers. */
export async function loadEditorFontSourceDirectory(
	projectRootInput: string,
): Promise<EditorFontSource> {
	const projectRoot = await realpath(resolve(projectRootInput))
	await recoverTransactions(projectRoot)
	return (await loadProjectDirectory(projectRoot, `standalone-load`)).source
}

export async function createFileSystemSourceService(
	projectRootInput: string,
	options: FileSystemSourceServiceOptions = {},
): Promise<CreateFontSourceService> {
	const projectRoot = await realpath(resolve(projectRootInput))
	await recoverTransactions(projectRoot)

	let tail: Promise<void> = Promise.resolve()
	const withLock = <Value>(operation: () => Promise<Value>): Promise<Value> => {
		const result = tail.then(operation, operation)
		tail = result.then(
			() => undefined,
			() => undefined,
		)
		return result
	}
	const idempotentWrites = new Map<
		string,
		Readonly<{ fingerprint: string; result: WriteSourceUnitsResult }>
	>()
	const sourceListeners = new Set<(event: SourceChangedEvent) => void>()
	let publishedProject = await loadProjectDirectory(
		projectRoot,
		`initialization`,
		options.onProjectLoad,
	)

	const loadProject = (
		trigger: SourceProjectLoadTrigger,
	): Promise<LoadedProject> =>
		loadProjectDirectory(projectRoot, trigger, options.onProjectLoad)

	const snapshot = (
		project: LoadedProject,
		path: string,
	): SourceUnitSnapshot => {
		const value = project.values[path]
		const revision = project.revisions.get(path)
		if (value === undefined || revision === undefined) {
			throw new SourceUnitNotFoundError(path)
		}
		return { path, revision, value: value as JsonValue }
	}

	const projectSnapshot = (project: LoadedProject): SourceProjectSnapshot => ({
		revision: project.manifest.revision,
		units: project.manifest.units.map(({ path }) => snapshot(project, path)),
	})
	const publishProject = (
		project: LoadedProject,
		operationId?: string,
	): void => {
		if (project.manifest.revision === publishedProject.manifest.revision) return
		const previous = publishedProject
		const previousRevisions = previous.revisions
		const nextPaths = new Set(project.manifest.units.map(({ path }) => path))
		const event: SourceChangedEvent = {
			type: `source.changed`,
			...(operationId === undefined ? {} : { operationId }),
			previousRevision: previous.manifest.revision,
			removedPaths: previous.manifest.units
				.map(({ path }) => path)
				.filter((path) => !nextPaths.has(path)),
			revision: project.manifest.revision,
			units: project.manifest.units
				.filter(
					({ path, revision }) => previousRevisions.get(path) !== revision,
				)
				.map(({ path }) => snapshot(project, path)),
		}
		publishedProject = project
		for (const listener of sourceListeners) listener(event)
	}
	const runtime = options.runtime ?? nodeRuntimeAdapter
	const comparisonVersionControl = createSourceVersionControl(
		projectRoot,
		() =>
			withLock(async () => projectSnapshot(await loadProject(`read-snapshot`))),
		runtime,
	)
	const commitVersionControl = createSourceVersionControl(
		projectRoot,
		async () => projectSnapshot(await loadProject(`read-snapshot`)),
		runtime,
	)

	const writeUnitsUnlocked = async (
		input: WriteSourceUnitsInput,
	): Promise<WriteSourceUnitsResult> => {
		const removals = input.removals ?? []
		if (input.writes.length + removals.length === 0) {
			throw new Error(`A source transaction cannot be empty.`)
		}
		const fingerprint = JSON.stringify({
			removals,
			writes: input.writes,
		})
		const previous = idempotentWrites.get(input.idempotencyKey)
		if (previous !== undefined) {
			if (previous.fingerprint !== fingerprint) {
				throw new Error(
					`Idempotency key ${input.idempotencyKey} was reused for a different write.`,
				)
			}
			return previous.result
		}

		const project = await loadProject(`write-before`)
		const paths = new Set<string>()
		const formatted = new Map<string, string>()
		const candidate = { ...project.values }
		for (const write of input.writes) {
			const path = normalizeUnitPath(write.path)
			if (paths.has(path)) {
				throw new Error(`Source unit ${path} is written more than once.`)
			}
			paths.add(path)
			const actualRevision = project.revisions.get(path) ?? null
			if (write.expectedRevision !== actualRevision) {
				throw new SourceUnitConflictError(
					path,
					write.expectedRevision,
					actualRevision,
				)
			}
			if (path.startsWith(`features/`) && path.endsWith(`.fea`)) {
				if (typeof write.value !== `string`) {
					throw new Error(`Adobe feature source ${path} must be text.`)
				}
				const text = formatSourceFea(write.value, path)
				candidate[path] = text
				formatted.set(path, text)
				continue
			}
			const kind = sourceUnitKindForPath(path)
			if (kind === null) throw new SourceUnitNotFoundError(path)
			const result = formatSourceUnit(kind, write.value, path)
			if (!result.ok) throw validationError(result.errors)
			candidate[path] = write.value
			formatted.set(path, result.value)
		}
		for (const removal of removals) {
			const path = normalizeUnitPath(removal.path)
			if (paths.has(path)) {
				throw new Error(
					`Source unit ${path} appears more than once in the transaction.`,
				)
			}
			paths.add(path)
			const actualRevision = project.revisions.get(path) ?? null
			if (removal.expectedRevision !== actualRevision) {
				throw new SourceUnitConflictError(
					path,
					removal.expectedRevision,
					actualRevision,
				)
			}
			delete candidate[path]
		}
		const assembled = assembleEditorFontSource(candidate)
		if (!assembled.ok) throw validationError(assembled.errors)
		validateFeatureReferences(
			candidate as FontSourceDirectoryFiles,
			assembled.value,
			await readGlyphsProjectFont(projectRoot),
		)

		const transactionRoot = join(
			projectRoot,
			`.create-font`,
			`transactions`,
			randomUUID(),
		)
		const entries: TransactionEntry[] = []
		for (const write of input.writes) {
			const path = normalizeUnitPath(write.path)
			const staged = join(transactionRoot, `staged`, path)
			await mkdir(dirname(staged), { recursive: true })
			await writeFile(staged, formatted.get(path) ?? ``)
			entries.push({
				existed: project.revisions.has(path),
				path,
			})
		}
		for (const removal of removals) {
			entries.push({
				existed: true,
				path: normalizeUnitPath(removal.path),
			})
		}
		const journal: TransactionJournal = { entries }
		await mkdir(transactionRoot, { recursive: true })
		await writeFile(
			join(transactionRoot, `transaction.json`),
			`${JSON.stringify(journal, null, "\t")}\n`,
		)

		try {
			for (const entry of entries) {
				const target = resolveInside(projectRoot, entry.path)
				const staged = join(transactionRoot, `staged`, entry.path)
				if (entry.existed) {
					const backup = join(transactionRoot, `backup`, entry.path)
					await mkdir(dirname(backup), { recursive: true })
					await rename(target, backup)
				}
				if (await pathExists(staged)) {
					await mkdir(dirname(target), { recursive: true })
					await rename(staged, target)
				}
			}
			await rm(transactionRoot, { force: true, recursive: true })
		} catch (error) {
			await rollbackTransaction(projectRoot, transactionRoot, journal)
			throw error
		}

		const revisions = new Map(project.revisions)
		const texts = new Map(project.texts)
		for (const [path, text] of formatted) {
			revisions.set(path, revisionForText(text))
			texts.set(path, text)
		}
		for (const removal of removals) {
			const path = normalizeUnitPath(removal.path)
			revisions.delete(path)
			texts.delete(path)
		}
		const descriptors = Object.keys(candidate)
			.toSorted()
			.map((path) => ({
				path,
				revision: revisions.get(path) ?? revisionForText(``),
			}))
		const updated: LoadedProject = {
			manifest: {
				revision: manifestRevision(descriptors),
				units: descriptors,
			},
			revisions,
			source: assembled.value,
			texts,
			values: candidate as FontSourceDirectoryFiles,
		}
		const units = input.writes.map((write) =>
			snapshot(updated, normalizeUnitPath(write.path)),
		)
		const result = {
			previousRevision: project.manifest.revision,
			removedPaths: removals.map((removal) => normalizeUnitPath(removal.path)),
			revision: updated.manifest.revision,
			units,
		}
		idempotentWrites.set(input.idempotencyKey, { fingerprint, result })
		publishProject(updated, input.idempotencyKey)
		return result
	}
	let refreshTimer: ReturnType<typeof setTimeout> | undefined
	const scheduleRefresh = (): void => {
		if (refreshTimer !== undefined) clearTimeout(refreshTimer)
		refreshTimer = setTimeout(() => {
			refreshTimer = undefined
			void withLock(async () => {
				publishProject(await loadProject(`watch-refresh`))
			}).catch(() => undefined)
		}, 50)
	}
	const watchers = (await collectDirectories(projectRoot)).map((directory) =>
		watch(directory, scheduleRefresh),
	)
	for (const watcher of watchers) watcher.unref()

	return {
		commitUnits: (input) =>
			withLock(async () => {
				const result = await commitVersionControl.commitUnits(input)
				publishProject(await loadProject(`read-manifest`))
				return result
			}),
		readComparison: (input) => comparisonVersionControl.readComparison(input),
		readCompiledFeatures: () =>
			withLock(async () => {
				const project = await loadProject(`read-compiled-features`)
				const overrides = await glyphsAutomaticFeatureOverrides(
					projectRoot,
					project.source,
				)
				const automatic =
					(await readGlyphsProjectFont(projectRoot)) === undefined
						? sourceAutomaticFeatures(project.values, project.source)
						: undefined
				return {
					revision: project.manifest.revision,
					sources: Object.fromEntries(
						automatic === undefined
							? overrides
							: [...overrides, [AUTOMATIC_FEATURES_PATH, automatic]],
					),
					...(automatic === undefined
						? {}
						: { prelude: [AUTOMATIC_FEATURES_PATH] }),
				}
			}),
		readManifest: () =>
			withLock(async () => (await loadProject(`read-manifest`)).manifest),
		readSnapshot: () =>
			withLock(async () => projectSnapshot(await loadProject(`read-snapshot`))),
		readUnit: (path) =>
			withLock(async () =>
				snapshot(await loadProject(`read-unit`), normalizeUnitPath(path)),
			),
		writeUnit: (input: WriteSourceUnitInput) =>
			withLock(async () => {
				const result = await writeUnitsUnlocked({
					idempotencyKey: input.idempotencyKey,
					writes: [
						{
							expectedRevision: input.expectedRevision,
							path: input.path,
							value: input.value,
						},
					],
				})
				const first = result.units[0]
				if (first === undefined)
					throw new Error(`Source write returned no unit.`)
				return first
			}),
		writeUnits: (input) => withLock(() => writeUnitsUnlocked(input)),
		subscribe(listener) {
			sourceListeners.add(listener)
			for (const watcher of watchers) watcher.ref()
			return () => {
				sourceListeners.delete(listener)
				if (sourceListeners.size === 0) {
					for (const watcher of watchers) watcher.unref()
				}
			}
		},
	}
}
