import {
	onCleanup,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"

interface ElementSize {
	readonly width: number
	readonly height: number
	readonly usable: boolean
}

export interface ElementSizeBinding<Element extends HTMLElement> {
	/** Pass as the measured element's `ref`. */
	readonly ref: (element: Element | null) => void
	/** Tracked inside JSX and `onCommit` reads. */
	readonly getSize: () => ElementSize
}

const UNMEASURED: ElementSize = Object.freeze({
	width: 1,
	height: 1,
	usable: false,
})

/** The rounded layout box of one measured element; replaced only when it changes. */
export const elementSizeAtoms = atomFamily<ElementSize, string>({
	key: "elementSize",
	default: UNMEASURED,
})

/** Call during component setup. The element is measured once it is mounted. */
export function useElementSize<
	Element extends HTMLElement,
>(): ElementSizeBinding<Element> {
	let element: Element | null = null
	const id = useId()
	const getSize = useGetter(elementSizeAtoms, id)
	const setSize = useSetter(elementSizeAtoms, id)
	// A member exists once it is read; cleanup disposes what exists.
	getSize()
	const dispose = useDisposal()
	onMount(() => {
		const measured = element
		if (measured === null) return
		const update = (): void => {
			const bounds = measured.getBoundingClientRect()
			const next: ElementSize = {
				width: Math.max(1, Math.round(bounds.width)),
				height: Math.max(1, Math.round(bounds.height)),
				usable:
					Number.isFinite(bounds.width) &&
					bounds.width > 0 &&
					Number.isFinite(bounds.height) &&
					bounds.height > 0,
			}
			setSize((previous) =>
				previous.width === next.width &&
				previous.height === next.height &&
				previous.usable === next.usable
					? previous
					: next,
			)
		}
		update()
		const observer = new ResizeObserver(update)
		observer.observe(measured)
		onCleanup(() => observer.disconnect())
	})
	onCleanup(() => {
		dispose(elementSizeAtoms, id)
	})
	return {
		ref: (node) => {
			element = node
		},
		getSize,
	}
}
