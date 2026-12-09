/**
 * The legacy family and subfamily (name IDs 1 and 2) for a typographic
 * family and style. Legacy subfamilies are limited to Regular, Italic, Bold,
 * and Bold Italic, which older applications use to link four styles; any
 * other weight or width moves into the legacy family, as in "Theia Medium"
 * with subfamily "Regular".
 */
export function legacyFontNames(
	typographicFamily: string,
	typographicSubfamily: string,
): { readonly family: string; readonly subfamily: string } {
	const words = typographicSubfamily.trim().split(/\s+/u).filter(Boolean)
	const italic = words.at(-1) === "Italic"
	const style = (italic ? words.slice(0, -1) : words).join(" ")
	if (style === "" || style === "Regular")
		return {
			family: typographicFamily,
			subfamily: italic ? "Italic" : "Regular",
		}
	if (style === "Bold")
		return {
			family: typographicFamily,
			subfamily: italic ? "Bold Italic" : "Bold",
		}
	return {
		family: `${typographicFamily} ${style}`,
		subfamily: italic ? "Italic" : "Regular",
	}
}
