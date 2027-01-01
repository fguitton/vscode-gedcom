import { readFileSync } from 'node:fs';
import { buildGedcomXProvenanceGraph } from '@vscode-gedcom/core';
import { chromium } from 'playwright';
import { expect, it, vi } from 'vitest';
import type { TextDocument, TextEditor, WebviewView } from 'vscode';
import { URI, Utils } from 'vscode-uri';

import { GedcomGraphViewProvider } from '../src/graph-view.ts';
import type { Log } from '../src/log.ts';
import { layoutProvenance } from '../src/provenance-view.ts';
import type { SelectionStore } from '../src/selection.ts';

it('keeps the recipe and layered evidence labels apart in the Emma Bocock graph', () => {
  const text = readFileSync(
    new URL('../../../fixtures/gedcomx/emma-bocock-provenance.json', import.meta.url),
    'utf8',
  );
  const { edges } = layoutProvenance(buildGedcomXProvenanceGraph(text));
  expect(edges.filter((edge) => edge.kind === 'evidence')).toHaveLength(4);
  for (const [index, edge] of edges.entries()) {
    for (const other of edges.slice(index + 1)) {
      const overlaps = Math.abs(edge.x - other.x) < 120 && Math.abs(edge.y - other.y) < 16;
      expect(overlaps, `${edge.key} overlaps ${other.key}`).toBe(false);
    }
  }
});

const sourceTitle = 'Census 🧬 <script>window.unexpected = true</script>';
const citation = '<img src="https://example.org/register.png" onerror="window.unexpected = true">';
const analysisText = '<svg onload="window.unexpected = true">Reasoning & review</svg>';

function name(fullText: string) {
  return [{ nameForms: [{ fullText }] }];
}

const nativeData = {
  sourceDescriptions: [
    { titles: [{ value: sourceTitle }], id: 'register', citations: [{ value: citation }] },
  ],
  persons: [
    {
      id: 'record-persona',
      extracted: true,
      names: name('Ella in the census'),
      sources: [{ description: '#register' }],
    },
    {
      id: 'evidence-person',
      names: name('Ella as evidence'),
      evidence: [{ resource: '#record-persona' }],
    },
    {
      id: 'possible-person',
      names: name('Possible Ella'),
      evidence: [{ resource: '#evidence-person' }],
    },
    {
      id: 'accepted-person',
      names: name('Ella Porter'),
      researchStage: 'conclusion',
      evidence: [{ resource: '#possible-person' }],
      analysis: { resource: '#proof' },
    },
    { id: 'family-member', names: name('John Porter'), sources: [{ description: '#missing' }] },
  ],
  documents: [
    {
      id: 'proof',
      type: 'http://gedcomx.org/Analysis',
      title: 'Census comparison',
      text: analysisText,
    },
  ],
  relationships: [
    {
      id: 'parentage',
      type: 'http://gedcomx.org/ParentChild',
      person1: { resource: '#accepted-person' },
      person2: { resource: '#family-member' },
    },
  ],
};

function editor(path: string, languageId: string, raw: string, line = 0): TextEditor {
  return {
    document: { uri: URI.file(path), version: 1, languageId, getText: () => raw },
    selection: { active: { line } },
    revealRange: vi.fn<TextEditor['revealRange']>(),
  } as unknown as TextEditor;
}

const host = vi.hoisted(() => ({
  active: undefined as TextEditor | undefined,
  editors: [] as TextEditor[],
  open: vi.fn<(uri: URI) => Promise<TextDocument>>(),
  show: vi.fn<(document: TextDocument) => Promise<TextEditor>>(),
  save: vi.fn<() => Promise<URI>>(),
  write: vi.fn<(uri: URI, data: Uint8Array) => Promise<void>>(),
}));

vi.mock('vscode', () => {
  class Range {
    readonly start: { line: number; character: number };
    readonly end: { line: number; character: number };

    constructor(line: number, start: number, endLine: number, end: number) {
      this.start = { line, character: start };
      this.end = { line: endLine, character: end };
    }
  }

  class Selection {
    readonly anchor: Range['start'];
    readonly active: Range['end'];

    constructor(anchor: Range['start'], active: Range['end']) {
      this.anchor = anchor;
      this.active = active;
    }
  }

  return {
    Range,
    Selection,
    Uri: { joinPath: Utils.joinPath },
    env: { language: 'en' },
    ViewColumn: { Active: -1 },
    TextEditorRevealType: { InCenterIfOutsideViewport: 2 },
    window: {
      get activeTextEditor() {
        return host.active;
      },
      get visibleTextEditors() {
        return host.editors;
      },
      showTextDocument: host.show,
      showSaveDialog: host.save,
      showInformationMessage: vi.fn<() => void>(),
    },
    workspace: {
      get textDocuments() {
        return host.editors.map(({ document }) => document);
      },
      openTextDocument: host.open,
      getConfiguration: () => ({ get: (_key: string, fallback: unknown) => fallback }),
      fs: { writeFile: host.write },
    },
  };
});

declare function receiveFromWebview(message: unknown): Promise<void>;

it('scopes directions to the family tree, opens provenance spans and restores the selected view', async () => {
  const minified = JSON.stringify(nativeData);
  const prettyData = {
    ...nativeData,
    sourceDescriptions: [
      { ...nativeData.sourceDescriptions[0], titles: [{ value: 'Pretty census copy' }] },
    ],
  };
  const pretty = JSON.stringify(prettyData, null, 2).replaceAll('\n', '\r\n');
  const gx = editor('/provenance.gedx.json', 'json', minified);
  const gxPretty = editor('/provenance-pretty.gedx.json', 'json', pretty);
  const xml = editor('/family.gedx', 'xml', '<gedcomx xmlns="http://gedcomx.org/v1/"/>');
  const gedcom = editor(
    '/family.ged',
    'gedcom',
    '0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I1@ INDI\n1 NAME John /Porter/\n0 TRLR',
    3,
  );
  const exportUri = URI.file('/gedcomx-provenance.svg');
  host.editors = [gedcom, gx, gxPretty, xml];
  host.active = gx;
  host.open.mockImplementation(
    async (uri) => host.editors.find(({ document }) => document.uri === uri)!.document,
  );
  host.show.mockImplementation(async (document) =>
    host.editors.find((editor) => editor.document === document)!,
  );
  host.save.mockResolvedValue(exportUri);
  host.write.mockResolvedValue();

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 750 } });
    page.setDefaultTimeout(5_000);
    const url = 'https://graph.test/';
    const selection = {
      current: { uri: gx.document.uri, xref: 'I_record_persona' },
    } as SelectionStore;
    const logError = vi.fn<Log['error']>();
    const log = { debug: vi.fn<Log['debug']>(), error: logError } as unknown as Log;
    const provider = new GedcomGraphViewProvider(selection, log);
    const ignoreEvent = () => ({ dispose() {} });
    let receive: (message: unknown) => void = () => {};
    const view: WebviewView = {
      visible: true,
      viewType: 'gedcom.graph',
      onDidDispose: ignoreEvent,
      onDidChangeVisibility: ignoreEvent,
      show() {},
      webview: {
        html: '',
        options: {},
        cspSource: new URL(url).origin,
        asWebviewUri: (uri) => uri,
        onDidReceiveMessage: (listener) => {
          receive = listener;
          return ignoreEvent();
        },
        async postMessage(message: unknown) {
          if (page.url() !== url) return false;
          await page.evaluate((data) => window.postMessage(data, '*'), message);
          return true;
        },
      },
    };

    const requests: string[] = [];
    const scriptErrors: string[] = [];
    page.on('pageerror', (error) => scriptErrors.push(error.message));
    await page.route('https://example.org/**', (route) => {
      requests.push(route.request().url());
      return route.abort();
    });
    await page.exposeFunction('receiveFromWebview', (message: unknown) => receive(message));
    await page.addInitScript(() => {
      Object.assign(window, { acquireVsCodeApi: () => ({ postMessage: receiveFromWebview }) });
    });
    await page.route(url, (route) =>
      route.fulfill({ contentType: 'text/html; charset=utf-8', body: view.webview.html }),
    );
    provider.resolveWebviewView(
      view,
      { state: undefined },
      { isCancellationRequested: false, onCancellationRequested: ignoreEvent },
    );
    await page.goto(url);

    const mode = page.getByRole('combobox', { name: 'Graph view' });
    const direction = page.getByRole('combobox', { name: 'Family tree direction' });
    const option = mode.locator('option[value="provenance"]');
    const graph = page.getByRole('group', { name: 'GEDCOM X provenance graph' });
    await expect.poll(() => option.isEnabled()).toBe(true);
    expect(await mode.inputValue()).toBe('tree');
    expect(await direction.locator('option:checked').textContent()).toBe(
      'Ancestors and descendants',
    );
    await direction.selectOption('descendants');
    await expect.poll(() => direction.inputValue()).toBe('descendants');
    await mode.selectOption('fan');
    await expect.poll(() => page.locator('.fan-node').count()).toBeGreaterThan(0);
    expect(await direction.count()).toBe(0);
    await mode.selectOption('tree');
    await expect.poll(() => direction.inputValue()).toBe('descendants');
    await mode.selectOption('fan');
    await expect.poll(() => page.locator('.fan-node').count()).toBeGreaterThan(0);

    // Focusing the webview can leave no active editor, even when GEDCOM and JSON
    // are visible side by side. The actions still apply to the displayed JSON.
    host.active = undefined;
    await mode.selectOption('provenance');
    await expect.poll(() => provider.drawn).toEqual({ focus: null, nodes: 8 });
    expect(await direction.count()).toBe(0);
    expect(await graph.locator('.provenance-heading').allTextContents()).toEqual([
      'Sources',
      'Information',
      'Evidence',
      'Hypothesis',
      'Conclusion',
      'Analysis',
      'People',
      'Relationships',
    ]);
    const source = graph.getByRole('button', { name: /^Source · Census/ });
    expect(await source.locator('title').textContent()).toContain(sourceTitle);
    expect(await source.locator('title').textContent()).toContain(citation);
    expect(
      await graph
        .getByRole('button', { name: /^Analysis · Census comparison/ })
        .locator('title')
        .textContent(),
    ).toContain(analysisText);
    expect(
      await graph.getByRole('button', { name: 'Extracted persona · Ella in the census' }).count(),
    ).toBe(1);
    expect(
      await graph.getByRole('button', { name: 'Evidence · Person · Ella as evidence' }).count(),
    ).toBe(1);
    const relation = graph.getByRole('button', {
      name: 'Parent Child · #accepted-person → #family-member',
    });
    expect(await relation.locator('.provenance-line').getAttribute('marker-end')).toBe(
      'url(#provenance-arrow)',
    );
    const citationLink = graph.getByRole('button', { name: 'Citation · #register' });
    const evidenceLink = graph.getByRole('button', { name: 'Evidence link · #record-persona' });
    const dash = async (link: typeof citationLink) =>
      link.locator('.provenance-line').evaluate((line) => getComputedStyle(line).strokeDasharray);
    expect(await dash(citationLink)).not.toBe(await dash(evidenceLink));
    expect(await dash(evidenceLink)).not.toBe(await dash(relation));
    expect(
      await graph
        .getByRole('button', { name: 'Citation · #missing (Missing target)' })
        .getAttribute('data-state'),
    ).toBe('unresolved');
    expect(await graph.locator('script, img, foreignObject, [onload], [onerror]').count()).toBe(0);

    await source.locator('rect').click();
    const sourceOffset = minified.indexOf('"register"') + 1;
    await expect.poll(() => host.show.mock.calls.length).toBe(1);
    expect(gx.selection).toMatchObject({
      anchor: { line: 0, character: sourceOffset },
      active: { line: 0, character: sourceOffset + 'register'.length },
    });
    await evidenceLink.focus();
    await page.keyboard.press('Enter');
    const referenceOffset = minified.indexOf('"#record-persona"') + 1;
    await expect.poll(() => host.show.mock.calls.length).toBe(2);
    expect(gx.selection).toMatchObject({
      anchor: { line: 0, character: referenceOffset },
      active: { line: 0, character: referenceOffset + '#record-persona'.length },
    });
    expect(host.open).toHaveBeenLastCalledWith(gx.document.uri);

    const svg = page.locator('#graph');
    const fitWidth = await svg.evaluate((node) => node.getBoundingClientRect().width);
    await page.getByRole('button', { name: 'Zoom In', exact: true }).click();
    expect(await svg.evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThan(
      fitWidth,
    );
    await page.getByRole('button', { name: 'Reset View' }).click();
    expect(await svg.evaluate((node) => node.getBoundingClientRect().width)).toBe(
      Number(await svg.getAttribute('width')),
    );
    expect(await page.locator('#scroll').evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Zoom to Fit' }).click();
    expect(await svg.evaluate((node) => node.getBoundingClientRect().width)).toBe(fitWidth);

    await page.getByRole('button', { name: 'Export graph as SVG' }).click();
    await expect.poll(() => host.write.mock.calls.length).toBe(1);
    const [saved, bytes] = host.write.mock.calls[0]!;
    expect(saved).toBe(exportUri);
    const exported = await page.evaluate((text) => {
      const svg = new DOMParser().parseFromString(text, 'image/svg+xml');
      return {
        malformed: !!svg.querySelector('parsererror'),
        interactive: svg.querySelectorAll(
          'script, img, foreignObject, [tabindex], [onload], [onerror]',
        ).length,
        title: svg.querySelector('.provenance-card[data-group="source"] title')?.textContent,
        viewBox: svg.documentElement.getAttribute('viewBox'),
      };
    }, new TextDecoder().decode(bytes));
    expect(exported).toMatchObject({
      malformed: false,
      interactive: 0,
      viewBox: await svg.getAttribute('viewBox'),
    });
    expect(exported.title).toContain(sourceTitle);

    host.active = gxPretty;
    provider.update();
    await graph.getByRole('button', { name: 'Source · Pretty census copy' }).focus();
    await page.keyboard.press('Space');
    await expect.poll(() => host.show.mock.calls.length).toBe(3);
    const lines = pretty.split('\r\n');
    const sourceLine = lines.findIndex((line) => line.includes('"id": "register"'));
    const sourceCol = lines[sourceLine]!.indexOf('"register"') + 1;
    expect(host.open).toHaveBeenLastCalledWith(gxPretty.document.uri);
    expect(gxPretty.selection).toMatchObject({
      anchor: { line: sourceLine, character: sourceCol },
      active: { line: sourceLine, character: sourceCol + 'register'.length },
    });

    host.active = xml;
    provider.update();
    await expect.poll(() => mode.inputValue()).toBe('fan');
    expect(await option.isEnabled()).toBe(false);
    expect(await graph.count()).toBe(0);
    host.active = gedcom;
    provider.update();
    await expect.poll(() => page.locator('.fan-node').count()).toBeGreaterThan(0);
    await mode.selectOption('tree');
    await direction.selectOption('ancestors');
    await expect.poll(() => page.locator('.node').count()).toBeGreaterThan(0);
    expect(await option.isEnabled()).toBe(false);
    host.active = gx;
    provider.update();
    await expect.poll(() => option.isEnabled()).toBe(true);
    expect(await mode.inputValue()).toBe('tree');
    expect(await direction.inputValue()).toBe('ancestors');
    expect(requests).toEqual([]);
    expect(scriptErrors).toEqual([]);
    expect(logError).not.toHaveBeenCalled();
  } finally {
    await browser.close();
  }
});
