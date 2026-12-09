import {
	refreshWorkingComparison,
	type CommitSourceUnitsInput,
	type CommitSourceUnitsResult,
	type ReadSourceComparisonInput,
	type SourceChangeGroup,
	type SourceComparison,
} from "@create-art/source-rpc"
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
import type { SourceReviewController } from "@create-art/editor"
import { atomFamily } from "atom.io"
import { seekInStore } from "atom.io/internal"

export type DesignSourceReviewChange = SourceChangeGroup
export type DesignSourceReviewController =
	SourceReviewController<SourceChangeGroup>

export interface DesignVersionControlSession {
	commitUnits(input: CommitSourceUnitsInput): Promise<CommitSourceUnitsResult>
	readComparison(input: ReadSourceComparisonInput): Promise<SourceComparison>
	subscribeSourceChange(listener: () => void): () => void
}

/** @internal Used by implementation tests. */
export interface DesignVersionControlStore {
	controller(): DesignSourceReviewController
	start(): () => void
	subscribe(
		listener: (controller: DesignSourceReviewController) => void,
	): () => void
}

type ControllerState = Readonly<{
	comparison?: SourceComparison
	error?: string
	loading: boolean
}>

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}

function comparisonError(error: unknown): string {
	return `Unable to compare source changes. ${errorMessage(error)} Check that this workspace is in a Git repository with an initial commit, then retry.`
}

/**
 * Owns the asynchronous review state independently of the renderer. Sequence guards
 * keep late ref responses from replacing newer comparisons, and source events
 * refresh only the live working-source selection.
 */
/** @internal Used by implementation tests. */
export function createDesignVersionControlStore(
	session: DesignVersionControlSession,
): DesignVersionControlStore {
	let state: ControllerState = { loading: true }
	let selection: ReadSourceComparisonInput = { baseRef: "HEAD" }
	let requestSequence = 0
	const listeners = new Set<
		(controller: DesignSourceReviewController) => void
	>()

	const snapshot = (): DesignSourceReviewController => ({
		...state,
		onCommit: commit,
		onCompare: compare,
	})
	const publish = (next: ControllerState): void => {
		state = next
		const controller = snapshot()
		for (const listener of listeners) listener(controller)
	}
	const retainComparison = (
		next: Readonly<{ error?: string; loading: boolean }>,
	): ControllerState => ({
		...(state.comparison === undefined ? {} : { comparison: state.comparison }),
		...next,
	})

	async function load(baseRef: string, targetRef?: string): Promise<void> {
		selection = {
			baseRef,
			...(targetRef === undefined ? {} : { targetRef }),
		}
		const sequence = ++requestSequence
		publish(retainComparison({ loading: true }))
		try {
			const comparison = await session.readComparison(selection)
			if (sequence !== requestSequence) return
			publish({ comparison, loading: false })
		} catch (error) {
			if (sequence !== requestSequence) return
			publish(
				retainComparison({ error: comparisonError(error), loading: false }),
			)
			throw error
		}
	}

	async function compare(baseRef: string, targetRef?: string): Promise<void> {
		try {
			await load(baseRef, targetRef)
		} catch {
			// The controller state presents the actionable comparison error. Keeping
			// this promise fulfilled avoids an unhandled rejection from a button click.
		}
	}

	async function commit(
		request: Parameters<DesignSourceReviewController["onCommit"]>[0],
	): Promise<void> {
		if (request.paths.length === 0)
			throw new Error("Select at least one complete source group.")
		const sequence = ++requestSequence
		try {
			const result = await session.commitUnits({
				...request,
				paths: request.paths as [string, ...string[]],
			})
			if (sequence !== requestSequence) return
			publish({ comparison: result.comparison, loading: false })
		} catch (error) {
			// A stale optimistic identity is recoverable. Refresh the live rows while
			// the shared surface keeps the nominated groups and message in its dialog.
			await refreshWorkingComparison(selection, load).catch(() => undefined)
			throw new Error(errorMessage(error))
		}
	}

	return {
		controller: snapshot,
		start() {
			const unsubscribe = session.subscribeSourceChange(() => {
				void refreshWorkingComparison(selection, load).catch(() => undefined)
			})
			void load("HEAD").catch(() => undefined)
			return unsubscribe
		},
		subscribe(listener) {
			listeners.add(listener)
			return () => listeners.delete(listener)
		},
	}
}

/** The review controller published for one `useDesignVersionControl` caller. */
export const designVersionControlControllerAtoms = atomFamily<
	DesignSourceReviewController | undefined,
	string
>({
	key: "designVersionControlController",
	default: undefined,
})

/**
 * Setup helper: call once while a component is set up. `session` is tracked,
 * so the review store is replaced when it returns another session. The
 * returned accessor is tracked inside JSX.
 */
export function useDesignVersionControl(
	session: () => DesignVersionControlSession | undefined,
): Accessor<DesignSourceReviewController | undefined> {
	const id = useId()
	const getController = useGetter(designVersionControlControllerAtoms, id)
	const setController = useSetter(designVersionControlControllerAtoms, id)
	// A member exists once it has been read; disposing one the caller never
	// read is reported as an error, so it is looked for first.
	const store = useStore()
	const dispose = useDisposal()
	let disposed = false
	onCleanup(() => {
		disposed = true
		if (
			seekInStore(store, designVersionControlControllerAtoms, id) !== undefined
		)
			dispose(designVersionControlControllerAtoms, id)
	})
	const publish = (
		controller: DesignSourceReviewController | undefined,
	): void => {
		// A comparison that settles late must not recreate the disposed member.
		if (!disposed) setController(controller)
	}

	onCommit(session, (current) => {
		if (current === undefined) {
			publish(undefined)
			return
		}
		const store = createDesignVersionControlStore(current)
		publish(store.controller())
		const unsubscribeState = store.subscribe(publish)
		const stop = store.start()
		return () => {
			stop()
			unsubscribeState()
		}
	})

	return getController
}
