/**
 * Computes exact line spans for GEDCOM X entities (persons, relationships, sources, agents)
 * in original JSON and XML files.
 */

import { indexJsonLocations, type JsonLocations } from './json-spans.ts';
import { parseGedcomXJson } from './json.ts';
import type { Gedcomx } from './types.ts';

export interface EntitySpan {
  readonly startLine: number;
  readonly endLine: number;
  readonly xref: string;
  readonly tag: 'INDI' | 'FAM' | 'SOUR' | 'SUBM';
}

export function toGedcomXref(rawId: string, prefix: 'I' | 'F' | 'S' | 'U', index = 0): string {
  if (!rawId) return `${prefix}${index}`;
  const sanitized = rawId.replace(/[^a-zA-Z0-9_]/g, '_');
  return `${prefix}_${sanitized}`;
}

/**
 * Computes line spans for entities in a GEDCOM X JSON or XML document.
 */
export function computeGedcomXEntitySpans(text: string, format: 'json' | 'xml'): EntitySpan[] {
  if (format === 'xml') {
    return computeXmlSpans(text);
  }
  let doc: Gedcomx;
  try {
    doc = parseGedcomXJson(text);
  } catch {
    return [];
  }
  return gedcomXJsonEntitySpans(doc, indexJsonLocations(text));
}

function computeXmlSpans(text: string): EntitySpan[] {
  const spans: EntitySpan[] = [];
  const lines = text.split(/\r?\n/);

  interface OpenTag {
    tagType: 'person' | 'relationship' | 'sourceDescription' | 'agent';
    id: string;
    startLine: number;
  }

  let current: OpenTag | null = null;
  let relIndex = 1;
  let personIndex = 1;
  let sourceIndex = 1;
  let agentIndex = 1;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx]!;

    if (!current) {
      const personMatch = /<person\b([^>]*)>/i.exec(line);
      if (personMatch) {
        const attrs = personMatch[1] ?? '';
        const idMatch = /\bid="([^"]+)"/i.exec(attrs);
        const id = idMatch ? idMatch[1]! : `P_${personIndex++}`;
        if (attrs.endsWith('/') || line.includes('</person>')) {
          spans.push({
            startLine: lineIdx,
            endLine: lineIdx,
            xref: toGedcomXref(id, 'I'),
            tag: 'INDI',
          });
        } else {
          current = { tagType: 'person', id, startLine: lineIdx };
        }
        continue;
      }

      const relMatch = /<relationship\b([^>]*)>/i.exec(line);
      if (relMatch) {
        const attrs = relMatch[1] ?? '';
        const idMatch = /\bid="([^"]+)"/i.exec(attrs);
        const id = idMatch ? idMatch[1]! : `R_${relIndex++}`;
        if (attrs.endsWith('/') || line.includes('</relationship>')) {
          spans.push({
            startLine: lineIdx,
            endLine: lineIdx,
            xref: toGedcomXref(id, 'F'),
            tag: 'FAM',
          });
        } else {
          current = { tagType: 'relationship', id, startLine: lineIdx };
        }
        continue;
      }

      const sourceMatch = /<sourceDescription\b([^>]*)>/i.exec(line);
      if (sourceMatch) {
        const attrs = sourceMatch[1] ?? '';
        const idMatch = /\bid="([^"]+)"/i.exec(attrs);
        const id = idMatch ? idMatch[1]! : `S_${sourceIndex++}`;
        if (attrs.endsWith('/') || line.includes('</sourceDescription>')) {
          spans.push({
            startLine: lineIdx,
            endLine: lineIdx,
            xref: toGedcomXref(id, 'S'),
            tag: 'SOUR',
          });
        } else {
          current = { tagType: 'sourceDescription', id, startLine: lineIdx };
        }
        continue;
      }

      const agentMatch = /<agent\b([^>]*)>/i.exec(line);
      if (agentMatch) {
        const attrs = agentMatch[1] ?? '';
        const idMatch = /\bid="([^"]+)"/i.exec(attrs);
        const id = idMatch ? idMatch[1]! : `A_${agentIndex++}`;
        if (attrs.endsWith('/') || line.includes('</agent>')) {
          spans.push({
            startLine: lineIdx,
            endLine: lineIdx,
            xref: toGedcomXref(id, 'U'),
            tag: 'SUBM',
          });
        } else {
          current = { tagType: 'agent', id, startLine: lineIdx };
        }
        continue;
      }
    } else {
      const closingTag = `</${current.tagType}>`;
      if (line.includes(closingTag)) {
        const tagMap: Record<string, 'INDI' | 'FAM' | 'SOUR' | 'SUBM'> = {
          person: 'INDI',
          relationship: 'FAM',
          sourceDescription: 'SOUR',
          agent: 'SUBM',
        };
        const prefixMap: Record<string, 'I' | 'F' | 'S' | 'U'> = {
          person: 'I',
          relationship: 'F',
          sourceDescription: 'S',
          agent: 'U',
        };
        spans.push({
          startLine: current.startLine,
          endLine: lineIdx,
          xref: toGedcomXref(current.id, prefixMap[current.tagType]!),
          tag: tagMap[current.tagType]!,
        });
        current = null;
      }
    }
  }

  return spans;
}

export function gedcomXJsonEntitySpans(doc: Gedcomx, location: JsonLocations): EntitySpan[] {
  const sections = [
    ['persons', 'INDI', 'I', 'P'],
    ['relationships', 'FAM', 'F', 'R'],
    ['sourceDescriptions', 'SOUR', 'S', 'S'],
    ['agents', 'SUBM', 'U', 'U'],
  ] as const;
  const spans: EntitySpan[] = [];
  for (const [section, tag, prefix, defaultPrefix] of sections) {
    doc[section]?.forEach((entity, index) => {
      const range = location([section, index]) ?? location([]);
      if (!range || !entity) return;
      spans.push({
        startLine: range.span.line,
        endLine: range.endLine,
        tag,
        xref: toGedcomXref(entity.id || `${defaultPrefix}_${index + 1}`, prefix),
      });
    });
  }
  return spans.sort((a, b) => a.startLine - b.startLine);
}
