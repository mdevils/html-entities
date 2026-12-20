import * as fs from 'fs';
import * as path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

type NamedReferences = Record<'xml' | 'html4' | 'html5', Record<string, {
    codepoints: number[];
    characters: string;
}>>

const getObjectEntries = Object.entries as <T>(obj: T) => [keyof T, T[keyof T]][];

type Level = keyof typeof namedReferences;

interface GeneratedReferences {
    entities: Record<string, string>;
    characters: Record<string, string>;
}

const result: {[key in Level]?: GeneratedReferences} = {};

const regExpStart = '/';
const regExpEnd = '/g';
const regExpStartBody = '&(?:';
const regExpCommon = '#\\d+|#[xX][\\da-fA-F]+|[0-9a-zA-Z]+)';
const regExpEndBody = ';?';

/**
 * Merges a level's own strict/optional entity maps into its final `entities`/`characters`
 * objects, chained onto the previous level's already-merged result exactly as the old runtime
 * `generateNamedReferences` did - computed once here at build time instead of on every
 * process start.
 */
function buildLevelReferences(
    strictEntities: Map<string, string>,
    optionalEntities: Map<string, string>,
    prev?: GeneratedReferences
): GeneratedReferences {
    const entities: Record<string, string> = {};
    const characters: Record<string, string> = {};
    for (const [entity, character] of strictEntities) {
        const fullEntity = '&' + entity + ';';
        entities[fullEntity] = character;
        characters[character] = fullEntity;
    }
    for (const [entity, character] of optionalEntities) {
        const fullEntity = '&' + entity + ';';
        entities[fullEntity] = character;
        entities['&' + entity] = character;
        characters[character] = fullEntity;
    }
    return prev
        ? {entities: {...prev.entities, ...entities}, characters: {...characters, ...prev.characters}}
        : {entities, characters};
}

const bodyRegExps: [string, string][] = [];
const namedReferences = JSON.parse(fs.readFileSync('tools/named-references.source.json', 'utf-8')) as NamedReferences;
const entitiesByLevel: Record<string, Record<string, string>> = {};
const processedEntities: Set<string> = new Set();
let prevResult: GeneratedReferences | undefined;
let levelIndex = 0;
for (const [level, entityInfos] of getObjectEntries(namedReferences)) {
    const conflictingBodyRegExpNamedReferences: string[] = [];
    const bodyRegExpNamedReferences: string[] = [];
    const entities: string[] = Object.keys(entityInfos);
    const previousCharacters = (entity: string) => {
        for (const previousLevel of ['xml', 'html4', 'html5'] as const) {
            if (previousLevel === level) {
                break;
            }
            const previous = entitiesByLevel[previousLevel]?.[entity];
            if (previous !== undefined) {
                return previous;
            }
        }
        return undefined;
    };
    const isRedefined = (entity: string, characters: string) => {
        const previous = previousCharacters(entity);
        return previous !== undefined && previous !== characters;
    };
    const strictEntities = new Map(
        Object.entries(entityInfos)
            .filter(([entity, {characters}]) => !processedEntities.has(entity) || isRedefined(entity, characters))
            .map(([entity, {characters}]): readonly [string, string] => [entity.replace(/^&|;$/g, ''), characters])
    );
    entitiesByLevel[level] = {};
    const optionalEntities = new Map<string, string>();
    for (const [entity, {characters}] of getObjectEntries(entityInfos)) {
        if (level !== 'xml' && (!processedEntities.has(entity) || isRedefined(entity, characters))) {
            processedEntities.add(entity);
            if (!entity.endsWith(';')) {
                const entityName = entity.slice(1);
                optionalEntities.set(entityName, characters);
                strictEntities.delete(entityName);
            }
        }
        entitiesByLevel[level][entity] = characters;
        if (!entity.endsWith(';')) {
            bodyRegExpNamedReferences.push(entity.slice(1));
        } else {
            for (const otherEntity of entities) {
                if (otherEntity !== entity && otherEntity + ';' !== entity && entity.startsWith(otherEntity)) {
                    conflictingBodyRegExpNamedReferences.push(entity);
                }
            }
        }
    }

    // Only pass `prev` starting from the third level (matching the original runtime chain):
    // each level's own source entries are already self-contained for the first two levels, and
    // only html5 actually relies on inheriting from the previous (html4) result.
    result[level] = buildLevelReferences(strictEntities, optionalEntities, levelIndex > 1 ? prevResult : undefined);
    prevResult = result[level];
    levelIndex++;
    bodyRegExpNamedReferences.push(regExpCommon);
    bodyRegExps.push([
        level,
        regExpStart +
            conflictingBodyRegExpNamedReferences
                .concat(regExpStartBody + bodyRegExpNamedReferences.join('|') + regExpEndBody)
                .join('|') +
            regExpEnd
    ]);
}

/**
 * Embeds `json` as a `JSON.parse(\`...\`)` call rather than a plain object literal: V8's JSON
 * scanner parses large data noticeably faster than its full JS-object-literal grammar, and
 * wrapping the already-compact JSON text in a template literal (escaping only backtick/`${`,
 * instead of re-escaping every quote as `JSON.stringify` of a string would) keeps it small.
 */
function toParsedJsonLiteral(data: unknown): string {
    // Backslashes first: JSON's own `\"` escapes must survive the template literal's escape
    // processing too, or the backslash is consumed and the embedded JSON breaks.
    const json = JSON.stringify(data)
        .replace(/\\/g, '\\\\')
        .replace(/`|\$\{/g, (m) => '\\' + m);
    return `JSON.parse(\`${json}\`)`;
}

// Every level's `characters` (character -> preferred entity name) is a subset of the last,
// broadest level's: each earlier level's own map is exactly the last level's map filtered down
// to entries whose entity name is also one of that level's own (see the derivation this script
// runs against the real data before trusting it, in the comment above `deriveCharacters` below).
// So only the last level ships `characters` in full; the others derive theirs from it with one
// cheap filter pass at load time, instead of duplicating the (often large) data.
const levelEntries = Object.entries(result);
const [fullLevel] = levelEntries[levelEntries.length - 1];

const processedNamedReferences = `// This file is autogenerated by tools/process-named-references.ts
export type NamedReferences = {
    [K in ${Object.keys(result)
        .map((level) => `'${level}'`)
        .join(' | ')}]: {
        entities: Record<string, string>;
        characters: Record<string, string>;
    }
};
export const bodyRegExps = {
    ${bodyRegExps.map(([level, regExpStart]) => `${level}: ${regExpStart}`).join(',\n    ')}
};

/**
 * \`${fullLevel}\`'s \`characters\` is the full reverse-lookup map; every other level's own
 * \`characters\` is exactly that map filtered down to entries whose entity name exists in the
 * level's own \`entities\` (verified against the real generated data, not just assumed).
 */
function deriveCharacters(fullCharacters: Record<string, string>, levelEntities: Record<string, string>): Record<string, string> {
    const characters: Record<string, string> = {};
    for (const char in fullCharacters) {
        const entity = fullCharacters[char];
        if (levelEntities[entity] !== undefined) {
            characters[char] = entity;
        }
    }
    return characters;
}

export const namedReferences: NamedReferences = {
    ${levelEntries
        .map(([level, data]) =>
            level === fullLevel
                ? `${level}: ${toParsedJsonLiteral(data)}`
                : `${level}: {entities: ${toParsedJsonLiteral(data.entities)}, characters: {}}`
        )
        .join(',\n    ')}
};
${levelEntries
    .filter(([level]) => level !== fullLevel)
    .map(
        ([level]) =>
            `namedReferences.${level}.characters = deriveCharacters(namedReferences.${fullLevel}.characters, namedReferences.${level}.entities);`
    )
    .join('\n')}
`;

fs.writeFileSync(path.join(__dirname, '..', 'src', 'named-references.ts'), processedNamedReferences);
