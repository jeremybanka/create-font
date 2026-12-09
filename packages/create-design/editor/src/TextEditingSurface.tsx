import type { SpaElement } from "@atom.io/spa"
import { onCommit } from "@atom.io/spa"
import { styleString } from "@create-art/editor"

import type { DesignObject, DesignTextGeometry } from "./types.ts"
import type { DesignTextLayout } from "@create-design/text"
import { designTextOverlayStyle } from "./design-text.ts"

export type TextEditingSurfaceProps = Readonly<{
	object: DesignObject
	layout: DesignTextLayout
	registeredFamily: string
	view: Readonly<{ x: number; y: number }>
	worldScale: number
	onChange: (text: string) => void
	onExit: () => void
	onSelectionChange?: (
		selection: Readonly<{ start: number; end: number }>,
	) => void
	initialSelection?: Readonly<{ start: number; end: number }>
}>

export function TextEditingSurface(props: TextEditingSurfaceProps): SpaElement {
	let textarea: HTMLTextAreaElement | null = null
	let composing = false
	const geometry = (): DesignTextGeometry | null =>
		props.object.geometry.kind === "text" ? props.object.geometry : null
	const overlayStyle = (): string => {
		const text = geometry()
		return text === null
			? ""
			: styleString(
					designTextOverlayStyle(
						props.object as DesignObject & { readonly geometry: typeof text },
						props.layout,
						props.registeredFamily,
						props.view,
						props.worldScale,
					),
				)
	}
	// Each object that enters editing takes focus and its initial selection.
	onCommit(
		() => props.object.id,
		() => {
			if (textarea === null) return
			textarea.focus()
			const start = props.initialSelection?.start ?? textarea.value.length
			const end = props.initialSelection?.end ?? textarea.value.length
			textarea.setSelectionRange(start, end)
			props.onSelectionChange?.({ start, end })
		},
	)
	const synchronizeSelection = (): void => {
		if (textarea === null) return
		props.onSelectionChange?.({
			start: textarea.selectionStart,
			end: textarea.selectionEnd,
		})
	}
	const isolateKeyboard = (event: KeyboardEvent): void => {
		event.stopPropagation()
		if (event.key !== "Escape" || composing) return
		event.preventDefault()
		props.onExit()
	}
	return (
		<text-editing-surface>
			{geometry() === null ? null : (
				<textarea
					ref={(node) => {
						textarea = node
					}}
					data-design-text-editor
					aria-label={`Edit ${props.object.name}`}
					aria-description="Native text editor. Escape returns to object selection. Typography controls apply to the complete text object."
					value={geometry()?.text ?? ""}
					spellcheck
					dir={geometry()?.typography.direction === "rtl" ? "rtl" : "auto"}
					style={overlayStyle()}
					onInput={(event) => props.onChange(event.currentTarget.value)}
					onSelect={synchronizeSelection}
					onKeyDown={isolateKeyboard}
					onKeyUp={(event) => {
						event.stopPropagation()
						synchronizeSelection()
					}}
					onCopy={(event) => event.stopPropagation()}
					onCut={(event) => event.stopPropagation()}
					onPaste={(event) => event.stopPropagation()}
					onCompositionStart={(event) => {
						event.stopPropagation()
						composing = true
					}}
					onCompositionEnd={(event) => {
						event.stopPropagation()
						composing = false
						props.onChange(event.currentTarget.value)
					}}
				/>
			)}
		</text-editing-surface>
	)
}
