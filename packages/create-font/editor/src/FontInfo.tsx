import {
	MAX_OVERSHOOT_DEPTH,
	VERTICAL_ALIGNMENT_METRIC_IDS,
	type EditorFontSource,
	type VerticalAlignmentMetricId,
} from "@create-font/states"
import type { SpaElement } from "@atom.io/spa"
import { useGetter } from "@atom.io/spa"
import type { EditorWorkspace } from "./editor-workspace.ts"
import css from "./FontInfo.module.css"
import { NumericInput } from "@create-art/editor"

export interface FontInfoProps {
	readonly workspace: EditorWorkspace
}

type Names = EditorFontSource["names"]
type Metadata = EditorFontSource["metadata"]
type Metrics = EditorFontSource["metrics"]
type Style = EditorFontSource["style"]

export function FontInfo(props: FontInfoProps): SpaElement {
	const workspace = props.workspace
	const getNames = useGetter(workspace.font.atoms.names)
	const getMetadata = useGetter(workspace.font.atoms.metadata)
	const getMetrics = useGetter(workspace.font.atoms.metrics)
	const getStyle = useGetter(workspace.font.atoms.style)
	const getAxes = useGetter(workspace.font.selectors.editorAxesSource)
	const getMasters = useGetter(workspace.font.selectors.editorMastersSource)
	const getInstances = useGetter(workspace.font.selectors.editorInstancesSource)
	const names = (): Names => getNames() ?? workspace.document.names
	const metadata = (): Metadata => getMetadata() ?? workspace.document.metadata
	const metrics = (): Metrics => getMetrics() ?? workspace.document.metrics
	const style = (): Style => getStyle() ?? workspace.document.style
	const axes = () => getAxes() ?? []
	const setNames = <Key extends keyof Names>(key: Key, value: Names[Key]) => {
		workspace.font.silo.setState(
			workspace.font.atoms.names,
			Object.freeze({ ...names(), [key]: value }),
		)
		workspace.font.actions.markDocumentChanged()
	}
	const setMetadata = <Key extends keyof Metadata>(
		key: Key,
		value: Metadata[Key],
	) => {
		workspace.font.silo.setState(
			workspace.font.atoms.metadata,
			Object.freeze({ ...metadata(), [key]: value }),
		)
		workspace.font.actions.markDocumentChanged()
	}
	const setMetrics = <Key extends keyof Metrics>(
		key: Key,
		value: Metrics[Key],
	) => {
		workspace.font.silo.setState(
			workspace.font.atoms.metrics,
			Object.freeze({ ...metrics(), [key]: value }),
		)
		workspace.font.actions.markDocumentChanged()
	}
	const setStyle = <Key extends keyof Style>(key: Key, value: Style[Key]) => {
		workspace.font.silo.setState(
			workspace.font.atoms.style,
			Object.freeze({ ...style(), [key]: value }),
		)
		workspace.font.actions.markDocumentChanged()
	}
	const setOvershoot = (
		key: VerticalAlignmentMetricId,
		value: number,
	): void => {
		const current = metrics()
		workspace.font.silo.setState(
			workspace.font.atoms.metrics,
			Object.freeze({
				...current,
				overshoots: Object.freeze({ ...current.overshoots, [key]: value }),
			}),
		)
		workspace.font.actions.markDocumentChanged()
	}

	return (
		<font-info className={css.class}>
			<info-heading>
				<p>Font source</p>
				<h1>Font Info</h1>
				<span>
					Global naming, technical characteristics, metrics, and design space.
				</span>
			</info-heading>

			<info-layout>
				<info-section>
					<section-heading>
						<heading-copy>
							<h2>Naming</h2>
							<p>Names exposed to applications and operating systems.</p>
						</heading-copy>
					</section-heading>
					<field-grid>
						<TextField
							label="Family"
							value={names().family}
							onInput={(value) => setNames("family", value)}
						/>
						<TextField
							label="Subfamily"
							value={names().subfamily}
							onInput={(value) => setNames("subfamily", value)}
						/>
						<TextField
							label="Typographic family"
							value={names().typographicFamily}
							onInput={(value) => setNames("typographicFamily", value)}
						/>
						<TextField
							label="Typographic subfamily"
							value={names().typographicSubfamily}
							onInput={(value) => setNames("typographicSubfamily", value)}
						/>
						<TextField
							label="Full name"
							value={names().fullName}
							onInput={(value) => setNames("fullName", value)}
						/>
						<TextField
							label="PostScript name"
							value={names().postScriptName}
							onInput={(value) => setNames("postScriptName", value)}
						/>
						<TextField
							label="Unique ID"
							value={names().uniqueId}
							onInput={(value) => setNames("uniqueId", value)}
						/>
						<TextField
							label="Version string"
							value={names().version}
							onInput={(value) => setNames("version", value)}
						/>
					</field-grid>
				</info-section>

				<info-section>
					<section-heading>
						<heading-copy>
							<h2>Characteristics</h2>
							<p>Global font identity and OpenType classification.</p>
						</heading-copy>
					</section-heading>
					<field-grid>
						<NumberField
							label="Units per em"
							value={metadata().unitsPerEm}
							onInput={(value) => setMetadata("unitsPerEm", value)}
						/>
						<NumberField
							label="Font revision"
							step={0.001}
							value={metadata().fontRevision}
							onInput={(value) => setMetadata("fontRevision", value)}
						/>
						<TextField
							label="Vendor ID"
							value={metadata().vendorId}
							onInput={(value) => setMetadata("vendorId", value)}
						/>
						<NumberField
							label="Lowest PPEM"
							value={metadata().lowestPpem}
							onInput={(value) => setMetadata("lowestPpem", value)}
						/>
						<NumberField
							label="Weight class"
							value={style().weightClass}
							onInput={(value) => setStyle("weightClass", value)}
						/>
						<NumberField
							label="Width class"
							value={style().widthClass}
							onInput={(value) => setStyle("widthClass", value)}
						/>
						<NumberField
							label="Italic angle"
							step={0.1}
							value={style().italicAngle}
							onInput={(value) => setStyle("italicAngle", value)}
						/>
						<flag-group>
							<span>Style flags</span>
							<label>
								<input
									type="checkbox"
									checked={style().bold}
									onChange={(event) =>
										setStyle("bold", event.currentTarget.checked)
									}
								/>
								Bold
							</label>
							<label>
								<input
									type="checkbox"
									checked={style().italic}
									onChange={(event) =>
										setStyle("italic", event.currentTarget.checked)
									}
								/>
								Italic
							</label>
							<label>
								<input
									type="checkbox"
									checked={style().oblique}
									onChange={(event) =>
										setStyle("oblique", event.currentTarget.checked)
									}
								/>
								Oblique
							</label>
						</flag-group>
					</field-grid>
				</info-section>

				<info-section>
					<section-heading>
						<heading-copy>
							<h2>Vertical metrics</h2>
							<p>Shared layout and platform metric values.</p>
						</heading-copy>
					</section-heading>
					<field-grid>
						{(
							[
								["Ascender", "ascender"],
								["Descender", "descender"],
								["Line gap", "lineGap"],
								["Windows ascent", "winAscent"],
								["Windows descent", "winDescent"],
								["x-height", "xHeight"],
								["Cap height", "capHeight"],
								["Underline position", "underlinePosition"],
								["Underline thickness", "underlineThickness"],
							] as const
						).map(([label, key]) => (
							<NumberField
								key={key}
								label={label}
								value={metrics()[key]}
								onInput={(value) => setMetrics(key, value)}
							/>
						))}
					</field-grid>
					<section-heading>
						<heading-copy>
							<h3>Alignment overshoots</h3>
							<p>Permitted rounded-outline depth beyond each alignment line.</p>
						</heading-copy>
					</section-heading>
					<field-grid>
						{VERTICAL_ALIGNMENT_METRIC_IDS.map((key) => (
							<NumberField
								key={`overshoot:${key}`}
								label={`${overshootLabel(key)} overshoot`}
								value={metrics().overshoots[key]}
								min={0}
								max={MAX_OVERSHOOT_DEPTH}
								onInput={(value) => setOvershoot(key, value)}
							/>
						))}
					</field-grid>
				</info-section>

				<info-section data-wide="true">
					<section-heading>
						<heading-copy>
							<h2>Design space</h2>
							<p>Axes, source masters, and named instances in this font.</p>
						</heading-copy>
					</section-heading>
					<design-space-grid>
						<entity-list>
							<h3>Axes</h3>
							{axes().map((axis) => (
								<article key={axis.id}>
									<strong>{axis.name}</strong>
									<code>{axis.tag}</code>
									<span>
										{axis.min} / {axis.default} / {axis.max}
									</span>
								</article>
							))}
						</entity-list>
						<entity-list>
							<h3>Masters</h3>
							{(getMasters() ?? []).map((master) => (
								<article key={master.id}>
									<strong>{master.name}</strong>
									<code>{master.kind}</code>
									<span>
										{master.kind === "default"
											? "Default source"
											: axes()
													.map(
														(axis) =>
															`${axis.tag} ${master.location[axis.id] ?? axis.default}`,
													)
													.join(" · ")}
									</span>
								</article>
							))}
						</entity-list>
						<entity-list>
							<h3>Instances</h3>
							{(getInstances() ?? []).map((instance) => (
								<article key={instance.id}>
									<strong>{instance.name}</strong>
									<code>{instance.elidable ? "elidable" : "named"}</code>
									<span>
										{axes()
											.map(
												(axis) =>
													`${axis.tag} ${instance.coordinates[axis.id] ?? axis.default}`,
											)
											.join(" · ")}
									</span>
								</article>
							))}
						</entity-list>
					</design-space-grid>
				</info-section>
			</info-layout>
		</font-info>
	)
}

function TextField(props: {
	readonly label: string
	readonly onInput: (value: string) => void
	readonly value: string
}): SpaElement {
	return (
		<text-field>
			<label>
				<span>{props.label}</span>
				<input
					type="text"
					value={props.value}
					onInput={(event) => props.onInput(event.currentTarget.value)}
				/>
			</label>
		</text-field>
	)
}

function NumberField(props: {
	readonly label: string
	readonly max?: number
	readonly min?: number
	readonly onInput: (value: number) => void
	readonly step?: number | "any"
	readonly value: number
}): SpaElement {
	return (
		<number-field>
			<label>
				<span>{props.label}</span>
				<NumericInput
					aria-label={props.label}
					appearance="roomy"
					{...(props.min === undefined ? {} : { min: props.min })}
					{...(props.max === undefined ? {} : { max: props.max })}
					step={props.step ?? 1}
					arrowStep={1}
					value={props.value}
					onCommit={(value) => props.onInput(value)}
				/>
			</label>
		</number-field>
	)
}

function overshootLabel(key: VerticalAlignmentMetricId): string {
	return (
		{
			baseline: "Baseline",
			ascender: "Ascender",
			descender: "Descender",
			winAscent: "Windows ascent",
			winDescent: "Windows descent",
			xHeight: "x-height",
			capHeight: "Cap height",
			underlinePosition: "Underline position",
		} as const
	)[key]
}
