import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"
import { createUiLayoutClient } from "@create-art/ui-layout/client"
import {
	canonicalUiLayout,
	type UiLayoutOrigin,
	type UiLayoutProduct,
	type UiLayoutRecordV1,
	type UiLayoutSource,
	uiLayoutRecordV1Schema,
} from "@create-art/ui-layout"

import { BookmarkFilledIcon } from "./icons.ts"
import css from "./UiLayoutControl.module.css"

type UiLayoutOption = Readonly<{
	origin: UiLayoutOrigin
	record: UiLayoutRecordV1
	revision: string | null
}>
export interface UiLayoutControlHandle {
	save: () => Promise<void>
}
export type UiLayoutControlProps = Readonly<{
	product: UiLayoutProduct
	current: UiLayoutRecordV1
	onApply: (record: UiLayoutRecordV1) => void
	/** Receives the imperative handle after mount, and `null` on removal. */
	handleRef?: (handle: UiLayoutControlHandle | null) => void
}>

const client = createUiLayoutClient()
const workingKey = (product: UiLayoutProduct) =>
	`${product}:ui-layout:working:v1`
const selectionKey = (product: UiLayoutProduct) =>
	`${product}:ui-layout:selection:v1`
const optionKey = ({ origin, record }: UiLayoutOption) =>
	`${origin}:${record.id}`
const ORIGINS = ["project", "home"] as const satisfies readonly UiLayoutOrigin[]

const NO_SOURCES: readonly UiLayoutSource[] = []

function storedSelection(product: UiLayoutProduct): string {
	try {
		return localStorage.getItem(selectionKey(product)) ?? ""
	} catch {
		return ""
	}
}

function layoutOptions(
	product: UiLayoutProduct,
	sources: readonly UiLayoutSource[],
): readonly UiLayoutOption[] {
	return ORIGINS.flatMap((groupOrigin) => {
		const source = sources.find(
			({ origin: candidate }) => candidate === groupOrigin,
		)
		return (
			source?.layouts
				.filter((record) => record.product === product)
				.map((record) => ({
					origin: groupOrigin,
					revision: source.revision,
					record,
				})) ?? []
		)
	})
}

export const uiLayoutSourcesAtoms = atomFamily<
	readonly UiLayoutSource[],
	string
>({
	key: "uiLayoutSources",
	default: NO_SOURCES,
})
/** The chosen option key; `null` until chosen, when the stored one applies. */
export const uiLayoutSelectedAtoms = atomFamily<string | null, string>({
	key: "uiLayoutSelected",
	default: null,
})
export const uiLayoutOriginAtoms = atomFamily<UiLayoutOrigin, string>({
	key: "uiLayoutOrigin",
	default: "home",
})
/** The edited name; `null` until edited, when the mounted layout's applies. */
export const uiLayoutNameAtoms = atomFamily<string | null, string>({
	key: "uiLayoutName",
	default: null,
})
export const uiLayoutErrorAtoms = atomFamily<string, string>({
	key: "uiLayoutError",
	default: "",
})
export const uiLayoutSavingAtoms = atomFamily<boolean, string>({
	key: "uiLayoutSaving",
	default: false,
})
/** Whether the browser working copy was consulted, so it may be rewritten. */
export const uiLayoutWorkingReadyAtoms = atomFamily<boolean, string>({
	key: "uiLayoutWorkingReady",
	default: false,
})

export function UiLayoutControl(props: UiLayoutControlProps): SpaElement {
	const id = useId()
	const getSources = useGetter(uiLayoutSourcesAtoms, id)
	const setSources = useSetter(uiLayoutSourcesAtoms, id)
	const getChosen = useGetter(uiLayoutSelectedAtoms, id)
	const setSelected = useSetter(uiLayoutSelectedAtoms, id)
	const getOrigin = useGetter(uiLayoutOriginAtoms, id)
	const setOrigin = useSetter(uiLayoutOriginAtoms, id)
	const getEditedName = useGetter(uiLayoutNameAtoms, id)
	const setName = useSetter(uiLayoutNameAtoms, id)
	const getError = useGetter(uiLayoutErrorAtoms, id)
	const setError = useSetter(uiLayoutErrorAtoms, id)
	const getSaving = useGetter(uiLayoutSavingAtoms, id)
	const setSaving = useSetter(uiLayoutSavingAtoms, id)
	const getWorkingReady = useGetter(uiLayoutWorkingReadyAtoms, id)
	const setWorkingReady = useSetter(uiLayoutWorkingReadyAtoms, id)
	const dispose = useDisposal()
	const initialSelected = storedSelection(props.product)
	const initialName = props.current.name
	let restoredWorking = false
	let removed = false
	onCleanup(() => {
		removed = true
		dispose(uiLayoutSourcesAtoms, id)
		dispose(uiLayoutSelectedAtoms, id)
		dispose(uiLayoutOriginAtoms, id)
		dispose(uiLayoutNameAtoms, id)
		dispose(uiLayoutErrorAtoms, id)
		dispose(uiLayoutSavingAtoms, id)
		dispose(uiLayoutWorkingReadyAtoms, id)
	})

	const getSelected = (): string => getChosen() ?? initialSelected
	const getName = (): string => getEditedName() ?? initialName
	const options = (): readonly UiLayoutOption[] =>
		layoutOptions(props.product, getSources())
	const selectedOption = (): UiLayoutOption | undefined =>
		options().find((option) => optionKey(option) === getSelected())
	const layoutState = (): "local" | "modified" | "saved" => {
		const baseline = selectedOption()?.record
		return baseline === undefined
			? "local"
			: getName().trim() !== baseline.name ||
				  JSON.stringify(props.current.state) !== JSON.stringify(baseline.state)
				? "modified"
				: "saved"
	}
	const layoutStatus = (): string => {
		const state = layoutState()
		return state === "local"
			? "Local only"
			: state === "modified"
				? "Modified"
				: "Saved"
	}
	/** The working copy as the browser keeps it between sessions. */
	const workingCopy = (): string =>
		canonicalUiLayout({
			...props.current,
			id: selectedOption()?.record.id ?? props.current.id,
			name: getName(),
		})
	/** Take the name and destination of the selected saved layout. */
	const adoptSelection = (): void => {
		const option = selectedOption()
		if (option === undefined) return
		if (!restoredWorking) setName(option.record.name)
		setOrigin(option.origin)
	}

	// A product's working copy is restored, and its saved layouts loaded, once.
	onCommit(
		() => props.product,
		(product) => {
			try {
				const raw = localStorage.getItem(workingKey(product))
				if (raw !== null) {
					const parsed = uiLayoutRecordV1Schema.safeParse(JSON.parse(raw))
					if (parsed.success && parsed.data.product === product) {
						restoredWorking = true
						setName(parsed.data.name)
						props.onApply(parsed.data)
					}
				}
			} catch {
				/* Existing split browser state remains the migration source. */
			} finally {
				setWorkingReady(true)
			}
			void client
				.load(product)
				.then(({ sources: loaded }) => {
					if (removed) return
					setSources(loaded)
					adoptSelection()
					const diagnostics = loaded.flatMap(({ issues }) => issues)
					if (diagnostics.length > 0)
						setError(
							diagnostics
								.map((issue) => `${issue.file} ${issue.path}: ${issue.message}`)
								.join("; "),
						)
				})
				.catch((reason: unknown) => {
					if (removed) return
					setError(
						reason instanceof Error
							? reason.message
							: "Could not load UI layouts.",
					)
				})
		},
	)

	// The working copy follows the live layout once the stored one was read.
	onCommit(
		() => (getWorkingReady() ? workingCopy() : null),
		(working) => {
			if (working === null) return
			try {
				localStorage.setItem(workingKey(props.product), working)
			} catch {
				/* best effort */
			}
		},
	)

	const choose = (value: string): void => {
		setSelected(value)
		try {
			localStorage.setItem(selectionKey(props.product), value)
		} catch {
			/* best effort */
		}
		const option = options().find((candidate) => optionKey(candidate) === value)
		if (option === undefined) {
			setName(props.current.name)
			return
		}
		setOrigin(option.origin)
		setName(option.record.name)
		props.onApply(option.record)
		setError("")
	}
	const save = async (): Promise<void> => {
		const trimmed = getName().trim()
		if (!trimmed) {
			setError("Name this layout before saving.")
			return
		}
		if (getSaving()) return
		setSaving(true)
		setError("")
		const product = props.product
		const origin = getOrigin()
		const chosen = selectedOption()
		const matching = chosen?.origin === origin ? chosen : undefined
		const layout = {
			...props.current,
			id: matching?.record.id ?? props.current.id,
			name: trimmed,
		}
		try {
			const destination = getSources().find(
				(source) => source.origin === origin,
			)
			const response = await client.save({
				product,
				origin,
				expectedRevision: destination?.revision ?? null,
				layout,
			})
			const next = `${origin}:${layout.id}`
			if (!removed) {
				setSources(response.sources)
				setSelected(next)
				adoptSelection()
			}
			try {
				localStorage.setItem(selectionKey(product), next)
				localStorage.setItem(workingKey(product), canonicalUiLayout(layout))
			} catch {
				/* best effort */
			}
			props.onApply(layout)
		} catch (reason) {
			if (!removed)
				setError(
					reason instanceof Error
						? reason.message
						: "Could not save UI layout.",
				)
		} finally {
			if (!removed) setSaving(false)
		}
	}

	const handle: UiLayoutControlHandle = { save }
	onMount(() => {
		props.handleRef?.(handle)
		onCleanup(() => props.handleRef?.(null))
	})

	return (
		<ui-layout-control className={css.class} aria-label="UI layout">
			<layout-picker>
				<label data-screen-reader htmlFor={`${props.product}-ui-layout`}>
					Saved UI layout
				</label>
				<select
					id={`${props.product}-ui-layout`}
					aria-label="Saved UI layout"
					value={getSelected()}
					onChange={(event) => choose(event.currentTarget.value)}
				>
					<option value="">Current local layout</option>
					{ORIGINS.map((groupOrigin) => (
						<optgroup
							key={groupOrigin}
							label={groupOrigin === "project" ? "Project" : "Home"}
						>
							{options()
								.filter(({ origin: candidate }) => candidate === groupOrigin)
								.map((option) => (
									<option
										key={optionKey(option)}
										value={optionKey(option)}
										selected={optionKey(option) === getSelected()}
									>
										{option.record.name}
									</option>
								))}
						</optgroup>
					))}
				</select>
				<status-dot
					role="status"
					aria-live="polite"
					data-state={layoutState()}
					aria-label={`UI layout: ${layoutStatus()}`}
				>
					{layoutStatus()}
				</status-dot>
			</layout-picker>
			<layout-save>
				<label data-screen-reader htmlFor={`${props.product}-ui-layout-name`}>
					Layout name
				</label>
				<input
					id={`${props.product}-ui-layout-name`}
					aria-label="Layout name"
					value={getName()}
					onInput={(event) => setName(event.currentTarget.value)}
				/>
				<save-destination role="group" aria-label="Save layout to">
					{ORIGINS.map((destination) => (
						<button
							key={destination}
							type="button"
							data-short-label={destination === "project" ? "P" : "H"}
							aria-pressed={getOrigin() === destination}
							onClick={() => setOrigin(destination)}
						>
							{destination === "project" ? "Project" : "Home"}
						</button>
					))}
				</save-destination>
				<button
					type="button"
					data-layout-save
					disabled={getSaving()}
					aria-keyshortcuts="S"
					aria-label={`Save layout to ${getOrigin() === "project" ? "Project" : "Home"}`}
					onClick={() => void save()}
				>
					<BookmarkFilledIcon aria-hidden="true" />
					<span>{getSaving() ? "Saving…" : "Save"}</span>
				</button>
			</layout-save>
			{getError() ? (
				<output role="alert" title={getError()}>
					{getError()}
				</output>
			) : null}
		</ui-layout-control>
	)
}
