import type { Silo } from "atom.io"
import type { RootStore } from "atom.io/internal"

import { actionHotbarAlternateActiveAtoms } from "./ActionHotbar.tsx"
import {
	commandPaletteActiveIdAtoms,
	commandPaletteAssignmentIdAtoms,
	commandPaletteQueryAtoms,
	commandPaletteScrollRequestAtoms,
} from "./CommandPalette.tsx"
import {
	numericInputAnnouncementAtoms,
	numericInputDraftAtoms,
	numericInputErrorAtoms,
} from "./NumericInput.tsx"
import {
	sourceReviewBaseRefAtoms,
	sourceReviewCommitErrorAtoms,
	sourceReviewCommitOpenAtoms,
	sourceReviewCommitStepAtoms,
	sourceReviewCommittingAtoms,
	sourceReviewMessageAtoms,
	sourceReviewSelectedAtoms,
	sourceReviewTargetRefAtoms,
} from "./SourceReviewSurface.tsx"
import {
	tilingActiveLeftAtoms,
	tilingActiveRightAtoms,
	tilingColumnClearanceAtoms,
	tilingColumnOverflowAtoms,
	tilingDraggingAtoms,
	tilingHelpOpenAtoms,
	tilingHistoryAtoms,
	tilingLeftSlotsAtoms,
	tilingManagementAtoms,
	tilingPendingAtoms,
	tilingPoolFocusedAtoms,
	tilingPoolIndexAtoms,
	tilingPoolQueryAtoms,
	tilingPoolScrollRequestAtoms,
	tilingRightSlotsAtoms,
	tilingSavedAtoms,
	tilingSelectedColumnAtoms,
	tilingSelectedTileIdAtoms,
} from "./TilingWorkspace.tsx"
import {
	tooltipIntentAtoms,
	tooltipPositionAtoms,
	tooltipVisibleAtoms,
} from "./TooltipButton.tsx"
import {
	uiLayoutErrorAtoms,
	uiLayoutNameAtoms,
	uiLayoutOriginAtoms,
	uiLayoutSavingAtoms,
	uiLayoutSelectedAtoms,
	uiLayoutSourcesAtoms,
	uiLayoutWorkingReadyAtoms,
} from "./UiLayoutControl.tsx"

export type UiStateTokens = Parameters<Silo["install"]>[0]

/**
 * Component state defined at module scope by the shared editor components.
 * A store other than the implicit one needs these installed before it renders
 * the components.
 */
export const sharedEditorUiStates: UiStateTokens = [
	actionHotbarAlternateActiveAtoms,
	commandPaletteActiveIdAtoms,
	commandPaletteAssignmentIdAtoms,
	commandPaletteQueryAtoms,
	commandPaletteScrollRequestAtoms,
	numericInputAnnouncementAtoms,
	numericInputDraftAtoms,
	numericInputErrorAtoms,
	sourceReviewBaseRefAtoms,
	sourceReviewCommitErrorAtoms,
	sourceReviewCommitOpenAtoms,
	sourceReviewCommitStepAtoms,
	sourceReviewCommittingAtoms,
	sourceReviewMessageAtoms,
	sourceReviewSelectedAtoms,
	sourceReviewTargetRefAtoms,
	tilingActiveLeftAtoms,
	tilingActiveRightAtoms,
	tilingColumnClearanceAtoms,
	tilingColumnOverflowAtoms,
	tilingDraggingAtoms,
	tilingHelpOpenAtoms,
	tilingHistoryAtoms,
	tilingLeftSlotsAtoms,
	tilingManagementAtoms,
	tilingPendingAtoms,
	tilingPoolFocusedAtoms,
	tilingPoolIndexAtoms,
	tilingPoolQueryAtoms,
	tilingPoolScrollRequestAtoms,
	tilingRightSlotsAtoms,
	tilingSavedAtoms,
	tilingSelectedColumnAtoms,
	tilingSelectedTileIdAtoms,
	tooltipIntentAtoms,
	tooltipPositionAtoms,
	tooltipVisibleAtoms,
	uiLayoutErrorAtoms,
	uiLayoutNameAtoms,
	uiLayoutOriginAtoms,
	uiLayoutSavingAtoms,
	uiLayoutSelectedAtoms,
	uiLayoutSourcesAtoms,
	uiLayoutWorkingReadyAtoms,
]

const installed = new WeakMap<RootStore, Set<unknown>>()

/** Install module-scope component state into an editor's store, once. */
export function installUiStates(
	silo: Pick<Silo, "install" | "store">,
	tokens: UiStateTokens,
): void {
	let known = installed.get(silo.store)
	if (known === undefined) installed.set(silo.store, (known = new Set()))
	const fresh = tokens.filter((token) => !known.has(token))
	for (const token of fresh) known.add(token)
	if (fresh.length > 0) silo.install(fresh)
}
