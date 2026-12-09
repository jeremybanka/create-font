import type { Children, RootOptions } from "@atom.io/spa"
import { render, useGetter } from "@atom.io/spa"
import type { RegularAtomFamilyToken } from "atom.io"
import type { RootStore } from "atom.io/internal"
import {
	createRegularAtomFamily,
	disposeFromStore,
	findInStore,
	IMPLICIT,
	setIntoStore,
} from "atom.io/internal"

/** Boxing keeps functions opaque to atom.io's setter protocol. */
type Content = { readonly value: Children }

const contentFamilies = new WeakMap<
	RootStore,
	RegularAtomFamilyToken<Content, number>
>()
let serial = 0
const live = new Set<() => void>()

/**
 * Apply the pending updates of every root mounted here, synchronously. Tests
 * use this to observe a root they did not mount themselves.
 */
export function flushMountedRoots(): void {
	// A write made while one root flushes can schedule work in another.
	for (let pass = 0; pass < 3; pass++) for (const flush of [...live]) flush()
}

export interface MountedRoot {
	/** Replace the root content. Matching types and keys keep their instances. */
	update(content: Children): void
	/** Apply pending updates synchronously. */
	flush(): void
	dispose(): void
}

/**
 * Mount content that an embedding page can later replace. A root runs its
 * setup once, so the content lives in an atom of the root's store and the root
 * renders whatever that atom holds.
 */
export function mountRoot(
	host: Element,
	content: Children,
	options: RootOptions = {},
): MountedRoot {
	const store = options.store ?? IMPLICIT.STORE
	let family = contentFamilies.get(store)
	if (family === undefined) {
		family = createRegularAtomFamily<Content, number, never>(store, {
			key: "mountedRootContent",
			default: { value: null },
		})
		contentFamilies.set(store, family)
	}
	const token = findInStore(store, family, serial++)
	setIntoStore(store, token, { value: content })
	const root = render(
		() => {
			const getContent = useGetter(token)
			return () => getContent().value
		},
		host,
		options,
	)
	const flush = (): void => root.flush()
	live.add(flush)
	let mounted = true
	return {
		update(next) {
			if (!mounted) throw new Error("Cannot update a disposed root.")
			setIntoStore(store, token, { value: next })
		},
		flush,
		dispose() {
			if (!mounted) return
			mounted = false
			live.delete(flush)
			try {
				root.dispose()
			} finally {
				disposeFromStore(store, token)
			}
		},
	}
}
