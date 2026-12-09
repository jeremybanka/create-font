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
import {
	pngPreviewCompilationAtoms,
	pngPreviewUrlAtoms,
} from "./design-tile-states.ts"
import {
	createLivePngCompiler,
	type PngExportRequest,
} from "@create-design/png"
import type { DesignDocument } from "./types.ts"
import css from "./PngPreview.module.css"
import { createPngWorkerClient } from "./png-worker-client.ts"

export function PngPreview(
	props: Readonly<{
		document: DesignDocument
		request: PngExportRequest
	}>,
): SpaElement {
	const id = useId()
	const getState = useGetter(pngPreviewCompilationAtoms, id)
	const setState = useSetter(pngPreviewCompilationAtoms, id)
	const getUrl = useGetter(pngPreviewUrlAtoms, id)
	const setUrl = useSetter(pngPreviewUrlAtoms, id)
	const dispose = useDisposal()
	const worker = createPngWorkerClient()
	const compiler = createLivePngCompiler({
		compile(document, request, options) {
			const task = worker.rasterize(document, request)
			options?.signal?.addEventListener("abort", task.cancel, {
				once: true,
			})
			return task.promise
		},
	})
	let stopObservingCompiler: (() => void) | undefined
	let disposed = false
	onMount(() => {
		stopObservingCompiler = compiler.subscribe((state) => {
			if (!disposed) setState(state)
		})
		compiler.start()
	})
	onCleanup(() => {
		disposed = true
		stopObservingCompiler?.()
		compiler.stop()
		worker.dispose()
		dispose(pngPreviewCompilationAtoms, id)
		dispose(pngPreviewUrlAtoms, id)
	})

	// A request is made for each new document or export request.
	let requestedDocument: DesignDocument | undefined
	let requestedExport: PngExportRequest | undefined
	let requests = 0
	onCommit(
		() => {
			if (
				requests === 0 ||
				requestedDocument !== props.document ||
				requestedExport !== props.request
			) {
				requestedDocument = props.document
				requestedExport = props.request
				requests += 1
			}
			return requests
		},
		() => {
			compiler.request(props.document, props.request)
		},
	)

	// Each compiled generation is shown through an object URL of its own.
	onCommit(
		() => {
			const state = getState()
			return state.status === "ready" ? state.artifact.generation : -1
		},
		() => {
			const state = getState()
			if (state.status !== "ready") return
			const first = state.artifact.result.artifacts[0]
			if (first === undefined) return
			const next = URL.createObjectURL(
				new Blob([new Uint8Array(first.bytes).buffer], { type: "image/png" }),
			)
			setUrl(next)
			return () => URL.revokeObjectURL(next)
		},
	)

	const status = (): string => {
		const state = getState()
		return state.status === "failed"
			? (state.diagnostics[0]?.message ?? "PNG preview failed.")
			: state.status === "compiling"
				? "Rasterizing PNG proof…"
				: state.status === "ready"
					? `Live PNG · ${state.artifact.timings.total.toFixed(1)} ms`
					: "PNG proof pending"
	}
	return (
		<png-preview className={css.class} data-status={getState().status}>
			<png-preview-frame>
				{getUrl() === null ? (
					<p>Generated PNG output will appear here.</p>
				) : (
					<img src={getUrl() ?? undefined} alt="Live PNG proof" />
				)}
			</png-preview-frame>
			<png-preview-status>{status()}</png-preview-status>
		</png-preview>
	)
}
