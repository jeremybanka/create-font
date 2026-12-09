import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"

import {
	assignHotbarSlot,
	HOTBAR_COMMAND_MIME,
	HOTBAR_KEYS,
	hotbarSlotIndexForKeyboardEvent,
	swapHotbarSlots,
	type HotbarKind,
	type HotbarSlots,
} from "./command-assignment.ts"
import css from "./ActionHotbar.module.css"
import { EditorIcon } from "./EditorIcon.tsx"
import type { PaletteCommand } from "./command-palette.ts"
import { PlusIcon } from "./icons.ts"
import { ALT_KEY_LABEL } from "./platform.ts"
import { TooltipButton } from "./TooltipButton.tsx"

const svg = {
	Plus: PlusIcon,
}

const HOTBAR_SLOT_MIME = "application/x-create-art-hotbar-slot"

export interface ActionHotbarProps {
	readonly alternateSlots: HotbarSlots
	readonly commands: readonly PaletteCommand[]
	readonly enabled: boolean
	readonly paletteOpen: boolean
	readonly slots: HotbarSlots
	readonly onAlternateAssignCommand: (
		commandId: string,
		slotIndex: number,
	) => void
	readonly onAlternateSlotsChange: (slots: HotbarSlots) => void
	readonly onAssignCommand: (commandId: string, slotIndex: number) => void
	readonly onOpenCommands: () => void
	readonly onSlotsChange: (slots: HotbarSlots) => void
}

/** Whether one hotbar group is showing its alternate (Alt) bar. */
export const actionHotbarAlternateActiveAtoms = atomFamily<boolean, string>({
	key: "actionHotbarAlternateActive",
	default: false,
})

function isEditableTarget(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLInputElement ||
		target instanceof HTMLTextAreaElement ||
		target instanceof HTMLSelectElement ||
		(target instanceof HTMLElement && target.isContentEditable)
	)
}

export function ActionHotbar(props: ActionHotbarProps): SpaElement {
	const id = useId()
	const getAlternateActive = useGetter(actionHotbarAlternateActiveAtoms, id)
	const setAlternateActive = useSetter(actionHotbarAlternateActiveAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => dispose(actionHotbarAlternateActiveAtoms, id))

	onMount(() => {
		const pressedAltCodes = new Set<string>()
		const reset = (): void => {
			pressedAltCodes.clear()
			setAlternateActive(false)
		}
		const handleModifierKeyDown = (event: KeyboardEvent): void => {
			if (event.key === "Alt") {
				pressedAltCodes.add(event.code || "Alt")
				setAlternateActive(true)
			} else if (!event.altKey && pressedAltCodes.size > 0) {
				reset()
			}
		}
		const handleModifierKeyUp = (event: KeyboardEvent): void => {
			if (event.key !== "Alt") return
			pressedAltCodes.delete(event.code || "Alt")
			if (pressedAltCodes.size === 0 || !event.altKey) reset()
		}
		const handleVisibilityChange = (): void => {
			if (document.visibilityState !== "visible") reset()
		}
		// Props are read when a key arrives, so they are current.
		const handleKeyDown = (event: KeyboardEvent): void => {
			if (!props.enabled || isEditableTarget(event.target)) return
			const kind: HotbarKind = event.altKey ? "alternate" : "primary"
			const index = hotbarSlotIndexForKeyboardEvent(event, kind)
			if (index === null) return
			const commandId =
				kind === "alternate" ? props.alternateSlots[index] : props.slots[index]
			if (commandId === null || commandId === undefined) return
			const command = props.commands.find(
				(candidate) => candidate.id === commandId,
			)
			if (command === undefined) return
			event.preventDefault()
			if (!command.disabled) command.do()
		}
		window.addEventListener("keydown", handleModifierKeyDown)
		window.addEventListener("keyup", handleModifierKeyUp)
		window.addEventListener("blur", reset)
		document.addEventListener("visibilitychange", handleVisibilityChange)
		window.addEventListener("keydown", handleKeyDown)
		onCleanup(() => {
			window.removeEventListener("keydown", handleModifierKeyDown)
			window.removeEventListener("keyup", handleModifierKeyUp)
			window.removeEventListener("blur", reset)
			document.removeEventListener("visibilitychange", handleVisibilityChange)
			window.removeEventListener("keydown", handleKeyDown)
		})
	})

	const slotsOf = (kind: HotbarKind): HotbarSlots =>
		kind === "alternate" ? props.alternateSlots : props.slots
	const changeSlots = (kind: HotbarKind, next: HotbarSlots): void => {
		if (kind === "alternate") props.onAlternateSlotsChange(next)
		else props.onSlotsChange(next)
	}

	const dropIntoSlot = (
		event: DragEvent,
		kind: HotbarKind,
		slotIndex: number,
	): void => {
		event.preventDefault()
		const commandId = event.dataTransfer?.getData(HOTBAR_COMMAND_MIME) ?? ""
		if (commandId.length > 0) {
			if (kind === "alternate")
				props.onAlternateAssignCommand(commandId, slotIndex)
			else props.onAssignCommand(commandId, slotIndex)
			return
		}
		const [sourceKind, sourceIndexValue] = (
			event.dataTransfer?.getData(HOTBAR_SLOT_MIME) ?? ""
		).split(":")
		const sourceIndex = Number(sourceIndexValue)
		if (!Number.isInteger(sourceIndex)) return
		const targetSlots = slotsOf(kind)
		if (sourceKind === kind) {
			changeSlots(kind, swapHotbarSlots(targetSlots, sourceIndex, slotIndex))
			return
		}
		const sourceSlots = slotsOf(
			sourceKind === "alternate" ? "alternate" : "primary",
		)
		const sourceCommandId = sourceSlots[sourceIndex]
		if (sourceCommandId === null || sourceCommandId === undefined) return
		// Cross-bar dragging deliberately copies. It never clears or reorders the
		// source bar, keeping the two persisted layouts independent.
		changeSlots(kind, assignHotbarSlot(targetSlots, slotIndex, sourceCommandId))
	}

	const renderHotbar = (kind: HotbarKind) => (
		<action-hotbar
			className={css.class}
			aria-label={
				kind === "alternate" ? "Alternate action hotbar" : "Action hotbar"
			}
			aria-hidden={
				kind === "alternate" && !getAlternateActive() ? "true" : undefined
			}
			data-hotbar-kind={kind}
			data-visible={
				kind === "alternate" && getAlternateActive() ? "true" : undefined
			}
			inert={kind === "alternate" && !getAlternateActive()}
		>
			{HOTBAR_KEYS.map((key, index) => {
				const commandId = slotsOf(kind)[index]
				const command = props.commands.find(
					(candidate) => candidate.id === commandId,
				)
				const altLabel = kind === "alternate" ? `${ALT_KEY_LABEL}+` : ""
				const shortcut = {
					ariaKeyShortcuts: kind === "alternate" ? `Alt+${key}` : key,
					keycaps: kind === "alternate" ? [ALT_KEY_LABEL, key] : [key],
				}
				return (
					<hotbar-slot
						key={key}
						data-empty={command === undefined ? "true" : "false"}
						draggable={command !== undefined}
						onContextMenu={(event) => {
							event.preventDefault()
							changeSlots(kind, assignHotbarSlot(slotsOf(kind), index, null))
						}}
						onDragStart={(event) => {
							if (command === undefined || event.dataTransfer === null) return
							event.dataTransfer.effectAllowed = "move"
							event.dataTransfer.setData(HOTBAR_SLOT_MIME, `${kind}:${index}`)
						}}
						onDragOver={(event) => {
							event.preventDefault()
							if (event.dataTransfer !== null) {
								event.dataTransfer.dropEffect =
									event.dataTransfer.types.includes(HOTBAR_COMMAND_MIME)
										? "copy"
										: "move"
							}
						}}
						onDrop={(event) => dropIntoSlot(event, kind, index)}
					>
						{command === undefined ? (
							<TooltipButton
								label={`Assign ${kind === "alternate" ? "alternate " : ""}hotbar slot ${altLabel}${key}`}
								description={
									kind === "alternate"
										? `Open the Command Palette, hold ${ALT_KEY_LABEL}, then drag a command here.`
										: "Open the Command Palette, then drag a command here or press Mod+Enter and choose this key."
								}
								shortcut={shortcut}
								placement="top"
								onClick={() => props.onOpenCommands()}
							>
								<svg.Plus aria-hidden="true" />
							</TooltipButton>
						) : (
							<TooltipButton
								label={command.displayName}
								description={`${command.disabledReason ?? command.description ?? command.category} Assigned to ${altLabel}${key}${command.shortcut === undefined ? "" : `; also ${command.shortcut}`}. Right-click to clear.`}
								shortcut={shortcut}
								placement="top"
								aria-pressed={command.checked}
								aria-disabled={command.disabled}
								data-disabled={command.disabled ? "true" : "false"}
								onClick={() => {
									if (!command.disabled) command.do()
								}}
							>
								<EditorIcon name={command.icon} />
							</TooltipButton>
						)}
						<kbd aria-hidden="true">{key}</kbd>
					</hotbar-slot>
				)
			})}
		</action-hotbar>
	)

	return (
		<action-hotbar-group
			className={css.class}
			data-alternate-active={getAlternateActive() ? "true" : "false"}
			data-palette-open={props.paletteOpen ? "true" : "false"}
		>
			{renderHotbar("alternate")}
			{renderHotbar("primary")}
		</action-hotbar-group>
	)
}
