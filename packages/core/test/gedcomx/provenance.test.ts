import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  analyzeText,
  buildGedcomXProvenanceGraph,
  gedcomToGedcomX,
  gedcomXToGedcom7,
  toGedcomXXml,
  neighbourhood,
  recordDetails,
} from '../../src/index.ts';

const fixture = (name: string) =>
  readFileSync(new URL('../../../../fixtures/gedcomx/' + name, import.meta.url), 'utf8');

describe('GEDCOM X native provenance', () => {
  it('keeps the recipe shortcut and the explicit research chain beside the family relationships', () => {
    const text = fixture('emma-bocock-provenance.json');
    const { nodes, edges } = buildGedcomXProvenanceGraph(text);
    const node = (id: string) => nodes.find((candidate) => candidate.id === id)!;
    expect(node('P-1')).toMatchObject({
      kind: 'person',
      label: 'Emma Bocock',
      stage: 'information',
      xref: 'I_P_1',
    });
    expect(node('E-1')).toMatchObject({ stage: 'evidence', stageBasis: 'structure' });
    expect(node('H-1')).toMatchObject({ stage: 'hypothesis', stageBasis: 'structure' });
    expect(node('C-1')).toMatchObject({ stage: 'conclusion', stageBasis: 'recipe' });
    expect(node('C-2')).toMatchObject({ stage: 'conclusion', stageBasis: 'declared' });
    expect(node('D-1')).toMatchObject({ kind: 'document', stage: 'analysis' });

    expect(
      edges.filter((edge) => edge.kind === 'evidence').map(({ from, to }) => [from, to]),
    ).toEqual([
      [node('C-1').key, node('P-1').key],
      [node('E-1').key, node('P-1').key],
      [node('H-1').key, node('E-1').key],
      [node('C-2').key, node('H-1').key],
    ]);
    expect(edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'source', from: node('P-1').key, to: node('S-1').key }),
        expect.objectContaining({ kind: 'analysis', from: node('C-1').key, to: node('D-1').key }),
        expect.objectContaining({
          kind: 'relationship',
          from: node('P-2').key,
          to: node('P-1').key,
          relationship: node('R-2').key,
          relationshipType: 'http://gedcomx.org/ParentChild',
        }),
      ]),
    );

    const analysis = analyzeText(text);
    expect(analysis.provenance).toEqual({ nodes, edges });
    const original = analyzeText(fixture('emma-bocock.json'));
    const withoutEdgeLines = (graph: ReturnType<typeof neighbourhood>) => ({
      ...graph,
      edges: graph.edges.map((edge) => ({ ...edge, line: undefined })),
    });
    expect(withoutEdgeLines(neighbourhood(analysis, 'I_P_1'))).toEqual(
      withoutEdgeLines(neighbourhood(original, 'I_P_1')),
    );
    expect(neighbourhood(analysis, 'I_C_1').nodes.map(({ xref }) => xref)).toEqual(['I_C_1']);
  });

  it('uses original JSON columns for nodes, reference strings, and details navigation', () => {
    const text = fixture('emma-bocock-provenance.json');
    const lines = text.split('\n');
    const analysis = analyzeText(text);
    const graph = analysis.provenance!;
    const doc = graph.nodes.find(({ id }) => id === 'D-1')!;
    const source = graph.nodes.find(({ id }) => id === 'S-1')!;
    const link = graph.edges.find((edge) => edge.kind === 'analysis')!;
    expect(lines[doc.span.line]?.slice(doc.span.start, doc.span.end)).toBe('D-1');
    expect(lines[link.span.line]?.slice(link.span.start, link.span.end)).toBe('#D-1');

    const person = recordDetails(analysis, 'I_C_1')!;
    const fields = person.sections.flatMap(({ fields }) => fields);
    expect(fields).toContainEqual(
      expect.objectContaining({
        label: 'Birth Certificate of Emma Bocock',
        line: source.span.line,
        value: expect.stringContaining('England and Wales, birth certificate for Emma Bocock'),
      }),
    );
    expect(fields).toContainEqual(
      expect.objectContaining({
        label: 'Analysis',
        line: doc.span.line,
        value: 'Birth record analysis',
      }),
    );
    expect(analysis.text).toMatch(/^1 NOTE England and Wales, birth certificate/m);
    expect(analysis.text).not.toMatch(/^1 AUTH England and Wales, birth certificate/m);
  });

  it('resolves native fragments without confusing duplicate, missing or external targets', () => {
    const text =
      '{"persons":[{"names":[{"id":"nested"}],"id":"P","sources":[{"description":"#S"},{"description":"#missing"},{"description":"#S.ok"},{"description":"#D"},{"description":"https://example.org/doc#S.ok"}],"analysis":{"resource":"#D 1"},"evidence":[{"resource":"#P"}]}],"sourceDescriptions":[{"id":"S"},{"id":"S"},{"id":"S\\u002eok"}],"documents":[{"id":"D"},{"id":"D 1","text":"Analysis"}]}';
    const graph = buildGedcomXProvenanceGraph(text);
    const relevant = graph.edges.filter((edge) => edge.kind !== 'relationship');
    expect(relevant.map(({ reference, resolution }) => [reference, resolution])).toEqual([
      ['#S', 'ambiguous'],
      ['#missing', 'dangling'],
      ['#S.ok', 'resolved'],
      ['#D', 'wrong-kind'],
      ['https://example.org/doc#S.ok', 'external'],
      ['#D 1', 'resolved'],
      ['#P', 'resolved'],
    ]);
    expect(graph.nodes.filter(({ id }) => id === 'S')).toHaveLength(2);
    expect(graph.nodes.filter(({ id }) => id === 'S').map(({ key }) => key)).toEqual([
      'sourceDescriptions/0',
      'sourceDescriptions/1',
    ]);
    const person = graph.nodes.find(({ id }) => id === 'P')!;
    expect(person.stage).toBeUndefined();
    expect(text.slice(person.span.start, person.span.end)).toBe('P');
    const source = graph.nodes.find(({ id }) => id === 'S.ok')!;
    expect(text.slice(source.span.start, source.span.end)).toBe('S\u005cu002eok');
  });

  it('preserves extracted events and source-to-transcription chains without adding family edges', () => {
    const text = JSON.stringify({
      persons: [{ id: 'p' }],
      events: [
        {
          id: 'e',
          extracted: true,
          type: 'http://gedcomx.org/Marriage',
          roles: [{ person: { resourceId: 'p' }, type: 'http://gedcomx.org/Witness' }],
          sources: [{ description: '#transcript' }],
        },
      ],
      sourceDescriptions: [
        { id: 'transcript', about: '#doc', sources: [{ description: '#image' }] },
        { id: 'image', componentOf: { descriptionRef: '#certificate' } },
        { id: 'certificate' },
      ],
      documents: [{ id: 'doc', extracted: true, type: 'Transcription', text: 'Text { [ ] }' }],
    });
    const { nodes, edges } = buildGedcomXProvenanceGraph(text);
    expect(nodes.find(({ id }) => id === 'e')).toMatchObject({
      stage: 'information',
      label: 'Marriage',
    });
    expect(nodes.find(({ id }) => id === 'doc')).toMatchObject({
      stage: 'information',
      text: 'Text { [ ] }',
    });
    expect(edges.map(({ kind }) => kind)).toEqual([
      'source',
      'document',
      'source',
      'source',
      'event-role',
    ]);
    expect(edges.find(({ kind }) => kind === 'event-role')).toMatchObject({
      to: 'persons/0',
      roleType: 'http://gedcomx.org/Witness',
    });
  });

  it('round-trips a real source author independently of citations', () => {
    const doc = gedcomToGedcomX(
      [
        '0 HEAD',
        '1 GEDC',
        '2 VERS 7.0',
        '0 @S1@ SOUR',
        '1 TITL Register',
        '1 AUTH Jane Doe',
        '1 NOTE Publisher and volume',
        '0 TRLR',
        '',
      ].join('\n'),
    );
    const source = doc.sourceDescriptions?.[0];
    expect(source?.authors).toEqual([{ resource: '#source-author-1' }]);
    expect(source?.citation).toBeUndefined();
    const withCitation = {
      ...doc,
      sourceDescriptions: [{ ...source, citations: [{ value: 'Public register\nVolume 1' }] }],
    };
    for (const converted of [
      gedcomXToGedcom7(withCitation),
      gedcomXToGedcom7(toGedcomXXml(withCitation)),
    ]) {
      expect(converted).toMatch(/^1 AUTH Jane Doe$/m);
      expect(converted).toMatch(/^1 NOTE Public register\n2 CONT Volume 1$/m);
      expect(converted).toMatch(/^1 NOTE Publisher and volume$/m);
    }
  });

  it('keeps legacy source references and citations alongside standard JSON serialization', () => {
    const text = fixture('emma-bocock.json');
    const legacy = analyzeText(text);
    const native = buildGedcomXProvenanceGraph(text);
    expect(legacy.provenance).toEqual(native);
    expect(native.nodes.find(({ kind }) => kind === 'source')?.citations).toHaveLength(1);
    expect(gedcomXToGedcom7(text)).toMatch(/^1 SOUR @S_S_1@$/m);
    expect(gedcomXToGedcom7(text)).not.toMatch(/^1 AUTH/m);
  });
});
