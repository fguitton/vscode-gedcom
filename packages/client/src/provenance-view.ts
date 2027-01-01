import type {
  GedcomXProvenanceEdge,
  GedcomXProvenanceGraph,
  GedcomXProvenanceNode,
} from '@vscode-gedcom/core';
import { t } from './l10n.ts';

export type ProvenanceGraph = GedcomXProvenanceGraph;

const CARD_WIDTH = 188;
const CARD_HEIGHT = 58;
const MARGIN = 24;
const TOP = 78;
const LABEL_HEIGHT = 16;
const LABEL_INSET = 12;
const TRACK_SPACING = 10;
const TRACK_CLEARANCE = 14;
const PORT_PADDING = 10;

const groups = {
  source: 'Sources',
  information: 'Information',
  evidence: 'Evidence',
  hypothesis: 'Hypothesis',
  conclusion: 'Conclusion',
  analysis: 'Analysis',
  person: 'People',
  relationship: 'Relationships',
  other: 'Other records',
} as const;

const kinds = {
  person: 'Person',
  relationship: 'Relationship',
  source: 'Source',
  document: 'Document',
  event: 'Event',
  place: 'Place',
  agent: 'Agent',
} as const;

const references = {
  evidence: 'Evidence link',
  source: 'Citation',
  analysis: 'Analysis link',
  document: 'Document reference',
  'event-role': 'Event role',
  media: 'Media reference',
} as const;

const resolutions = {
  dangling: 'Missing target',
  ambiguous: 'Ambiguous target',
  external: 'External reference',
  'wrong-kind': 'Unexpected target type',
} as const;

type Group = keyof typeof groups;
type Point = { x: number; y: number };
type Placement = { node: GedcomXProvenanceNode; group: Group; column: number; row: number };
type Side = -1 | 1;
type Port = { placement: Placement; side: Side; y: number; peerRow: number; labelWidth: number };
type Track = { near: Port; end: { y: number }; x: number };
type Gutter = { ports: Map<number, Port[]>; tracks: Track[]; labelWidth: number };
type LinkPlan = {
  key: string;
  kind: GedcomXProvenanceEdge['kind'];
  state: 'resolved' | 'unresolved';
  label: string;
  labelWidth: number;
  title: string;
  from?: Placement;
  to?: Placement;
  labelPort: Port;
} & (
  | { reverseStub: boolean }
  | { depart: Port; arrive: Port; track: Track; band?: { y: number }; arrivalTrack?: Track }
);

function groupFor(node: GedcomXProvenanceNode): Group {
  if (node.stage) return node.stage;
  if (node.kind === 'source' || node.kind === 'person' || node.kind === 'relationship')
    return node.kind;
  return 'other';
}

/** SVG export uses XML 1.0. Normalize characters JSON can contain that XML cannot. */
function readable(text: string): string {
  return text.replace(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, ' ').trim();
}

function short(text: string, limit: number): string {
  const characters = Array.from(text.slice(0, limit * 2));
  return characters.length > limit ? characters.slice(0, limit - 1).join('') + '…' : text;
}

function card(node: GedcomXProvenanceNode, group: Group, x: number, y: number) {
  const kind = t(kinds[node.kind]);
  const category =
    node.stage === 'information' && node.kind === 'person'
      ? t('Extracted persona')
      : node.stage && node.stage !== 'analysis'
        ? `${t(groups[node.stage])} · ${kind}`
        : node.stage === 'analysis'
          ? t(groups.analysis)
          : kind;
  const label = readable(node.label) || kind;
  const detail = readable(node.citations[0] || node.text || node.id || '');
  const title = [
    `${category} · ${label}`,
    node.id && readable(node.id),
    ...node.citations.map((citation) => short(readable(citation), 320)),
    node.text && short(readable(node.text), 640),
  ]
    .filter(Boolean)
    .join('\n');
  return {
    key: node.key,
    group,
    x,
    y,
    label: short(label, 24),
    category,
    detail: short(detail, 27),
    title,
    accessibleLabel: `${category} · ${label}`,
  };
}

function relationshipName(type: string | undefined): string {
  const name = type?.split(/[/#]/).at(-1);
  return name ? readable(name.replace(/([a-z])([A-Z])/g, '$1 $2')) : '';
}

function edgeLabel(edge: GedcomXProvenanceEdge): string {
  if (edge.kind === 'relationship') {
    return relationshipName(edge.relationshipType) || t('Relationship');
  }
  if (edge.kind === 'event-role' && edge.roleType) {
    return relationshipName(edge.roleType) || t(references['event-role']);
  }
  return t(references[edge.kind]);
}

function edgeLabelDetails(edge: GedcomXProvenanceEdge): string {
  const describe = (
    reference: { reference: string; resolution: keyof typeof resolutions | 'resolved' } | undefined,
  ) => {
    if (!reference) return t('Missing target');
    const value = readable(reference.reference);
    return reference.resolution === 'resolved'
      ? value
      : `${value} (${t(resolutions[reference.resolution])})`;
  };
  return edge.kind === 'relationship'
    ? `${describe(edge.person1)} → ${describe(edge.person2)}`
    : describe(edge);
}

function gutterFor(gutters: Gutter[], port: Port): Gutter {
  return gutters[port.placement.column + (port.side === 1 ? 1 : 0)]!;
}

function addPort(
  gutters: Gutter[],
  placement: Placement,
  side: Side,
  peerRow: number,
  labelWidth: number,
): Port {
  const port: Port = { placement, side, peerRow, labelWidth, y: 0 };
  const gutter = gutterFor(gutters, port);
  const rowPorts = gutter.ports.get(placement.row) ?? [];
  rowPorts.push(port);
  gutter.ports.set(placement.row, rowPorts);
  gutter.labelWidth = Math.max(gutter.labelWidth, labelWidth);
  return port;
}

function addTrack(gutters: Gutter[], near: Port, end: { y: number }): Track {
  const track = { near, end, x: 0 };
  gutterFor(gutters, near).tracks.push(track);
  return track;
}

function planLinks(
  graph: ProvenanceGraph,
  placements: ReadonlyMap<string, Placement>,
  gutters: Gutter[],
  bands: { y: number }[][],
) {
  return graph.edges.flatMap<LinkPlan>((edge) => {
    const from = edge.from === undefined ? undefined : placements.get(edge.from);
    const to = edge.to === undefined ? undefined : placements.get(edge.to);
    const owner = edge.kind === 'relationship' ? placements.get(edge.relationship) : undefined;
    const record = from ?? to ?? owner;
    if (!record) return [];

    const state: LinkPlan['state'] = from && to ? 'resolved' : 'unresolved';
    const name = edgeLabel(edge);
    const label = state === 'unresolved' ? `${short(name, 20)} ?` : short(name, 22);
    const labelWidth = Math.max(38, Math.ceil(Array.from(label).length * 6.4) + 12);
    const title = `${name} · ${edgeLabelDetails(edge)}`;
    const common = { key: edge.key, kind: edge.kind, state, label, labelWidth, title, from, to };

    if (!from || !to) {
      const labelPort = addPort(gutters, record, 1, record.row, labelWidth);
      return [{ ...common, labelPort, reverseStub: !from && !!to }];
    }

    // The right-hand port owns the label. Vertical tracks share the rest of the gutter.
    const direction = to.column - from.column;
    const depart = addPort(
      gutters,
      from,
      direction < 0 ? -1 : 1,
      to.row,
      direction < 0 ? 0 : labelWidth,
    );
    const arrive = addPort(
      gutters,
      to,
      direction > 0 ? -1 : 1,
      from.row,
      direction < 0 ? labelWidth : 0,
    );
    const labelPort = direction < 0 ? arrive : depart;

    if (Math.abs(direction) <= 1) {
      const track = addTrack(gutters, labelPort, direction < 0 ? depart : arrive);
      return [{ ...common, labelPort, depart, arrive, track }];
    }

    // A link across multiple columns crosses in a row gap, clear of intervening cards.
    const band = { y: 0 };
    bands[Math.min(from.row, to.row)]!.push(band);
    const track = addTrack(gutters, depart, band);
    const arrivalTrack = addTrack(gutters, arrive, band);
    return [{ ...common, labelPort, depart, arrive, track, band, arrivalTrack }];
  });
}

function positionRows(gutters: Gutter[], bands: { y: number }[][]) {
  let cardHeight = CARD_HEIGHT;
  for (const gutter of gutters) {
    for (const ports of gutter.ports.values()) {
      // Both flanks share one set of Y positions so opposing horizontal arms stay clear.
      ports.sort((a, b) => a.peerRow - b.peerRow);
      ports.forEach((port, index) => {
        const previous = ports[index - 1];
        port.y = previous
          ? previous.y + 9 + (previous.labelWidth ? 5 : 0) + (port.labelWidth ? 5 : 0)
          : 0;
      });
      cardHeight = Math.max(cardHeight, ports.at(-1)!.y + 2 * PORT_PADDING);
    }
  }

  let height = TOP;
  const rows = bands.map((tracks) => {
    const y = height;
    const gap = Math.max(40, 2 * TRACK_CLEARANCE + tracks.length * TRACK_SPACING);
    tracks.forEach((track, index) => {
      track.y = y + cardHeight + (gap + (2 * index - tracks.length + 1) * TRACK_SPACING) / 2;
    });
    height += cardHeight + gap;
    return y;
  });

  for (const gutter of gutters) {
    for (const [row, ports] of gutter.ports) {
      const offset = rows[row]! + (cardHeight - ports.at(-1)!.y) / 2;
      for (const port of ports) port.y += offset;
    }
  }
  return { rows, cardHeight, height: Math.max(height, TOP + CARD_HEIGHT + 40) };
}

function positionColumns(gutters: Gutter[]) {
  let x = MARGIN;
  const columns = gutters.slice(1).map((gutter) => {
    const column = x;
    const right = x + CARD_WIDTH;
    const start =
      right + (gutter.labelWidth ? LABEL_INSET + gutter.labelWidth : 0) + TRACK_CLEARANCE;
    // When several tracks leave the left flank in the same direction, the inner
    // terminals take the nearer tracks to reduce crossings within the gutter.
    const order = ({ near, end }: Track) => (near.y <= end.y ? -near.y : near.y);
    gutter.tracks.sort((a, b) => order(a) - order(b));
    gutter.tracks.forEach((track, index) => {
      track.x = start + index * TRACK_SPACING;
    });
    x = (gutter.tracks.at(-1)?.x ?? start - TRACK_CLEARANCE) + TRACK_CLEARANCE;
    return column;
  });
  // Keep the legend readable even on a graph with only one column.
  return { columns, width: Math.max(560, x + MARGIN) };
}

function layoutLinks(
  plans: ReturnType<typeof planLinks>,
  columns: number[],
  nodes: ReadonlyMap<string, ReturnType<typeof card>>,
) {
  const point = ({ placement, side, y }: Port): Point => ({
    x: columns[placement.column]! + (side === 1 ? CARD_WIDTH + 1 : -1),
    y,
  });

  return plans.map((plan) => {
    const { key, kind, state, label, labelWidth, title, labelPort, from, to } = plan;
    const anchor = point(labelPort);
    let path: string;
    if ('depart' in plan) {
      const start = point(plan.depart);
      const end = point(plan.arrive);
      const crossing =
        plan.band && plan.arrivalTrack ? ` V ${plan.band.y} H ${plan.arrivalTrack.x}` : '';
      path = `M ${start.x} ${start.y} H ${plan.track.x}${crossing} V ${end.y} H ${end.x}`;
    } else {
      const tip = anchor.x + LABEL_INSET + labelWidth + 8;
      // A relationship with only person2 still points towards that person.
      path = plan.reverseStub
        ? `M ${tip} ${anchor.y} H ${anchor.x}`
        : `M ${anchor.x} ${anchor.y} H ${tip}`;
    }
    const endpoints = [
      ...new Set([from?.node.key, to?.node.key].filter((node) => node !== undefined)),
    ];
    if (!endpoints.length) endpoints.push(labelPort.placement.node.key);
    const names = [from?.node.key, to?.node.key]
      .map((node) => (node === undefined ? '' : nodes.get(node)?.accessibleLabel))
      .filter(Boolean)
      .join(' → ');
    return {
      key,
      kind,
      state,
      path,
      label,
      labelWidth,
      title,
      endpoints,
      x: anchor.x + LABEL_INSET + labelWidth / 2,
      y: anchor.y,
      description: names ? `${title}\n${names}` : title,
    };
  });
}

const baseStyles = `
  #controls [hidden] { display: none; }
  .provenance {
    display: block;
    --provenance-bg: var(--vscode-sideBar-background, var(--vscode-editor-background, #202020));
    --provenance-fg: var(--vscode-foreground, #dbdbdb);
    --provenance-muted: var(--vscode-descriptionForeground, var(--provenance-fg));
    --provenance-focus: var(--vscode-focusBorder, var(--provenance-fg));
    --provenance-link: var(--vscode-textLink-foreground, #78bdf5);
    --provenance-evidence: var(--vscode-charts-purple, #ba9cf2);
    --provenance-conclusion: var(--vscode-charts-green, #91cb98);
    --provenance-hypothesis: var(--vscode-charts-orange, #e5a56d);
  }
  .provenance text { user-select: none; fill: var(--provenance-fg); }
  .provenance-note { font-size: 12px; }
  .provenance-heading { font-size: 14px; font-weight: 600; }
  .provenance-item { cursor: pointer; }
  .provenance-card { --provenance-accent: var(--provenance-fg); }
  .provenance-card[data-group="information"], .provenance-card[data-group="source"] {
    --provenance-accent: var(--provenance-link);
  }
  .provenance-card[data-group="evidence"] { --provenance-accent: var(--provenance-evidence); }
  .provenance-card[data-group="hypothesis"] { --provenance-accent: var(--provenance-hypothesis); }
  .provenance-card[data-group="conclusion"] { --provenance-accent: var(--provenance-conclusion); }
  .provenance-card[data-group="analysis"] { --provenance-accent: var(--provenance-evidence); }
  .provenance-box {
    fill: var(--vscode-editorWidget-background, var(--provenance-bg));
    stroke: var(--provenance-accent);
  }
  .provenance-card[data-group="hypothesis"] .provenance-box,
  .provenance-card[data-group="analysis"] .provenance-box { stroke-dasharray: 4 2; }
  .provenance-accent { stroke: var(--provenance-accent); stroke-width: 3; }
  .provenance-card:hover .provenance-box, .provenance-card:focus-visible .provenance-box {
    stroke: var(--provenance-focus);
    stroke-width: 2.5;
  }
  .provenance text.provenance-kind, .provenance text.provenance-detail {
    fill: var(--provenance-muted);
    font-size: 10px;
  }
  .provenance-label { font-size: 13px; font-weight: 600; }
  .provenance [data-kind="source"], .provenance [data-kind="media"] {
    --edge-color: var(--provenance-link);
  }
  .provenance [data-kind="evidence"] { --edge-color: var(--provenance-evidence); }
  .provenance [data-kind="analysis"] { --edge-color: var(--provenance-hypothesis); }
  .provenance-arrow { fill: var(--edge-color, var(--provenance-fg)); }
  .provenance-link path { fill: none; }
  .provenance-line {
    stroke: var(--edge-color, var(--provenance-fg));
    stroke-width: 1.4;
    stroke-linejoin: round;
  }
  .provenance-link [data-edge="source"], .provenance-link [data-edge="media"] {
    stroke-dasharray: 3 3;
  }
  .provenance-link [data-edge="evidence"] {
    stroke-dasharray: 7 3;
  }
  .provenance-link [data-edge="analysis"] {
    stroke-dasharray: 8 3 2 3;
  }
  .provenance-link [data-edge="relationship"] { stroke-width: 1.8; }
  .provenance-link [data-edge="document"], .provenance-link [data-edge="event-role"] {
    stroke-dasharray: 5 2 1 2;
  }
  .provenance-link[data-state="unresolved"] .provenance-line { stroke-dasharray: 1 4; }
  .provenance-hit { stroke: transparent; stroke-width: 10; pointer-events: stroke; }
  .provenance-link-backing {
    fill: var(--provenance-bg);
    stroke: var(--edge-color, var(--provenance-fg));
    stroke-opacity: .7;
  }
  .provenance text.provenance-link-label {
    fill: var(--edge-color, var(--provenance-fg));
    text-anchor: middle;
    dominant-baseline: central;
    font-size: 10px;
    font-weight: 600;
  }
`;

export const provenanceStyles =
  baseStyles +
  `
  .provenance-has-active .provenance-item:not(.provenance-active) { opacity: .24; }
  .provenance-link.provenance-active .provenance-line { stroke-width: 2.8; }
  .provenance-link.provenance-active .provenance-link-backing { stroke-opacity: 1; }
  /* A bounding box around a bent route can look like extra connections. */
  .provenance-link:focus-visible { outline: none; }
  .provenance-link:focus-visible .provenance-link-backing {
    stroke: var(--provenance-focus);
    stroke-opacity: 1;
    stroke-width: 2;
  }
  .provenance-link.provenance-active .provenance-link-label { text-decoration: underline; }
  .provenance-card.provenance-active .provenance-box {
    stroke: var(--provenance-focus);
    stroke-width: 2.5;
  }
`;

/** Runs inside the nonce-protected graph shell. All document data arrives by message. */
export const provenanceScript = `
  let currentProvenance = null;
  let provenanceRevision;
  let provenanceAnchor;
  const zoomIn = document.getElementById('btn-zoom-in');
  const zoomOut = document.getElementById('btn-zoom-out');

  function leaveProvenance() {
    if (!currentProvenance) return;
    currentProvenance = null;
    svg.classList.remove('provenance', 'provenance-has-active');
    svg.removeAttribute('role');
    svg.removeAttribute('aria-label');
    svg.removeAttribute('aria-describedby');
    svg.removeAttribute('preserveAspectRatio');
    svg.style.width = '';
    svg.style.height = '';
    zoomIn.hidden = zoomOut.hidden = true;
  }

  function fitProvenance() {
    svg.style.width = '100%';
    svg.style.height = '100%';
    scroll.scrollTo(0, 0);
  }

  function scrollToProvenance(point, scale) {
    scroll.scrollTo(point.x * scale - scroll.clientWidth / 2, point.y * scale - scroll.clientHeight / 2);
  }

  function resetProvenance() {
    svg.style.width = '';
    svg.style.height = '';
    if (provenanceAnchor) scrollToProvenance(provenanceAnchor, 1);
  }

  function zoomProvenance(factor) {
    if (!currentProvenance || !currentProvenance.nodes.length) return;
    const matrix = svg.getScreenCTM();
    if (!matrix || matrix.a <= 0) return;
    const box = scroll.getBoundingClientRect();
    const centre = new DOMPoint(box.x + scroll.clientWidth / 2, box.y + scroll.clientHeight / 2)
      .matrixTransform(matrix.inverse());
    // Even exceptionally wide or tall documents can zoom incrementally from fit.
    const scale = Math.min(4, Math.max(.01, matrix.a * factor));
    svg.style.width = currentProvenance.width * scale + 'px';
    svg.style.height = currentProvenance.height * scale + 'px';
    scrollToProvenance(centre, scale);
  }

  zoomIn.addEventListener('click', () => zoomProvenance(1.25));
  zoomOut.addEventListener('click', () => zoomProvenance(.8));

  function openProvenanceItem(group, target, key, anchor) {
    const activate = () => {
      provenanceAnchor = anchor;
      vscode.postMessage({ type: 'revealProvenance', target, key, revision: provenanceRevision });
    };
    group.addEventListener('click', activate);
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) activate();
      }
    });
  }

  function renderProvenance(graph, revision) {
    if (currentProvenance && provenanceRevision === revision) return;
    currentProvenance = graph;
    provenanceRevision = revision;
    currentGraph = null;
    currentFanChart = null;
    activePathSet = null;
    btnClearPath.style.display = 'none';
    svg.replaceChildren();
    svg.classList.add('provenance');
    svg.classList.remove('provenance-has-active');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', t('GEDCOM X provenance graph'));
    svg.setAttribute('aria-describedby', 'provenance-description');
    svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
    svg.setAttribute('width', graph.width);
    svg.setAttribute('height', graph.height);
    svg.setAttribute('viewBox', '0 0 ' + graph.width + ' ' + graph.height);
    zoomIn.hidden = zoomOut.hidden = !graph.nodes.length;

    if (!graph.nodes.length) {
      empty.textContent = t('No records with provenance in this GEDCOM X document.');
      empty.style.display = 'block';
      scroll.style.display = 'none';
      provenanceAnchor = null;
      return;
    }

    empty.style.display = 'none';
    scroll.style.display = 'block';
    const instruction = t('Open a record or link to locate it in the JSON.');
    const legend = t('Arrows follow JSON references. A question mark marks unresolved links.');
    svg.appendChild(el('desc', { id: 'provenance-description' }, instruction + ' ' + legend));
    svg.appendChild(el('text', { x: 24, y: 19, class: 'provenance-note' }, instruction));
    svg.appendChild(el('text', { x: 24, y: 36, class: 'provenance-note' }, legend));
    const defs = el('defs');
    const markerByKind = new Map();
    for (const kind of ['', 'source', 'evidence', 'analysis']) {
      const id = kind ? 'provenance-arrow-' + kind : 'provenance-arrow';
      const arrow = el('marker', {
        id, viewBox: '0 0 7 8', refX: 7, refY: 4, 'data-kind': kind,
        markerWidth: 7, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto',
      });
      arrow.appendChild(el('path', { d: 'M 0 0 L 7 4 L 0 8 Z', class: 'provenance-arrow' }));
      defs.appendChild(arrow);
      markerByKind.set(kind, id);
    }
    markerByKind.set('media', markerByKind.get('source'));
    svg.appendChild(defs);

    for (const heading of graph.headings) {
      svg.appendChild(el('text', { x: heading.x, y: 61, class: 'provenance-heading' }, heading.label));
    }

    const recordGroups = new Map();
    let hoveredLink;
    let focusedLink;
    let activeGroups = [];
    function highlightLink() {
      if (graph !== currentProvenance) return;
      for (const group of activeGroups) group.classList.remove('provenance-active');
      const active = hoveredLink || focusedLink;
      activeGroups = active
        ? [active.group, ...active.edge.endpoints.map((key) => recordGroups.get(key)).filter(Boolean)]
        : [];
      for (const group of activeGroups) group.classList.add('provenance-active');
      svg.classList.toggle('provenance-has-active', activeGroups.length > 0);
    }

    const links = el('g', { 'aria-label': t('Provenance links') });
    const labels = [];
    for (const edge of graph.edges) {
      const group = el('g', {
        class: 'provenance-link provenance-item', 'data-kind': edge.kind, 'data-state': edge.state,
        role: 'button', tabindex: 0, 'aria-label': edge.title, 'aria-description': edge.description,
      });
      group.appendChild(el('title', {}, edge.description));
      group.appendChild(el('path', {
        class: 'provenance-line', 'data-edge': edge.kind, d: edge.path,
        'marker-end': 'url(#' + (markerByKind.get(edge.kind) || markerByKind.get('')) + ')',
      }));
      group.appendChild(el('path', { class: 'provenance-hit', d: edge.path }));
      group.appendChild(el('rect', {
        x: edge.x - edge.labelWidth / 2, y: edge.y - ${LABEL_HEIGHT / 2},
        width: edge.labelWidth, height: ${LABEL_HEIGHT}, rx: 4, class: 'provenance-link-backing',
      }));
      const label = el('text', { x: edge.x, y: edge.y, class: 'provenance-link-label' }, edge.label);
      group.appendChild(label);
      labels.push({ label, width: edge.labelWidth - 10 });
      const link = { edge, group };
      group.addEventListener('pointerenter', () => { hoveredLink = link; highlightLink(); });
      group.addEventListener('pointerleave', () => { hoveredLink = undefined; highlightLink(); });
      group.addEventListener('focus', () => {
        if (group.matches(':focus-visible')) { focusedLink = link; highlightLink(); }
      });
      group.addEventListener('blur', () => { focusedLink = undefined; highlightLink(); });
      openProvenanceItem(group, 'edge', edge.key, edge);
      links.appendChild(group);
    }

    const records = el('g', { 'aria-label': t('Provenance records') });
    for (const node of graph.nodes) {
      const anchor = { x: node.x + graph.cardWidth / 2, y: node.y + graph.cardHeight / 2 };
      const group = el('g', {
        class: 'provenance-card provenance-item', 'data-group': node.group,
        transform: 'translate(' + node.x + ' ' + node.y + ')',
        role: 'button', tabindex: 0, 'aria-label': node.accessibleLabel,
      });
      group.appendChild(el('title', {}, node.title));
      group.appendChild(el('rect', {
        class: 'provenance-box', rx: 5, width: graph.cardWidth, height: graph.cardHeight,
      }));
      group.appendChild(el('line', { x1: 2, x2: 2, y1: 9, y2: graph.cardHeight - 9, class: 'provenance-accent' }));
      group.appendChild(el('text', { x: 11, y: 16, class: 'provenance-kind' }, node.category));
      group.appendChild(el('text', { x: 11, y: 34, class: 'provenance-label' }, node.label));
      group.appendChild(el('text', { x: 11, y: 49, class: 'provenance-detail' }, node.detail));
      openProvenanceItem(group, 'node', node.key, anchor);
      recordGroups.set(node.key, group);
      records.appendChild(group);
    }
    svg.append(links, records);
    for (const { label, width } of labels) {
      const naturalWidth = label.getComputedTextLength();
      if (naturalWidth > 0) {
        label.setAttribute('textLength', Math.min(width, naturalWidth));
        label.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
    }
    const first = graph.nodes[0];
    provenanceAnchor = { x: first.x + graph.cardWidth / 2, y: first.y + graph.cardHeight / 2 };
    fitProvenance();
  }

  function provenanceExportStyles(style, font) {
    const variables = [
      'sideBar-background', 'editor-background', 'foreground', 'descriptionForeground',
      'focusBorder', 'textLink-foreground', 'charts-purple', 'charts-green', 'charts-orange',
      'editorWidget-background',
    ].map((name) => '--vscode-' + name)
      .map((name) => [name, style.getPropertyValue(name).trim()])
      .filter((entry) => entry[1])
      .map((entry) => entry.join(':'));
    return 'svg {font-family:' + font + ';' + variables.join(';') + '}' + ${JSON.stringify(baseStyles)};
  }
`;

/** Positions the native records in stage columns and preserves native edge directions. */
export function layoutProvenance(graph: ProvenanceGraph) {
  const columns = new Map<Group, GedcomXProvenanceNode[]>();
  for (const node of graph.nodes) {
    const group = groupFor(node);
    const entries = columns.get(group) ?? [];
    entries.push(node);
    columns.set(group, entries);
  }

  const activeGroups = (Object.keys(groups) as Group[]).filter((group) => columns.has(group));
  const placements = activeGroups.flatMap((group, column) =>
    (columns.get(group) ?? []).map((node, row) => ({ node, group, column, row })),
  );
  const rowCount = Math.max(0, ...Array.from(columns.values(), (entries) => entries.length));
  const bands: { y: number }[][] = Array.from({ length: rowCount }, () => []);
  const gutters: Gutter[] = Array.from({ length: activeGroups.length + 1 }, () => ({
    ports: new Map(),
    tracks: [],
    labelWidth: 0,
  }));
  const plans = planLinks(
    graph,
    new Map(placements.map((place) => [place.node.key, place])),
    gutters,
    bands,
  );
  const { rows, height, cardHeight } = positionRows(gutters, bands);
  const { columns: columnX, width } = positionColumns(gutters);
  const nodes = placements.map(({ node, group, column, row }) =>
    card(node, group, columnX[column]!, rows[row]!),
  );

  return {
    width,
    height,
    cardWidth: CARD_WIDTH,
    cardHeight,
    headings: activeGroups.map((group, column) => ({
      x: columnX[column]!,
      label: t(groups[group]),
    })),
    nodes,
    edges: layoutLinks(plans, columnX, new Map(nodes.map((node) => [node.key, node]))),
  };
}
