import type { GlyphId } from "@create-font/states"
import { Cross1Icon, MagnifyingGlassIcon, PlusIcon } from "@create-art/editor"
import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"

import type { EditorWorkspace } from "./editor-workspace.ts"
import css from "./GlyphLibrary.module.css"
import { TooltipButton } from "./TooltipButton.tsx"
import { addGlyphNamesAtoms, glyphLibraryQueryAtoms } from "./ui-states.ts"
import {
	glyphDifference,
	type EditorVersionControl,
} from "./version-control.ts"

const svg = {
	Cross: Cross1Icon,
	MagnifyingGlass: MagnifyingGlassIcon,
	Plus: PlusIcon,
}

export interface GlyphLibraryProps {
	readonly addingGlyphs: boolean
	readonly onAddingGlyphsChange: (addingGlyphs: boolean) => void
	readonly workspace: EditorWorkspace
	readonly versionControl?: EditorVersionControl
}

export function GlyphLibrary(props: GlyphLibraryProps): SpaElement {
	const workspace = props.workspace
	const id = useId()
	const getGlyphIndex = useGetter(workspace.ui.glyphIndex)
	const getQuery = useGetter(glyphLibraryQueryAtoms, id)
	const setQuery = useSetter(glyphLibraryQueryAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(glyphLibraryQueryAtoms, id)
	})
	let addButton: HTMLButtonElement | null = null
	const closeAddGlyphs = (): void => {
		props.onAddingGlyphsChange(false)
		requestAnimationFrame(() => addButton?.focus())
	}
	const filteredGlyphs = () => {
		const query = getQuery().trim().toLocaleLowerCase()
		return getGlyphIndex().filter((glyph) =>
			glyph.name.toLocaleLowerCase().includes(query),
		)
	}

	return (
		<glyph-library className={css.class}>
			<library-heading>
				<view-title>
					<p>Font source</p>
					<h1>Glyphs</h1>
					<span>
						{getGlyphIndex().length} glyph
						{getGlyphIndex().length === 1 ? "" : "s"}
					</span>
				</view-title>
				<library-actions>
					<label>
						<svg.MagnifyingGlass aria-hidden="true" />
						<span className="sr-only">Search glyphs</span>
						<input
							type="search"
							value={getQuery()}
							placeholder="Search glyphs"
							onInput={(event) => setQuery(event.currentTarget.value)}
						/>
					</label>
					<button
						ref={(node) => {
							addButton = node
						}}
						type="button"
						aria-expanded={props.addingGlyphs}
						onClick={() => props.onAddingGlyphsChange(true)}
					>
						<svg.Plus aria-hidden="true" />
						Add glyphs
					</button>
				</library-actions>
			</library-heading>

			{filteredGlyphs().length === 0 ? (
				<empty-library>
					<strong>No glyphs match “{getQuery()}”.</strong>
					<span>Try another name or clear the search.</span>
				</empty-library>
			) : (
				<glyph-grid aria-label="Glyph library">
					{filteredGlyphs().map((glyph) => (
						<GlyphLibraryItem
							key={glyph.id}
							workspace={workspace}
							{...(props.versionControl === undefined
								? {}
								: { versionControl: props.versionControl })}
						/>
					))}
				</glyph-grid>
			)}

			{props.addingGlyphs ? (
				<DialogBackdrop
					onClose={closeAddGlyphs}
					onAdd={(names) => {
						workspace.actions.addGlyphs(names)
						closeAddGlyphs()
					}}
				/>
			) : null}
		</glyph-library>
	)
}

/**
 * The add-glyphs dialog. It is mounted while glyphs are being added, so each
 * opening starts empty.
 */
function DialogBackdrop(props: {
	readonly onAdd: (names: readonly string[]) => void
	readonly onClose: () => void
}): SpaElement {
	const id = useId()
	const getNames = useGetter(addGlyphNamesAtoms, id)
	const setNames = useSetter(addGlyphNamesAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(addGlyphNamesAtoms, id)
	})
	let input: HTMLInputElement | null = null
	onMount(() => {
		const frame = requestAnimationFrame(() => input?.focus())
		const handleKeyDown = (event: KeyboardEvent): void => {
			if (event.key !== "Escape") return
			event.preventDefault()
			props.onClose()
		}
		window.addEventListener("keydown", handleKeyDown)
		onCleanup(() => {
			cancelAnimationFrame(frame)
			window.removeEventListener("keydown", handleKeyDown)
		})
	})
	return (
		<dialog-backdrop
			role="presentation"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) props.onClose()
			}}
		>
			<add-glyph-dialog
				role="dialog"
				aria-modal="true"
				aria-labelledby="add-glyphs-heading"
			>
				<dialog-heading>
					<strong id="add-glyphs-heading">Add glyphs</strong>
					<TooltipButton
						label="Cancel adding glyphs"
						description="Close this dialog without adding glyphs."
						placement="left"
						onClick={props.onClose}
					>
						<svg.Cross aria-hidden="true" />
					</TooltipButton>
				</dialog-heading>
				<form
					onSubmit={(event) => {
						event.preventDefault()
						const names = getNames().trim().split(/\s+/).filter(Boolean)
						if (names.length === 0) return
						props.onAdd(names)
					}}
				>
					<label htmlFor="new-glyph-names">Glyph names</label>
					<input
						ref={(node) => {
							input = node
						}}
						id="new-glyph-names"
						value={getNames()}
						placeholder="B C Aacute"
						autocomplete="off"
						onInput={(event) => setNames(event.currentTarget.value)}
					/>
					<small>Separate glyph names with spaces.</small>
					<button type="submit">Add glyphs</button>
				</form>
			</add-glyph-dialog>
		</dialog-backdrop>
	)
}

function GlyphLibraryItem(props: {
	readonly key: GlyphId
	readonly workspace: EditorWorkspace
	readonly versionControl?: EditorVersionControl
}): SpaElement {
	const workspace = props.workspace
	const getGlyph = useGetter(
		workspace.font.selectors.editorGlyphSource,
		props.key,
	)
	const getPreview = useGetter(workspace.ui.glyphPreview, props.key)
	const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
	const difference = () =>
		glyphDifference(props.versionControl?.comparison, props.key)
	return (
		<glyph-library-item>
			{getGlyph() === null ? null : (
				<button
					type="button"
					aria-pressed={props.key === getActiveGlyphId()}
					aria-label={`Open ${getGlyph()?.name} in the canvas`}
					data-difference={difference()}
					onClick={() => {
						workspace.actions.selectGlyph(props.key)
						workspace.actions.navigate("/")
					}}
				>
					<glyph-tile aria-hidden="true">
						{getPreview() === null ? null : (
							<svg
								viewBox={getPreview()?.viewBox}
								preserveAspectRatio="xMidYMid meet"
								focusable="false"
							>
								<path
									d={getPreview()?.path}
									fill-rule="nonzero"
									clip-rule="nonzero"
									transform="scale(1 -1)"
								/>
								<path
									data-open-contour=""
									d={getPreview()?.openPath}
									fill="none"
									stroke="currentColor"
									stroke-width="1.25"
									vector-effect="non-scaling-stroke"
									transform="scale(1 -1)"
								/>
							</svg>
						)}
					</glyph-tile>
					<glyph-label>
						<strong>{getGlyph()?.name}</strong>
						<span>{getGlyph()?.export ? "Exported" : "Not exported"}</span>
						{difference() === "unchanged" ? null : (
							<small>{difference()}</small>
						)}
					</glyph-label>
				</button>
			)}
		</glyph-library-item>
	)
}
