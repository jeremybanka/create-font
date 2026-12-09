import {
	autoUpdate,
	computePosition,
	flip,
	offset,
	shift,
	type Placement,
} from "@floating-ui/dom"
import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import type { JSX, Ref } from "@atom.io/spa/jsx-runtime"
import { atomFamily } from "atom.io"

import { omitProps, styleString } from "./jsx-utils.ts"

import css from "./TooltipButton.module.css"
import {
	INITIAL_TOOLTIP_INTENT,
	nextTooltipIntent,
	tooltipWantsToOpen,
	type TooltipIntentState,
	type TooltipIntentEvent,
} from "./tooltip-interaction.ts"

const TOOLTIP_OPEN_DELAY = 480

export interface TooltipShortcut {
	readonly ariaKeyShortcuts: string
	readonly keycaps: readonly string[]
}

export type TooltipButtonProps = Omit<
	JSX.IntrinsicElements["button"],
	"aria-label" | "disabled" | "ref" | "title"
> &
	Readonly<{
		buttonRef?: Ref<HTMLButtonElement>
		description: string
		disabled?: boolean
		disabledReason?: string | undefined
		label: string
		placement?: Placement
		shortcut?: TooltipShortcut
	}>

export const tooltipIntentAtoms = atomFamily<TooltipIntentState, string>({
	key: "tooltipIntent",
	default: INITIAL_TOOLTIP_INTENT,
})
export const tooltipVisibleAtoms = atomFamily<boolean, string>({
	key: "tooltipVisible",
	default: false,
})
export const tooltipPositionAtoms = atomFamily<
	Readonly<{ left: number; top: number }> | null,
	string
>({
	key: "tooltipPosition",
	default: null,
})

/**
 * An icon-friendly button whose accessible name, explanation, shortcut, and
 * disabled reason stay available without consuming permanent toolbar space.
 */
export function TooltipButton(props: TooltipButtonProps): SpaElement {
	const id = `tooltip-${useId()}`
	let buttonElement: HTMLButtonElement | null = null
	let tooltipElement: HTMLElement | null = null
	const getIntent = useGetter(tooltipIntentAtoms, id)
	const setIntent = useSetter(tooltipIntentAtoms, id)
	const getVisible = useGetter(tooltipVisibleAtoms, id)
	const setVisible = useSetter(tooltipVisibleAtoms, id)
	const getPosition = useGetter(tooltipPositionAtoms, id)
	const setPosition = useSetter(tooltipPositionAtoms, id)
	// Members exist once read; disposal reports one that was never created.
	getIntent()
	getVisible()
	getPosition()
	const dispose = useDisposal()
	let disposed = false
	onCleanup(() => {
		disposed = true
		dispose(tooltipIntentAtoms, id)
		dispose(tooltipVisibleAtoms, id)
		dispose(tooltipPositionAtoms, id)
	})
	const disabled = (): boolean => props.disabled ?? false
	const explainedDisabled = (): boolean =>
		disabled() && props.disabledReason !== undefined
	const wantsToOpen = (): boolean =>
		tooltipWantsToOpen(
			getIntent(),
			disabled() && props.disabledReason === undefined,
		)
	const dispatch = (event: TooltipIntentEvent): void => {
		setIntent((current) => nextTooltipIntent(current, event))
	}

	// A control disabled without a reason forgets the intent that preceded it.
	onCommit(
		() => disabled() && !explainedDisabled(),
		(unexplained) => {
			if (!unexplained) return
			dispatch("disable")
			setVisible(false)
		},
	)

	onCommit(wantsToOpen, (wants) => {
		if (wants) return
		setVisible(false)
		setPosition(null)
	})

	onCommit(
		() => wantsToOpen() && !getVisible(),
		(pending) => {
			if (!pending) return
			const timeout = window.setTimeout(
				() => setVisible(true),
				TOOLTIP_OPEN_DELAY,
			)
			return () => window.clearTimeout(timeout)
		},
	)

	onCommit(getVisible, (visible) => {
		if (!visible) return
		const dismissOnEscape = (event: KeyboardEvent): void => {
			if (event.key !== "Escape") return
			dispatch("escape")
			setVisible(false)
		}
		window.addEventListener("keydown", dismissOnEscape)
		return () => window.removeEventListener("keydown", dismissOnEscape)
	})

	onCommit(
		() => (getVisible() ? (props.placement ?? "right") : null),
		(placement) => {
			const trigger = buttonElement
			const tooltip = tooltipElement
			if (placement === null || trigger === null || tooltip === null) return
			try {
				tooltip.showPopover()
			} catch {
				// A browser may already have promoted this manually managed popover.
			}
			const update = (): void => {
				void computePosition(trigger, tooltip, {
					middleware: [offset(9), flip({ padding: 8 }), shift({ padding: 8 })],
					placement,
					strategy: "fixed",
				}).then(({ x, y }) => {
					if (!disposed) setPosition({ left: x, top: y })
				})
			}
			const stopUpdating = autoUpdate(trigger, tooltip, update)
			return () => {
				stopUpdating()
				try {
					tooltip.hidePopover()
				} catch {
					// Removing a popover from the document also closes it.
				}
			}
		},
	)

	return (
		<tooltip-button
			className={css.class}
			data-disabled-reason={explainedDisabled() ? "true" : "false"}
			role={explainedDisabled() ? "group" : undefined}
			aria-label={
				explainedDisabled() ? `${props.label} unavailable` : undefined
			}
			aria-disabled={explainedDisabled() ? "true" : undefined}
			aria-describedby={explainedDisabled() && getVisible() ? id : undefined}
			tabIndex={explainedDisabled() ? 0 : undefined}
			onPointerEnter={() => dispatch("pointer-enter")}
			onPointerLeave={() => dispatch("pointer-leave")}
			onFocusIn={() => {
				if (explainedDisabled()) dispatch("focus")
			}}
			onFocusOut={() => {
				if (explainedDisabled()) dispatch("blur")
			}}
			onKeyDown={(event) => {
				if (!explainedDisabled() || event.key !== "Escape") return
				dispatch("escape")
				setVisible(false)
				event.stopPropagation()
			}}
		>
			<button
				{...omitProps(
					props,
					"buttonRef",
					"children",
					"description",
					"disabledReason",
					"label",
					"placement",
					"shortcut",
				)}
				ref={(node) => {
					buttonElement = node
					props.buttonRef?.(node)
				}}
				type={props.type ?? "button"}
				aria-label={props.label}
				aria-hidden={explainedDisabled() ? "true" : undefined}
				aria-describedby={getVisible() ? id : props["aria-describedby"]}
				aria-keyshortcuts={
					props.shortcut?.ariaKeyShortcuts ?? props["aria-keyshortcuts"]
				}
				title={explainedDisabled() ? props.disabledReason : undefined}
				disabled={disabled()}
				onFocus={(event) => {
					dispatch("focus")
					props.onFocus?.(event)
				}}
				onBlur={(event) => {
					dispatch("blur")
					props.onBlur?.(event)
				}}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						dispatch("escape")
						setVisible(false)
						event.stopPropagation()
						return
					}
					props.onKeyDown?.(event)
				}}
				onClick={(event) => {
					dispatch("activate")
					setVisible(false)
					props.onClick?.(event)
				}}
			>
				{props.children}
			</button>
			{getVisible() ? (
				<tooltip-popover
					ref={(node) => {
						tooltipElement = node
					}}
					id={id}
					role="tooltip"
					popover="manual"
					data-positioned={getPosition() === null ? "false" : "true"}
					style={styleString(getPosition() ?? {})}
				>
					<strong aria-hidden="true">{props.label}</strong>
					<span>
						{explainedDisabled() ? props.disabledReason : props.description}
					</span>
					{props.shortcut === undefined ||
					props.shortcut.keycaps.length === 0 ? null : (
						<shortcut-keycaps aria-hidden="true">
							{props.shortcut.keycaps.map((keycap) => (
								<kbd key={keycap}>{keycap}</kbd>
							))}
						</shortcut-keycaps>
					)}
				</tooltip-popover>
			) : null}
		</tooltip-button>
	)
}
