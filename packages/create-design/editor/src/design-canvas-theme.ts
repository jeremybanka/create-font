import type { Accessor } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	useDisposal,
	useGetter,
	useId,
	useSetter,
	useStore,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"
import { seekInStore } from "atom.io/internal"

export interface DesignCanvasTheme {
	readonly artboardLabel: string
	readonly guide: string
	readonly handleFill: string
	readonly marquee: string
	readonly selection: string
}

const fallbackTheme: DesignCanvasTheme = Object.freeze({
	artboardLabel: "#aaa79f",
	guide: "#36a8e0",
	handleFill: "#fff",
	marquee: "#737373",
	selection: "#e17352",
})

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: light)"

/** @internal Used by implementation tests. */
export function designCanvasThemeFromStyle(
	styles: Pick<CSSStyleDeclaration, "getPropertyValue">,
): DesignCanvasTheme {
	const read = (name: string, fallback: string): string =>
		styles.getPropertyValue(name).trim() || fallback
	return Object.freeze({
		artboardLabel: read(
			"--design-canvas-artboard-label",
			fallbackTheme.artboardLabel,
		),
		guide: read("--design-canvas-guide", fallbackTheme.guide),
		handleFill: read("--design-canvas-handle-fill", fallbackTheme.handleFill),
		marquee: read("--design-canvas-marquee", fallbackTheme.marquee),
		selection: read("--design-canvas-selection", fallbackTheme.selection),
	})
}

/** @internal Used by implementation tests. */
export function readDesignCanvasTheme(
	target?: Element | null,
): DesignCanvasTheme {
	if (
		typeof document === "undefined" ||
		typeof getComputedStyle === "undefined"
	)
		return fallbackTheme
	return designCanvasThemeFromStyle(
		getComputedStyle(target ?? document.documentElement),
	)
}

/** @internal Used by implementation tests. */
export function subscribeToDesignCanvasTheme(
	listener: (theme: DesignCanvasTheme) => void,
	target?: Element | null,
): () => void {
	const publish = (): void => listener(readDesignCanvasTheme(target))
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		publish()
		return () => undefined
	}
	const queries = [
		window.matchMedia(COLOR_SCHEME_QUERY),
		window.matchMedia("(forced-colors: active)"),
	]
	for (const query of queries) query.addEventListener("change", publish)
	publish()
	return () => {
		for (const query of queries) query.removeEventListener("change", publish)
	}
}

/** The theme last read for one `useDesignCanvasTheme` caller. */
export const designCanvasThemeAtoms = atomFamily<DesignCanvasTheme, string>({
	key: "designCanvasTheme",
	default: () => readDesignCanvasTheme(),
})

function sameDesignCanvasTheme(
	a: DesignCanvasTheme,
	b: DesignCanvasTheme,
): boolean {
	return (
		a.artboardLabel === b.artboardLabel &&
		a.guide === b.guide &&
		a.handleFill === b.handleFill &&
		a.marquee === b.marquee &&
		a.selection === b.selection
	)
}

/**
 * Keeps Konva's imperative colors synchronized with live CSS and preferences.
 *
 * Setup helper: call once while a component is set up. `target` and `revision`
 * are tracked: the theme is read again after the commit in which either
 * returns a new value. The returned accessor is tracked inside JSX.
 */
export function useDesignCanvasTheme(
	target?: () => Element | null | undefined,
	revision?: () => unknown,
): Accessor<DesignCanvasTheme> {
	const id = useId()
	const getTheme = useGetter(designCanvasThemeAtoms, id)
	const setTheme = useSetter(designCanvasThemeAtoms, id)
	// A member exists once it has been read; disposing one the caller never
	// read is reported as an error, so it is looked for first.
	const store = useStore()
	const dispose = useDisposal()
	let disposed = false
	onCleanup(() => {
		disposed = true
		if (seekInStore(store, designCanvasThemeAtoms, id) !== undefined)
			dispose(designCanvasThemeAtoms, id)
	})
	const publish = (theme: DesignCanvasTheme): void => {
		if (disposed) return
		setTheme((current) =>
			sameDesignCanvasTheme(current, theme) ? current : theme,
		)
	}
	// Preference changes are observed for as long as one element is the target.
	onCommit(
		() => target?.() ?? null,
		(element) => subscribeToDesignCanvasTheme(publish, element),
	)
	// A new revision restyles the same element: read its colors again.
	onCommit(
		() => revision?.(),
		() => {
			publish(readDesignCanvasTheme(target?.()))
		},
	)
	return getTheme
}
