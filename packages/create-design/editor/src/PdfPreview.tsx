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
	pdfPreviewCompilationAtoms,
	pdfPreviewResourceAtoms,
} from "./design-tile-states.ts"

import {
	browserPdfPreviewEnvironment,
	createBrowserPdfPreviewManager,
} from "./browser-pdf-preview.ts"
import {
	createPdfProjectionGraph,
	createLivePdfCompiler,
} from "@create-design/pdf"
import css from "./PdfPreview.module.css"
import { activeDesignArtboard } from "@create-design/model"
import type { ExportPreflightPreferences } from "@create-design/pdf"
import type { PdfExportTarget } from "@create-design/pdf"
import type { DesignArtboard, DesignDocument } from "./types.ts"
import type { DesignTextService } from "@create-design/text"

function createCompiler(textService: DesignTextService | undefined) {
	return createLivePdfCompiler({
		graph: createPdfProjectionGraph(
			textService === undefined ? {} : { textService },
		),
		...(textService === undefined ? {} : { textService }),
	})
}

export function PdfPreview(props: {
	readonly document: DesignDocument
	readonly artboard?: DesignArtboard
	readonly preflightPreferences?: ExportPreflightPreferences
	readonly target?: PdfExportTarget
	readonly textService?: DesignTextService
}): SpaElement {
	const id = useId()
	const getCompilation = useGetter(pdfPreviewCompilationAtoms, id)
	const setCompilation = useSetter(pdfPreviewCompilationAtoms, id)
	const getPreview = useGetter(pdfPreviewResourceAtoms, id)
	const setPreview = useSetter(pdfPreviewResourceAtoms, id)
	const dispose = useDisposal()
	const environment = browserPdfPreviewEnvironment()
	const manager =
		environment === null ? null : createBrowserPdfPreviewManager(environment)
	let compiler: ReturnType<typeof createCompiler> | null = null
	let stopObservingManager: (() => void) | undefined
	let disposed = false
	onCleanup(() => {
		disposed = true
		stopObservingManager?.()
		manager?.dispose()
		dispose(pdfPreviewCompilationAtoms, id)
		dispose(pdfPreviewResourceAtoms, id)
	})
	onMount(() => {
		stopObservingManager = manager?.subscribe((state) => {
			if (!disposed) setPreview(state)
		})
	})

	const target = (): PdfExportTarget =>
		props.target ?? props.artboard ?? activeDesignArtboard(props.document)

	// One compiler serves one text service.
	onCommit(
		() => props.textService,
		(textService) => {
			const current = createCompiler(textService)
			compiler = current
			const stopObserving = current.subscribe((state) => {
				if (!disposed) setCompilation(state)
			})
			current.start()
			return () => {
				stopObserving()
				current.stop()
			}
		},
	)

	// A request is made for each new combination of the inputs a proof is
	// compiled from. `requested` holds the combination last asked for.
	let requested: readonly unknown[] = []
	let requests = 0
	onCommit(
		() => {
			const next = [
				props.textService,
				props.document.artboards,
				props.document.blends,
				props.document.groups,
				props.document.layers,
				props.document.objects,
				props.document.swatches,
				props.document.title,
				props.preflightPreferences,
				target(),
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
			compiler?.request(props.document, target(), props.preflightPreferences)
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
							message: "This browser cannot create PDF preview resources.",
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
		const readyWarnings =
			compilation.status === "ready"
				? compilation.artifact.preflight.summary.warnings
				: 0
		const readyNotices =
			compilation.status === "ready"
				? compilation.artifact.preflight.summary.infos
				: 0
		return preview.status === "loading"
			? preview.active === null
				? "Loading PDF proof…"
				: "Updating PDF proof…"
			: compilation.status === "compiling"
				? preview.active === null
					? "Compiling PDF proof…"
					: "Updating PDF proof…"
				: readyWarnings + readyNotices > 0
					? `PDF ready · ${readyWarnings} warnings · ${readyNotices} notices`
					: timings === undefined
						? "PDF proof pending"
						: `Live PDF · ${timings.total.toFixed(1)} ms`
	}
	const activeFrame = (): Children => {
		const active = getPreview().active
		return active === null ? null : (
			<iframe key={active.url} src={active.url} title="Live PDF proof" />
		)
	}
	const pendingFrame = (): Children => {
		const pending = getPreview().pending
		return pending === null ? null : (
			<iframe
				key={pending.url}
				data-pending
				src={pending.url}
				title="Loading live PDF proof"
				onError={() =>
					manager?.didFail(
						pending,
						new Error(
							"The browser PDF viewer failed to load the generated PDF.",
						),
					)
				}
				onLoad={() => manager?.didLoad(pending)}
			/>
		)
	}
	const timingsReadout = (): Children => {
		const timings = getPreview().active?.timings
		return timings === undefined ? null : (
			<pdf-preview-timings>
				<span>queue {timings.queueing.toFixed(1)}</span>
				<span>project {timings.projection.toFixed(1)}</span>
				<span>
					validate/write {timings.validationAndSerialization.toFixed(1)}
				</span>
				<span>activate {timings.activation.toFixed(1)} ms</span>
			</pdf-preview-timings>
		)
	}

	return (
		<pdf-preview
			className={css.class}
			data-status={diagnostic() === null ? getPreview().status : "failed"}
		>
			<pdf-preview-frame>
				{getPreview().active === null && getPreview().pending === null ? (
					<p>Generated PDF output will appear here.</p>
				) : null}
				{activeFrame()}
				{pendingFrame()}
			</pdf-preview-frame>
			<pdf-preview-status title={status()}>{status()}</pdf-preview-status>
			{timingsReadout()}
		</pdf-preview>
	)
}
