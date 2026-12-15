import { execFileSync } from "node:child_process"
import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"

// Fontspector groups inputs by directory. Passing OFL.txt and dist/*.ttf
// separately skips the comparison of the license text with the actual fonts.
const checks = [
	"googlefonts/family/has_license",
	"googlefonts/font_copyright",
	"googlefonts/license/OFL_body_text",
	"googlefonts/license/OFL_copyright",
	"googlefonts/name/mandatory_entries",
	"googlefonts/name/description_max_length",
	"googlefonts/name/license",
	"googlefonts/name/license_url",
	"googlefonts/name/rfn",
	"googlefonts/fstype",
]
const fonts = process.argv.slice(2)
if (!fonts.length) throw new Error("Expected built font files.")
const dir = mkdtempSync(join(tmpdir(), "font-license-"))
try {
	copyFileSync("OFL.txt", join(dir, "OFL.txt"))
	for (const path of fonts) copyFileSync(path, join(dir, basename(path)))
	execFileSync(
		"fontspector",
		[
			"-p",
			"googlefonts",
			"--skip-network",
			"--error-code-on",
			"warn",
			...checks.flatMap((id) => ["-c", id]),
			"OFL.txt",
			...fonts.map((file) => basename(file)),
		],
		{ cwd: dir, stdio: "inherit" },
	)
} finally {
	rmSync(dir, { recursive: true, force: true })
}
