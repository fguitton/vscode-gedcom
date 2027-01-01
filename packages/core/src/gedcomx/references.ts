import type { ResourceReference, SourceCitation, SourceDescription } from './types.ts';

export function resourceReference(ref: ResourceReference | undefined): string | undefined {
  const value = typeof ref === 'string' ? ref : ref?.resource || ref?.resourceId;
  return typeof value === 'string' ? value : undefined;
}

export function sourceReference(source: SourceCitation): string | undefined {
  return source.description || source.descriptionRef;
}

export function sourceCitationValues(source: SourceDescription): readonly string[] {
  const values = Array.isArray(source.citations)
    ? source.citations.flatMap((item) =>
        typeof item?.value === 'string' ? item.value.trim() || [] : [],
      )
    : [];
  if (typeof source.citation === 'string' && source.citation.trim())
    values.push(source.citation.trim());
  return [...new Set(values)];
}
