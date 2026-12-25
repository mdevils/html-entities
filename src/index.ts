import {bodyRegExps, namedReferences} from './named-references.js';
import {numericUnicodeMap} from './numeric-unicode-map.js';
import {fromCodePoint, getCodePoint} from './surrogate-pairs.js';
import {trieData} from './trie-data.js';
import {loadTrie, longestMatch, type Trie} from './trie.js';

const allNamedReferences = {
    ...namedReferences,
    all: namedReferences.html5
};

export type Level = 'xml' | 'html4' | 'html5' | 'all';

interface CommonOptions {
    level?: Level;
}

export type EncodeMode = 'specialChars' | 'nonAscii' | 'nonAsciiPrintable' | 'nonAsciiPrintableOnly' | 'extensive';

export interface EncodeOptions extends CommonOptions {
    mode?: EncodeMode;
    numeric?: 'decimal' | 'hexadecimal';
}

export type DecodeScope = 'strict' | 'body' | 'attribute';

export interface DecodeOptions extends CommonOptions {
    scope?: DecodeScope;
}

const encodeRegExps: Record<EncodeMode, RegExp> = {
    specialChars: /[<>'"&]/g,
    nonAscii: /[<>'"&\u0080-\uD7FF\uE000-\uFFFF\uDC00-\uDFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]?/g,
    nonAsciiPrintable: /[<>'"&\x01-\x08\x0b\x0c\x0e-\x1f\x7f-\uD7FF\uE000-\uFFFF\uDC00-\uDFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]?/g,
    nonAsciiPrintableOnly: /[\x01-\x08\x0b\x0c\x0e-\x1f\x7f-\uD7FF\uE000-\uFFFF\uDC00-\uDFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]?/g,
    extensive: /[\x01-\x0c\x0e-\x1f\x21-\x2c\x2e-\x2f\x3a-\x40\x5b-\x60\x7b-\x7d\x7f-\uD7FF\uE000-\uFFFF\uDC00-\uDFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]?/g
};

const defaultEncodeOptions: EncodeOptions = {
    mode: 'specialChars',
    level: 'all',
    numeric: 'decimal'
};

/** Encodes all the necessary (specified by `level`) characters in the text */
export function encode(
    text: string | undefined | null,
    {mode = 'specialChars', numeric = 'decimal', level = 'all'}: EncodeOptions = defaultEncodeOptions
) {
    if (!text) {
        return '';
    }

    const encodeRegExp = encodeRegExps[mode];
    const references = allNamedReferences[level].characters;
    const isHex = numeric === 'hexadecimal';

    return String.prototype.replace.call(text, encodeRegExp, (input) => {
        let result = references[input];
        if (!result) {
            const code = input.length > 1 ? getCodePoint(input, 0)! : input.charCodeAt(0);
            result = (isHex ? '&#x' + code.toString(16) : '&#' + code) + ';';
        }
        return result;
    });
}

const defaultDecodeOptions: DecodeOptions = {
    scope: 'body',
    level: 'all'
};

const strict = /&(?:#\d+|#[xX][\da-fA-F]+|[0-9a-zA-Z]+);/g;
const attribute = /&(?:#\d+;?|#[xX][\da-fA-F]+;?|[0-9a-zA-Z]+[;=]?)/g;

const baseDecodeRegExps: Record<Exclude<Level, 'all'>, Record<DecodeScope, RegExp>> = {
    xml: {
        strict,
        attribute,
        body: bodyRegExps.xml
    },
    html4: {
        strict,
        attribute,
        body: bodyRegExps.html4
    },
    html5: {
        strict,
        attribute,
        body: bodyRegExps.html5
    }
};

const decodeRegExps: Record<Level, Record<DecodeScope, RegExp>> = {
    ...baseDecodeRegExps,
    all: baseDecodeRegExps.html5
};

const fromCharCode = String.fromCharCode;
const outOfBoundsChar = fromCharCode(65533);

const defaultDecodeEntityOptions: CommonOptions = {
    level: 'all'
};

/** Equivalent to `parseInt(str.slice(start), 10)`, without the substring allocation. */
function parseDecimalCode(str: string, start: number): number {
    let code = 0;
    let hasDigits = false;
    for (let i = start; i < str.length; i++) {
        const digit = str.charCodeAt(i) - 48;
        if (digit < 0 || digit > 9) {
            break;
        }
        code = code * 10 + digit;
        hasDigits = true;
    }
    return hasDigits ? code : NaN;
}

/** Equivalent to `parseInt(str.slice(start), 16)`, without the substring allocation. */
function parseHexCode(str: string, start: number): number {
    let code = 0;
    let hasDigits = false;
    for (let i = start; i < str.length; i++) {
        const charCode = str.charCodeAt(i);
        let digit;
        if (charCode >= 48 && charCode <= 57) {
            digit = charCode - 48;
        } else if (charCode >= 97 && charCode <= 102) {
            digit = charCode - 87;
        } else if (charCode >= 65 && charCode <= 70) {
            digit = charCode - 55;
        } else {
            break;
        }
        code = code * 16 + digit;
        hasDigits = true;
    }
    return hasDigits ? code : NaN;
}

/** Same as `parseDecimalCode`, but also returns the index right after the last consumed digit. */
function scanDecimalCode(str: string, start: number): [code: number, end: number] {
    let code = 0;
    let i = start;
    for (; i < str.length; i++) {
        const digit = str.charCodeAt(i) - 48;
        if (digit < 0 || digit > 9) {
            break;
        }
        code = code * 10 + digit;
    }
    return [i === start ? NaN : code, i];
}

/** Same as `parseHexCode`, but also returns the index right after the last consumed digit. */
function scanHexCode(str: string, start: number): [code: number, end: number] {
    let code = 0;
    let i = start;
    for (; i < str.length; i++) {
        const charCode = str.charCodeAt(i);
        let digit;
        if (charCode >= 48 && charCode <= 57) {
            digit = charCode - 48;
        } else if (charCode >= 97 && charCode <= 102) {
            digit = charCode - 87;
        } else if (charCode >= 65 && charCode <= 70) {
            digit = charCode - 55;
        } else {
            break;
        }
        code = code * 16 + digit;
    }
    return [i === start ? NaN : code, i];
}

/** The Windows-1252 remapping of C1 control codes is specific to HTML: XML decodes them as is. */
const xmlNumericUnicodeMap: Record<number, number> = {0: numericUnicodeMap[0]};

function codePointToChar(code: number, isXml: boolean): string {
    return code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
        ? outOfBoundsChar
        : code > 65535
        ? fromCodePoint(code)
        : fromCharCode((isXml ? xmlNumericUnicodeMap : numericUnicodeMap)[code] || code);
}

function getDecodedEntity(
    entity: string,
    references: Record<string, string>,
    isAttribute: boolean,
    isStrict: boolean,
    isXml: boolean
): string {
    let decodeResult = entity;
    const decodeEntityLastChar = entity[entity.length - 1];
    if (isAttribute && decodeEntityLastChar === '=') {
        decodeResult = entity;
    } else if (isStrict && decodeEntityLastChar !== ';') {
        decodeResult = entity;
    } else {
        const decodeResultByReference = references[entity];
        if (decodeResultByReference) {
            decodeResult = decodeResultByReference;
        } else if (entity[0] === '&' && entity[1] === '#') {
            const decodeSecondChar = entity[2];
            const decodeCode =
                decodeSecondChar == 'x' || decodeSecondChar == 'X'
                    ? parseHexCode(entity, 3)
                    : parseDecimalCode(entity, 2);

            if (!isNaN(decodeCode)) {
                decodeResult = codePointToChar(decodeCode, isXml);
            }
        }
    }
    return decodeResult;
}

/**
 * Named-entity tries, one per level, loaded once from precomputed data at module load
 * (`'all'` reuses the `html5` trie). The tries themselves are never built at runtime: see
 * `tools/process-trie.ts` and `trie.ts`'s `loadTrie`.
 */
const namedReferenceTries: Record<Level, Trie> = (() => {
    const loadedByReferences = new Map<Record<string, string>, Trie>();
    const result = {} as Record<Level, Trie>;
    for (const level of Object.keys(allNamedReferences) as Level[]) {
        const references = allNamedReferences[level].entities;
        let trie = loadedByReferences.get(references);
        if (!trie) {
            trie = loadTrie(trieData[level === 'all' ? 'html5' : level], references);
            loadedByReferences.set(references, trie);
        }
        result[level] = trie;
    }
    return result;
})();

/**
 * Decodes `str` (known to contain at least one `&`) for `scope: 'body'`: a single left-to-right
 * scan that looks up named entities in a trie and parses numeric ones in place, instead of
 * `String.replace` with a regex and a per-match callback.
 */
function decodeBody(str: string, trie: Trie, isXml: boolean): string {
    const len = str.length;
    let result = '';
    let pos = 0;
    for (;;) {
        const amp = str.indexOf('&', pos);
        if (amp === -1) {
            return result + str.slice(pos);
        }
        if (amp > pos) {
            result += str.slice(pos, amp);
        }
        const next = amp + 1;
        if (str.charCodeAt(next) === 35 /* '#' */) {
            const afterHash = next + 1;
            const secondCharCode = str.charCodeAt(afterHash);
            const isHex = secondCharCode === 120 /* 'x' */ || secondCharCode === 88; /* 'X' */
            const [code, end] = isHex ? scanHexCode(str, afterHash + 1) : scanDecimalCode(str, afterHash);
            if (isNaN(code)) {
                result += '&';
                pos = next;
                continue;
            }
            result += codePointToChar(code, isXml);
            pos = end < len && str.charCodeAt(end) === 59 /* ';' */ ? end + 1 : end;
            continue;
        }
        const match = longestMatch(trie, str, next);
        if (match) {
            result += match.value;
            pos = next + match.length;
        } else {
            result += '&';
            pos = next;
        }
    }
}

/** Decodes a single entity */
export function decodeEntity(
    entity: string | undefined | null,
    {level = 'all'}: CommonOptions = defaultDecodeEntityOptions
): string {
    if (!entity) {
        return '';
    }
    if (entity[0] !== '&') {
        return entity;
    }
    return getDecodedEntity(entity, allNamedReferences[level].entities, false, false, level === 'xml');
}

/** Decodes all entities in the text */
export function decode(
    text: string | undefined | null,
    {level = 'all', scope = level === 'xml' ? 'strict' : 'body'}: DecodeOptions = defaultDecodeOptions
) {
    if (!text) {
        return '';
    }

    const str = typeof text === 'string' ? text : String(text);

    if (str.indexOf('&') === -1) {
        return str;
    }

    const isXml = level === 'xml';

    if (scope === 'body') {
        return decodeBody(str, namedReferenceTries[level], isXml);
    }

    const references = allNamedReferences[level].entities;
    const decodeRegExp = decodeRegExps[level][scope];
    const isAttribute = scope === 'attribute';
    const isStrict = scope === 'strict';

    return str.replace(decodeRegExp, (entity) => getDecodedEntity(entity, references, isAttribute, isStrict, isXml));
}
