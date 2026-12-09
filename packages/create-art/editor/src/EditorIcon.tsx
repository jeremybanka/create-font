import type { SpaElement } from "@atom.io/spa"

import css from "./EditorIcon.module.css"
import {
	AlignCenterVerticallyIcon,
	CircleIcon,
	CursorArrowIcon,
	DotFilledIcon,
	DoubleArrowLeftIcon,
	DoubleArrowRightIcon,
	Half2Icon,
	HobbyKnifeIcon,
	Link1Icon,
	LinkBreak1Icon,
	Pencil1Icon,
	PlusIcon,
	ShuffleIcon,
	SquareIcon,
	StarIcon,
	TransformIcon,
} from "./icons.ts"

export type EditorIconName = keyof typeof EDITOR_ICONS

const EDITOR_ICONS = {
	AlignCenterVerticallyIcon,
	CursorArrowIcon,
	DotFilledIcon,
	Half2Icon,
	HobbyKnifeIcon,
	Link1Icon,
	LinkBreak1Icon,
	Pencil1Icon,
	PlusIcon,
	CircleIcon,
	DoubleArrowLeftIcon,
	DoubleArrowRightIcon,
	ShuffleIcon,
	StarIcon,
	SquareIcon,
	TransformIcon,
} as const

export function EditorIcon(props: {
	readonly name: EditorIconName
}): SpaElement {
	return (
		<editor-icon className={css.class}>
			{[EDITOR_ICONS[props.name]].map((Icon) => (
				<Icon key={props.name} aria-hidden="true" />
			))}
		</editor-icon>
	)
}
