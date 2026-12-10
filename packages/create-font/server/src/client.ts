import { treaty, type Treaty } from "@elysiajs/eden"

import type { CreateFontRpc } from "./rpc.ts"

/**
 * Eden revives JSON strings that look like dates, numbers or booleans, so a
 * source's ISO `createdAt` would arrive as a `Date` and a family named
 * "1984" as a number. Source values are plain JSON, so successful JSON
 * responses are parsed as written, and WebSocket events (which Eden only
 * revives dates in) don't parse dates.
 */
export function createFontRpcClient(
	origin: string,
	options: Pick<Treaty.Config, "fetcher"> = {},
): Treaty.Create<CreateFontRpc> {
	return treaty<CreateFontRpc>(origin, {
		...options,
		parseDate: false,
		onResponse: async (response) =>
			response.ok &&
			response.headers.get("content-type")?.split(";")[0] === "application/json"
				? ((await response.json()) as unknown)
				: undefined,
	})
}

export type CreateFontRpcClient = ReturnType<typeof createFontRpcClient>
