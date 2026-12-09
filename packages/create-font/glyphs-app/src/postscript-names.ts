/** A family or style name with only the characters PostScript names allow. */
export function postScriptFamilyName(name: string): string {
	return name.normalize("NFKD").replace(/[^A-Za-z0-9]/gu, "") || "ImportedFont"
}
