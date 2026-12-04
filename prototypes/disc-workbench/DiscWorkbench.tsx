import {
	onCleanup,
	onCommit,
	onMount,
	useGetter,
	useSetter,
	useTimeline,
} from "@atom.io/spa"

import type { JSX } from "@atom.io/spa/jsx-runtime"

import css from "./DiscWorkbench.module.css"
import type { EditorState } from "./editor-state.ts"
import {
	defaultSubtitleStyle,
	dvdHeight,
	subtitleShadowLimit,
} from "./project.ts"
import type { Action, Layer } from "./project.ts"

function actionValue(action: Action) {
	switch (action.kind) {
		case "title":
			return "title"
		case "menu":
			return `menu:${action.menu}`
		case "chapter":
			return `chapter:${action.chapter}`
	}
}

function layerName(layer: Layer) {
	if (layer.kind === "rect") return `Rectangle · ${layer.fill}`
	if (layer.kind !== "art") return layer.text
	if (layer.source !== undefined) return layer.source
	return typeof layer.still === "number"
		? `Thumbnail · ${layer.still.toFixed(2)} s`
		: `Thumbnail · Frame ${layer.still.frame}`
}

// DVD fields commit on native change. Leave the value free while the user types.
function CommittedInput(
	props: JSX.IntrinsicElements["input"] & { value: string | number },
) {
	let input: HTMLInputElement | null = null
	const setInputValue = (value: string | number) => {
		if (input && input.value !== String(value)) input.value = String(value)
	}
	const restoreAfterEdit = () =>
		queueMicrotask(() => setInputValue(props.value))
	const bindInput = (element: HTMLInputElement | null) => {
		input?.removeEventListener("change", restoreAfterEdit)
		input = element
		input?.addEventListener("change", restoreAfterEdit)
	}
	onCommit(() => props.value, setInputValue)
	return (
		<input
			ref={bindInput}
			id={props.id}
			type={props.type}
			placeholder={props.placeholder}
			min={props.min}
			max={props.max}
			step={props.step}
			maxLength={props.maxLength}
			disabled={props.disabled}
		/>
	)
}

export function DiscWorkbench({
	state,
	seekSource,
}: {
	state: EditorState
	seekSource: (at: number) => void
}) {
	const getProject = useGetter(state.projectAtom)
	const getStatus = useGetter(state.buildStatusAtom)
	const getBuildError = useGetter(state.buildErrorAtom)
	const getRevision = useGetter(state.savedRevisionAtom)
	const getFrames = useGetter(state.sourceFramesAtom)
	const getCueTrack = useGetter(state.subtitleCuesAtom)
	const setCueTrack = useSetter(state.subtitleCuesAtom)
	const getCue = useGetter(state.selectedCueSelector)
	const cueParams = () =>
		`rev=${getRevision() ?? ""}&build=${getStatus().playable?.build ?? ""}`
	const cueStillUrl = () => {
		const cue = getCue()
		return cue && getMode() === "subtitle"
			? `/api/still?at=${(cue.start + cue.end) / 2}&${cueParams()}`
			: undefined
	}
	const subtitleBitmapUrl = () =>
		getCue() && getMode() === "subtitle"
			? `/api/subtitle-bitmap?cue=${getCueTrack().index}&${cueParams()}`
			: undefined
	const reportCueError = (error: string | null) =>
		setCueTrack((track) =>
			track.error === error ? track : { ...track, error },
		)
	const getMenu = useGetter(state.activeMenuSelector)
	const getLayer = useGetter(state.selectedLayerSelector)
	const getBox = () => getGesture()?.box ?? getLayer()?.box
	const getLayerIndex = () =>
		getMenu()?.layers.findIndex(({ id }) => id === getLayer()?.id) ?? -1
	const getStyle = () =>
		getProject()?.title.subtitles.style ?? defaultSubtitleStyle
	const canRemoveLayer = () => {
		const layer = getLayer()
		return (
			layer &&
			(layer.kind !== "button" ||
				(getMenu()?.layers.filter(({ kind }) => kind === "button").length ??
					0) > 1)
		)
	}
	const getText = () => {
		const layer = getLayer()
		return layer?.kind === "label" || layer?.kind === "button" ? layer.text : ""
	}
	const getArtwork = () => {
		const layer = getLayer()
		return layer?.kind === "art" ? (layer.source ?? "") : ""
	}
	const getFill = () => {
		const layer = getLayer()
		return layer?.kind === "rect" ? layer.fill : "#000000"
	}
	const getAction = () => {
		const layer = getLayer()
		return layer?.kind === "button" ? actionValue(layer.action) : ""
	}
	const fontOptions = () => [
		<option key="" value="">
			DejaVu Sans
		</option>,
		...(getProject()?.fonts ?? []).map(({ id }) => (
			<option key={id} value={id}>
				{id}
			</option>
		)),
	]
	const getError = useGetter(state.workspaceErrorSelector)
	const getGesture = useGetter(state.geometryGestureAtom)
	const getMode = useGetter(state.editorModeAtom)
	const setMode = useSetter(state.editorModeAtom)
	const getPane = useGetter(state.activePaneAtom)
	const setPane = useSetter(state.activePaneAtom)
	const history = useTimeline(state.projectHistoryTimeline)
	const canUndo = () => !getGesture() && history.getCursor() > 0
	const canRedo = () =>
		!getGesture() && history.getCursor() < history.getLength()
	const undo = () => {
		if (canUndo()) history.undo()
	}
	const redo = () => {
		if (canRedo()) history.redo()
	}
	const buildLabel = () => {
		const status = getStatus()
		if (status.stage !== "Ready") return status.stage
		return status.playable?.encoded
			? "Ready · title encoded"
			: "Ready · title reused"
	}
	const workbenchKeyDown = (event: KeyboardEvent) => {
		const key = event.key.toLowerCase()
		if (
			event.defaultPrevented ||
			event.altKey ||
			!(event.metaKey || event.ctrlKey) ||
			(key !== "z" && key !== "y")
		)
			return
		const target = event.target
		if (
			target instanceof Element &&
			target.closest(
				"input, textarea, [contenteditable=true], #state-inspector",
			)
		)
			return
		event.preventDefault()
		if (key === "y" || event.shiftKey) redo()
		else undo()
	}
	onMount(() => document.addEventListener("keydown", workbenchKeyDown))
	onCleanup(() => document.removeEventListener("keydown", workbenchKeyDown))

	const paneKeyDown = (event: KeyboardEvent) => {
		if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
		const next =
			event.key === "Home"
				? "editor"
				: event.key === "End"
					? "preview"
					: getPane() === "editor"
						? "preview"
						: "editor"
		event.preventDefault()
		setPane(next)
		document.getElementById(`${next}-tab`)?.focus()
	}
	const openInspector = () =>
		document.dispatchEvent(
			new KeyboardEvent("keydown", {
				code: "KeyA",
				key: "A",
				ctrlKey: true,
				shiftKey: true,
			}),
		)

	return (
		<disc-workbench className={css.class}>
			<header>
				<disc-identity>
					<span data-disc-mark="" aria-hidden="true"></span>
					<identity-text>
						<workbench-brand>Disc Workbench</workbench-brand>
						<span id="project-name">
							{getProject()?.name ?? "DVD authoring"}
						</span>
					</identity-text>
				</disc-identity>
				<build-publication>
					<button
						id="inspect-state"
						type="button"
						aria-controls="state-inspector"
						title="State inspector (Ctrl+Shift+A)"
						onClick={openInspector}
					>
						Inspect state
					</button>
					<output
						id="build-status"
						data-stage={
							getBuildError()
								? "error"
								: getStatus().stage === "Ready"
									? "ready"
									: "queued"
						}
						role="status"
					>
						{buildLabel()}
					</output>
					<a
						id="download"
						href="/api/iso"
						download=""
						hidden={!getStatus().playable}
					>
						Download ISO <span aria-hidden="true">↓</span>
					</a>
				</build-publication>
			</header>
			<main data-tab={getPane()} aria-label="Disc workspace">
				<output id="workspace-error" role="alert" hidden={!getError()}>
					{getError()}
				</output>
				<nav role="tablist" aria-label="Workspace view">
					<button
						type="button"
						role="tab"
						id="editor-tab"
						aria-controls="editor"
						aria-selected={getPane() === "editor"}
						tabIndex={getPane() === "editor" ? 0 : -1}
						onClick={() => setPane("editor")}
						onKeyDown={paneKeyDown}
					>
						Editor
					</button>
					<button
						type="button"
						role="tab"
						id="preview-tab"
						aria-controls="preview"
						aria-selected={getPane() === "preview"}
						tabIndex={getPane() === "preview" ? 0 : -1}
						onClick={() => setPane("preview")}
						onKeyDown={paneKeyDown}
					>
						Preview
					</button>
				</nav>
				<workspace-panes>
					<section id="editor" aria-labelledby="editor-heading">
						<pane-heading>
							<h1 id="editor-heading">
								{getMode() === "menu" ? "Menu editor" : "Subtitle editor"}
							</h1>
							<editor-actions>
								<history-actions role="group" aria-label="Edit history">
									<button
										type="button"
										id="undo-edit"
										title="Undo (Command/Ctrl+Z)"
										disabled={!canUndo()}
										onClick={undo}
									>
										Undo
									</button>
									<button
										type="button"
										id="redo-edit"
										title="Redo (Command/Ctrl+Shift+Z)"
										disabled={!canRedo()}
										onClick={redo}
									>
										Redo
									</button>
								</history-actions>
								<editor-modes role="group" aria-label="Authoring workspace">
									<button
										type="button"
										id="menu-mode"
										aria-pressed={getMode() === "menu"}
										onClick={() => setMode("menu")}
									>
										Menus
									</button>
									<button
										type="button"
										id="subtitle-mode"
										aria-pressed={getMode() === "subtitle"}
										onClick={() => setMode("subtitle")}
									>
										Subtitles
									</button>
								</editor-modes>
							</editor-actions>
						</pane-heading>
						<pane-content id="menu-authoring" hidden={getMode() !== "menu"}>
							<document-controls>
								<label>
									Menu{" "}
									<select
										id="menu-select"
										aria-label="Menu"
										value={getMenu()?.id ?? ""}
									>
										{getProject()?.menus.map(({ id, name }) => (
											<option key={id} value={id}>
												{name}
											</option>
										))}
									</select>
								</label>
								<label>
									Menu font{" "}
									<select id="menu-font" value={getProject()?.menuFont ?? ""}>
										{fontOptions()}
									</select>
								</label>
							</document-controls>
							<menu-screen>
								<svg
									id="stage"
									viewBox="0 0 720 480"
									preserveAspectRatio="none"
									aria-label="Editable DVD menu"
								></svg>
							</menu-screen>
							<menu-panels>
								<layer-panel>
									<label htmlFor="layer-select">Layers</label>
									<select
										id="layer-select"
										size={5}
										value={getLayer()?.id ?? ""}
									>
										{getMenu()
											?.layers.toReversed()
											.map((layer) => (
												<option key={layer.id} value={layer.id}>
													{layerName(layer)}
												</option>
											))}
									</select>
									<layer-actions>
										<label htmlFor="add-layer">Add layer</label>
										<select id="add-layer">
											<option value="">+ Add layer</option>
											<option value="art">Image / thumbnail</option>
											<option value="rect">Rectangle</option>
											<option value="label">Text</option>
											<option value="button">Button</option>
										</select>
										<button
											type="button"
											id="layer-front"
											disabled={
												getLayerIndex() < 0 ||
												getLayerIndex() >= (getMenu()?.layers.length ?? 0) - 1
											}
											aria-label="Bring layer forward"
											title="Bring layer forward"
										>
											↑
										</button>
										<button
											type="button"
											id="layer-back"
											disabled={getLayerIndex() <= 0}
											aria-label="Send layer backward"
											title="Send layer backward"
										>
											↓
										</button>
										<button
											type="button"
											id="remove-layer"
											disabled={!canRemoveLayer()}
											aria-label="Remove selected layer"
											title="Remove selected layer"
										>
											×
										</button>
									</layer-actions>
								</layer-panel>
								<layer-properties>
									<h2>Properties</h2>
									<layer-settings id="layer-settings" hidden={!getLayer()}>
										<label
											id="text-row"
											hidden={
												getLayer()?.kind !== "button" &&
												getLayer()?.kind !== "label"
											}
										>
											Label{" "}
											<CommittedInput
												id="layer-text"
												maxLength={70}
												value={getText()}
											/>
										</label>
										<label id="artwork-row" hidden={getLayer()?.kind !== "art"}>
											Artwork path{" "}
											<CommittedInput
												id="artwork-path"
												value={getArtwork()}
												placeholder="assets/image.png"
											/>
										</label>
										<label id="fill-row" hidden={getLayer()?.kind !== "rect"}>
											Fill{" "}
											<CommittedInput
												type="color"
												id="layer-fill"
												value={getFill()}
											/>
										</label>
										<label
											id="target-row"
											hidden={getLayer()?.kind !== "button"}
										>
											Playback target{" "}
											<select id="target" value={getAction()}>
												<option value="title">Play title from the start</option>
												{getProject()?.title.chapters.map(({ id, name }) => (
													<option key={`chapter:${id}`} value={`chapter:${id}`}>
														Chapter · {name}
													</option>
												))}
												{getProject()?.menus.map(({ id, name }) => (
													<option key={`menu:${id}`} value={`menu:${id}`}>
														Menu · {name}
													</option>
												))}
											</select>
										</label>
										<layer-coordinates>
											<label>
												X{" "}
												<CommittedInput
													type="number"
													id="x"
													step={2}
													value={getBox()?.x ?? ""}
												/>
											</label>
											<label>
												Y{" "}
												<CommittedInput
													type="number"
													id="y"
													step={2}
													value={getBox()?.y ?? ""}
												/>
											</label>
											<label>
												W{" "}
												<CommittedInput
													type="number"
													id="width"
													step={2}
													value={getBox()?.width ?? ""}
												/>
											</label>
											<label>
												H{" "}
												<CommittedInput
													type="number"
													id="height"
													step={2}
													value={getBox()?.height ?? ""}
												/>
											</label>
										</layer-coordinates>
									</layer-settings>
									<details id="source-settings">
										<summary>Source &amp; playback range</summary>
										<source-row>
											<source-thumbnail>
												<video
													id="source-video"
													muted
													playsInline
													preload="metadata"
													aria-label="Source video"
												></video>
												<img
													id="source-still"
													alt="Exact source frame"
													hidden
												/>
											</source-thumbnail>
											<frame-settings>
												<label htmlFor="scrub">
													Source frame{" "}
													<output id="frame-time" htmlFor="scrub">
														{getFrames().time.toFixed(
															getFrames().times.length ? 3 : 2,
														)}{" "}
														s
													</output>
												</label>
												<input
													type="range"
													id="scrub"
													min={0}
													max={getFrames().max}
													step={0.0333333}
													value={getFrames().time}
												/>
												<frame-controls>
													<button
														type="button"
														id="frame-prev"
														disabled={
															!getFrames().times.length ||
															getFrames().index === 0
														}
														aria-label="Previous source frame"
														title="Previous source frame"
													>
														‹
													</button>
													<label>
														Frame{" "}
														<CommittedInput
															type="number"
															id="frame-number"
															min={0}
															step={1}
															disabled={!getFrames().times.length}
															max={
																getFrames().times.length
																	? getFrames().times.length - 1
																	: undefined
															}
															value={
																getFrames().times.length
																	? getFrames().index
																	: ""
															}
														/>
													</label>
													<button
														type="button"
														id="frame-next"
														disabled={
															getFrames().index + 1 >= getFrames().times.length
														}
														aria-label="Next source frame"
														title="Next source frame"
													>
														›
													</button>
												</frame-controls>
												<button
													type="button"
													id="use-frame"
													disabled={
														getLayer()?.kind !== "art" &&
														getLayer()?.kind !== "button"
													}
												>
													Use frame on layer
												</button>
												<output
													id="frame-index-error"
													role="alert"
													hidden={!getFrames().error}
												>
													{getFrames().error}
												</output>
											</frame-settings>
										</source-row>
										<play-range>
											<label>
												In (s){" "}
												<CommittedInput
													id="in-point"
													value={getProject()?.title.in ?? ""}
													type="number"
													min={0}
													step={0.1}
												/>
											</label>
											<label>
												Out (s){" "}
												<CommittedInput
													id="out-point"
													value={getProject()?.title.out ?? ""}
													type="number"
													min={1}
													step={0.1}
												/>
											</label>
										</play-range>
										<chapter-list id="chapter-list" aria-label="Chapter points">
											{getProject()?.title.chapters.map(({ id, name, at }) => (
												<button
													key={id}
													type="button"
													onClick={() => seekSource(at)}
												>
													{name} · {at.toFixed(1)} s
												</button>
											))}
										</chapter-list>
									</details>
								</layer-properties>
							</menu-panels>
						</pane-content>
						<pane-content
							id="subtitle-authoring"
							hidden={getMode() !== "subtitle"}
						>
							<document-controls>
								<label>
									Cue{" "}
									<select
										id="subtitle-cue"
										value={getCueTrack().index}
										onChange={(event) => {
											const index = Number(event.currentTarget.value)
											setCueTrack((track) => ({ ...track, index }))
										}}
									>
										{getCueTrack().cues.map((cue, index) => (
											<option key={index} value={index}>
												{cue.start.toFixed(2)} s ·{" "}
												{cue.lines.join(" ").slice(0, 35)}
											</option>
										))}
									</select>
								</label>
							</document-controls>
							<subtitle-screen>
								<img
									id="subtitle-video-frame"
									src={cueStillUrl()}
									alt="Source video at the selected cue"
								/>
								<img
									id="subtitle-bitmap"
									alt="DVD subtitle appearance"
									src={subtitleBitmapUrl()}
									onError={() =>
										reportCueError(
											"The DVD preview could not render this cue. Check the selected font and style.",
										)
									}
									onLoad={() => reportCueError(null)}
								/>
							</subtitle-screen>
							<subtitle-properties>
								<h2>Track appearance</h2>
								<output id="subtitle-cue-text">
									{getCue()?.lines.join(" ")}
								</output>
								<subtitle-fields>
									<label>
										Font{" "}
										<select id="subtitle-font" value={getStyle().font ?? ""}>
											{fontOptions()}
										</select>
									</label>
									<label>
										Size{" "}
										<CommittedInput
											type="number"
											id="subtitle-size"
											value={getStyle().size}
											min={12}
											max={34}
										/>
									</label>
									<label>
										Alignment{" "}
										<select id="subtitle-align" value={getStyle().align}>
											<option>left</option>
											<option>center</option>
											<option>right</option>
										</select>
									</label>
									<label>
										Vertical position{" "}
										<CommittedInput
											type="number"
											id="subtitle-y"
											value={getStyle().y}
											min={0}
											max={
												Math.floor(
													(dvdHeight - Math.ceil(2.5 * getStyle().size + 11)) /
														2,
												) * 2
											}
											step={2}
										/>
									</label>
									<label>
										Text color{" "}
										<CommittedInput
											type="color"
											id="subtitle-fill"
											value={getStyle().fill}
										/>
									</label>
									<label>
										Outline &amp; shadow color{" "}
										<CommittedInput
											type="color"
											id="subtitle-outline"
											value={getStyle().outline}
										/>
									</label>
									<label>
										Outline width{" "}
										<CommittedInput
											type="number"
											id="subtitle-outlineWidth"
											value={getStyle().outlineWidth}
											min={0}
											max={4}
											step={0.5}
										/>
									</label>
									<label>
										Shadow X{" "}
										<CommittedInput
											type="number"
											id="subtitle-shadowX"
											value={getStyle().shadowX ?? 0}
											min={-subtitleShadowLimit}
											max={subtitleShadowLimit}
											step={1}
										/>
									</label>
									<label>
										Shadow Y{" "}
										<CommittedInput
											type="number"
											id="subtitle-shadowY"
											value={getStyle().shadowY ?? 0}
											min={-subtitleShadowLimit}
											max={subtitleShadowLimit}
											step={1}
										/>
									</label>
									<label>
										Background{" "}
										<CommittedInput
											type="color"
											id="subtitle-background"
											value={getStyle().background}
										/>
									</label>
									<label>
										Background opacity{" "}
										<CommittedInput
											type="number"
											id="subtitle-backgroundOpacity"
											value={getStyle().backgroundOpacity}
											min={0}
											max={1}
											step={0.05}
										/>
									</label>
								</subtitle-fields>
								<output
									id="subtitle-error"
									role="alert"
									hidden={!getCueTrack().error}
								>
									{getCueTrack().error}
								</output>
							</subtitle-properties>
						</pane-content>
					</section>
					<section id="preview" aria-labelledby="preview-heading">
						<pane-heading>
							<preview-title>
								<span>Playback</span>
								<h2 id="preview-heading">Live DVD</h2>
							</preview-title>
							<span id="native-engine">
								<i aria-hidden="true"></i> LibVLC
							</span>
							<label id="engine-control" hidden>
								Player
								<select id="preview-engine">
									<option value="libvlc">LibVLC</option>
									<option value="webdvd">webdvd (experimental)</option>
								</select>
							</label>
						</pane-heading>
						<pane-content>
							<native-preview id="native-preview">
								<dvd-screen
									id="tv"
									tabIndex={0}
									aria-label="DVD player. Use arrow keys and Enter."
								>
									<canvas id="player" width={720} height={480}></canvas>
									<player-waiting id="waiting">
										Waiting for the first playable disc
									</player-waiting>
								</dvd-screen>
								<player-information>
									<output id="player-state" aria-live="polite">
										Opening disc
									</output>
									<output id="preview-revision">
										{getStatus().playable
											? `Build ${getStatus().playable!.build.slice(0, 6)}`
											: ""}
									</output>
								</player-information>
								<dvd-remote id="remote" aria-label="DVD remote" role="group">
									<direction-buttons>
										<button type="button" data-remote="up" aria-label="Up">
											↑
										</button>
										<button type="button" data-remote="left" aria-label="Left">
											←
										</button>
										<button
											type="button"
											data-remote="enter"
											aria-label="Enter"
										>
											OK
										</button>
										<button
											type="button"
											data-remote="right"
											aria-label="Right"
										>
											→
										</button>
										<button type="button" data-remote="down" aria-label="Down">
											↓
										</button>
									</direction-buttons>
									<remote-actions>
										<button type="button" data-remote="menu">
											Root menu
										</button>
										<button
											type="button"
											data-remote="subtitles"
											aria-pressed="false"
										>
											Subtitles
										</button>
										<button
											type="button"
											data-remote="previous"
											aria-label="Previous chapter"
										>
											|‹
										</button>
										<button
											type="button"
											data-remote="next"
											aria-label="Next chapter"
										>
											›|
										</button>
										<button type="button" id="sound" aria-pressed="false">
											Sound off
										</button>
									</remote-actions>
								</dvd-remote>
								<output id="player-error" role="alert" hidden></output>
							</native-preview>
							<webdvd-preview id="webdvd-preview" hidden>
								<webdvd-screen id="webdvd-screen"></webdvd-screen>
								<player-information>
									<output id="webdvd-info" role="status"></output>
									<span>
										<a
											href="https://github.com/benjaminpjones/webdvd/tree/acf0b48190d8e2fd671eb571e599fa65e991f8f3"
											target="_blank"
											rel="noreferrer"
										>
											webdvd source
										</a>{" "}
										·{" "}
										<a href="/webdvd/title-navigation.patch">
											navigation patch
										</a>{" "}
										· <a href="/webdvd/title-subtitles.patch">subtitle patch</a>
									</span>
								</player-information>
								<p id="dvd-subtitle-note" hidden>
									Press S to toggle DVD subtitles during title playback.
								</p>
							</webdvd-preview>
						</pane-content>
					</section>
				</workspace-panes>
			</main>
		</disc-workbench>
	)
}
