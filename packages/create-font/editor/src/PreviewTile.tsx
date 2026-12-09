import type { EditorAxisSource } from "@create-font/states"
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
import { styleString } from "@create-art/editor"

import type { EditorWorkspace } from "./editor-workspace.ts"
import {
	estimateNoiseCharacterCount,
	generateGlyphNoise,
	PREVIEW_SAMPLES,
	type PreviewSampleId,
} from "./preview-tile.ts"
import { PREVIEW_TEXT_WRAP_COLUMNS } from "./text-layout.ts"
import css from "./PreviewTile.module.css"
import {
	previewTileColorsAtoms,
	previewTileCoordinatesAtoms,
	previewTileFontSizeAtoms,
	previewTileLineHeightAtoms,
	previewTileNoiseSeedAtoms,
	previewTilePaintDurationAtoms,
	previewTileProofHeightAtoms,
	previewTileProofWidthAtoms,
	previewTileRenderedNoiseSeedAtoms,
	previewTileSampleAtoms,
	previewTileTextAtoms,
} from "./ui-states.ts"

export interface PreviewTileProps {
	readonly workspace: EditorWorkspace
	readonly tileId: string
}

const NOISE_SEED_DELAY = 120

export function PreviewTile(props: PreviewTileProps): SpaElement {
	const workspace = props.workspace
	const id = useId()
	const getCompilation = useGetter(workspace.liveFont.compilation)
	const getActiveFont = useGetter(workspace.liveFont.active)
	const getAxes = useGetter(workspace.font.selectors.editorAxesSource)
	const getText = useGetter(previewTileTextAtoms, id)
	const setText = useSetter(previewTileTextAtoms, id)
	const getSample = useGetter(previewTileSampleAtoms, id)
	const setSample = useSetter(previewTileSampleAtoms, id)
	const getNoiseSeed = useGetter(previewTileNoiseSeedAtoms, id)
	const setNoiseSeed = useSetter(previewTileNoiseSeedAtoms, id)
	const getRenderedNoiseSeed = useGetter(previewTileRenderedNoiseSeedAtoms, id)
	const setRenderedNoiseSeed = useSetter(previewTileRenderedNoiseSeedAtoms, id)
	const getFontSize = useGetter(previewTileFontSizeAtoms, id)
	const setFontSize = useSetter(previewTileFontSizeAtoms, id)
	const getLineHeight = useGetter(previewTileLineHeightAtoms, id)
	const setLineHeight = useSetter(previewTileLineHeightAtoms, id)
	const getPaintDuration = useGetter(previewTilePaintDurationAtoms, id)
	const setPaintDuration = useSetter(previewTilePaintDurationAtoms, id)
	const getProofWidth = useGetter(previewTileProofWidthAtoms, id)
	const setProofWidth = useSetter(previewTileProofWidthAtoms, id)
	const getProofHeight = useGetter(previewTileProofHeightAtoms, id)
	const setProofHeight = useSetter(previewTileProofHeightAtoms, id)
	const getCoordinates = useGetter(previewTileCoordinatesAtoms, id)
	const setCoordinates = useSetter(previewTileCoordinatesAtoms, id)
	const getColors = useGetter(previewTileColorsAtoms, id)
	const setColors = useSetter(previewTileColorsAtoms, id)
	// A member exists once it is read. The noise seeds are read only while the
	// noise sample shows, so read them now: cleanup disposes what exists.
	getNoiseSeed()
	getRenderedNoiseSeed()
	const dispose = useDisposal()
	let proofElement: HTMLElement | null = null
	let noiseSeedTimer: number | undefined
	onCleanup(() => {
		window.clearTimeout(noiseSeedTimer)
		dispose(previewTileTextAtoms, id)
		dispose(previewTileSampleAtoms, id)
		dispose(previewTileNoiseSeedAtoms, id)
		dispose(previewTileRenderedNoiseSeedAtoms, id)
		dispose(previewTileFontSizeAtoms, id)
		dispose(previewTileLineHeightAtoms, id)
		dispose(previewTilePaintDurationAtoms, id)
		dispose(previewTileProofWidthAtoms, id)
		dispose(previewTileProofHeightAtoms, id)
		dispose(previewTileCoordinatesAtoms, id)
		dispose(previewTileColorsAtoms, id)
	})

	const axes = (): readonly EditorAxisSource[] =>
		(getAxes() ?? workspace.document.axes) as readonly EditorAxisSource[]
	const coordinate = (axis: EditorAxisSource): number =>
		getCoordinates()[axis.id] ?? axis.default
	const chooseSample = (next: PreviewSampleId): void => {
		setSample(next)
		if (next !== "custom" && next !== "noise") setText(PREVIEW_SAMPLES[next])
	}
	const typeNoiseSeed = (seed: string): void => {
		setNoiseSeed(seed)
		// Regenerating the proof for every keystroke is wasteful; wait for a pause.
		window.clearTimeout(noiseSeedTimer)
		noiseSeedTimer = window.setTimeout(
			() => setRenderedNoiseSeed(seed),
			NOISE_SEED_DELAY,
		)
	}
	const proofText = (): string =>
		getSample() === "noise"
			? generateGlyphNoise(
					getRenderedNoiseSeed(),
					estimateNoiseCharacterCount({
						width: getProofWidth(),
						height: getProofHeight(),
						fontSize: getFontSize(),
						lineHeight: getLineHeight(),
					}),
				)
			: getText()
	const fontVariationSettings = (): string =>
		axes()
			.map((axis) => `"${axis.tag}" ${coordinate(axis)}`)
			.join(", ")
	const activeFamily = (): string | null => {
		const activeFont = getActiveFont()
		return activeFont.status === "ready" || activeFont.family !== null
			? activeFont.family
			: null
	}
	const activation = (): number | undefined => {
		const activeFont = getActiveFont()
		return activeFont.status === "ready" ? activeFont.activation : undefined
	}
	const timings = () => {
		const compilation = getCompilation()
		return compilation.status === "ready"
			? compilation.artifact.timings
			: undefined
	}
	const diagnostic = (): string | undefined => {
		const compilation = getCompilation()
		const activeFont = getActiveFont()
		return compilation.status === "failed"
			? compilation.diagnostics[0]?.message
			: activeFont.status === "failed"
				? activeFont.diagnostic.message
				: undefined
	}
	const degradedDiagnostic = (): string | undefined => {
		const compilation = getCompilation()
		return compilation.status === "ready"
			? compilation.diagnostics[0]?.message
			: undefined
	}
	const status = (): string =>
		diagnostic() ??
		degradedDiagnostic() ??
		(getCompilation().status === "compiling" ||
		getActiveFont().status === "loading"
			? activeFamily() === null
				? "Compiling preview font…"
				: "Updating preview font…"
			: activeFamily() === null
				? "Preview font pending"
				: `Live font · ${timings()?.total.toFixed(1) ?? "0.0"} ms`)

	onMount(() => {
		onCleanup(workspace.liveFont.retain())
		const element = proofElement
		if (element === null) return
		const publish = (width: number, height: number): void => {
			setProofWidth(width)
			setProofHeight(height)
		}
		publish(element.clientWidth, element.clientHeight)
		if (typeof ResizeObserver !== "function") return
		const observer = new ResizeObserver(([entry]) => {
			if (entry !== undefined)
				publish(entry.contentRect.width, entry.contentRect.height)
		})
		observer.observe(element)
		onCleanup(() => observer.disconnect())
	})

	// Each activated font generation is timed until its second painted frame.
	onCommit(
		() => {
			const activeFont = getActiveFont()
			return activeFont.status === "ready" ? activeFont.generation : null
		},
		(generation) => {
			if (generation === null || typeof requestAnimationFrame !== "function")
				return
			const started = performance.now()
			let secondFrame = 0
			const firstFrame = requestAnimationFrame(() => {
				secondFrame = requestAnimationFrame(() => {
					setPaintDuration(performance.now() - started)
				})
			})
			return () => {
				cancelAnimationFrame(firstFrame)
				if (secondFrame !== 0) cancelAnimationFrame(secondFrame)
			}
		},
	)

	return (
		<preview-tile className={css.class} data-tile-id={props.tileId}>
			<preview-options aria-label="Preview options">
				<label data-wide>
					<span>Sample</span>
					<select
						aria-label="Preview sample"
						value={getSample()}
						onChange={(event) =>
							chooseSample(event.currentTarget.value as PreviewSampleId)
						}
					>
						<option value="custom">Custom text</option>
						<option value="noise">Glyph noise</option>
						<option value="lorem">Lorem ipsum</option>
						<option value="cicero">Cicero translation</option>
						<option value="pi">1,000 digits of pi</option>
						<option value="nato">NATO alphabet</option>
						<option value="moby">Moby-Dick opening</option>
					</select>
				</label>
				{getSample() === "noise" ? (
					<label data-wide>
						<span>Glyphs</span>
						<input
							aria-label="Noise glyphs"
							value={getNoiseSeed()}
							onInput={(event) => typeNoiseSeed(event.currentTarget.value)}
						/>
					</label>
				) : null}
				<label>
					<span>Size</span>
					<input
						type="range"
						aria-label="Font size"
						min="4"
						max="72"
						step="1"
						value={getFontSize()}
						onInput={(event) => setFontSize(Number(event.currentTarget.value))}
					/>
					<output>{getFontSize()}px</output>
				</label>
				<label>
					<span>Leading</span>
					<input
						type="range"
						aria-label="Line height"
						min="0.5"
						max="2.5"
						step="0.05"
						value={getLineHeight()}
						onInput={(event) =>
							setLineHeight(Number(event.currentTarget.value))
						}
					/>
					<output>{getLineHeight()}</output>
				</label>
				{axes()
					.filter((axis) => !axis.hidden)
					.map((axis) => (
						<label data-wide key={axis.id}>
							<span>{axis.tag}</span>
							<input
								type="range"
								aria-label={`${axis.name} (${axis.tag})`}
								min={axis.min}
								max={axis.max}
								step="1"
								value={coordinate(axis)}
								onInput={(event) => {
									const value = Number(event.currentTarget.value)
									setCoordinates((current) => ({
										...current,
										[axis.id]: value,
									}))
								}}
							/>
							<output>{coordinate(axis)}</output>
						</label>
					))}
				<label data-wide>
					<span>Colors</span>
					<select
						aria-label="Preview colors"
						value={getColors()}
						onChange={(event) =>
							setColors(event.currentTarget.value as "dark" | "light")
						}
					>
						<option value="dark">White on black</option>
						<option value="light">Black on white</option>
					</select>
				</label>
				{getSample() === "noise" ? null : (
					<label data-wide>
						<span>Text</span>
						<textarea
							aria-label="Preview text"
							cols={PREVIEW_TEXT_WRAP_COLUMNS}
							rows={2}
							wrap="soft"
							value={getText()}
							onInput={(event) => {
								setSample("custom")
								setText(event.currentTarget.value)
							}}
						/>
					</label>
				)}
				<output
					data-live-font-status
					data-error={diagnostic() !== undefined}
					data-degraded={degradedDiagnostic() !== undefined}
					aria-live="polite"
				>
					{status()}
				</output>
			</preview-options>
			<preview-scroll
				ref={(node) => {
					proofElement = node
				}}
				tabIndex={0}
				aria-label="Rendered preview"
				data-colors={getColors()}
				data-live-font={activeFamily() === null ? "pending" : "ready"}
				data-compilation-ms={timings()?.total}
				data-projection-ingestion-ms={timings()?.projectionAndIngestion}
				data-compilation-queue-ms={timings()?.queueing}
				data-serialization-ms={timings()?.serialization}
				data-activation-ms={activation()}
				data-paint-ms={getPaintDuration() ?? undefined}
				style={styleString({
					fontFamily:
						activeFamily() === null ? undefined : `"${activeFamily()}"`,
					fontSize: `${getFontSize()}px`,
					fontVariationSettings: fontVariationSettings(),
					lineHeight: getLineHeight(),
				})}
			>
				<preview-proof>{proofText()}</preview-proof>
			</preview-scroll>
		</preview-tile>
	)
}
