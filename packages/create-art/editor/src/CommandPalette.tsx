import type { SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"

import {
	filterPaletteCommands,
	nextCommandId,
	type PaletteCommand,
} from "./command-palette.ts"
import {
	HOTBAR_COMMAND_MIME,
	HOTBAR_KEYS,
	hotbarSlotIndexForKeyboardEvent,
} from "./command-assignment.ts"
import css from "./CommandPalette.module.css"
import { scrollActiveDescendantIntoView } from "./active-descendant-scroll.ts"
import { EditorIcon } from "./EditorIcon.tsx"
import {
	ArrowDownIcon,
	ArrowUpIcon,
	EnterIcon,
	MagnifyingGlassIcon,
} from "./icons.ts"
import { IS_MAC_LIKE, MOD_KEY_LABEL } from "./platform.ts"

const svg = {
	ArrowDown: ArrowDownIcon,
	ArrowUp: ArrowUpIcon,
	Enter: EnterIcon,
	MagnifyingGlass: MagnifyingGlassIcon,
}

export interface CommandPaletteProps {
	readonly commands: readonly PaletteCommand[]
	readonly onCancel: () => void
	readonly onExecute: (command: PaletteCommand) => void
	readonly onAssign: (command: PaletteCommand, slotIndex: number) => void
}

export const commandPaletteQueryAtoms = atomFamily<string, string>({
	key: "commandPaletteQuery",
	default: "",
})
/** The highlighted command; `undefined` until the palette is first navigated. */
export const commandPaletteActiveIdAtoms = atomFamily<
	string | null | undefined,
	string
>({
	key: "commandPaletteActiveId",
	default: undefined,
})
/** The command waiting for a hotbar key, by id. */
export const commandPaletteAssignmentIdAtoms = atomFamily<
	string | null,
	string
>({
	key: "commandPaletteAssignmentId",
	default: null,
})
/** Counts keyboard requests to bring the active command into view. */
export const commandPaletteScrollRequestAtoms = atomFamily<number, string>({
	key: "commandPaletteScrollRequest",
	default: 0,
})

export function CommandPalette(props: CommandPaletteProps): SpaElement {
	const id = useId()
	const getQuery = useGetter(commandPaletteQueryAtoms, id)
	const setQuery = useSetter(commandPaletteQueryAtoms, id)
	const getActiveId = useGetter(commandPaletteActiveIdAtoms, id)
	const setActiveId = useSetter(commandPaletteActiveIdAtoms, id)
	const getAssignmentId = useGetter(commandPaletteAssignmentIdAtoms, id)
	const setAssignmentId = useSetter(commandPaletteAssignmentIdAtoms, id)
	const getScrollRequest = useGetter(commandPaletteScrollRequestAtoms, id)
	const setScrollRequest = useSetter(commandPaletteScrollRequestAtoms, id)
	const dispose = useDisposal()
	onCleanup(() => {
		dispose(commandPaletteQueryAtoms, id)
		dispose(commandPaletteActiveIdAtoms, id)
		dispose(commandPaletteAssignmentIdAtoms, id)
		dispose(commandPaletteScrollRequestAtoms, id)
	})
	let input: HTMLInputElement | null = null
	let results: HTMLElement | null = null
	const firstActiveId = nextCommandId(props.commands, null, 1)

	const filteredCommands = (): readonly PaletteCommand[] =>
		filterPaletteCommands(props.commands, getQuery())
	const activeId = (): string | null => {
		const chosen = getActiveId()
		return chosen === undefined ? firstActiveId : chosen
	}
	const activeCommand = (): PaletteCommand | undefined =>
		filteredCommands().find((command) => command.id === activeId())
	const assignmentCommand = (): PaletteCommand | undefined => {
		const assignmentId = getAssignmentId()
		return assignmentId === null
			? undefined
			: props.commands.find((command) => command.id === assignmentId)
	}

	onMount(() => {
		const frame = requestAnimationFrame(() => {
			input?.focus()
			input?.select()
		})
		onCleanup(() => cancelAnimationFrame(frame))
	})

	// Keyboard navigation scrolls once the option it moved to is in the list.
	onCommit(getScrollRequest, (request) => {
		const target = activeId()
		if (request === 0 || target === null) return
		scrollActiveDescendantIntoView(
			results,
			document.getElementById(`command-${target}`),
		)
	})

	const activate = (nextId: string | null): void => {
		setActiveId(nextId)
		if (nextId !== null) setScrollRequest((request) => request + 1)
	}
	const updateQuery = (value: string): void => {
		setQuery(value)
		if (results !== null) results.scrollTop = 0
		activate(
			nextCommandId(filterPaletteCommands(props.commands, value), null, 1),
		)
	}
	const execute = (command: PaletteCommand | undefined): void => {
		if (command === undefined || command.disabled) return
		props.onExecute(command)
	}
	const handleKeyDown = (event: KeyboardEvent): void => {
		const assigning = assignmentCommand()
		if (assigning !== undefined) {
			event.preventDefault()
			if (event.key === "Escape") {
				setAssignmentId(null)
				return
			}
			const slotIndex = hotbarSlotIndexForKeyboardEvent(event)
			if (slotIndex !== null) props.onAssign(assigning, slotIndex)
			return
		}
		if (event.key === "Escape") {
			event.preventDefault()
			props.onCancel()
			return
		}
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault()
			activate(
				nextCommandId(
					filteredCommands(),
					activeId(),
					event.key === "ArrowDown" ? 1 : -1,
				),
			)
			return
		}
		if (event.key === "Enter") {
			event.preventDefault()
			const mod = IS_MAC_LIKE
				? event.metaKey && !event.ctrlKey
				: event.ctrlKey && !event.metaKey
			const command = activeCommand()
			if (mod && !event.shiftKey && !event.altKey) {
				if (command !== undefined) setAssignmentId(command.id)
			} else {
				execute(command)
			}
		}
	}

	return (
		<command-palette
			className={css.class}
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) props.onCancel()
			}}
		>
			<command-palette-dialog role="dialog" aria-label="Command Palette">
				<command-search>
					<svg.MagnifyingGlass aria-hidden="true" />
					<input
						ref={(node) => {
							input = node
						}}
						role="combobox"
						aria-label="Search commands"
						aria-autocomplete="list"
						aria-expanded="true"
						aria-controls="command-palette-results"
						aria-activedescendant={
							activeCommand() === undefined
								? undefined
								: `command-${activeCommand()?.id}`
						}
						value={getQuery()}
						placeholder="Type a command"
						autocomplete="off"
						onInput={(event) => updateQuery(event.currentTarget.value)}
						onKeyDown={handleKeyDown}
					/>
					<kbd>Esc</kbd>
				</command-search>
				{assignmentCommand() === undefined ? null : (
					<command-assignment role="status">
						<strong>Assign {assignmentCommand()?.displayName}</strong>
						<span>Press a hotbar key</span>
						<hotbar-key-list aria-hidden="true">
							{HOTBAR_KEYS.map((key) => (
								<kbd key={key}>{key}</kbd>
							))}
						</hotbar-key-list>
					</command-assignment>
				)}
				<command-results
					ref={(node) => {
						results = node
					}}
					id="command-palette-results"
					role="listbox"
					aria-hidden={assignmentCommand() === undefined ? undefined : "true"}
				>
					{filteredCommands().length === 0 ? (
						<command-empty>No matching commands</command-empty>
					) : (
						filteredCommands().map((command) => (
							<button
								key={command.id}
								id={`command-${command.id}`}
								type="button"
								role="option"
								aria-selected={command.id === activeId()}
								aria-checked={command.checked}
								aria-disabled={command.disabled}
								draggable
								onMouseEnter={() => setActiveId(command.id)}
								onDragStart={(event) => {
									if (event.dataTransfer === null) return
									event.dataTransfer.effectAllowed = "copy"
									event.dataTransfer.setData(HOTBAR_COMMAND_MIME, command.id)
								}}
								onClick={() => execute(command)}
							>
								<command-icon aria-hidden="true">
									<EditorIcon name={command.icon} />
								</command-icon>
								<command-name>
									<span>{command.displayName}</span>
									<small>{command.category}</small>
								</command-name>
								{command.disabled ? (
									<small>{command.disabledReason ?? "Unavailable"}</small>
								) : command.status !== undefined ? (
									<small>{command.status}</small>
								) : command.shortcut === undefined ? null : (
									<kbd>{command.shortcut}</kbd>
								)}
							</button>
						))
					)}
				</command-results>
				<command-hint>
					<span>
						<svg.Enter aria-hidden="true" />
						{MOD_KEY_LABEL}+Enter Assign
					</span>
					<span>
						<svg.ArrowUp aria-hidden="true" />
						<svg.ArrowDown aria-hidden="true" />
						Navigate
					</span>
					<span>
						<svg.Enter aria-hidden="true" />
						Run command
					</span>
				</command-hint>
			</command-palette-dialog>
		</command-palette>
	)
}
