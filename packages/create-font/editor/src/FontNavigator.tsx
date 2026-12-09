import type {
	EditorLocationSource,
	InstanceId,
	MasterId,
} from "@create-font/states"
import type { SpaElement } from "@atom.io/spa"
import { useGetter } from "@atom.io/spa"

import type { EditorWorkspace } from "./editor-workspace.ts"
import css from "./FontNavigator.module.css"

export interface FontNavigatorProps {
	readonly workspace: EditorWorkspace
}

export function FontNavigator(props: FontNavigatorProps): SpaElement {
	const workspace = props.workspace
	const getMasterIds = useGetter(workspace.font.atoms.masterIds)
	const getInstanceIds = useGetter(workspace.font.atoms.instanceIds)

	return (
		<font-navigator className={css.class}>
			<nav aria-label="Font navigation">
				<navigation-section>
					<section-heading>
						<span>Masters</span>
						<data value={String(getMasterIds().length)}>
							{getMasterIds().length}
						</data>
					</section-heading>
					<ul>
						{getMasterIds().map((masterId) => (
							<MasterNavigationItem key={masterId} workspace={workspace} />
						))}
					</ul>
				</navigation-section>

				<navigation-section>
					<section-heading>
						<span>Instances</span>
						<data value={String(getInstanceIds().length)}>
							{getInstanceIds().length}
						</data>
					</section-heading>
					<ul>
						{getInstanceIds().map((instanceId) => (
							<InstanceNavigationItem key={instanceId} workspace={workspace} />
						))}
					</ul>
				</navigation-section>
			</nav>
		</font-navigator>
	)
}

function MasterNavigationItem(props: {
	readonly key: MasterId
	readonly workspace: EditorWorkspace
}): SpaElement {
	const workspace = props.workspace
	const getMaster = useGetter(
		workspace.font.selectors.editorMasterSource,
		props.key,
	)
	const getActiveMasterId = useGetter(workspace.ui.activeMasterId)
	return (
		<master-navigation-item>
			{getMaster() === null ? null : (
				<li>
					<button
						type="button"
						aria-pressed={props.key === getActiveMasterId()}
						onClick={() => workspace.actions.selectMaster(props.key)}
					>
						<master-swatch data-master={getMaster()?.kind} />
						<span>{getMaster()?.name}</span>
						<small>
							{getMaster()?.kind === "default" ? "Default" : "Source"}
						</small>
					</button>
				</li>
			)}
		</master-navigation-item>
	)
}

function InstanceNavigationItem(props: {
	readonly key: InstanceId
	readonly workspace: EditorWorkspace
}): SpaElement {
	const workspace = props.workspace
	const getInstance = useGetter(
		workspace.font.selectors.editorInstanceSource,
		props.key,
	)
	const getLocation = useGetter(workspace.ui.previewLocation)
	const getAxes = useGetter(workspace.font.selectors.editorAxesSource)
	const coordinates = (): EditorLocationSource =>
		getInstance()?.coordinates ?? {}
	const isActive = (): boolean =>
		(getAxes() ?? []).every(
			(axis) =>
				(coordinates()[axis.id] ?? axis.default) ===
				(getLocation()[axis.id] ?? axis.default),
		)
	const locationLabel = (): string =>
		(getAxes() ?? [])
			.map((axis) => coordinates()[axis.id] ?? axis.default)
			.join("/")
	return (
		<instance-navigation-item>
			{getInstance() === null ? null : (
				<li>
					<button
						type="button"
						aria-pressed={isActive()}
						onClick={() => workspace.actions.selectInstance(props.key)}
					>
						<instance-mark />
						<span>{getInstance()?.name}</span>
						<small>{locationLabel()}</small>
					</button>
				</li>
			)}
		</instance-navigation-item>
	)
}
