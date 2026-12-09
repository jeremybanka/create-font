/* eslint-disable lasertag/render-tag-with-own-name -- This compatibility adapter delegates DOM ownership to the shared TooltipButton. */
import {
	omitProps,
	TooltipButton as SharedTooltipButton,
	type TooltipButtonProps as SharedTooltipButtonProps,
} from "@create-art/editor"
import type { SpaElement } from "@atom.io/spa"
import type { Ref } from "@atom.io/spa/jsx-runtime"

import {
	ariaKeyShortcut,
	formatHotkey,
	type Hotkey,
} from "./editor-tools-and-hotkeys.ts"

type TooltipButtonProps = Omit<SharedTooltipButtonProps, "shortcut"> &
	Readonly<{
		buttonRef?: Ref<HTMLButtonElement>
		description: string
		disabled?: boolean
		disabledReason?: string | undefined
		hotkey?: Hotkey
		label: string
	}>

export function TooltipButton(props: TooltipButtonProps): SpaElement {
	return (
		<SharedTooltipButton
			{...omitProps(props, "children", "hotkey", "key")}
			disabled={props.disabled ?? false}
			placement={props.placement ?? "right"}
			{...(props.hotkey === undefined
				? {}
				: {
						shortcut: {
							ariaKeyShortcuts: ariaKeyShortcut(props.hotkey),
							keycaps: formatHotkey(props.hotkey),
						},
					})}
		>
			{props.children}
		</SharedTooltipButton>
	)
}
