import type { SourceSpan } from './navigation.ts';

export type JsonPath = readonly (string | number)[];

interface JsonLocation {
  readonly span: SourceSpan;
  readonly endLine: number;
}

export type JsonLocations = (path: JsonPath) => JsonLocation | undefined;

/** Index paths in an already parsed JSON document. Positions use editor UTF-16 columns. */
export function indexJsonLocations(text: string): JsonLocations {
  const locations = new Map<string, JsonLocation>();
  const tokens = text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[[\]{},:]|[^\s"[\]{},:]+/g);
  let token = tokens.next().value;
  let line = 0;
  let lineStart = 0;
  let nextLine = text.indexOf('\n');

  function position(offset: number): number {
    while (nextLine !== -1 && nextLine < offset) {
      line++;
      lineStart = nextLine + 1;
      nextLine = text.indexOf('\n', lineStart);
    }
    return offset - lineStart;
  }

  function read(path: JsonPath): void {
    if (!token) return;
    const startToken = token;
    token = tokens.next().value;
    const raw = startToken[0];
    const quoted = raw.startsWith('"');
    const start = position(startToken.index) + (quoted ? 1 : 0);
    const span = { line, start, end: start + raw.length - (quoted ? 2 : 0) };

    if (raw === '{' || raw === '[') {
      const object = raw === '{';
      const close = object ? '}' : ']';
      for (let index = 0; token && token[0] !== close; index++) {
        let key: string | number = index;
        if (object) {
          key = JSON.parse(token[0]) as string;
          tokens.next(); // colon
          token = tokens.next().value;
        }
        read([...path, key]);
        if (token?.[0] === ',') token = tokens.next().value;
      }
      if (token) {
        position(token.index);
        token = tokens.next().value;
      }
    }
    locations.set(JSON.stringify(path), { span, endLine: line });
  }

  read([]);
  return (path) => locations.get(JSON.stringify(path));
}
