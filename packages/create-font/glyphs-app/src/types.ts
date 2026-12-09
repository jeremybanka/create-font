import type { EditorFontSource } from "@create-font/states"

import type { GlyphsInterchange } from "./glyphs-interchange.ts"

import type {
	GlyphsSourceDiagnostic,
	GlyphsSourceDiagnosticCode,
} from "./glyphs-source-types.ts"

export type GlyphsImportDiagnosticCode =
	| GlyphsSourceDiagnosticCode
	| "glyphs.component_cycle"
	| "glyphs.export_unmapped"
	| "glyphs.invalid_node"
	| "glyphs.missing_component"
	| "glyphs.missing_layer"
	| "glyphs.unsupported_curve"
	| "glyphs.unsupported_data"
	| "glyphs.unsupported_feature"
	| "glyphs.unsupported_kerning"

export interface GlyphsImportDiagnostic {
	readonly severity: "error" | "warning"
	readonly code: GlyphsImportDiagnosticCode
	/** Property path in the parsed Glyphs source. */
	readonly path: string
	readonly message: string
	readonly line?: number
	readonly column?: number
}

export interface ImportedGlyphsSource {
	readonly source: EditorFontSource
	/**
	 * Project feature file with the Glyphs classes, prefixes, and features
	 * create-font compiles, one marked section per entry. Absent when the
	 * Glyphs feature code is outside create-font's supported subset; the
	 * code is then kept only in interchange.
	 */
	readonly featureFile?: { readonly path: string; readonly text: string }
	/** Glyphs data create-font does not model, for exact export. */
	readonly interchange: GlyphsInterchange
	readonly warnings: readonly GlyphsImportDiagnostic[]
}

export type GlyphsImportResult =
	| { readonly ok: true; readonly value: ImportedGlyphsSource }
	| {
			readonly ok: false
			readonly errors: readonly [
				GlyphsImportDiagnostic,
				...GlyphsImportDiagnostic[],
			]
	  }

export function importDiagnosticFromSource(
	diagnostic: GlyphsSourceDiagnostic,
): GlyphsImportDiagnostic {
	return {
		severity: diagnostic.severity,
		code: diagnostic.code,
		path: diagnostic.path,
		message: diagnostic.message,
		...(diagnostic.span === undefined
			? {}
			: {
					line: diagnostic.span.line,
					column: diagnostic.span.column,
				}),
	}
}

export interface GlyphsImportOptions {
	/**
	 * The creation time, an ISO 8601 UTC time, for a source without a readable
	 * `date`, such as the time of the import that creates the project. Without
	 * it such a source is dated at the Unix epoch, with a warning.
	 */
	readonly createdAt?: string
}
