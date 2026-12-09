import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	useDisposal,
	useGetter,
	useId,
	useSetter,
	useStore,
} from "@atom.io/spa"
import { seekInStore } from "atom.io/internal"
import {
	designFontComboboxActiveFontAtoms,
	designFontComboboxOpenAtoms,
	designFontComboboxQueryAtoms,
} from "./design-tile-states.ts"

import type { DesignFontReference } from "@create-design/source"
import css from "./DesignFontCombobox.module.css"

export interface DesignFontComboboxProps {
	readonly disabled?: boolean
	readonly fonts: readonly DesignFontReference[]
	readonly label: string
	readonly onSelect: (fontId: string) => void
	readonly selectedFontId: string | null
}

function matchingFonts(
	fonts: readonly DesignFontReference[],
	query: string,
): readonly DesignFontReference[] {
	const normalized = query.trim().toLocaleLowerCase()
	return normalized.length === 0
		? fonts
		: fonts.filter(({ family }) =>
				family.toLocaleLowerCase().includes(normalized),
			)
}

function selectedFontOf(
	fonts: readonly DesignFontReference[],
	selectedFontId: string | null,
): DesignFontReference | null {
	return fonts.find(({ id }) => id === selectedFontId) ?? fonts[0] ?? null
}

export function DesignFontCombobox(props: DesignFontComboboxProps): SpaElement {
	const listboxId = useId()
	const getOpen = useGetter(designFontComboboxOpenAtoms, listboxId)
	const setOpen = useSetter(designFontComboboxOpenAtoms, listboxId)
	const getTypedQuery = useGetter(designFontComboboxQueryAtoms, listboxId)
	const setTypedQuery = useSetter(designFontComboboxQueryAtoms, listboxId)
	const getHighlightedFontId = useGetter(
		designFontComboboxActiveFontAtoms,
		listboxId,
	)
	const setHighlightedFontId = useSetter(
		designFontComboboxActiveFontAtoms,
		listboxId,
	)
	// A member exists once it has been read; disposing one that was never
	// shown is reported as an error, so those are looked for first.
	const store = useStore()
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(designFontComboboxOpenAtoms, listboxId)
		if (
			seekInStore(store, designFontComboboxQueryAtoms, listboxId) !== undefined
		)
			dispose(designFontComboboxQueryAtoms, listboxId)
		if (
			seekInStore(store, designFontComboboxActiveFontAtoms, listboxId) !==
			undefined
		)
			dispose(designFontComboboxActiveFontAtoms, listboxId)
	})

	const disabled = (): boolean => props.disabled ?? false
	const selectedFont = (): DesignFontReference | null =>
		selectedFontOf(props.fonts, props.selectedFontId)
	// A closed combobox shows the selection; typing only matters while open.
	const query = (): string =>
		getOpen() ? getTypedQuery() : (selectedFont()?.family ?? "")
	const filtered = (): readonly DesignFontReference[] =>
		matchingFonts(props.fonts, query())
	const activeFontId = (): string | null => {
		const candidate = getOpen()
			? getHighlightedFontId()
			: (selectedFont()?.id ?? null)
		const matches = filtered()
		return matches.some(({ id }) => id === candidate)
			? candidate
			: (matches[0]?.id ?? null)
	}

	const open = (): void => {
		if (getOpen()) return
		setTypedQuery(selectedFont()?.family ?? "")
		setHighlightedFontId(selectedFont()?.id ?? null)
		setOpen(true)
	}
	const choose = (font: DesignFontReference): void => {
		props.onSelect(font.id)
		setOpen(false)
	}
	const move = (direction: -1 | 1): void => {
		const matches = filtered()
		if (matches.length === 0) return
		const active = activeFontId()
		const current = matches.findIndex(({ id }) => id === active)
		const index =
			current < 0
				? direction > 0
					? 0
					: matches.length - 1
				: (current + direction + matches.length) % matches.length
		setHighlightedFontId(matches[index]?.id ?? null)
	}
	const keyDown = (event: KeyboardEvent): void => {
		if (disabled()) return
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault()
			open()
			move(event.key === "ArrowDown" ? 1 : -1)
			return
		}
		if (event.key === "Enter" && getOpen()) {
			const active = activeFontId()
			const font = filtered().find(({ id }) => id === active)
			if (font !== undefined) {
				event.preventDefault()
				choose(font)
			}
			return
		}
		if (event.key === "Escape" && getOpen()) {
			event.preventDefault()
			setOpen(false)
		}
	}

	return (
		<design-font-combobox
			className={css.class}
			data-disabled={disabled() || undefined}
			onFocusOut={(event) => {
				if (event.currentTarget.contains(event.relatedTarget as Node | null))
					return
				setOpen(false)
			}}
		>
			<input
				type="text"
				role="combobox"
				aria-label={props.label}
				aria-autocomplete="list"
				aria-controls={listboxId}
				aria-expanded={!disabled() && getOpen()}
				aria-activedescendant={
					!getOpen() || activeFontId() === null
						? undefined
						: `${listboxId}-${encodeURIComponent(activeFontId() ?? "")}`
				}
				autocomplete="off"
				disabled={disabled()}
				placeholder={
					disabled() ? "No workspace fonts available" : "Find a workspace font"
				}
				value={query()}
				onFocus={open}
				onInput={(event) => {
					const typed = event.currentTarget.value
					// The highlight a narrower list no longer contains moves to its
					// first match and stays there when the list widens again.
					const highlighted = activeFontId()
					const matches = matchingFonts(props.fonts, typed)
					setHighlightedFontId(
						matches.some(({ id }) => id === highlighted)
							? highlighted
							: (matches[0]?.id ?? null),
					)
					setTypedQuery(typed)
					setOpen(true)
				}}
				onKeyDown={keyDown}
			/>
			<font-option-list
				id={listboxId}
				role="listbox"
				hidden={disabled() || !getOpen()}
			>
				{filtered().length === 0 ? (
					<p role="status">No loaded fonts match “{query()}”.</p>
				) : (
					filtered().map((font) => (
						<button
							key={font.id}
							id={`${listboxId}-${encodeURIComponent(font.id)}`}
							type="button"
							role="option"
							aria-selected={font.id === selectedFont()?.id}
							data-active={font.id === activeFontId() || undefined}
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => choose(font)}
						>
							<strong>{font.family}</strong>
							<small>{font.id}</small>
						</button>
					))
				)}
			</font-option-list>
		</design-font-combobox>
	)
}
