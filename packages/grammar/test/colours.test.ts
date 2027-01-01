/**
 * The colour design, checked against the VS Code themes.
 *
 * The scope mapping makes a claim that scope names alone cannot verify: that the
 * semantic classes come out *visibly different* in the themes people actually
 * use. A mapping can be impeccable and still collapse to one colour.
 *
 * GitHub is checked separately, in `prettylights.test.ts`, against its real
 * highlighter rather than a palette written from memory — which is where the
 * narrow-palette collapses actually show up. `vp run preview` renders both as a
 * page to look at.
 */

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import manifest from '../../../package.json' with { type: 'json' };

import { resolve, THEMES } from '../src/themes.ts';
import { leafScope, tokenize } from './tokenizer.ts';

const numberedList = readFileSync(
  new URL('../../../fixtures/malformed/numbered-list.ged', import.meta.url),
  'utf8',
);
const [nameLine, stepLine] = numberedList.split(/\r?\n/).slice(4, 6);

/** Semantic class to a line exercising it, and the tag to sample. */
const SAMPLES: readonly (readonly [string, string, string])[] = [
  ['envelope', '0 HEAD', 'HEAD'],
  ['record', '0 @I1@ INDI', 'INDI'],
  ['event', '1 BIRT', 'BIRT'],
  ['attribute', '1 NAME John /Smith/', 'NAME'],
  ['linkage', '1 FAMS @F1@', 'FAMS'],
  ['evidence', '2 PAGE p.42', 'PAGE'],
];

async function colourOf(line: string, tag: string, theme: (typeof THEMES)[number]) {
  const tokens = await tokenize(line);
  const column = line.indexOf(tag);
  const token = tokens.find((t) => t.startIndex <= column && column < t.endIndex)!;
  return resolve(token.scopes, theme).color;
}

it('maps the unknown semantic token to the same scope as TextMate', async () => {
  const tokens = await tokenize(stepLine!);
  const step = tokens.find((token) => token.text === 'Step');
  const gedcomScopes = manifest.contributes.semanticTokenScopes.find(
    (entry) => entry.language === 'gedcom',
  );

  expect(manifest.contributes.semanticTokenTypes).toContainEqual(
    expect.objectContaining({ id: 'unknownTag' }),
  );
  expect(gedcomScopes?.scopes.unknownTag).toEqual([leafScope(step!)]);
});

describe.each(THEMES.map((t) => [t.name, t] as const))('%s', (_name, theme) => {
  it('gives every semantic class its own colour', async () => {
    const colours = new Map<string, string>();
    for (const [className, line, tag] of SAMPLES) {
      colours.set(className, await colourOf(line, tag, theme));
    }

    const distinct = new Set(colours.values());
    expect(
      distinct.size === SAMPLES.length ? [] : [...colours].map(([k, v]) => `${k}=${v}`),
    ).toEqual([]);
  });

  it('does not leave a class on the default foreground', async () => {
    // A class resolving to the plain text colour is one the theme has no rule
    // for, which means the mapping picked a scope that theme does not know.
    for (const [className, line, tag] of SAMPLES) {
      const colour = await colourOf(line, tag, theme);
      expect(`${className}:${colour}`).not.toBe(`${className}:${theme.foreground}`);
    }
  });

  it('separates a cross-reference definition from a use', async () => {
    const definition = await colourOf('0 @I1@ INDI', 'I1', theme);
    const reference = await colourOf('1 FAMS @F1@', 'F1', theme);
    expect(definition).not.toBe(reference);
  });

  it('gives Step and NAME distinct colours in the numbered-list fixture', async () => {
    const knownTag = await colourOf(nameLine!, 'NAME', theme);
    const unknownTag = await colourOf(stepLine!, 'Step', theme);

    expect(unknownTag).not.toBe(knownTag);
    expect(unknownTag).not.toBe(theme.foreground);
  });

  it('keeps payload text distinct from the tag introducing it', async () => {
    const tag = await colourOf('1 NAME John /Smith/', 'NAME', theme);
    const payload = await colourOf('1 NAME John /Smith/', 'John', theme);
    expect(tag).not.toBe(payload);
  });
});

describe('documented collapses', () => {
  it('gives administrative tags the attribute colour, by design', async () => {
    // De-emphasis is what administrative wants and no honest scope provides it;
    // this asserts the compromise stays deliberate rather than drifting.
    for (const theme of THEMES) {
      const administrative = await colourOf('1 CHAN', 'CHAN', theme);
      const attribute = await colourOf('1 NAME x', 'NAME', theme);
      expect(administrative).toBe(attribute);
    }
  });
});
