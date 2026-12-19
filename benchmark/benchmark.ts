/* eslint-disable @typescript-eslint/no-require-imports */
import {createRequire} from 'node:module';
import Benchmark from 'benchmark';
import * as entities from 'entities';
import * as he from 'he';
import {XmlEntities, Html4Entities, Html5Entities} from './old';
import {decode, DecodeOptions, encode, EncodeOptions} from '../src';

const includeOldTests = Boolean(process.env.INCLUDE_OLD);
// Lower this (e.g. `FAST=1 npm run benchmark`) for a quicker, noisier run while iterating.
const fast = Boolean(process.env.FAST);
const suiteOptions: Benchmark.Options = fast ? {maxTime: 0.2, minSamples: 3} : {maxTime: 1, minSamples: 20};

const xmlEntities = new XmlEntities();
const html4Entities = new Html4Entities();
const html5Entities = new Html5Entities();

const cjsRequire = createRequire(import.meta.url);

function createRequireTests(modules: Record<string, string>) {
    return Object.keys(modules).reduce((result, moduleName) => {
        result[moduleName] = function () {
            cjsRequire(modules[moduleName]);
            const resolved = cjsRequire.resolve(modules[moduleName]);
            delete cjsRequire.cache[resolved];
        };
        return result;
    }, {} as Record<string, () => void>);
}

/** Repeats `unit` until the result is at least `targetLength` code units long. */
function repeatToLength(unit: string, targetLength: number): string {
    return unit.repeat(Math.max(1, Math.ceil(targetLength / unit.length)));
}

// ---------------------------------------------------------------------------
// Text corpora
//
// Each level/task is tested against a handful of shapes of input text, since
// a short string dominated by per-call overhead behaves very differently
// from a long string with a high or low density of characters to encode or
// entities to decode.
// ---------------------------------------------------------------------------

const shortHtml5Source = `
    This is a test encode benchmark.
    Should contain <>&' and ".
    Some control characters: \x01.
    Some HTML5-only named references: ℞ ⪶.
    And some unicode symbols: ©, ∆, —, 😂.
    Good luck.
`;
const shortHtml4Source = `
    This is a test encode benchmark.
    Should contain <>&' and ".
    Some control characters: \x01.
    Some HTML4 named references: &ordm; &raquo;.
    And some unicode symbols: ©, ∆, —, 😂.
    Good luck.
`;
const shortXmlSource = `
    This is a test encode benchmark.
    Should contain <>&' and ".
    Some control characters: \x01.
    And some unicode symbols: ©, ∆, —, 😂.
    Good luck.
`;

// Ordinary prose with nothing at all to encode/decode: the common case where
// a library should recognize quickly that there is no work to do.
const plainTextLong = repeatToLength(
    'The quick brown fox jumps over the lazy dog while the sun sets slowly behind the distant hills. ',
    5000
);

// Text where almost every character needs encoding (mix of HTML-special
// chars, control chars, Latin-1 punctuation, math symbols and an emoji).
const denseSpecialHtml5Long = repeatToLength('<>&\'"\x01©∆—😂℞⪶', 4000);
const denseSpecialHtml4Long = repeatToLength('<>&\'"\x01©∆—😂', 4000);
const denseSpecialXmlLong = repeatToLength('<>&\'"\x01©∆—😂', 4000);

// Decode counterparts of the dense-encode corpora, generated from the
// encoder itself so they are guaranteed to be valid, round-trippable input.
const denseEntitiesHtml5Long = encode(denseSpecialHtml5Long, {level: 'html5', mode: 'extensive'});
const denseEntitiesHtml4Long = encode(denseSpecialHtml4Long, {level: 'html4', mode: 'extensive'});
const denseEntitiesXmlLong = encode(denseSpecialXmlLong, {level: 'xml', mode: 'extensive'});

// A longer, more realistic mix: mostly prose with the occasional markup
// character or entity, similar to text pulled from a real HTML document.
const realisticUnitHtml5 =
    'Welcome to our site! Caf&eacute; & Bar — "best food in town", est. 1990. ' +
    'Prices start at &pound;5 and go up to &euro;50 per person <strong>(drinks included)</strong>. ' +
    "Don't forget to check out today's special: grilled salmon with a side of ∆-shaped fries. ";
const realisticDocHtml5 = repeatToLength(realisticUnitHtml5, 8000);
const realisticDocHtml5Decoded = decode(realisticDocHtml5, {level: 'html5', scope: 'body'});

// A big "whole page" style payload, to see how each library scales with
// input size rather than per-call overhead.
const largeDocumentEncoded = repeatToLength(realisticDocHtml5, 60000);
const largeDocumentDecoded = decode(largeDocumentEncoded, {level: 'html5', scope: 'body'});

// Real-world scenario from https://github.com/mdevils/html-entities/issues/100:
// embedding a JSON blob into an HTML attribute.
const jsonAttributeValue = JSON.stringify({
    name: "Conan O'Brien",
    age: 99,
    bio: 'Loves "quotes" & ampersands <like this>',
    tags: ['comedy', 'talk-show', 'late-night'],
    meta: {verified: true, followers: 1234567}
});
const jsonAttributeEncoded = encode(jsonAttributeValue, {level: 'html4', mode: 'specialChars'});

// Emoji-heavy text: every character is an astral code point (surrogate
// pair), exercising the surrogate-pair handling in both encode and decode.
const emojiPalette = '😀😂🎉🚀💡🔥🌟👍🥳🤖';
const emojiHeavyLong = repeatToLength(emojiPalette, 3000);
const emojiHeavyEncoded = encode(emojiHeavyLong, {level: 'html5', mode: 'nonAscii'});

// ---------------------------------------------------------------------------
// Method factories: each returns a map of label -> callback for one task
// (e.g. "encode html5 extensive") across this library and its competitors,
// for a specific input text.
// ---------------------------------------------------------------------------

function createHtml5EncodeMethodsNonAscii(textToEncode: string) {
    const heOptions = {useNamedReferences: true};
    const nonAsciiPrintable: EncodeOptions = {level: 'html5', mode: 'nonAsciiPrintable'};
    const nonAscii: EncodeOptions = {level: 'html5', mode: 'nonAscii'};
    return {
        'html-entities.encode - html5, nonAscii': () => encode(textToEncode, nonAscii),
        'html-entities.encode - html5, nonAsciiPrintable': () => encode(textToEncode, nonAsciiPrintable),
        'entities.encodeNonAsciiHTML': () => entities.encodeNonAsciiHTML(textToEncode),
        'he.encode': () => he.encode(textToEncode, heOptions)
    };
}

function createHtml5EncodeMethods(textToEncode: string) {
    const extensive: EncodeOptions = {level: 'html5', mode: 'extensive'};
    return {
        'html-entities.encode - html5, extensive': () => encode(textToEncode, extensive),
        'entities.encodeHTML': () => entities.encodeHTML(textToEncode)
    };
}

function createHtml5DecodeMethods(textToDecode: string) {
    const strict: DecodeOptions = {level: 'html5', scope: 'strict'};
    const body: DecodeOptions = {level: 'html5', scope: 'body'};
    const attribute: DecodeOptions = {level: 'html5', scope: 'attribute'};
    return {
        'html-entities.decode - html5, strict': () => decode(textToDecode, strict),
        'html-entities.decode - html5, body': () => decode(textToDecode, body),
        'html-entities.decode - html5, attribute': () => decode(textToDecode, attribute),
        '(old) Html5Entities.decode': () => html5Entities.decode(textToDecode),
        'entities.decodeHTML': () => entities.decodeHTML(textToDecode),
        'entities.decodeHTMLStrict': () => entities.decodeHTMLStrict(textToDecode),
        'he.decode': () => he.decode(textToDecode)
    };
}

function createHtml4EncodeMethods(textToEncode: string) {
    const nonAsciiPrintable: EncodeOptions = {level: 'html4', mode: 'nonAsciiPrintable'};
    const extensive: EncodeOptions = {level: 'html4', mode: 'extensive'};
    const nonAscii: EncodeOptions = {level: 'html4', mode: 'nonAscii'};
    return {
        'html-entities.encode - html4, nonAscii': () => encode(textToEncode, nonAscii),
        'html-entities.encode - html4, nonAsciiPrintable': () => encode(textToEncode, nonAsciiPrintable),
        'html-entities.encode - html4, extensive': () => encode(textToEncode, extensive),
        '(old) Html4Entities.encodeNonASCII': () => html4Entities.encodeNonASCII(textToEncode)
    };
}

function createHtml4DecodeMethods(textToDecode: string) {
    const strict: DecodeOptions = {level: 'html4', scope: 'strict'};
    const body: DecodeOptions = {level: 'html4', scope: 'body'};
    const attribute: DecodeOptions = {level: 'html4', scope: 'attribute'};
    return {
        'html-entities.decode - html4, strict': () => decode(textToDecode, strict),
        'html-entities.decode - html4, body': () => decode(textToDecode, body),
        'html-entities.decode - html4, attribute': () => decode(textToDecode, attribute),
        '(old) Html4Entities.decode': () => html4Entities.decode(textToDecode)
    };
}

function createXmlEncodeMethods(textToEncode: string) {
    const nonAsciiPrintable: EncodeOptions = {level: 'xml', mode: 'nonAsciiPrintable'};
    const extensive: EncodeOptions = {level: 'xml', mode: 'extensive'};
    const nonAscii: EncodeOptions = {level: 'xml', mode: 'nonAscii'};
    return {
        'html-entities.encode - xml, nonAscii': () => encode(textToEncode, nonAscii),
        'html-entities.encode - xml, nonAsciiPrintable': () => encode(textToEncode, nonAsciiPrintable),
        'html-entities.encode - xml, extensive': () => encode(textToEncode, extensive),
        '(old) XmlEntities.encodeNonASCII': () => xmlEntities.encode(textToEncode),
        'entities.encodeXML': () => entities.encodeXML(textToEncode)
    };
}

function createXmlDecodeMethods(textToDecode: string) {
    const strict: DecodeOptions = {level: 'xml', scope: 'strict'};
    const body: DecodeOptions = {level: 'xml', scope: 'body'};
    const attribute: DecodeOptions = {level: 'xml', scope: 'attribute'};
    return {
        'html-entities.decode - xml, strict': () => decode(textToDecode, strict),
        'html-entities.decode - xml, body': () => decode(textToDecode, body),
        'html-entities.decode - xml, attribute': () => decode(textToDecode, attribute),
        '(old) XmlEntities.decode': () => xmlEntities.decode(textToDecode),
        'entities.decodeXML': () => entities.decodeXML(textToDecode)
    };
}

function createEscapeMethods(textToEncode: string) {
    const specialChars: EncodeOptions = {level: 'xml', mode: 'specialChars'};
    return {
        'html-entities.encode - xml, specialChars': () => encode(textToEncode, specialChars),
        '(old) XmlEntities.encode': () => xmlEntities.encode(textToEncode),
        'he.escape': () => he.escape(textToEncode),
        'entities.escapeUTF8': () => entities.escapeUTF8(textToEncode),
        'entities.escape': () => entities.escape(textToEncode)
    };
}

function createAttributeJsonMethods(jsonText: string) {
    const specialChars: EncodeOptions = {level: 'html4', mode: 'specialChars'};
    return {
        'html-entities.encode - html4, specialChars': () => encode(jsonText, specialChars),
        'he.encode': () => he.encode(jsonText),
        'entities.encodeHTML': () => entities.encodeHTML(jsonText)
    };
}

function createAttributeJsonDecodeMethods(textToDecode: string) {
    const attribute: DecodeOptions = {level: 'html4', scope: 'attribute'};
    return {
        'html-entities.decode - html4, attribute': () => decode(textToDecode, attribute),
        'he.decode': () => he.decode(textToDecode),
        'entities.decodeHTML': () => entities.decodeHTML(textToDecode)
    };
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function section(sectionName: string, callback: () => void) {
    console.log(sectionName + '\n');
    callback();
}

const indent = '    ';
const indentWithPointer = '  * ';

function benchmark(name: string, tests: {[key: string]: () => void}) {
    console.log(`${indent}${name}\n`);
    const suite = new Benchmark.Suite();
    for (const [testName, testCallback] of Object.entries(tests)) {
        if (!includeOldTests && testName.indexOf('(old)') !== -1) {
            continue;
        }
        suite.add(testName, testCallback, suiteOptions);
    }
    suite.on('complete', function (this: Benchmark.Suite) {
        const benchmarks = Array.from((this as unknown) as Benchmark[]);
        benchmarks.sort(function ({stats: statsA}: Benchmark, {stats: statsB}: Benchmark) {
            return statsA.mean + statsA.moe > statsB.mean + statsB.moe ? 1 : -1;
        });
        const fastestHz = benchmarks[0]?.hz ?? 0;
        for (let i = 0; i < benchmarks.length; i++) {
            const benchmarkText = String(benchmarks[i]);
            const secondIndent = benchmarkText.includes('html-entities') ? indentWithPointer : indent;
            const relative = fastestHz ? ` (${(benchmarks[i].hz / fastestHz).toFixed(2)}x)` : '';
            console.log(`${indent}${secondIndent}#${i + 1}: ${benchmarkText}${relative}`);
        }
    });
    suite.on('error', function (event: {target: Benchmark}) {
        console.error(event.target.error);
    });
    suite.run();
    console.log();
}

section('Common', () => {
    benchmark(
        'Initialization / Load speed',
        createRequireTests({
            'html-entities': '../dist/commonjs/index.js',
            entities: 'entities',
            he: 'he'
        })
    );
});

section('HTML5', () => {
    benchmark('Encode test - short, mixed content', createHtml5EncodeMethods(shortHtml5Source));
    benchmark('Encode test - long, no special characters', createHtml5EncodeMethods(plainTextLong));
    benchmark('Encode test - long, dense special characters', createHtml5EncodeMethods(denseSpecialHtml5Long));
    benchmark('Encode test - realistic document', createHtml5EncodeMethods(realisticDocHtml5Decoded));

    benchmark('Encode non-ASCII test - short, mixed content', createHtml5EncodeMethodsNonAscii(shortHtml5Source));
    benchmark('Encode non-ASCII test - emoji-heavy', createHtml5EncodeMethodsNonAscii(emojiHeavyLong));

    benchmark('Decode test - short, mixed content', createHtml5DecodeMethods(shortHtml5Source));
    benchmark('Decode test - long, no entities', createHtml5DecodeMethods(plainTextLong));
    benchmark('Decode test - long, dense entities', createHtml5DecodeMethods(denseEntitiesHtml5Long));
    benchmark('Decode test - realistic document', createHtml5DecodeMethods(realisticDocHtml5));
    benchmark('Decode test - large document (~60 KB)', createHtml5DecodeMethods(largeDocumentEncoded));
});

section('HTML4', () => {
    benchmark('Encode test - short, mixed content', createHtml4EncodeMethods(shortHtml4Source));
    benchmark('Encode test - long, no special characters', createHtml4EncodeMethods(plainTextLong));
    benchmark('Encode test - long, dense special characters', createHtml4EncodeMethods(denseSpecialHtml4Long));

    benchmark('Decode test - short, mixed content', createHtml4DecodeMethods(shortHtml4Source));
    benchmark('Decode test - long, no entities', createHtml4DecodeMethods(plainTextLong));
    benchmark('Decode test - long, dense entities', createHtml4DecodeMethods(denseEntitiesHtml4Long));
});

section('XML', () => {
    benchmark('Encode test - short, mixed content', createXmlEncodeMethods(shortXmlSource));
    benchmark('Encode test - long, no special characters', createXmlEncodeMethods(plainTextLong));
    benchmark('Encode test - long, dense special characters', createXmlEncodeMethods(denseSpecialXmlLong));

    benchmark('Decode test - short, mixed content', createXmlDecodeMethods(shortXmlSource));
    benchmark('Decode test - long, no entities', createXmlDecodeMethods(plainTextLong));
    benchmark('Decode test - long, dense entities', createXmlDecodeMethods(denseEntitiesXmlLong));
});

section('Escaping', () => {
    benchmark('Escape test - short, mixed content', createEscapeMethods(shortXmlSource));
    benchmark('Escape test - long, dense special characters', createEscapeMethods(denseSpecialXmlLong));
});

section('Real-world scenarios', () => {
    // https://github.com/mdevils/html-entities/issues/100
    benchmark('Encode JSON for an HTML attribute', createAttributeJsonMethods(jsonAttributeValue));
    benchmark('Decode JSON from an HTML attribute', createAttributeJsonDecodeMethods(jsonAttributeEncoded));

    benchmark('Encode emoji-heavy text (html5, nonAscii)', createHtml5EncodeMethodsNonAscii(emojiHeavyLong));
    benchmark('Decode emoji-heavy text (html5, body)', createHtml5DecodeMethods(emojiHeavyEncoded));
});
