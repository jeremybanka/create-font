import type { SpaElement } from "@atom.io/spa"
import type { JSX } from "@atom.io/spa/jsx-runtime"

import css from "./AppAnchor.module.css"
import type { Pathname } from "./routing.ts"

export type AppAnchorProps = Omit<JSX.IntrinsicElements["a"], "href"> & {
	readonly href: Pathname
}

export function AppAnchor(props: AppAnchorProps): SpaElement {
	return (
		<app-anchor className={css.class}>
			<a {...props} />
		</app-anchor>
	)
}
