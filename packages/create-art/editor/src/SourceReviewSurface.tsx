import type { Children, SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import { atomFamily } from "atom.io"

import { CheckIcon, Cross2Icon } from "./icons.ts"
import css from "./SourceReviewSurface.module.css"
import { TileButton } from "./TileButton.tsx"
import {
	selectedSourceReviewPaths,
	sourceReviewChangeKey,
	sourceReviewCounts,
	type SourceReviewComparison,
	type SourceReviewCounts,
	type SourceReviewAdapter,
	type SourceReviewChange,
	type SourceReviewController,
} from "./source-review.ts"

const NO_CHANGES: readonly never[] = []

const svg = {
	Check: CheckIcon,
	Cross: Cross2Icon,
}

export interface SourceReviewSurfaceProps<
	Change extends SourceReviewChange = SourceReviewChange,
> {
	readonly controller?: SourceReviewController<Change>
	readonly renderChange?: (change: Change) => Children
	readonly review?: SourceReviewAdapter<Change>
	readonly visualComparison?: Children
}

const NO_SELECTION: ReadonlySet<string> = new Set()

export const sourceReviewBaseRefAtoms = atomFamily<string, string>({
	key: "sourceReviewBaseRef",
	default: "HEAD",
})
export const sourceReviewTargetRefAtoms = atomFamily<string, string>({
	key: "sourceReviewTargetRef",
	default: "",
})
export const sourceReviewCommitOpenAtoms = atomFamily<boolean, string>({
	key: "sourceReviewCommitOpen",
	default: false,
})
export const sourceReviewCommitStepAtoms = atomFamily<
	"select" | "message",
	string
>({
	key: "sourceReviewCommitStep",
	default: "select",
})
/** Keys of the changes nominated for the commit being prepared. */
export const sourceReviewSelectedAtoms = atomFamily<
	ReadonlySet<string>,
	string
>({
	key: "sourceReviewSelected",
	default: NO_SELECTION,
})
export const sourceReviewMessageAtoms = atomFamily<string, string>({
	key: "sourceReviewMessage",
	default: "",
})
export const sourceReviewCommitErrorAtoms = atomFamily<string | null, string>({
	key: "sourceReviewCommitError",
	default: null,
})
export const sourceReviewCommittingAtoms = atomFamily<boolean, string>({
	key: "sourceReviewCommitting",
	default: false,
})

function renderCounts(counts: SourceReviewCounts): Children {
	return (
		<>
			<data value={counts.total}>{counts.total} total</data>
			{counts.added === 0 ? null : (
				<span data-change="added">{counts.added} added</span>
			)}
			{counts.modified === 0 ? null : (
				<span data-change="modified">{counts.modified} modified</span>
			)}
			{counts.deleted === 0 ? null : (
				<span data-change="deleted">{counts.deleted} deleted</span>
			)}
		</>
	)
}

/**
 * Shared comparison, semantic-row, selection, and guarded-commit behavior.
 *
 * Applications wrap this surface in their own registered tile and supply
 * review navigation plus any product-owned visual comparison controls through
 * `review` and `visualComparison`.
 */
export function SourceReviewSurface<Change extends SourceReviewChange>(
	props: SourceReviewSurfaceProps<Change>,
): SpaElement {
	const id = useId()
	const getBaseRef = useGetter(sourceReviewBaseRefAtoms, id)
	const setBaseRef = useSetter(sourceReviewBaseRefAtoms, id)
	const getTargetRef = useGetter(sourceReviewTargetRefAtoms, id)
	const setTargetRef = useSetter(sourceReviewTargetRefAtoms, id)
	const getCommitOpen = useGetter(sourceReviewCommitOpenAtoms, id)
	const setCommitOpen = useSetter(sourceReviewCommitOpenAtoms, id)
	const getStep = useGetter(sourceReviewCommitStepAtoms, id)
	const setStep = useSetter(sourceReviewCommitStepAtoms, id)
	const getSelected = useGetter(sourceReviewSelectedAtoms, id)
	const setSelected = useSetter(sourceReviewSelectedAtoms, id)
	const getMessage = useGetter(sourceReviewMessageAtoms, id)
	const setMessage = useSetter(sourceReviewMessageAtoms, id)
	const getCommitError = useGetter(sourceReviewCommitErrorAtoms, id)
	const setCommitError = useSetter(sourceReviewCommitErrorAtoms, id)
	const getCommitting = useGetter(sourceReviewCommittingAtoms, id)
	const setCommitting = useSetter(sourceReviewCommittingAtoms, id)
	const dispose = useDisposal()
	// The dialog's members exist from setup, so cleanup disposes what it owns.
	getStep()
	getSelected()
	getMessage()
	getCommitError()
	getCommitting()
	let startCommit: HTMLButtonElement | null = null
	let closeCommitButton: HTMLButtonElement | null = null
	let messageField: HTMLTextAreaElement | null = null
	// A commit may settle after this surface is removed; its state is gone then.
	let mounted = true
	onCleanup(() => {
		mounted = false
		dispose(sourceReviewBaseRefAtoms, id)
		dispose(sourceReviewTargetRefAtoms, id)
		dispose(sourceReviewCommitOpenAtoms, id)
		dispose(sourceReviewCommitStepAtoms, id)
		dispose(sourceReviewSelectedAtoms, id)
		dispose(sourceReviewMessageAtoms, id)
		dispose(sourceReviewCommitErrorAtoms, id)
		dispose(sourceReviewCommittingAtoms, id)
	})

	const comparison = (): SourceReviewComparison<Change> | undefined =>
		props.controller?.comparison
	const changes = (): readonly Change[] => comparison()?.changes ?? NO_CHANGES
	const working = (): boolean => comparison()?.target.kind === "working"
	// Only changes still in the comparison count as selected.
	const selectedChanges = (): readonly Change[] =>
		changes().filter((change) =>
			getSelected().has(sourceReviewChangeKey(change)),
		)
	const remaining = (): number => changes().length - selectedChanges().length
	const statusState = (): string => {
		const controller = props.controller
		return controller === undefined
			? "unavailable"
			: controller.loading
				? "loading"
				: controller.error !== undefined
					? "error"
					: comparison() === undefined
						? "idle"
						: changes().length === 0
							? "empty"
							: "ready"
	}
	const statusText = (): string => {
		const controller = props.controller
		const compared = comparison()
		return controller === undefined
			? "Version control is unavailable in this editor session."
			: controller.loading
				? "Loading source changes…"
				: controller.error !== undefined
					? controller.error
					: compared === undefined
						? "No comparison loaded."
						: `${compared.base.label} → ${compared.target.label}`
	}

	// Each step of the open dialog moves focus to its first control.
	onCommit(
		() => (getCommitOpen() ? getStep() : null),
		(step) => {
			if (step === null) return
			const frame = requestAnimationFrame(() => {
				if (step === "select") closeCommitButton?.focus()
				else messageField?.focus()
			})
			return () => cancelAnimationFrame(frame)
		},
	)

	const selectAll = (): void => {
		setSelected(new Set(changes().map(sourceReviewChangeKey)))
	}
	const closeCommit = (): void => {
		setCommitOpen(false)
		requestAnimationFrame(() => startCommit?.focus())
	}
	const openCommit = (): void => {
		selectAll()
		setStep("select")
		setCommitError(null)
		setCommitOpen(true)
	}
	const commit = (): void => {
		const compared = comparison()
		if (compared === undefined) return
		setCommitting(true)
		setCommitError(null)
		void props.controller
			?.onCommit({
				expectedComparisonIdentity: compared.identity,
				message: getMessage(),
				paths: selectedSourceReviewPaths(changes(), getSelected()),
			})
			.then(() => {
				if (!mounted) return
				setCommitting(false)
				closeCommit()
				setMessage("")
			})
			.catch((error: unknown) => {
				if (!mounted) return
				setCommitting(false)
				setCommitError(error instanceof Error ? error.message : String(error))
			})
	}

	return (
		<source-review-surface className={css.class}>
			<source-review-section data-section="comparison">
				<source-review-heading>
					<strong>Compare sources</strong>
					<small>Choose a reference and target</small>
				</source-review-heading>
				<comparison-controls>
					<label>
						<span>Reference ref</span>
						<input
							value={getBaseRef()}
							aria-label="Reference Git ref"
							onInput={(event) => setBaseRef(event.currentTarget.value)}
						/>
					</label>
					<label>
						<span>Target ref</span>
						<input
							value={getTargetRef()}
							placeholder="Working source"
							aria-label="Target Git ref, blank for working source"
							onInput={(event) => setTargetRef(event.currentTarget.value)}
						/>
					</label>
					<TileButton
						data-source-review-compare
						type="button"
						tone="primary"
						disabled={
							props.controller === undefined || props.controller.loading
						}
						onClick={() =>
							void props.controller?.onCompare(
								getBaseRef().trim(),
								getTargetRef().trim() || undefined,
							)
						}
					>
						{props.controller?.loading ? "Comparing…" : "Compare"}
					</TileButton>
				</comparison-controls>
				<comparison-status
					role="status"
					aria-live="polite"
					data-state={statusState()}
				>
					{statusText()}
				</comparison-status>
			</source-review-section>
			{props.visualComparison === undefined ? null : (
				<source-review-extension>
					{props.visualComparison}
				</source-review-extension>
			)}
			{comparison() === undefined ? null : (
				<source-review-section data-section="changes">
					<source-review-heading>
						<strong>Review changes</strong>
						<small>
							{changes().length === 0
								? "Up to date"
								: `${changes().length} source unit${changes().length === 1 ? "" : "s"}`}
						</small>
					</source-review-heading>
					<change-counts aria-label={`${changes().length} source changes`}>
						{renderCounts(sourceReviewCounts(changes()))}
					</change-counts>
					{changes().length === 0 ? (
						<empty-changes>
							<svg.Check aria-hidden="true" />
							<span>No source differences</span>
						</empty-changes>
					) : (
						<ul aria-label="Changed source units">
							{changes().map((change) => {
								const review = props.review
								const reviewable =
									review !== undefined && (review.canReview?.(change) ?? true)
								const renderedChange =
									props.renderChange?.(change) ?? change.label
								const renderedLabel =
									typeof renderedChange === "string"
										? renderedChange
										: change.label
								return (
									<li
										key={sourceReviewChangeKey(change)}
										data-change={change.change}
									>
										<button
											type="button"
											disabled={!reviewable}
											aria-label={
												reviewable
													? (review.reviewLabel?.(change) ??
														`Review ${renderedLabel}`)
													: `${renderedLabel}; ${change.change}; review unavailable`
											}
											onClick={() =>
												reviewable ? review.review(change) : undefined
											}
										>
											<i aria-hidden="true" />
											<span title={renderedLabel}>{renderedChange}</span>
											<small>{change.change}</small>
										</button>
									</li>
								)
							})}
						</ul>
					)}
					<TileButton
						ref={(node) => {
							startCommit = node
						}}
						type="button"
						tone="primary"
						disabled={changes().length === 0 || !working()}
						onClick={openCommit}
					>
						Start Commit
					</TileButton>
					{!working() ? (
						<small>
							Commits are only available for the working-source comparison.
						</small>
					) : null}
				</source-review-section>
			)}
			{!getCommitOpen() || comparison() === undefined ? null : (
				<dialog
					open
					aria-modal="true"
					aria-labelledby={id}
					onKeyDown={(event) => {
						if (event.key !== "Escape") return
						event.preventDefault()
						closeCommit()
					}}
				>
					<form method="dialog" onSubmit={(event) => event.preventDefault()}>
						<commit-dialog-heading>
							<strong id={id}>
								{getStep() === "select"
									? "Select source units"
									: "Commit message"}
							</strong>
							<TileButton
								ref={(node) => {
									closeCommitButton = node
								}}
								type="button"
								iconOnly
								aria-label="Close commit dialog"
								onClick={closeCommit}
							>
								<svg.Cross aria-hidden="true" />
							</TileButton>
						</commit-dialog-heading>
						{getStep() === "select" ? (
							<>
								<selection-actions>
									<TileButton compact type="button" onClick={selectAll}>
										Select all
									</TileButton>
									<TileButton
										compact
										type="button"
										onClick={() => setSelected(new Set())}
									>
										Clear
									</TileButton>
								</selection-actions>
								<ul>
									{changes().map((change) => {
										const key = sourceReviewChangeKey(change)
										return (
											<li key={key}>
												<label>
													<input
														type="checkbox"
														checked={getSelected().has(key)}
														onChange={(event) => {
															const next = new Set(getSelected())
															if (event.currentTarget.checked) next.add(key)
															else next.delete(key)
															setSelected(next)
														}}
													/>
													<span>{change.label}</span>
													<small>{change.change}</small>
												</label>
											</li>
										)
									})}
								</ul>
								<p>
									{remaining()} source unit{remaining() === 1 ? "" : "s"} will
									remain uncommitted.
								</p>
								<commit-dialog-actions>
									<TileButton type="button" onClick={closeCommit}>
										Cancel
									</TileButton>
									<TileButton
										type="button"
										tone="primary"
										disabled={selectedChanges().length === 0}
										onClick={() => setStep("message")}
									>
										Continue
									</TileButton>
								</commit-dialog-actions>
							</>
						) : (
							<>
								<p>
									Committing {selectedChanges().length} source unit
									{selectedChanges().length === 1 ? "" : "s"}; {remaining()}{" "}
									will remain.
								</p>
								<ul aria-label="Nominated source units">
									{selectedChanges().map((change) => (
										<li key={sourceReviewChangeKey(change)}>{change.label}</li>
									))}
								</ul>
								<label>
									<span>Commit message</span>
									<textarea
										ref={(node) => {
											messageField = node
										}}
										value={getMessage()}
										onInput={(event) => setMessage(event.currentTarget.value)}
									/>
								</label>
								{getCommitError() === null ? null : (
									<p role="alert">{getCommitError()}</p>
								)}
								<commit-dialog-actions>
									<TileButton
										type="button"
										disabled={getCommitting()}
										onClick={() => setStep("select")}
									>
										Back
									</TileButton>
									<TileButton
										type="button"
										tone="primary"
										disabled={
											getCommitting() || getMessage().trim().length === 0
										}
										onClick={commit}
									>
										{getCommitting() ? "Committing…" : "Commit selected units"}
									</TileButton>
								</commit-dialog-actions>
							</>
						)}
					</form>
				</dialog>
			)}
		</source-review-surface>
	)
}
