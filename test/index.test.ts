/* eslint-disable @typescript-eslint/no-require-imports */
import {exec as execOriginal} from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {promisify} from 'node:util';
import * as HtmlEntities from '../src/index.js';
import {namedReferences} from '../src/named-references';

const exec = promisify(execOriginal);

async function ensureSelfLink(appPath: string) {
    const nodeModulesPath = path.join(appPath, 'node_modules');
    const selfLinkPath = path.join(nodeModulesPath, 'html-entities');
    try {
        await fs.mkdir(nodeModulesPath);
    } catch {
        // ignore
    }
    try {
        await fs.symlink('../../../..', selfLinkPath, 'dir');
    } catch {
        // ignore
    }
}

describe('package', () => {
    it('should have no dependencies', async () => {
        expect(JSON.parse(await fs.readFile('package.json', 'utf8')).dependencies).toEqual(undefined);
    });
});
describe('lib', () => {
    let {encode, decode, decodeEntity} = {} as typeof HtmlEntities;
    beforeAll(async () => {
        if (process.env.TEST_DIST === 'esm') {
            ({encode, decode, decodeEntity} = await import('../dist/esm/index.js'));
        } else if (process.env.TEST_DIST === 'commonjs') {
            ({encode, decode, decodeEntity} = require('../dist/commonjs/index.js'));
        } else {
            ({encode, decode, decodeEntity} = await import('../src/index.js'));
        }
    });
    if (process.env.TEST_DIST) {
        describe(`dist check (${process.env.TEST_DIST})`, () => {
            it(`should check if module type is set correctly ${process.env.TEST_DIST}`, async () => {
                if (process.env.TEST_DIST === 'esm') {
                    await import('../dist/esm/index.js');
                } else if (process.env.TEST_DIST === 'commonjs') {
                    require('../dist/commonjs/index.js');
                }
            });
            it('should check integration app/package of the type', async () => {
                const appPath = `test/test-apps/${process.env.TEST_DIST}`;
                await ensureSelfLink(appPath);
                await exec(`node ${path.join(appPath, 'test.js')}`);
            });
        });
    } else {
        it('should have proper TS types', async () => {
            const appPath = `test/test-apps/ts`;
            await ensureSelfLink(appPath);
            await exec(`tsx ${path.join(appPath, 'test.ts')}`);
        });
    }
    describe('encode()', () => {
        it('should handle undefined', () => {
            expect(decode(undefined)).toEqual('');
        });
        it('should handle null', () => {
            expect(decode(null)).toEqual('');
        });
        it('should handle empty string', () => {
            expect(encode('')).toEqual('');
        });
        it('should handle numbers (backwards compatibility)', () => {
            expect(encode(1 as unknown as string)).toEqual('1');
        });
        describe('mode', () => {
            it('should only match necessary entities', () => {
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'specialChars'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;©∆℞😂\0\x01'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01END', {mode: 'specialChars'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;©∆℞😂\0\x01END'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAscii'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;\0\x01'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;\0&#1;'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintableOnly'})).toEqual(
                    'a\n<>"\'&&copy;&#8710;&rx;&#128514;\0&#1;'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'extensive'})).toEqual(
                    'a&NewLine;&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;\0&#1;'
                );
            });
            it('should encode control characters except tab and line breaks in nonAsciiPrintable modes', () => {
                for (const mode of ['nonAsciiPrintable', 'nonAsciiPrintableOnly'] as const) {
                    expect(encode('\x08\x0b\x0c\x0e\x0f\x10\x11\x15\x16\x17\x1f\x7f', {mode})).toEqual(
                        '&#8;&#11;&#12;&#14;&#15;&#16;&#17;&#21;&#22;&#23;&#31;&#127;'
                    );
                    expect(encode('\t\n\r ', {mode})).toEqual('\t\n\r ');
                }
            });
        });
        describe('level', () => {
            it('should encode according to the level', () => {
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable', level: 'all'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;\0&#1;'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable', level: 'html5'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;\0&#1;'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable', level: 'html4'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&#8478;&#128514;\0&#1;'
                );
                expect(encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable', level: 'xml'})).toEqual(
                    'a\n&lt;&gt;&quot;&apos;&amp;&#169;&#8710;&#8478;&#128514;\0&#1;'
                );
            });
        });
        describe('bugs', () => {
            it('should not encode characters with HTML4 references redefined in HTML5', () => {
                expect(encode('\u2329\u232A', {mode: 'nonAscii', level: 'html4'})).toEqual('&lang;&rang;');
                expect(encode('\u2329\u232A', {mode: 'nonAscii', level: 'html5'})).toEqual('&#9001;&#9002;');
                expect(encode('\u27E8\u27E9', {mode: 'nonAscii', level: 'html5'})).toEqual('&langle;&rangle;');
            });
            it('should encode with references which are decoded to the same character', () => {
                for (const level of ['xml', 'html4', 'html5'] as const) {
                    for (const [character, entity] of Object.entries(namedReferences[level].characters)) {
                        expect(decode(entity, {level})).toEqual(character);
                    }
                }
            });
        });
        describe('numeric', () => {
            it('should use specified numeric style', () => {
                expect(
                    encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable', level: 'xml', numeric: 'decimal'})
                ).toEqual('a\n&lt;&gt;&quot;&apos;&amp;&#169;&#8710;&#8478;&#128514;\0&#1;');
                expect(
                    encode('a\n<>"\'&©∆℞😂\0\x01', {mode: 'nonAsciiPrintable', level: 'xml', numeric: 'hexadecimal'})
                ).toEqual('a\n&lt;&gt;&quot;&apos;&amp;&#xa9;&#x2206;&#x211e;&#x1f602;\0&#x1;');
            });
        });
    });

    describe('decode()', () => {
        it('should handle undefined', () => {
            expect(decode(undefined)).toEqual('');
        });
        it('should handle null', () => {
            expect(decode(null)).toEqual('');
        });
        it('should handle empty string', () => {
            expect(decode('')).toEqual('');
        });
        it('should handle numbers (backwards compatibility)', () => {
            expect(decode(1 as unknown as string)).toEqual('1');
        });
        it('should leave text with no entities untouched', () => {
            const plainText = 'Just some plain text with no entities at all, nothing to see here.';
            expect(decode(plainText)).toEqual(plainText);
            expect(decode(plainText, {level: 'html4'})).toEqual(plainText);
            expect(decode(plainText, {level: 'xml'})).toEqual(plainText);
            expect(decode(plainText, {scope: 'attribute'})).toEqual(plainText);
            expect(decode(plainText, {scope: 'strict'})).toEqual(plainText);
        });
        it('should handle single ampersand', () => {
            expect(decode('&')).toEqual('&');
        });
        it('should handle incomplete entity', () => {
            expect(decode('&a')).toEqual('&a');
        });
        it('should handle invalid numeric entities', () => {
            expect(decode('&#2013266066;')).toEqual(String.fromCharCode(65533));
        });
        it('should decode the maximum valid code point', () => {
            expect(decode('&#1114111;')).toEqual(String.fromCodePoint(0x10ffff));
            expect(decode('&#x10FFFF;')).toEqual(String.fromCodePoint(0x10ffff));
        });
        it('should decode decimal and hexadecimal numeric entities correctly', () => {
            expect(decode('&#48;')).toEqual('0');
            expect(decode('&#x30;')).toEqual('0');
            expect(decode('&#X30;')).toEqual('0');
            expect(decode('&#00048;')).toEqual('0');
            expect(decode('&#x0030;')).toEqual('0');
            expect(decode('&#128512;')).toEqual(String.fromCodePoint(0x1f600));
            expect(decode('&#x1F600;')).toEqual(String.fromCodePoint(0x1f600));
        });
        it('should decode numeric entities that map through the C1 control range', () => {
            expect(decode('&#0;')).toEqual(String.fromCharCode(65533));
            expect(decode('&#128;')).toEqual('\u20ac');
            expect(decode('&#x80;')).toEqual('\u20ac');
        });
        it('should replace surrogate numeric entities with the replacement character', () => {
            // Per the WHATWG spec, a numeric character reference to a surrogate
            // code point (U+D800..U+DFFF) must become U+FFFD, not a lone surrogate.
            expect(decode('&#xD800;')).toEqual(String.fromCharCode(65533));
            expect(decode('&#55296;')).toEqual(String.fromCharCode(65533));
            expect(decode('&#xDFFF;')).toEqual(String.fromCharCode(65533));
        });
        it('should decode numeric entities without semicolon', () => {
            expect(decode('&#34C&#34')).toEqual('"C"');
        });
        it('should not map C1 control references to Windows-1252 characters in XML', () => {
            for (const scope of ['strict', 'body', 'attribute'] as const) {
                expect(decode('&#128;&#x85;&#x9F;', {level: 'xml', scope})).toEqual('\x80\x85\x9F');
                expect(decode('&#128;&#x85;&#x9F;', {level: 'html4', scope})).toEqual('€…Ÿ');
                expect(decode('&#128;&#x85;&#x9F;', {level: 'html5', scope})).toEqual('€…Ÿ');
                expect(decode('&#0;', {level: 'xml', scope})).toEqual('\uFFFD');
            }
            expect(decode(encode('\x85', {level: 'xml', mode: 'nonAscii'}), {level: 'xml'})).toEqual('\x85');
            expect(decodeEntity('&#x85;', {level: 'xml'})).toEqual('\x85');
            expect(decodeEntity('&#x85;')).toEqual('…');
        });
        it('should decode incomplete named entities followed by alphanumeric characters', () => {
            expect(decode('&uumlber')).toEqual('über');
        });
        describe('level', () => {
            it('should decode according to the level', () => {
                expect(decode('a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;&#0;&#1;', {level: 'all'})).toEqual(
                    'a\n<>"\'&©∆℞😂\uFFFD\x01'
                );
                expect(decode('a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;&#0;&#1;', {level: 'html5'})).toEqual(
                    'a\n<>"\'&©∆℞😂\uFFFD\x01'
                );
                expect(decode('a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;&#0;&#1;', {level: 'html4'})).toEqual(
                    'a\n<>"\'&©∆&rx;😂\uFFFD\x01'
                );
                expect(decode('a\n&lt;&gt;&quot;&apos;&amp;&copy;&#8710;&rx;&#128514;&#0;&#1;', {level: 'xml'})).toEqual(
                    'a\n<>"\'&&copy;∆&rx;😂\uFFFD\x01'
                );
            });
        });
        describe('scope', () => {
            it('should decode according to the scope', () => {
                expect(decode('&amp=123&lang=en&amp,&amp;', {scope: 'strict'})).toEqual('&amp=123&lang=en&amp,&');
                expect(decode('&amp=123&lang=en&amp,&amp;', {scope: 'body'})).toEqual('&=123&lang=en&,&');
                expect(decode('&amp=123&lang=en&amp,&amp;', {scope: 'attribute'})).toEqual('&amp=123&lang=en&,&');
                expect(decode('&amp=123', {scope: 'attribute'})).toEqual('&amp=123');
            });
            it('should decode numeric entities without semicolon followed by = in attributes', () => {
                expect(decode('&#38=1', {scope: 'attribute'})).toEqual('&=1');
                expect(decode('&#x26=1', {scope: 'attribute'})).toEqual('&=1');
                expect(decode('&#38;=1', {scope: 'attribute'})).toEqual('&=1');
            });
        });
        describe('bugs', () => {
            it('should properly process html5 entitites those names start with html4 entity name - #77', () => {
                for (const [entity, value] of Object.entries(namedReferences.html5.entities)) {
                    expect(decode(entity)).toEqual(value);
                }
            });
            it('should decode HTML5 lang and rang to the mathematical angle brackets', () => {
                expect(decode('&lang;')).toEqual('\u27E8');
                expect(decode('&rang;')).toEqual('\u27E9');
                expect(decode('&lang;', {level: 'html5'})).toEqual('\u27E8');
                expect(decode('&rang;', {level: 'html5'})).toEqual('\u27E9');
                expect(decode('&lang;', {level: 'html4'})).toEqual('\u2329');
                expect(decode('&rang;', {level: 'html4'})).toEqual('\u232A');
            });
        });
        describe('body scope trie matching', () => {
            it('should stop at the longest known entity name and leave the rest as literal text', () => {
                expect(decode('&uumlber')).toEqual('über');
                expect(decode('&notinva;')).toEqual('\u2209');
                expect(decode('&notin;va')).toEqual('\u2209va');
                expect(decode('&notinvaZZZ')).toEqual('\u00ACinvaZZZ');
            });
            it('should find the longest match for every entity name that is a prefix of another one', () => {
                const names = Object.keys(namedReferences.html5.entities);
                const nameSet = new Set(names);
                let prefixPairs = 0;
                for (const longer of names) {
                    const bareLonger = longer.endsWith(';') ? longer.slice(0, -1) : longer;
                    for (let len = 2; len < bareLonger.length; len++) {
                        const shorter = bareLonger.slice(0, len);
                        if (nameSet.has(shorter) || nameSet.has(shorter + ';')) {
                            prefixPairs++;
                            expect(decode(bareLonger + 'ZZZ')).toEqual(
                                decode(bareLonger) + 'ZZZ'
                            );
                        }
                    }
                }
                expect(prefixPairs).toBeGreaterThan(0);
            });
            (process.env.TEST_DIST ? it.skip : it)('should decode correctly on big-endian platforms', () => {
                const originalUint16Array = globalThis.Uint16Array;
                // Emulates the platform byte order for views over existing buffers.
                globalThis.Uint16Array = function (source: number | ArrayBuffer, byteOffset = 0, length = 0) {
                    if (typeof source === 'number') {
                        return new originalUint16Array(source);
                    }
                    const view = new DataView(source, byteOffset);
                    return originalUint16Array.from({length}, (_, i) => view.getUint16(i * 2, false));
                } as unknown as typeof Uint16Array;
                jest.resetModules();
                try {
                    // eslint-disable-next-line @typescript-eslint/no-require-imports
                    const freshDecode = (require('../src/index') as typeof HtmlEntities).decode;
                    expect(freshDecode('&amp; &uumlber &notinva;')).toEqual('& über ∉');
                    expect(freshDecode('&copy;', {level: 'html4'})).toEqual('©');
                    expect(freshDecode('&lt;', {level: 'xml', scope: 'body'})).toEqual('<');
                } finally {
                    globalThis.Uint16Array = originalUint16Array;
                    jest.resetModules();
                }
            });
            // Only meaningful once, against src directly: compiled dist output runs the same
            // logic, and is otherwise covered by the regular test:dist runs.
            (process.env.TEST_DIST ? it.skip : it)(
                'should decode correctly without Node\'s Buffer (the portable trie-data decoder used by browser bundles)',
                () => {
                    const originalBuffer = (globalThis as {Buffer?: unknown}).Buffer;
                    (globalThis as {Buffer?: unknown}).Buffer = undefined;
                    jest.resetModules();
                    try {
                        // eslint-disable-next-line @typescript-eslint/no-require-imports
                        const freshDecode = (require('../src/index') as typeof HtmlEntities).decode;
                        expect(freshDecode('&amp; &uumlber &notinva;')).toEqual('& über ∉');
                        expect(freshDecode('&copy;', {level: 'html4'})).toEqual('©');
                        expect(freshDecode('&lt;', {level: 'xml'})).toEqual('<');
                    } finally {
                        (globalThis as {Buffer?: unknown}).Buffer = originalBuffer;
                        jest.resetModules();
                    }
                }
            );
        });
    });

    describe('decodeEntity()', () => {
        it('should handle undefined', () => {
            expect(decodeEntity(undefined)).toEqual('');
        });
        it('should handle null', () => {
            expect(decodeEntity(null)).toEqual('');
        });
        it('should handle empty string', () => {
            expect(decodeEntity('')).toEqual('');
        });
        it('should handle null-char', () => {
            expect(decodeEntity('&#0;')).toEqual(String.fromCharCode(65533));
        });
        it('should handle hex entities', () => {
            expect(decodeEntity('&#XD06;')).toEqual('ആ');
            expect(decodeEntity('&#xD06;')).toEqual('ആ');
        });
        it('should handle invalid numeric entities', () => {
            expect(decodeEntity('&#2013266066;')).toEqual(String.fromCharCode(65533));
        });
        it('should preserve numeric entities without digits', () => {
            for (const entity of ['&#', '&#;', '&#x', '&#x;', '&#xyz;']) {
                expect(decodeEntity(entity)).toEqual(entity);
            }
        });
        it('should preserve text which is not an entity', () => {
            for (const text of ['text', 'constructor', 'toString', '__proto__']) {
                expect(decodeEntity(text)).toEqual(text);
            }
        });
        it('should decode numeric entities without semicolon', () => {
            expect(decodeEntity('&#34')).toEqual('"');
        });
        it('should decode incomplete named entities', () => {
            expect(decodeEntity('&uuml')).toEqual('ü');
        });
        it('should decode proper named entities', () => {
            expect(decodeEntity('&amp;')).toEqual('&');
            expect(decodeEntity('&amp')).toEqual('&');
            expect(decodeEntity('&amp=')).toEqual('&amp=');
        });
        it('should decode HTML5 lang and rang entities', () => {
            expect(decodeEntity('&lang;')).toEqual('\u27E8');
            expect(decodeEntity('&rang;')).toEqual('\u27E9');
        });
        it('should decode emoji', () => {
            expect(decodeEntity('&#128514;')).toEqual('😂');
        });
        describe('level', () => {
            it('should decode according to the level', () => {
                expect(decodeEntity('&rx;', {level: 'all'})).toEqual('℞');
                expect(decodeEntity('&rx;', {level: 'html5'})).toEqual('℞');
                expect(decodeEntity('&rx;', {level: 'html4'})).toEqual('&rx;');
                expect(decodeEntity('&copy;', {level: 'html4'})).toEqual('©');
                expect(decodeEntity('&rx;', {level: 'xml'})).toEqual('&rx;');
                expect(decodeEntity('&copy;', {level: 'xml'})).toEqual('&copy;');
                expect(decodeEntity('&lt;', {level: 'xml'})).toEqual('<');
            });
        });
    });
});
