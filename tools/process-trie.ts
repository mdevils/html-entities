import * as fs from 'fs';
import * as path from 'path';
import {fileURLToPath} from 'url';
import {namedReferences} from '../src/named-references.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CODE_OFFSET = 0x30; // '0'
const CODE_OFFSET_APPLIED = CODE_OFFSET - 1;

function charCode(str: string, i: number): number {
    return str.charCodeAt(i) - CODE_OFFSET_APPLIED;
}

class BuildNode {
    children: Map<number, BuildNode> = new Map();
    key?: string = undefined;
}

interface BuiltTrie {
    size: number;
    base: Int32Array;
    check: Int32Array;
    keyToId: Map<string, number>;
}

/**
 * Builds a double-array trie the same way `src/trie.ts`'s old runtime `buildTrie` did, but also
 * tracks which final array index each original `entities` key landed on, so the generated data
 * file can tell `loadTrie` where to place each decoded value without shipping the values
 * themselves (the runtime already has them, in `namedReferences`).
 */
function buildTrie(entities: Record<string, string>): BuiltTrie {
    const root = new BuildNode();
    for (const key of Object.keys(entities)) {
        let node = root;
        for (let i = 1; i < key.length; i++) {
            const c = charCode(key, i);
            let next = node.children.get(c);
            if (!next) {
                next = new BuildNode();
                node.children.set(c, next);
            }
            node = next;
        }
        node.key = key;
    }

    let base = new Int32Array(1024);
    let check = new Int32Array(1024);

    function ensureSize(idx: number) {
        if (idx < base.length) {
            return;
        }
        let newSize = base.length * 2;
        while (idx >= newSize) {
            newSize *= 2;
        }
        const newBase = new Int32Array(newSize);
        newBase.set(base);
        base = newBase;
        const newCheck = new Int32Array(newSize);
        newCheck.set(check);
        check = newCheck;
    }

    const ROOT = 1;
    ensureSize(ROOT);
    check[ROOT] = ROOT;

    const keyToId = new Map<string, number>();
    let baseSearchHint = 1;
    const queue: Array<{id: number; node: BuildNode}> = [{id: ROOT, node: root}];
    for (let qi = 0; qi < queue.length; qi++) {
        const {id, node} = queue[qi];
        if (node.children.size === 0) {
            continue;
        }
        const childCodes = Array.from(node.children.keys());

        let b = baseSearchHint;
        findBase: for (;;) {
            for (const c of childCodes) {
                const t = b + c;
                ensureSize(t);
                if (check[t] !== 0) {
                    b++;
                    continue findBase;
                }
            }
            break;
        }
        baseSearchHint = Math.max(1, b - 1);

        base[id] = b;
        for (const c of childCodes) {
            const t = b + c;
            check[t] = id;
            const childNode = node.children.get(c)!;
            if (childNode.key !== undefined) {
                keyToId.set(childNode.key, t);
            }
            queue.push({id: t, node: childNode});
        }
    }

    // base/check are allocated at power-of-two capacity to amortize growth during construction;
    // trim the unused tail before shipping, since values past the last used slot are implicitly
    // "no transition" whether they're explicitly zero or simply out of bounds.
    let lastUsed = 0;
    for (let i = base.length - 1; i >= 0; i--) {
        if (base[i] !== 0 || check[i] !== 0) {
            lastUsed = i;
            break;
        }
    }
    const size = lastUsed + 1;

    return {size, base: base.subarray(0, size), check: check.subarray(0, size), keyToId};
}

/**
 * Packs an array of small non-negative integers as densely as the data allows, in the byte
 * layout `loadTrie`'s `decodeUint16Array` expects: `base`/`check` values are trie array indices,
 * which never come close to needing a full 32-bit int (`Int32Array` is only used during
 * construction for headroom while the array is being grown), so each is packed into 2 bytes.
 *
 * Those 2 bytes are stored as separate low-byte and high-byte *planes* (every value's low byte,
 * then every value's high byte) rather than interleaved per value: trie indices are small, so
 * most high bytes are zero or near it, and grouping them together instead of alternating with
 * unrelated low bytes gives gzip long, uniform runs to compress - cutting the gzipped size of
 * `trie-data.ts` by roughly a quarter despite the raw (uncompressed) size being identical either
 * way.
 */
function toBase64(values: Int32Array): string {
    for (const value of values) {
        if (value < 0 || value > 0xffff) {
            throw new Error(`Trie value ${value} does not fit in a Uint16; widen the encoding in trie.ts/process-trie.ts`);
        }
    }
    const n = values.length;
    const planes = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
        planes[i] = values[i] & 0xff;
        planes[n + i] = (values[i] >> 8) & 0xff;
    }
    return Buffer.from(planes.buffer, planes.byteOffset, planes.byteLength).toString('base64');
}

const levels = ['xml', 'html4', 'html5'] as const;
const dataByLevel: Record<string, {size: number; base: string; check: string; terminalIds: string}> = {};

for (const level of levels) {
    const entities = namedReferences[level].entities;
    const {size, base, check, keyToId} = buildTrie(entities);
    const keys = Object.keys(entities);
    const terminalIds = keys.map((key) => keyToId.get(key)!.toString(36)).join(',');
    dataByLevel[level] = {size, base: toBase64(base), check: toBase64(check), terminalIds};
}

const output = `// This file is autogenerated by tools/process-trie.ts
import type {TrieLevelData} from './trie.js';

export const trieData: Record<'xml' | 'html4' | 'html5', TrieLevelData> = ${JSON.stringify(dataByLevel, null, 4)};
`;

fs.writeFileSync(path.join(__dirname, '..', 'src', 'trie-data.ts'), output);
