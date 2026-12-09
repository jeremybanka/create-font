import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"

import css from "./NumericInput.module.css"
import { IS_MAC_LIKE } from "./platform.ts"
import { keyboardStepMultiplier } from "./keyboard-step.ts"
import {
	formatNumericInput,
	type NumericStep,
	stepNumericInput,
	validateNumericInput,
} from "./numeric-input.ts"

export interface NumericInputProps {
	readonly "aria-label": string
	readonly "aria-describedby"?: string
	readonly appearance?: "roomy" | "strong"
	readonly value: number | null
	readonly id?: string
	readonly min?: number
	readonly max?: number
	readonly step?: NumericStep
	/** The unmodified Arrow key increment. */
	readonly arrowStep?: number
	/** Starting point used when stepping a blank or mixed controlled value. */
	readonly fallbackValue?: number
	readonly placeholder?: string
	readonly disabled?: boolean
	readonly readOnly?: boolean
	/** Restore the controlled value after emitting a relative/delta commit. */
	readonly resetAfterCommit?: boolean
	readonly onCommit: (value: number) => void
}

/** Text shown in place of the controlled value, and whether it is being edited. */
type NumericDraft = Readonly<{ text: string; editing: boolean }>

export const numericInputDraftAtoms = atomFamily<NumericDraft | null, string>({
	key: "numericInputDraft",
	default: null,
})
export const numericInputErrorAtoms = atomFamily<string | null, string>({
	key: "numericInputError",
	default: null,
})
export const numericInputAnnouncementAtoms = atomFamily<string | null, string>({
	key: "numericInputAnnouncement",
	default: null,
})

export function NumericInput(props: NumericInputProps): SpaElement {
	const id = useId()
	const getDraft = useGetter(numericInputDraftAtoms, id)
	const setDraft = useSetter(numericInputDraftAtoms, id)
	const getError = useGetter(numericInputErrorAtoms, id)
	const setError = useSetter(numericInputErrorAtoms, id)
	const announcement = useGetter(numericInputAnnouncementAtoms, id)
	const announce = useSetter(numericInputAnnouncementAtoms, id)
	// Members exist once read; disposal reports one that was never created.
	getDraft()
	getError()
	announcement()
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(numericInputDraftAtoms, id)
		dispose(numericInputErrorAtoms, id)
		dispose(numericInputAnnouncementAtoms, id)
	})

	const committedText = (): string =>
		props.value === null ? "" : formatNumericInput(props.value)
	const editing = (): boolean => getDraft()?.editing ?? false
	const text = (): string => getDraft()?.text ?? committedText()
	// A value that changes while the input is idle replaces what a finished edit
	// left behind. This follows a live prop, so it cannot be derived.
	onCommit(
		() => props.value,
		() => {
			if (editing()) return
			setDraft(null)
			setError(null)
			announce(null)
		},
	)
	const min = (): number => props.min ?? Number.NEGATIVE_INFINITY
	const max = (): number => props.max ?? Number.POSITIVE_INFINITY
	const step = (): NumericStep => props.step ?? 1
	const write = (next: string, stillEditing: boolean): void => {
		setDraft({ text: next, editing: stillEditing })
	}

	const reset = (): void => {
		setDraft(null)
		setError(null)
		announce(null)
	}
	const validate = (draft: string) =>
		validateNumericInput(draft, { min: min(), max: max(), step: step() })
	const commit = (reason: "enter" | "blur"): boolean => {
		if (!editing()) return true
		const draft = text()
		if (props.value === null && draft.trim() === "") {
			reset()
			return true
		}
		const result = validate(draft)
		if (!result.ok) {
			if (reason === "enter") {
				setError(result.error)
				announce(result.error)
				return false
			}
			setDraft(null)
			setError(null)
			announce(`Edit rejected. ${result.error}`)
			return false
		}
		if (props.resetAfterCommit) setDraft(null)
		else write(result.normalized, false)
		setError(null)
		announce(null)
		if (result.value !== props.value) props.onCommit(result.value)
		return true
	}

	return (
		<numeric-input className={css.class} data-appearance={props.appearance}>
			<input
				id={props.id}
				type="text"
				role="spinbutton"
				inputMode="decimal"
				spellcheck={false}
				disabled={props.disabled}
				readOnly={props.readOnly}
				aria-label={props["aria-label"]}
				aria-readonly={props.readOnly || undefined}
				aria-valuemin={Number.isFinite(min()) ? min() : undefined}
				aria-valuemax={Number.isFinite(max()) ? max() : undefined}
				aria-valuenow={props.value ?? undefined}
				aria-valuetext={text() || props.placeholder}
				aria-invalid={getError() === null ? undefined : true}
				aria-errormessage={getError() === null ? undefined : id}
				aria-describedby={
					[props["aria-describedby"], announcement() === null ? null : id]
						.filter(Boolean)
						.join(" ") || undefined
				}
				value={text()}
				placeholder={props.placeholder}
				onFocus={() => {
					if (props.readOnly) return
					write(text(), true)
					announce(null)
				}}
				onInput={(event) => {
					if (props.readOnly) return
					const nextDraft = event.currentTarget.value
					write(nextDraft, true)
					if (getError() !== null) {
						const result = validate(nextDraft)
						setError(result.ok ? null : result.error)
						announce(result.ok ? null : result.error)
					}
				}}
				onBlur={() => commit("blur")}
				onKeyDown={(event) => {
					if (props.readOnly) return
					if (event.key === "ArrowUp" || event.key === "ArrowDown") {
						event.preventDefault()
						const value = stepNumericInput(
							text(),
							props.value ??
								props.fallbackValue ??
								Math.min(max(), Math.max(min(), 0)),
							event.key === "ArrowUp" ? 1 : -1,
							keyboardStepMultiplier(event, IS_MAC_LIKE),
							min(),
							max(),
							step(),
							props.arrowStep,
						)
						if (props.resetAfterCommit) write(committedText(), true)
						else write(formatNumericInput(value), true)
						setError(null)
						announce(null)
						if (value !== props.value) props.onCommit(value)
					} else if (event.key === "Enter") {
						event.preventDefault()
						if (commit("enter")) event.currentTarget.blur()
					} else if (event.key === "Escape") {
						event.preventDefault()
						reset()
						event.currentTarget.blur()
					}
				}}
			/>
			<output id={id} role="status" aria-live="polite">
				{announcement()}
			</output>
		</numeric-input>
	)
}
