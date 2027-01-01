import { displayName } from '../name.ts';
import { parseGedcomXJson } from './json.ts';
import { indexJsonLocations, type JsonLocations, type JsonPath } from './json-spans.ts';
import type { SourceSpan } from './navigation.ts';
import { resourceReference, sourceCitationValues, sourceReference } from './references.ts';
import { toGedcomXref } from './spans.ts';
import type {
  Conclusion,
  Document,
  Event,
  Gedcomx,
  Person,
  Relationship,
  ResourceReference,
  SourceDescription,
  Subject,
} from './types.ts';

export type GedcomXResearchStage =
  | 'information'
  | 'evidence'
  | 'hypothesis'
  | 'conclusion'
  | 'analysis';
type NodeKind = 'person' | 'relationship' | 'source' | 'document' | 'event' | 'place' | 'agent';

export interface GedcomXProvenanceNode {
  /** Unique within this graph, even when native IDs are missing or duplicated. */
  readonly key: string;
  readonly id?: string;
  readonly kind: NodeKind;
  readonly label: string;
  readonly stage?: GedcomXResearchStage;
  /** Recipe-style conclusions have supports and an analysis attachment, with no acceptance flag implied. */
  readonly stageBasis?: 'extracted' | 'declared' | 'structure' | 'recipe' | 'document';
  readonly span: SourceSpan;
  /** Xref in the compatibility view, where the record has an unambiguous mapping. */
  readonly xref?: string;
  readonly type?: string;
  readonly citations: readonly string[];
  readonly text?: string;
  readonly textType?: string;
  readonly about?: string;
  readonly repository?: string;
}

export type GedcomXReferenceResolution =
  | 'resolved'
  | 'dangling'
  | 'ambiguous'
  | 'external'
  | 'wrong-kind';

export interface GedcomXProvenanceReference {
  readonly reference: string;
  readonly resolution: GedcomXReferenceResolution;
  readonly to?: string;
}

export type GedcomXReferenceEdgeKind =
  | 'evidence'
  | 'source'
  | 'analysis'
  | 'document'
  | 'event-role'
  | 'media';

export type GedcomXProvenanceReferenceEdge = {
  [Kind in GedcomXReferenceEdgeKind]: GedcomXProvenanceReference & {
    readonly key: string;
    readonly kind: Kind;
    readonly from: string;
    readonly span: SourceSpan;
    readonly roleType?: string;
  };
}[GedcomXReferenceEdgeKind];

export interface GedcomXProvenanceRelationshipEdge {
  readonly key: string;
  readonly kind: 'relationship';
  readonly from?: string;
  readonly to?: string;
  readonly span: SourceSpan;
  readonly relationship: string;
  readonly relationshipType?: string;
  readonly person1?: GedcomXProvenanceReference;
  readonly person2?: GedcomXProvenanceReference;
}

export type GedcomXProvenanceEdge =
  | GedcomXProvenanceReferenceEdge
  | GedcomXProvenanceRelationshipEdge;

export interface GedcomXProvenanceGraph {
  readonly nodes: readonly GedcomXProvenanceNode[];
  readonly edges: readonly GedcomXProvenanceEdge[];
}

type NodeData = Subject | SourceDescription | Document;
type MutableStage = Pick<GedcomXProvenanceNode, 'stage' | 'stageBasis'>;
type MutableNode = Omit<GedcomXProvenanceNode, keyof MutableStage> & {
  -readonly [Field in keyof MutableStage]: MutableStage[Field];
};

interface Entry {
  readonly node: MutableNode;
  readonly data: NodeData;
  readonly path: JsonPath;
}

function referencePath(path: JsonPath, ref: ResourceReference | undefined): JsonPath {
  if (typeof ref === 'string') return path;
  return [...path, ref?.resource ? 'resource' : 'resourceId'];
}

function localId(reference: string): string | undefined {
  if (reference.startsWith('#')) {
    try {
      return decodeURIComponent(reference.slice(1));
    } catch {
      return reference.slice(1);
    }
  }
  // Bare IDs occur in older exports. An external URI can share a local ID's suffix.
  return /^(?!\.{1,2}$)[^\s#/:?\\%]+$/.test(reference) ? reference : undefined;
}

function typeName(type: string | undefined): string | undefined {
  return type?.split(/[/#]/).at(-1);
}

function personLabel(person: Person): string | undefined {
  const names = person.names ?? [];
  const preferred = names.find(({ preferred }) => preferred);
  for (const name of preferred ? [preferred, ...names] : names) {
    for (const form of name.nameForms ?? []) {
      const label =
        form.fullText ||
        form.parts
          ?.map(({ value }) => value)
          .filter(Boolean)
          .join(' ');
      if (label?.trim()) return displayName(label);
    }
  }
  return undefined;
}

/**
 * Build the native provenance graph of a GEDCOM X JSON document.
 * Edges follow the written references. Relationship edges run from person1 to person2.
 */
export function buildGedcomXProvenanceGraph(text: string): GedcomXProvenanceGraph {
  const document = parseGedcomXJson(text);
  return gedcomXProvenanceOf(document, indexJsonLocations(text));
}

export function gedcomXProvenanceOf(
  document: Gedcomx,
  locations: JsonLocations,
): GedcomXProvenanceGraph {
  const entries: Entry[] = [];
  const ids = new Map<string, MutableNode[]>();
  const edges: GedcomXProvenanceEdge[] = [];
  const xrefCounts = new Map<string, number>();

  function addEntries<T extends NodeData>(
    kind: NodeKind,
    collection: keyof Gedcomx,
    items: readonly T[] | undefined,
    metadata: (data: T, index: number) => Partial<GedcomXProvenanceNode>,
  ): void {
    if (!Array.isArray(items)) return;
    (items as readonly T[]).forEach((data, index) => {
      if (!data || typeof data !== 'object') return;
      // A standalone person or relationship is normalized by the parser.
      const arrayPath = [collection, index];
      const path = locations(arrayPath) ? arrayPath : [];
      const span = locations([...path, 'id'])?.span ?? locations(path)?.span;
      if (!span) return;
      const extra = metadata(data, index);
      const node: MutableNode = {
        key: arrayPath.join('/'),
        id: data.id,
        kind,
        span,
        citations: [],
        ...extra,
        label: extra.label || data.id || kind,
      };
      entries.push({ node, data, path });
      if (node.id) {
        const matches = ids.get(node.id);
        if (matches) matches.push(node);
        else ids.set(node.id, [node]);
      }
      if (node.xref) xrefCounts.set(node.xref, (xrefCounts.get(node.xref) ?? 0) + 1);
    });
  }

  addEntries('person', 'persons', document.persons, (data, index) => ({
    label: personLabel(data),
    xref: toGedcomXref(data.id || 'P_' + (index + 1), 'I'),
  }));
  addEntries('relationship', 'relationships', document.relationships, ({ type }) => ({
    type,
    label: typeName(type),
  }));
  addEntries('source', 'sourceDescriptions', document.sourceDescriptions, (source) => ({
    label: source.titles?.find(({ value }) => value?.trim())?.value,
    type: source.resourceType,
    citations: sourceCitationValues(source),
    about: source.about,
    repository: resourceReference(source.repository),
  }));
  addEntries(
    'document',
    'documents',
    document.documents,
    ({ id, title, type, text, textType }) => ({
      label: title || [typeName(type), id].filter(Boolean).join(' ') || 'Document',
      type,
      text,
      textType,
    }),
  );
  addEntries('event', 'events', document.events, ({ type }) => ({ type, label: typeName(type) }));
  addEntries('place', 'places', document.places, ({ type, names }) => ({
    type,
    label: names?.find(({ value }) => value?.trim())?.value,
  }));
  addEntries('agent', 'agents', document.agents, ({ names }) => ({
    label: names?.find(({ value }) => value?.trim())?.value,
  }));

  function resolve(
    reference: string,
    target: NodeKind,
    analysis = false,
  ): GedcomXProvenanceReference {
    const id = localId(reference);
    if (id === undefined) return { reference, resolution: 'external' };
    const matches = ids.get(id) ?? [];
    if (matches.length > 1) return { reference, resolution: 'ambiguous' };
    const match = matches[0];
    if (!match) return { reference, resolution: 'dangling' };
    if (match.kind !== target || (analysis && match.type && typeName(match.type) !== 'Analysis')) {
      return { reference, resolution: 'wrong-kind' };
    }
    return { reference, resolution: 'resolved', to: match.key };
  }

  function addReference(
    entry: Entry,
    kind: GedcomXReferenceEdgeKind,
    reference: string | undefined,
    path: JsonPath,
    target: NodeKind,
    roleType?: string,
  ): void {
    if (!reference) return;
    edges.push({
      key: path.length ? path.join('/') : entry.node.key + '/' + kind,
      kind,
      from: entry.node.key,
      ...resolve(reference, target, kind === 'analysis'),
      span: locations(path)?.span ?? entry.node.span,
      ...(roleType ? { roleType } : {}),
    });
  }

  function addConclusionLinks(entry: Entry, data: Conclusion, path: JsonPath): void {
    data.sources?.forEach((source, index) => {
      const field = source.description ? 'description' : 'descriptionRef';
      addReference(
        entry,
        'source',
        sourceReference(source),
        [...path, 'sources', index, field],
        'source',
      );
    });
    addReference(
      entry,
      'analysis',
      resourceReference(data.analysis),
      referencePath([...path, 'analysis'], data.analysis),
      'document',
    );
  }

  const support = new Map<
    string,
    Extract<GedcomXProvenanceReferenceEdge, { kind: 'evidence' }>[]
  >();
  const usedAsEvidence = new Set<string>();
  const analysisDocuments = new Set<string>();
  const directAnalysis = new Set<string>();

  for (const entry of entries) {
    const { node, data, path } = entry;
    addConclusionLinks(entry, data, path);

    if ('evidence' in data && Array.isArray(data.evidence)) {
      data.evidence.forEach((ref, index) => {
        if (!ref) return;
        const evidencePath = [...path, 'evidence', index];
        addReference(
          entry,
          'evidence',
          resourceReference(ref),
          referencePath(evidencePath, ref),
          node.kind,
        );
        addReference(
          entry,
          'analysis',
          resourceReference(ref.analysis),
          referencePath([...evidencePath, 'analysis'], ref.analysis),
          'document',
        );
      });
    }

    if (node.kind === 'person' || node.kind === 'relationship') {
      (data as Person).facts?.forEach((fact, index) => {
        addConclusionLinks(entry, fact, [...path, 'facts', index]);
      });
    }

    if (node.kind === 'person') {
      const person = data as Person;
      if (person.gender) addConclusionLinks(entry, person.gender, [...path, 'gender']);
      person.names?.forEach((name, index) =>
        addConclusionLinks(entry, name, [...path, 'names', index]),
      );
      person.media?.forEach((media, index) => {
        const field = media.description ? 'description' : 'descriptionRef';
        addReference(
          entry,
          'media',
          sourceReference(media),
          [...path, 'media', index, field],
          'source',
        );
      });
    } else if (node.kind === 'relationship') {
      const relationship = data as Relationship;
      const first = resourceReference(relationship.person1);
      const second = resourceReference(relationship.person2);
      const person1 = first ? resolve(first, 'person') : undefined;
      const person2 = second ? resolve(second, 'person') : undefined;
      edges.push({
        key: node.key + '/relationship',
        kind: 'relationship',
        from: person1?.to,
        to: person2?.to,
        span: node.span,
        relationship: node.key,
        relationshipType: relationship.type,
        person1,
        person2,
      });
    } else if (node.kind === 'source') {
      const { about, componentOf } = data as SourceDescription;
      if (componentOf) {
        const field = componentOf.description ? 'description' : 'descriptionRef';
        addReference(
          entry,
          'source',
          sourceReference(componentOf),
          [...path, 'componentOf', field],
          'source',
        );
      }
      if (about?.startsWith('#')) {
        addReference(entry, 'document', about, [...path, 'about'], 'document');
      }
    } else if (node.kind === 'event') {
      (data as Event).roles?.forEach((role, index) => {
        const rolePath = [...path, 'roles', index];
        addConclusionLinks(entry, role, rolePath);
        addReference(
          entry,
          'event-role',
          resourceReference(role.person),
          referencePath([...rolePath, 'person'], role.person),
          'person',
          role.type,
        );
      });
    }

    if (node.kind === 'source' || node.kind === 'agent') continue;
    if ('extracted' in data && data.extracted === true) {
      node.stage = 'information';
      node.stageBasis = 'extracted';
    } else if (
      'researchStage' in data &&
      (data.researchStage === 'evidence' ||
        data.researchStage === 'hypothesis' ||
        data.researchStage === 'conclusion')
    ) {
      node.stage = data.researchStage;
      node.stageBasis = 'declared';
    }
    const analysis = resourceReference(data.analysis);
    if (analysis) {
      const { resolution } = resolve(analysis, 'document', true);
      if (resolution === 'resolved' || resolution === 'external') directAnalysis.add(node.key);
    }
  }

  for (const edge of edges) {
    if (edge.kind === 'analysis' && edge.to) analysisDocuments.add(edge.to);
    if (edge.kind !== 'evidence') continue;
    const outgoing = support.get(edge.from);
    if (outgoing) outgoing.push(edge);
    else support.set(edge.from, [edge]);
    if (edge.to) usedAsEvidence.add(edge.to);
  }

  for (const { node } of entries) {
    if (
      node.kind === 'document' &&
      (typeName(node.type) === 'Analysis' || (!node.type && analysisDocuments.has(node.key)))
    ) {
      node.stage = 'analysis';
      node.stageBasis = 'document';
    }
  }

  const byKey = new Map(entries.map(({ node }) => [node.key, node]));
  function supportedOnlyBy(key: string, stage: GedcomXResearchStage): boolean {
    return support.get(key)?.every(({ to }) => to && byKey.get(to)?.stage === stage) ?? false;
  }

  for (const { node } of entries) {
    if (node.stage || !supportedOnlyBy(node.key, 'information')) continue;
    const recipe = directAnalysis.has(node.key) && !usedAsEvidence.has(node.key);
    node.stage = recipe ? 'conclusion' : 'evidence';
    node.stageBasis = recipe ? 'recipe' : 'structure';
  }
  for (const { node } of entries) {
    if (node.stage || !supportedOnlyBy(node.key, 'evidence')) continue;
    node.stage = 'hypothesis';
    node.stageBasis = 'structure';
  }

  return {
    nodes: entries.map(({ node }) =>
      node.xref && xrefCounts.get(node.xref) !== 1 ? { ...node, xref: undefined } : node,
    ),
    edges,
  };
}
