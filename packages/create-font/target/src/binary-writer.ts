export class BinaryWriter {
	readonly #bytes: number[] = []

	get length(): number {
		return this.#bytes.length
	}

	u8(value: number): void {
		this.#bytes.push(value & 0xff)
	}

	i8(value: number): void {
		this.u8(value)
	}

	u16(value: number): void {
		this.u8(value >>> 8)
		this.u8(value)
	}

	i16(value: number): void {
		this.u16(value)
	}

	u32(value: number): void {
		const unsigned = value >>> 0
		this.u8(unsigned >>> 24)
		this.u8(unsigned >>> 16)
		this.u8(unsigned >>> 8)
		this.u8(unsigned)
	}

	i32(value: number): void {
		this.u32(value)
	}

	fixed(value: number): void {
		this.i32(Math.round(value * 65_536))
	}

	f2dot14(value: number): void {
		this.i16(Math.round(value * 16_384))
	}

	u64(value: bigint): void {
		for (let shift = 56n; shift >= 0n; shift -= 8n) {
			this.u8(Number((value >> shift) & 0xffn))
		}
	}

	tag(value: string): void {
		if (value.length !== 4) throw new TypeError(`Expected a four-byte tag.`)
		for (let index = 0; index < 4; index += 1) {
			this.u8(value.charCodeAt(index))
		}
	}

	bytes(value: Uint8Array | readonly number[]): void {
		for (const byte of value) this.u8(byte)
	}

	padTo(alignment: number): void {
		while (this.length % alignment !== 0) this.u8(0)
	}

	toUint8Array(): Uint8Array {
		return Uint8Array.from(this.#bytes)
	}
}
