/**
 * A double-array trie (base/check arrays of typed integers) used to find the longest named
 * HTML entity matching a run of characters, without per-character object/map allocation.
 *
 * Only entity name characters are supported as transitions: digits, ASCII letters and `;`
 * (the optional trailing semicolon). Any other character simply has no transition and ends
 * the walk, which is all that `longestMatch` needs.
 *
 * The trie itself is never built at runtime: `tools/process-trie.ts` builds it once (from the
 * same entity data as `named-references.ts`) and bakes the result into `trie-data.ts`. `loadTrie`
 * below just reconstructs the typed arrays from that precomputed data, which is far cheaper than
 * running the construction algorithm on every process start.
 */
export interface Trie {
    base: Uint16Array;
    check: Uint16Array;
    values: (string | undefined)[];
}

/** Precomputed, per-level trie data, as emitted by `tools/process-trie.ts` into `trie-data.ts`. */
export interface TrieLevelData {
    /** Length of `base`/`check`/`values`. */
    size: number;
    /** Base64 of `base`'s raw bytes, packed as little-endian Uint16 (trie indices never need more). */
    base: string;
    /** Base64 of `check`'s raw bytes, packed as little-endian Uint16 (trie indices never need more). */
    check: string;
    /**
     * Base36 array indices (one per key of the level's `entities` object, in the same order),
     * identifying which `values` slot that key's decoded value belongs in.
     */
    terminalIds: string;
}

const ROOT = 1;
const CODE_OFFSET = 0x30; // '0'
const CODE_OFFSET_APPLIED = CODE_OFFSET - 1;
const MAX_CODE = 0x7a - CODE_OFFSET_APPLIED; // 'z', +1 so that 0 stays "no transition"

export class TrieMatch {
    constructor(
        public length: number,
        public value: string
    ) {}
}

function charCode(str: string, i: number): number {
    return str.charCodeAt(i) - CODE_OFFSET_APPLIED;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const base64Lookup: Int8Array = (() => {
    const table = new Int8Array(128).fill(-1);
    for (let i = 0; i < BASE64_CHARS.length; i++) {
        table[BASE64_CHARS.charCodeAt(i)] = i;
    }
    return table;
})();

declare const Buffer: undefined | {from(str: string, encoding: 'base64'): ArrayLike<number>};

/**
 * Decodes a standard base64 string into bytes. Prefers Node's native (much faster) decoder when
 * available, and otherwise falls back to a portable, dependency-free implementation that works
 * identically in a browser bundle (no `atob`/`Buffer` assumed).
 *
 * `Buffer.from` can return a view into Node's shared internal pool at an arbitrary (not
 * necessarily 2-byte-aligned) offset, so its result is always copied into a fresh,
 * zero-offset `Uint8Array` via the typed-array-from-array-like constructor form before use -
 * `decodeUint16Array` below relies on that alignment to build a `Uint16Array` view directly.
 */
function decodeBase64(str: string): Uint8Array {
    if (typeof Buffer !== 'undefined') {
        return new Uint8Array(Buffer.from(str, 'base64'));
    }
    let len = str.length;
    while (len > 0 && str.charCodeAt(len - 1) === 61 /* '=' */) {
        len--;
    }
    const bytes = new Uint8Array(Math.floor((len * 3) / 4));
    let byteIndex = 0;
    for (let i = 0; i < len; i += 4) {
        const c0 = base64Lookup[str.charCodeAt(i)];
        const c1 = base64Lookup[str.charCodeAt(i + 1)];
        const c2 = i + 2 < len ? base64Lookup[str.charCodeAt(i + 2)] : -1;
        const c3 = i + 3 < len ? base64Lookup[str.charCodeAt(i + 3)] : -1;
        bytes[byteIndex++] = (c0 << 2) | (c1 >> 4);
        if (c2 !== -1) {
            bytes[byteIndex++] = ((c1 & 0xf) << 4) | (c2 >> 2);
        }
        if (c3 !== -1) {
            bytes[byteIndex++] = ((c2 & 0x3) << 6) | c3;
        }
    }
    return bytes;
}

// The byte order in which a `Uint16Array` view reads the bytes depends on the platform.
const isLittleEndian = new Uint16Array(new Uint8Array([1, 0]).buffer, 0, 1)[0] === 1;

function decodeUint16Array(base64: string, length: number): Uint16Array {
    const bytes = decodeBase64(base64);
    if (!isLittleEndian) {
        // the data is packed as little-endian
        for (let i = 0; i < bytes.length; i += 2) {
            const low = bytes[i];
            bytes[i] = bytes[i + 1];
            bytes[i + 1] = low;
        }
    }
    return new Uint16Array(bytes.buffer, bytes.byteOffset, length);
}

/** Reconstructs a `Trie` from precomputed `TrieLevelData`, without rebuilding it from scratch. */
export function loadTrie(data: TrieLevelData, entities: Record<string, string>): Trie {
    const base = decodeUint16Array(data.base, data.size);
    const check = decodeUint16Array(data.check, data.size);
    const values: (string | undefined)[] = new Array(data.size).fill(undefined);

    const keys = Object.keys(entities);
    let keyIndex = 0;
    for (const part of data.terminalIds.split(',')) {
        values[parseInt(part, 36)] = entities[keys[keyIndex++]];
    }

    return {base, check, values};
}

/**
 * Finds the longest entity name (as inserted into the trie) that matches `str` starting at
 * `start`. Returns the matched length (excluding nothing - it is the number of characters
 * consumed from `start`) and the associated decoded value, or `undefined` if no entity name
 * matches at that position at all.
 */
export function longestMatch(trie: Trie, str: string, start: number): TrieMatch | undefined {
    const {base, check, values} = trie;
    let node = ROOT;
    let bestLength = 0;
    let bestValue: string | undefined;
    const len = str.length;
    const startMinusOne = start - 1;
    for (let i = start; i < len; i++) {
        const c = charCode(str, i);
        if (c < 1 || c > MAX_CODE) {
            break;
        }
        const b = base[node];
        if (!b) {
            break;
        }
        const t = b + c;
        if (t >= check.length || check[t] !== node) {
            break;
        }
        node = t;
        const value = values[node];
        if (value !== undefined) {
            bestLength = i - startMinusOne;
            bestValue = value;
        }
    }
    return bestLength > 0 ? new TrieMatch(bestLength, bestValue!) : undefined;
}
