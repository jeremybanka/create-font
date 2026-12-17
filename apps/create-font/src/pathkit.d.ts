declare module "pathkit-wasm" {
	interface Path {
		moveTo(x: number, y: number): void
		lineTo(x: number, y: number): void
		cubicTo(
			a: number,
			b: number,
			c: number,
			d: number,
			x: number,
			y: number,
		): void
		close(): void
		simplify(): Path | null
		toCmds(): number[][]
		delete(): void
	}
	interface PathKit {
		NewPath(): Path
		MOVE_VERB: number
		LINE_VERB: number
		QUAD_VERB: number
		CUBIC_VERB: number
		CLOSE_VERB: number
	}
	export default function init(options: {
		wasmBinary: Uint8Array
	}): Promise<PathKit>
}
