import type { SourceService } from "@create-art/source-rpc"
import {
	SourceValidationError as WorkspaceSourceValidationError,
	type CommitSourceUnitsInput,
	type ReadSourceComparisonInput,
	type SourceChangeGroup,
	type SourceComparison as WorkspaceSourceComparison,
	type SourceValidationIssue,
} from "@create-art/source-rpc"

export {
	SourceUnitConflictError,
	SourceUnitNotFoundError,
	SourceVersionControlError,
} from "@create-art/source-rpc"
export type {
	JsonPrimitive,
	JsonValue,
	SourceChangedEvent,
	SourceChangeGroup,
	SourceChangeKind,
	SourceComparisonEndpoint,
	SourceInvalidRequest,
	SourceManifest,
	SourceProjectSnapshot,
	SourceService,
	SourceServiceUnavailable,
	SourceUnitConflict,
	SourceUnitDescriptor,
	SourceUnitNotFound,
	SourceUnitPath,
	SourceUnitRemoval,
	SourceUnitSnapshot,
	SourceUnitWrite,
	SourceValidationFailure,
	WriteSourceUnitInput,
	WriteSourceUnitsInput,
	WriteSourceUnitsResult,
} from "@create-art/source-rpc"

/** Preserves create-font's established validation message over shared errors. */
export class SourceValidationError extends WorkspaceSourceValidationError {
	constructor(
		issues: readonly [SourceValidationIssue, ...SourceValidationIssue[]],
		message = `The proposed font source is not valid.`,
	) {
		super(issues, message)
		this.name = `SourceValidationError`
	}
}

export type { SourceValidationIssue }

export type BuildDiagnostic = Readonly<{
	code: string
	entityId?: string
	message: string
	path: string
	severity: `error` | `warning`
	table?: string
	unitPath?: string
}>

export type BuildResult =
	| Readonly<{
			ok: true
			root: string
			outputs: readonly string[]
			warnings: readonly BuildDiagnostic[]
	  }>
	| Readonly<{
			ok: false
			root: string
			errors: readonly [BuildDiagnostic, ...BuildDiagnostic[]]
	  }>

export type SourceChangeUnit = Omit<SourceChangeGroup, `kind`> &
	Readonly<{ kind: `glyph` | `source` }>

export type SourceComparison = Omit<WorkspaceSourceComparison, `changes`> &
	Readonly<{ changes: readonly SourceChangeUnit[] }>

export type { CommitSourceUnitsInput, ReadSourceComparisonInput }

export type CommitSourceUnitsResult = Readonly<{
	commit: string
	comparison: SourceComparison
}>

/**
 * Feature files as builds compile them, where that differs from the files
 * themselves: a Glyphs import's automatic code regenerated from the current
 * glyphs, or a native project's generated automatic features. `revision` is the source manifest revision they were derived from.
 */
export type CompiledFeatureSources = Readonly<{
	revision: string
	sources: Readonly<Record<string, string>>
	/** Paths among `sources` that compile before the feature entries, in order. */
	prelude?: readonly string[]
}>

export interface CreateFontSourceService extends SourceService {
	commitUnits?(input: CommitSourceUnitsInput): Promise<CommitSourceUnitsResult>
	readComparison?(input: ReadSourceComparisonInput): Promise<SourceComparison>
	readCompiledFeatures?(): Promise<CompiledFeatureSources>
}
