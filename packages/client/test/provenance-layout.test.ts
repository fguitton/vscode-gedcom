import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildGedcomXProvenanceGraph } from '@vscode-gedcom/core';
import { chromium } from 'playwright';
import { expect, it } from 'vitest';

import {
  layoutProvenance,
  provenanceScript,
  provenanceStyles,
  type ProvenanceGraph,
} from '../src/provenance-view.ts';

type Point = { x: number; y: number };
type Segment = { from: Point; to: Point };
type Rect = { left: number; top: number; right: number; bottom: number };

const emma = buildGedcomXProvenanceGraph(
  readFileSync(
    new URL('../../../fixtures/gedcomx/emma-bocock-provenance.json', import.meta.url),
    'utf8',
  ),
);

function segments(path: string): Segment[] {
  const [move, x, y, ...commands] = path.split(' ');
  expect(move).toBe('M');
  let point = { x: Number(x), y: Number(y) };
  const result: Segment[] = [];
  for (let index = 0; index < commands.length; index += 2) {
    const command = commands[index];
    const value = Number(commands[index + 1]);
    expect(command === 'H' || command === 'V').toBe(true);
    const next = command === 'H' ? { ...point, x: value } : { ...point, y: value };
    expect(next).not.toEqual(point);
    result.push({ from: point, to: next });
    point = next;
  }
  return result;
}

function bounds({ from, to }: Segment, padding = 0): Rect {
  return {
    left: Math.min(from.x, to.x) - padding,
    right: Math.max(from.x, to.x) + padding,
    top: Math.min(from.y, to.y) - padding,
    bottom: Math.max(from.y, to.y) + padding,
  };
}

function intersects(a: Rect, b: Rect): boolean {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}

function overlaps(a: Segment, b: Segment): boolean {
  const first = bounds(a);
  const second = bounds(b);
  return (
    (first.left === first.right &&
      second.left === second.right &&
      first.left === second.left &&
      Math.max(first.top, second.top) < Math.min(first.bottom, second.bottom)) ||
    (first.top === first.bottom &&
      second.top === second.bottom &&
      first.top === second.top &&
      Math.max(first.left, second.left) < Math.min(first.right, second.right))
  );
}

function arrowBounds({ from, to }: Segment): Rect {
  expect(from.y).toBe(to.y);
  expect(Math.abs(from.x - to.x)).toBeGreaterThan(7);
  const tail = to.x + 7 * Math.sign(from.x - to.x);
  return {
    left: Math.min(tail, to.x),
    right: Math.max(tail, to.x),
    top: to.y - 4,
    bottom: to.y + 4,
  };
}

function expectClearGeometry(graph: ProvenanceGraph) {
  const layout = layoutProvenance(graph);
  const cards = new Map(
    layout.nodes.map(({ key, x, y }) => [
      key,
      { left: x, top: y, right: x + layout.cardWidth, bottom: y + layout.cardHeight },
    ]),
  );
  const edges = layout.edges.map((edge) => {
    const route = segments(edge.path);
    return {
      ...edge,
      route,
      arrow: arrowBounds(route.at(-1)!),
      labelBox: {
        left: edge.x - edge.labelWidth / 2,
        right: edge.x + edge.labelWidth / 2,
        top: edge.y - 8,
        bottom: edge.y + 8,
      },
    };
  });
  const occupiedPorts = new Set<string>();
  const verticalTracks = new Set<number>();
  const horizontalTracks = new Set<number>();

  for (const [index, edge] of edges.entries()) {
    const original = graph.edges.find(({ key }) => key === edge.key)!;
    const start = edge.route[0]!.from;
    const end = edge.route.at(-1)!.to;
    const owner = original.kind === 'relationship' ? original.relationship : undefined;
    const endpoints =
      original.from || original.to
        ? ([
            [original.from, start],
            [original.to, end],
          ] as const)
        : ([[owner, start]] as const);

    for (const [key, point] of endpoints) {
      if (!key) continue;
      const card = cards.get(key)!;
      assert(point.x === card.left - 1 || point.x === card.right + 1, `${edge.key} misses ${key}`);
      assert(point.y >= card.top + 10 && point.y <= card.bottom - 10, `${edge.key} misses ${key}`);
      const port = `${point.x}/${point.y}`;
      assert(!occupiedPorts.has(port), `${edge.key} shares port ${port}`);
      occupiedPorts.add(port);
    }

    for (const [part, { from, to }] of edge.route.entries()) {
      if (from.x === to.x) {
        assert(!verticalTracks.has(from.x), `${edge.key} reuses a gutter track at x=${from.x}`);
        verticalTracks.add(from.x);
      } else if (part > 0 && part < edge.route.length - 1) {
        assert(!horizontalTracks.has(from.y), `${edge.key} reuses a row track at y=${from.y}`);
        horizontalTracks.add(from.y);
      }
    }

    for (const decoration of [edge.arrow, edge.labelBox]) {
      assert(
        decoration.left > 0 && decoration.right < layout.width,
        `${edge.key} clips horizontally`,
      );
      assert(
        decoration.top > 0 && decoration.bottom < layout.height,
        `${edge.key} clips vertically`,
      );
    }
    const labelSegments = edge.route.filter((segment) =>
      intersects(bounds(segment), edge.labelBox),
    );
    assert.equal(labelSegments.length, 1, `${edge.key} label must cover one segment`);
    const ownArm = bounds(labelSegments[0]!);
    assert(
      ownArm.top === edge.y && ownArm.bottom === edge.y,
      `${edge.key} label must sit on an arm`,
    );
    assert(
      ownArm.left < edge.labelBox.left && ownArm.right > edge.labelBox.right,
      `${edge.key} label overhangs`,
    );
    assert(!intersects(edge.arrow, edge.labelBox), `${edge.key} label hits its arrow`);

    for (const [key, card] of cards) {
      const context = `${edge.key} hits card ${key}`;
      assert(!edge.route.some((segment) => intersects(bounds(segment), card)), context);
      assert(!intersects(edge.labelBox, card), context);
      assert(!intersects(edge.arrow, card), context);
    }
    for (const other of edges.slice(index + 1)) {
      const context = `${edge.key} and ${other.key}`;
      assert(
        !edge.route.some((a) => other.route.some((b) => overlaps(a, b))),
        `Shared track: ${context}`,
      );
      for (const first of [edge, other]) {
        const second = first === edge ? other : edge;
        for (const decoration of [first.labelBox, first.arrow]) {
          assert(!intersects(decoration, second.labelBox), `Label collision: ${context}`);
          assert(!intersects(decoration, second.arrow), `Arrow collision: ${context}`);
          assert(
            !second.route.some((segment) => intersects(bounds(segment, 1), decoration)),
            `Line and decoration collision: ${context}`,
          );
        }
      }
    }
  }
  return edges;
}

it('keeps the Emma citations, kinship, evidence and analysis routes distinct', () => {
  const edges = expectClearGeometry(emma);
  expect(edges.filter(({ kind }) => kind === 'source')).toHaveLength(3);
  expect(edges.filter(({ kind }) => kind === 'relationship')).toHaveLength(3);
  expect(edges.filter(({ kind }) => kind === 'analysis')).toHaveLength(2);
  expect(edges.filter(({ kind }) => kind === 'evidence')).toHaveLength(4);
  expect(edges.some(({ kind, route }) => kind === 'evidence' && route.length === 5)).toBe(true);
});

it('reserves ports and tracks for repeated links, self-links and dangling references', () => {
  const graph = buildGedcomXProvenanceGraph(
    JSON.stringify({
      sourceDescriptions: [{ id: 'source' }],
      persons: [
        {
          id: 'from',
          extracted: true,
          sources: Array.from({ length: 13 }, () => ({ description: '#source' })),
        },
        {
          id: 'other',
          extracted: true,
          sources: [{ description: '#source' }, { description: '#missing-source' }],
        },
        { id: 'evidence', researchStage: 'evidence' },
        { id: 'hypothesis', researchStage: 'hypothesis' },
        {
          id: 'conclusion',
          researchStage: 'conclusion',
          evidence: Array.from({ length: 9 }, () => ({ resource: '#from' })),
        },
      ],
      relationships: [
        ...Array.from({ length: 8 }, (_, index) => ({
          id: `loop-${index}`,
          person1: { resource: '#from' },
          person2: { resource: '#from' },
        })),
        { id: 'missing-person1', person1: { resource: '#nobody' }, person2: { resource: '#from' } },
        {
          id: 'missing-both',
          person1: { resource: '#nobody' },
          person2: { resource: '#someone-else' },
        },
      ],
    }),
  );
  const edges = expectClearGeometry(graph);
  expect(edges).toHaveLength(graph.edges.length);
  expect(edges.filter(({ kind, state }) => kind === 'source' && state === 'resolved')).toHaveLength(
    14,
  );
  expect(edges.filter(({ route }) => route.length === 5)).toHaveLength(9);
  expect(edges.filter(({ route }) => route.length === 1)).toHaveLength(3);
  expect(
    edges.filter(({ route, kind }) => route.length === 3 && kind === 'relationship'),
  ).toHaveLength(8);
});

it('highlights the exact hovered or keyboard-focused reference and both endpoints', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const layout = layoutProvenance(emma);
    await page.setContent(`
      <style>${provenanceStyles}</style>
      <div id="scroll"><svg id="graph"></svg></div><div id="empty"></div>
      <button id="btn-zoom-in"></button><button id="btn-zoom-out"></button>
      <button id="clear"></button>
    `);
    await page.addScriptTag({
      content: `
      const svg = document.getElementById('graph');
      const scroll = document.getElementById('scroll');
      const empty = document.getElementById('empty');
      const btnClearPath = document.getElementById('clear');
      let currentGraph, currentFanChart, activePathSet;
      const t = (text) => text;
      function el(name, attrs = {}, text) {
        const element = document.createElementNS('http://www.w3.org/2000/svg', name);
        for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
        if (text !== undefined) element.textContent = text;
        return element;
      }
      ${provenanceScript}
    `,
    });
    await page.evaluate(`renderProvenance(${JSON.stringify(layout)}, 1)`);

    const links = page.locator('.provenance-link');
    const activeLinks = page.locator('.provenance-link.provenance-active');
    const activeCards = page.locator('.provenance-card.provenance-active');
    const first = links.nth(0);
    const label = first.locator('.provenance-link-label');
    await label.hover();
    const names = layout.nodes
      .filter(({ key }) => layout.edges[0]!.endpoints.includes(key))
      .map(({ accessibleLabel }) => accessibleLabel);
    expect(
      await activeCards.evaluateAll((cards) =>
        cards.map((card) => card.getAttribute('aria-label')),
      ),
    ).toEqual(names);
    expect(await activeLinks.count()).toBe(1);
    expect(await first.evaluate((link) => link.classList.contains('provenance-active'))).toBe(true);
    expect(
      await links.nth(1).evaluate((link) => Number(getComputedStyle(link).opacity)),
    ).toBeLessThan(1);
    expect(await label.evaluate((text) => getComputedStyle(text).fill)).toBe(
      await first.locator('.provenance-line').evaluate((line) => getComputedStyle(line).stroke),
    );

    await page.mouse.move(0, 0);
    expect(await activeLinks.count()).toBe(0);
    await page.keyboard.press('Tab');
    expect(await activeLinks.count()).toBe(1);
    expect(await first.evaluate((link) => document.activeElement === link)).toBe(true);
    expect(await activeCards.count()).toBe(2);
    await page.keyboard.press('Tab');
    expect(await activeLinks.count()).toBe(1);
    expect(
      await links.nth(1).evaluate((link) => link.classList.contains('provenance-active')),
    ).toBe(true);
  } finally {
    await browser.close();
  }
});
