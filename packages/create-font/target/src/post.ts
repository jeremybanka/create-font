/** The 258 standard Macintosh glyph names that post format 2 indexes. */
const STANDARD_MAC_GLYPH_NAMES =
	`.notdef .null nonmarkingreturn space exclam quotedbl
numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus
comma hyphen period slash zero one two three four five six seven eight nine colon
semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V
W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f
g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde Adieresis
Aring Ccedilla Eacute Ntilde Odieresis Udieresis aacute agrave acircumflex adieresis
atilde aring ccedilla eacute egrave ecircumflex edieresis iacute igrave icircumflex
idieresis ntilde oacute ograve ocircumflex odieresis otilde uacute ugrave ucircumflex
udieresis dagger degree cent sterling section bullet paragraph germandbls registered
copyright trademark acute dieresis notequal AE Oslash infinity plusminus lessequal
greaterequal yen mu partialdiff summation product pi integral ordfeminine
ordmasculine Omega ae oslash questiondown exclamdown logicalnot radical florin
approxequal Delta guillemotleft guillemotright ellipsis nonbreakingspace Agrave Atilde
Otilde OE oe endash emdash quotedblleft quotedblright quoteleft quoteright divide
lozenge ydieresis Ydieresis fraction currency guilsinglleft guilsinglright fi fl
daggerdbl periodcentered quotesinglbase quotedblbase perthousand Acircumflex
Ecircumflex Aacute Edieresis Egrave Iacute Icircumflex Idieresis Igrave Oacute
Ocircumflex apple Ograve Uacute Ucircumflex Ugrave dotlessi circumflex tilde macron
breve dotaccent ring cedilla hungarumlaut ogonek caron Lslash lslash Scaron scaron
Zcaron zcaron brokenbar Eth eth Yacute yacute Thorn thorn minus multiply onesuperior
twosuperior threesuperior onehalf onequarter threequarters franc Gbreve gbreve Idotaccent
Scedilla scedilla Cacute cacute Ccaron ccaron dcroat`.split(/\s+/)

const STANDARD_INDEX = new Map(
	STANDARD_MAC_GLYPH_NAMES.map((name, index) => [name, index]),
)

const POST_GLYPH_NAME = /^(?:\.notdef|[A-Za-z_][A-Za-z0-9._]{0,62})$/

export interface PostGlyphNames {
	/** glyphNameIndex for each glyph: below 258 is a standard name. */
	readonly indices: readonly number[]
	/** The names stored as Pascal strings, in index order from 258. */
	readonly customNames: readonly string[]
}

/**
 * Chooses each glyph's post table name. A glyph whose name is not a valid
 * PostScript glyph name (letters, digits, period and underscore, at most 63
 * characters, not starting with a digit or period) is named `glyph` plus its
 * index instead, so every stored name is valid and unique.
 */
export function postGlyphNames(
	glyphs: readonly { readonly name: string }[],
): PostGlyphNames {
	const valid = glyphs.map((glyph) => POST_GLYPH_NAME.test(glyph.name))
	const used = new Set(
		glyphs.filter((_, index) => valid[index]).map(({ name }) => name),
	)
	const customNames: string[] = []
	const indices = glyphs.map((glyph, index) => {
		let name = glyph.name
		if (!valid[index]) {
			name = `glyph${index}`
			while (used.has(name)) name = `${name}_`
			used.add(name)
		}
		const standard = STANDARD_INDEX.get(name)
		if (standard !== undefined) return standard
		customNames.push(name)
		return STANDARD_MAC_GLYPH_NAMES.length + customNames.length - 1
	})
	return { indices, customNames }
}

/** Byte length of a post format 2 table for these glyph names. */
export function postTableLength(names: PostGlyphNames): number {
	return (
		32 +
		2 +
		2 * names.indices.length +
		names.customNames.reduce((length, name) => length + 1 + name.length, 0)
	)
}
