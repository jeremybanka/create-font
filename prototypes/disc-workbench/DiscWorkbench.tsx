import css from "./DiscWorkbench.module.css"

export function DiscWorkbench() {
	return (
		<disc-workbench className={css.class}>
			<header>
				<disc-identity>
					<span data-disc-mark="" aria-hidden="true"></span>
					<identity-text>
						<workbench-brand>Disc Workbench</workbench-brand>
						<span id="project-name">DVD authoring</span>
					</identity-text>
				</disc-identity>
				<build-publication>
					<button
						id="inspect-state"
						type="button"
						aria-controls="state-inspector"
						title="State inspector (Ctrl+Shift+A)"
					>
						Inspect state
					</button>
					<output id="build-status" data-stage="queued" role="status">
						Opening workspace
					</output>
					<a id="download" href="/api/iso" download="" hidden>
						Download ISO <span aria-hidden="true">↓</span>
					</a>
				</build-publication>
			</header>
			<main data-tab="editor" aria-label="Disc workspace">
				<output id="workspace-error" role="alert" hidden></output>
				<nav role="tablist" aria-label="Workspace view">
					<button
						type="button"
						role="tab"
						id="editor-tab"
						aria-controls="editor"
						aria-selected="true"
					>
						Editor
					</button>
					<button
						type="button"
						role="tab"
						id="preview-tab"
						aria-controls="preview"
						aria-selected="false"
						tabIndex={-1}
					>
						Preview
					</button>
				</nav>
				<workspace-panes>
					<section id="editor" aria-labelledby="editor-heading">
						<pane-heading>
							<h1 id="editor-heading">Menu editor</h1>
							<editor-actions>
								<history-actions role="group" aria-label="Edit history">
									<button
										type="button"
										id="undo-edit"
										title="Undo (Command/Ctrl+Z)"
										disabled
									>
										Undo
									</button>
									<button
										type="button"
										id="redo-edit"
										title="Redo (Command/Ctrl+Shift+Z)"
										disabled
									>
										Redo
									</button>
								</history-actions>
								<editor-modes role="group" aria-label="Authoring workspace">
									<button type="button" id="menu-mode" aria-pressed="true">
										Menus
									</button>
									<button type="button" id="subtitle-mode" aria-pressed="false">
										Subtitles
									</button>
								</editor-modes>
							</editor-actions>
						</pane-heading>
						<pane-content id="menu-authoring">
							<document-controls>
								<label>
									Menu <select id="menu-select" aria-label="Menu"></select>
								</label>
								<label>
									Menu font <select id="menu-font"></select>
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
									<select id="layer-select" size={5}></select>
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
											aria-label="Bring layer forward"
											title="Bring layer forward"
										>
											↑
										</button>
										<button
											type="button"
											id="layer-back"
											aria-label="Send layer backward"
											title="Send layer backward"
										>
											↓
										</button>
										<button
											type="button"
											id="remove-layer"
											aria-label="Remove selected layer"
											title="Remove selected layer"
										>
											×
										</button>
									</layer-actions>
								</layer-panel>
								<layer-properties>
									<h2>Properties</h2>
									<layer-settings id="layer-settings">
										<label id="text-row">
											Label <input id="layer-text" maxLength={70} />
										</label>
										<label id="artwork-row">
											Artwork path{" "}
											<input id="artwork-path" placeholder="assets/image.png" />
										</label>
										<label id="fill-row">
											Fill <input type="color" id="layer-fill" />
										</label>
										<label id="target-row">
											Playback target <select id="target"></select>
										</label>
										<layer-coordinates>
											<label>
												X <input type="number" id="x" step={2} />
											</label>
											<label>
												Y <input type="number" id="y" step={2} />
											</label>
											<label>
												W <input type="number" id="width" step={2} />
											</label>
											<label>
												H <input type="number" id="height" step={2} />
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
														0.00 s
													</output>
												</label>
												<input
													type="range"
													id="scrub"
													min={0}
													max={18}
													step={0.0333333}
													value="0"
												/>
												<frame-controls>
													<button
														type="button"
														id="frame-prev"
														aria-label="Previous source frame"
														title="Previous source frame"
													>
														‹
													</button>
													<label>
														Frame{" "}
														<input
															type="number"
															id="frame-number"
															min={0}
															step={1}
															disabled
														/>
													</label>
													<button
														type="button"
														id="frame-next"
														aria-label="Next source frame"
														title="Next source frame"
													>
														›
													</button>
												</frame-controls>
												<button type="button" id="use-frame">
													Use frame on layer
												</button>
												<output
													id="frame-index-error"
													role="alert"
													hidden
												></output>
											</frame-settings>
										</source-row>
										<play-range>
											<label>
												In (s){" "}
												<input id="in-point" type="number" min={0} step={0.1} />
											</label>
											<label>
												Out (s){" "}
												<input
													id="out-point"
													type="number"
													min={1}
													step={0.1}
												/>
											</label>
										</play-range>
										<chapter-list
											id="chapter-list"
											aria-label="Chapter points"
										></chapter-list>
									</details>
								</layer-properties>
							</menu-panels>
						</pane-content>
						<pane-content id="subtitle-authoring" hidden>
							<document-controls>
								<label>
									Cue <select id="subtitle-cue"></select>
								</label>
							</document-controls>
							<subtitle-screen>
								<img
									id="subtitle-video-frame"
									alt="Source video at the selected cue"
								/>
								<img id="subtitle-bitmap" alt="DVD subtitle appearance" />
							</subtitle-screen>
							<subtitle-properties>
								<h2>Track appearance</h2>
								<output id="subtitle-cue-text"></output>
								<subtitle-fields>
									<label>
										Font <select id="subtitle-font"></select>
									</label>
									<label>
										Size{" "}
										<input type="number" id="subtitle-size" min={12} max={34} />
									</label>
									<label>
										Alignment{" "}
										<select id="subtitle-align">
											<option>left</option>
											<option>center</option>
											<option>right</option>
										</select>
									</label>
									<label>
										Vertical position{" "}
										<input type="number" id="subtitle-y" min={0} step={2} />
									</label>
									<label>
										Text color <input type="color" id="subtitle-fill" />
									</label>
									<label>
										Outline color <input type="color" id="subtitle-outline" />
									</label>
									<label>
										Outline width{" "}
										<input
											type="number"
											id="subtitle-outlineWidth"
											min={0}
											max={4}
											step={0.5}
										/>
									</label>
									<label>
										Background <input type="color" id="subtitle-background" />
									</label>
									<label>
										Background opacity{" "}
										<input
											type="number"
											id="subtitle-backgroundOpacity"
											min={0}
											max={1}
											step={0.05}
										/>
									</label>
								</subtitle-fields>
								<output id="subtitle-error" role="alert" hidden></output>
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
									<output id="preview-revision"></output>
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
