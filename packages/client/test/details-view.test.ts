import { chromium } from 'playwright';
import { expect, it, vi } from 'vitest';
import type { WebviewView } from 'vscode';
import { URI, Utils } from 'vscode-uri';

import { GedcomDetailsViewProvider } from '../src/details-view.ts';
import { setLocale } from '../src/l10n.ts';
import type { SelectionStore } from '../src/selection.ts';

const MARKUP =
  '<p>Found <strong style="color: red" data-note="example">in the register</strong> &amp; transcribed.</p>' +
  '<p><a href="https://example.org/">Register</a> <a href="mailto:notes@example.org">Archivist</a></p>' +
  '<img alt="Portrait" src="https://example.org/portrait.png"><script type="text/plain">Hidden script text</script>';
const ESCAPED = 'First&amp;lt;br&amp;gt;Second &amp;amp; third&amp;lt;img&amp;gt;';
const PLAIN = '5 < 7 and Marks &amp; Spencer';
const DESCRIPTION = '**Brown eyes**';
const CITATION = 'Quoted *words*';
const PARAGRAPH =
  '**Census** [Register](https://example.org/register) [Mail](mailto:notes@example.org) ' +
  '![Map](https://example.org/map.png) <em>literal HTML</em>';
const MARKDOWN = [
  PARAGRAPH,
  '',
  '3. Third item',
  '',
  '~~~python',
  '  print("example")',
  '~~~',
].join('\n');
const fixture = {
  uri: URI.file('/notes.ged'),
  version: 1,
  languageId: 'gedcom',
  getText: () =>
    [
      '0 HEAD',
      '1 GEDC',
      '2 VERS 7.0',
      '0 @I1@ INDI',
      '1 NAME Alice /Smith/',
      '1 REFN I-123',
      '1 DSCR ' + DESCRIPTION,
      `1 NOTE ${MARKUP}`,
      `1 NOTE ${ESCAPED}`,
      `1 NOTE ${PLAIN}`,
      '1 NOTE ' + PARAGRAPH,
      ...MARKDOWN.split('\n')
        .slice(1)
        .map((line) => (line ? '2 CONT ' + line : '2 CONT')),
      '2 MIME text/plain',
      '1 SOUR @S1@',
      '2 DATA',
      '3 TEXT ' + CITATION,
      '0 @S1@ SOUR',
      '1 TITL Scottish census',
      '0 TRLR',
    ].join('\n'),
};

const host = vi.hoisted(() => ({
  format: 'text',
  configurationChanged: undefined as
    | ((event: { affectsConfiguration(section: string): boolean }) => void)
    | undefined,
  getLanguages: vi
    .fn<() => Promise<string[]>>()
    .mockResolvedValue(['plaintext', 'custom.query', 'gedcom']),
  showQuickPick: vi
    .fn<(languages: string[], options: { title: string; placeHolder: string }) => Promise<string>>()
    .mockResolvedValue('custom.query'),
  openTextDocument: vi
    .fn<(options: { language: string; content: string }) => Promise<{ uri: { scheme: string } }>>()
    .mockResolvedValue({ uri: { scheme: 'untitled' } }),
  showTextDocument: vi.fn<(document: { uri: { scheme: string } }) => void>(),
}));

vi.mock('vscode', () => ({
  env: { uiKind: 2 },
  UIKind: { Web: 2 },
  Uri: { joinPath: Utils.joinPath },
  languages: { getLanguages: host.getLanguages },
  window: { showQuickPick: host.showQuickPick, showTextDocument: host.showTextDocument },
  workspace: {
    get textDocuments() {
      return [fixture];
    },
    getConfiguration: () => ({
      get: (key: string, fallback: unknown) =>
        key === 'gedcom.details.noteFormat' ? host.format : fallback,
    }),
    onDidChangeConfiguration: (listener: typeof host.configurationChanged) => {
      host.configurationChanged = listener;
      return {
        dispose() {
          host.configurationChanged = undefined;
        },
      };
    },
    openTextDocument: host.openTextDocument,
  },
}));

// Playwright exposes this binding before the panel script runs.
declare function receiveFromWebview(message: unknown): Promise<void>;

it('renders freeform fields in Details and opens the complete text in a chosen editor language', async () => {
  const browser = await chromium.launch();
  setLocale('fr');
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5_000);
    const url = 'https://details.test/';
    const selection = { current: { uri: fixture.uri, xref: 'I1' } } as SelectionStore;
    const provider = new GedcomDetailsViewProvider(selection);
    const ignoreEvent = () => ({ dispose() {} });
    let receive: (message: unknown) => void = () => {};

    // Supply the host's webview transport while running the provider's HTML and
    // script with their original CSP in Chromium.
    const view: WebviewView = {
      viewType: 'gedcom.details',
      visible: true,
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

    await page.exposeFunction('receiveFromWebview', (message: unknown) => receive(message));
    await page.addInitScript(() => {
      Object.assign(window, { acquireVsCodeApi: () => ({ postMessage: receiveFromWebview }) });
    });
    await page.route(url, (route) =>
      route.fulfill({ contentType: 'text/html; charset=utf-8', body: view.webview.html }),
    );
    const requests: string[] = [];
    await page.route('https://example.org/**', (route) => {
      requests.push(route.request().url());
      return route.abort();
    });
    provider.resolveWebviewView(
      view,
      {},
      {
        isCancellationRequested: false,
        onCancellationRequested: ignoreEvent,
      },
    );
    await page.goto(url);

    const text = page.getByRole('button', { name: 'Texte', exact: true });
    const html = page.getByRole('button', { name: 'HTML', exact: true });
    const literal = page.locator('.block > pre');
    const rendered = page.locator('.rendered');
    const ordinary = literal.filter({ hasText: PLAIN });
    const markdownNote = page.locator('.block').filter({ hasText: 'Census' });
    const markdown = markdownNote.getByRole('button', { name: 'Markdown', exact: true });
    const native = 'Ouvrir dans l’éditeur en tant que…';
    const allLiteral = [DESCRIPTION, MARKUP, ESCAPED, PLAIN, MARKDOWN, CITATION];
    const pressed = (name: string) =>
      page.getByRole('button', { name, exact: true, pressed: true });

    await expect.poll(() => literal.allTextContents()).toEqual(allLiteral);
    expect(await pressed('Texte').count()).toBe(allLiteral.length);
    expect(await page.getByRole('button', { name: native }).count()).toBe(allLiteral.length);
    expect(await page.locator('dd').filter({ hasText: 'I-123' }).count()).toBe(1);
    expect(await rendered.count()).toBe(0);
    expect(await ordinary.textContent()).toBe(PLAIN);

    await html.first().click();
    await expect
      .poll(() => rendered.allTextContents())
      .toEqual(['Found in the register & transcribed.Register Archivist', 'FirstSecond & third']);
    expect(await pressed('HTML').count()).toBe(2);
    expect(await markdownNote.locator('pre').textContent()).toBe(MARKDOWN);
    expect(await rendered.locator('strong').textContent()).toBe('in the register');
    expect(await rendered.locator('br').count()).toBe(1);
    expect(await rendered.getByRole('link', { name: 'Register' }).getAttribute('href')).toBe(
      'https://example.org/',
    );
    expect(
      await rendered.locator('a').filter({ hasText: 'Archivist' }).getAttribute('href'),
    ).toBeNull();
    expect(await rendered.locator('img, script, [style], [data-note]').count()).toBe(0);
    expect(await ordinary.textContent()).toBe(PLAIN);

    await page.reload();
    await expect.poll(() => pressed('HTML').count()).toBe(2);
    expect(await rendered.count()).toBe(2);

    await markdown.click();
    await expect.poll(() => pressed('Markdown').count()).toBe(allLiteral.length);
    expect(await markdownNote.locator('strong').textContent()).toBe('Census');
    expect(await markdownNote.locator('ol').getAttribute('start')).toBe('3');
    expect(await markdownNote.locator('code').textContent()).toBe('  print("example")\n');
    expect(await markdownNote.locator('em, img').count()).toBe(0);
    expect(await markdownNote.locator('.rendered').textContent()).toContain(
      '<em>literal HTML</em>',
    );
    expect(await markdownNote.getByRole('link').allTextContents()).toEqual(['Register']);
    expect(requests).toEqual([]);

    await page.reload();
    await expect.poll(() => pressed('Markdown').count()).toBe(allLiteral.length);
    await markdownNote.getByRole('button', { name: native }).click();
    await expect.poll(() => host.showTextDocument.mock.calls.length).toBe(1);
    expect(host.getLanguages).toHaveBeenCalledOnce();
    expect(host.showQuickPick).toHaveBeenCalledWith(['custom.query', 'gedcom', 'plaintext'], {
      title: native,
      placeHolder: 'Choisir un langage installé pour un nouveau document sans titre',
    });
    expect(host.openTextDocument).toHaveBeenCalledWith({
      language: 'custom.query',
      content: MARKDOWN,
    });

    host.format = 'html';
    host.configurationChanged?.({
      affectsConfiguration: (key) => key === 'gedcom.details.noteFormat',
    });
    await expect.poll(() => pressed('HTML').count()).toBe(2);
    expect(await markdownNote.locator('pre').textContent()).toBe(MARKDOWN);

    await text.first().click();
    await expect.poll(() => literal.allTextContents()).toEqual(allLiteral);
    expect(await pressed('Texte').count()).toBe(allLiteral.length);
    expect(await rendered.count()).toBe(0);
    expect(await ordinary.textContent()).toBe(PLAIN);
  } finally {
    setLocale(undefined);
    await browser.close();
  }
});
