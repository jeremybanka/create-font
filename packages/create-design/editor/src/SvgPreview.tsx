import type { Children, SpaElement } from "@atom.io/spa"
import {
	onCleanup,
	onCommit,
	onMount,
	useDisposal,
	useGetter,
	useId,
	useSetter,
} from "@atom.io/spa"
import {
	svgPreviewCompilationAtoms,
	svgPreviewResourceAtoms,
} from "./design-tile-states.ts"
import { createLiveSvgCompiler, type SvgExportTarget } from "@create-design/svg"
import {
	browserSvgPreviewEnvironment,
	createBrowserSvgPreviewManager,
} from "./browser-svg-preview.ts"
import css from "./SvgPreview.module.css"
import type { DesignDocument } from "./types.ts"

export function SvgPreview(props: {
	readonly document: DesignDocument
	readonly target: SvgExportTarget
}): SpaElement {
	const id = useId()
	const getCompilation = useGetter(svgPreviewCompilationAtoms, id)
	const setCompilation = useSetter(svgPreviewCompilationAtoms, id)
	const getPreview = useGetter(svgPreviewResourceAtoms, id)
	const setPreview = useSetter(svgPreviewResourceAtoms, id)
	const dispose = useDisposal()
	const compiler = createLiveSvgCompiler()
	const environment = browserSvgPreviewEnvironment()
	const manager =
		environment === null ? null : createBrowserSvgPreviewManager(environment)
	let stopObservingCompiler: (() => void) | undefined
	let stopObservingManager: (() => void) | undefined
	let disposed = false
	onMount(() => {
		stopObservingCompiler = compiler.subscribe((state) => {
			if (!disposed) setCompilation(state)
		})
		stopObservingManager = manager?.subscribe((state) => {
			if (!disposed) setPreview(state)
		})
		compiler.start()
	})
	onCleanup(() => {
		disposed = true
		stopObservingCompiler?.()
		stopObservingManager?.()
		compiler.stop()
		manager?.dispose()
		dispose(svgPreviewCompilationAtoms, id)
		dispose(svgPreviewResourceAtoms, id)
	})

	// A request is made for each new combination of the inputs a proof is
	// compiled from. `requested` holds the combination last asked for.
	let requested: readonly unknown[] = []
	let requests = 0
	onCommit(
		() => {
			const next = [
				props.document.artboards,
				props.document.blends,
				props.document.groups,
				props.document.layers,
				props.document.objects,
				props.document.swatches,
				props.document.title,
				props.target,
			]
			if (
				requests === 0 ||
				next.some((value, index) => !Object.is(value, requested[index]))
			) {
				requested = next
				requests += 1
			}
			return requests
		},
		() => {
			compiler.request(props.document, props.target)
		},
	)

	// A compiled proof that the browser is neither showing nor loading.
	onCommit(
		() => {
			const compilation = getCompilation()
			const preview = getPreview()
			return manager === null ||
				compilation.status !== "ready" ||
				compilation.artifact.generation ===
					preview.active?.artifact.generation ||
				compilation.artifact.generation === preview.pending?.artifact.generation
				? null
				: compilation.artifact
		},
		(artifact) => {
			if (artifact !== null) manager?.activate(artifact)
		},
	)

	const diagnostic = () => {
		const compilation = getCompilation()
		const preview = getPreview()
		return compilation.status === "failed"
			? (compilation.diagnostics[0] ?? null)
			: preview.status === "failed"
				? preview.diagnostic
				: manager === null
					? {
							message: "This browser cannot create SVG preview resources.",
							stage: "activation" as const,
						}
					: null
	}
	const status = (): string => {
		const failure = diagnostic()
		if (failure !== null) return `${failure.stage}: ${failure.message}`
		const compilation = getCompilation()
		const preview = getPreview()
		const timings = preview.active?.timings
		const warnings =
			compilation.status === "ready"
				? compilation.artifact.preflight.summary.warnings
				: 0
		return preview.status === "loading"
			? preview.active === null
				? "Loading SVG proof…"
				: "Updating SVG proof…"
			: compilation.status === "compiling"
				? preview.active === null
					? "Compiling SVG proof…"
					: "Updating SVG proof…"
				: warnings > 0
					? `SVG ready · ${warnings} warnings`
					: timings === undefined
						? "SVG proof pending"
						: `Live SVG · ${timings.total.toFixed(1)} ms`
	}
	const activeFrame = (): Children => {
		const active = getPreview().active
		return active === null ? null : (
			<iframe key={active.url} src={active.url} title="Live SVG proof" />
		)
	}
	const pendingFrame = (): Children => {
		const pending = getPreview().pending
		return pending === null ? null : (
			<iframe
				key={pending.url}
				data-pending
				src={pending.url}
				title="Loading live SVG proof"
				onError={() =>
					manager?.didFail(
						pending,
						new Error("The browser failed to load the generated SVG."),
					)
				}
				onLoad={() => manager?.didLoad(pending)}
			/>
		)
	}
	const timingsReadout = (): Children => {
		const timings = getPreview().active?.timings
		return timings === undefined ? null : (
			<svg-preview-timings>
				<span>queue {timings.queueing.toFixed(1)}</span>
				<span>project {timings.projection.toFixed(1)}</span>
				<span>write {timings.serialization.toFixed(1)}</span>
				<span>activate {timings.activation.toFixed(1)} ms</span>
			</svg-preview-timings>
		)
	}

	return (
		<svg-preview
			className={css.class}
			data-status={diagnostic() === null ? getPreview().status : "failed"}
		>
			<svg-preview-frame>
				{getPreview().active === null && getPreview().pending === null ? (
					<p>Generated SVG output will appear here.</p>
				) : null}
				{activeFrame()}
				{pendingFrame()}
			</svg-preview-frame>
			<svg-preview-status title={status()}>{status()}</svg-preview-status>
			{timingsReadout()}
		</svg-preview>
	)
}
