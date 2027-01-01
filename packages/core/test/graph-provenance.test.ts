import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import {
  analyzeText,
  buildFanChart,
  calculateKinship,
  individualTimeline,
  neighbourhood,
  recordDetails,
} from '../src/index.ts';

it('keeps a person visible while optional provenance fields are incomplete', () => {
  const text = JSON.stringify({
    persons: [
      { id: 'P', evidence: [null, { resource: 12 }, { resource: '#Q' }] },
      { id: 'Q', evidence: {}, extracted: true },
    ],
    sourceDescriptions: [{ id: 'S', citations: [null, { value: 'Register' }] }],
  });
  const analysis = analyzeText(text);
  expect(analysis.provenance?.edges).toHaveLength(1);
  expect(analysis.provenance?.nodes.find((node) => node.id === 'S')?.citations).toEqual([
    'Register',
  ]);
  expect(neighbourhood(analysis, 'I_P').nodes.map((node) => node.xref)).toEqual(['I_P']);
});

it('reveals the citation and analysis at their own columns in compact JSON', () => {
  const text = JSON.stringify({
    persons: [{ id: 'P', sources: [{ description: '#S' }], analysis: { resource: '#D' } }],
    sourceDescriptions: [{ id: 'S', citations: [{ value: 'Birth register' }] }],
    documents: [{ id: 'D', type: 'http://gedcomx.org/Analysis', title: 'Proof' }],
  });
  const details = recordDetails(analyzeText(text), 'I_P');
  const fields = details?.sections.flatMap((section) => section.fields);
  for (const [label, id] of [
    ['Birth register', 'S'],
    ['Proof', 'D'],
  ] as const) {
    const field = fields?.find(({ value }) => value === label);
    expect(field?.line).toBe(0);
    expect(field?.column).toBe(text.indexOf('"' + id + '"') + 1);
  }
});

it('keeps family views stable when a GEDCOM X researcher adds evidence and analysis', () => {
  const tree = JSON.parse(
    readFileSync(
      new URL('../../../fixtures/gedcomx/familysearch-tree.json', import.meta.url),
      'utf8',
    ),
  );
  // Keep source positions identical so we can compare the complete layouts, including navigation.
  const before = analyzeText(JSON.stringify(tree));
  tree.persons[0].extracted = true;
  tree.persons[4].evidence = [{ resource: '#KWQS-BB1' }];
  tree.persons[4].analysis = { resource: '#proof' };
  tree.documents = [{ id: 'proof', type: 'http://gedcomx.org/Analysis', text: 'Research notes' }];
  const after = analyzeText(JSON.stringify(tree));

  const people = before.document.records.filter((record) => record.tag === 'INDI');
  expect(people).toHaveLength(5);
  expect(neighbourhood(before, 'I_KWQS_BB1').edges.length).toBeGreaterThan(0);
  for (const { xref } of people) {
    if (!xref) throw new Error('Missing person identifier');
    for (const direction of ['both', 'ancestors', 'descendants'] as const) {
      expect(neighbourhood(after, xref, { direction })).toEqual(
        neighbourhood(before, xref, { direction }),
      );
    }
    expect(buildFanChart(after, xref, 5)).toEqual(buildFanChart(before, xref, 5));
    expect(individualTimeline(after, xref)).toEqual(individualTimeline(before, xref));
    expect(calculateKinship(after, xref, 'I_KWQS_BB5')).toEqual(
      calculateKinship(before, xref, 'I_KWQS_BB5'),
    );
  }
});
