import {
	onCleanup,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"

export type InferredColorPreference = "dark" | "light"

const COLOR_PREFERENCE_QUERY = "(prefers-color-scheme: light)"
const FALLBACK_COLOR_PREFERENCE: InferredColorPreference = "dark"

/** @internal Used by implementation tests. */
export function readInferredColorPreference(): InferredColorPreference {
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		return FALLBACK_COLOR_PREFERENCE
	}
	return window.matchMedia(COLOR_PREFERENCE_QUERY).matches ? "light" : "dark"
}

function subscribeToInferredColorPreference(
	listener: (preference: InferredColorPreference) => void,
): () => void {
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		return () => undefined
	}
	const query = window.matchMedia(COLOR_PREFERENCE_QUERY)
	const update = (): void => listener(query.matches ? "light" : "dark")
	query.addEventListener("change", update)
	update()
	return () => query.removeEventListener("change", update)
}

/** The system color preference as last observed by one subscribed component. */
export const inferredColorPreferenceAtoms = atomFamily<
	InferredColorPreference,
	string
>({
	key: "inferredColorPreference",
	default: readInferredColorPreference,
})

/**
 * One live source for every UI surface that follows the system color
 * preference. Call during component setup; the returned accessor is tracked
 * inside JSX and `onCommit` reads.
 */
export function useInferredColorPreference(): () => InferredColorPreference {
	const id = useId()
	const getPreference = useGetter(inferredColorPreferenceAtoms, id)
	const setPreference = useSetter(inferredColorPreferenceAtoms, id)
	// Observe the preference now; a member exists once it is read.
	getPreference()
	const dispose = useDisposal()
	onMount(() => {
		onCleanup(subscribeToInferredColorPreference(setPreference))
	})
	onCleanup(() => {
		dispose(inferredColorPreferenceAtoms, id)
	})
	return getPreference
}
