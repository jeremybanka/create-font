import type { Children, Component, SpaElement } from "@atom.io/spa"
import { jsx } from "@atom.io/spa/jsx-runtime"
import type { RootStore } from "atom.io/internal"

import {
	flushMountedRoots as settle,
	type MountedRoot,
	mountRoot,
} from "../packages/create-art/editor/src/mount-root.ts"

const roots = new WeakMap<Element, MountedRoot>()

/** Describe an element without JSX, as `createElement` would. */
export function h<P extends object>(
	type: string | Component<P>,
	props?: (P & { key?: string | number }) | null,
	...children: Children[]
): SpaElement {
	const next: Record<string, unknown> = { ...props }
	if (children.length === 1) next["children"] = children[0]
	else if (children.length > 1) next["children"] = children
	return jsx(type as string | Component, next)
}

/**
 * Run `callback`, then apply every pending update and effect synchronously.
 * An asynchronous callback is awaited first.
 */
export function act<T>(callback: () => Promise<T>): Promise<T>
export function act<T>(callback: () => T): T
export function act<T>(callback: () => T | Promise<T>): T | Promise<T> {
	const result = callback()
	if (result instanceof Promise)
		return result.then(async (value) => {
			settle()
			await Promise.resolve()
			settle()
			return value
		})
	settle()
	return result
}

/** Mount, update, or (with `null`) unmount the content of `host`. */
export function render(
	node: Children,
	host: Element,
	options: { readonly store?: RootStore } = {},
): void {
	const mounted = roots.get(host)
	if (node === null) {
		if (mounted === undefined) return
		roots.delete(host)
		mounted.dispose()
		settle()
		return
	}
	if (mounted === undefined) roots.set(host, mountRoot(host, node, options))
	else mounted.update(node)
	settle()
}
