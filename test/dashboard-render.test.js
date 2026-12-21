import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDashboardServer } from '../src/lib/dashboard-server.js';

/**
 * Renders the dashboard's app.js against a live server with a minimal DOM shim.
 * It is not a browser, but it does exercise every render function against the
 * real API payloads, which is where the ecosystem panels actually break.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

class FakeNode {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {
      setProperty: (key, value) => {
        this.style[key] = value;
      },
      removeProperty: (key) => {
        delete this.style[key];
      },
    };
    this.listeners = {};
    this.textContent = '';
    this.className = '';
    this.hidden = false;
    this.checked = true;
    this.value = '';
    this.title = '';
    this.classList = { add: () => {}, remove: () => {}, contains: () => false };
  }

  append(...nodes) {
    for (const node of nodes.flat(Infinity)) {
      if (node === null || node === undefined) continue;
      this.children.push(node);
    }
  }

  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }

  setAttribute(key, value) {
    this.attributes[key] = String(value);
  }

  getAttribute(key) {
    return this.attributes[key] ?? null;
  }

  removeAttribute(key) {
    delete this.attributes[key];
  }

  addEventListener(type, handler) {
    this.listeners[type] = [...(this.listeners[type] ?? []), handler];
  }

  focus() {}

  text() {
    if (this.textContent) return this.textContent;
    return this.children
      .map((child) => (typeof child === 'string' ? child : child.text()))
      .join(' ');
  }
}

class FakeText extends FakeNode {
  constructor(text) {
    super('#text');
    this.textContent = String(text);
  }
}

function createDocument() {
  const nodes = new Map();
  const document = {
    title: '',
    visibilityState: 'visible',
    documentElement: new FakeNode('html'),
    listeners: {},
    createElement: (tag) => new FakeNode(tag),
    createTextNode: (text) => new FakeText(text),
    getElementById: (id) => {
      if (!nodes.has(id)) nodes.set(id, new FakeNode('div'));
      return nodes.get(id);
    },
    addEventListener: (type, handler) => {
      document.listeners[type] = [...(document.listeners[type] ?? []), handler];
    },
  };
  return { document, nodes };
}

test('the dashboard renders the skill ecosystem panels from the live API', async () => {
  const server = createDashboardServer({ dataDir: path.join(ROOT, 'qa-data'), version: '0.0.0-test' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const { document } = createDocument();
  const storage = new Map();
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    Node: globalThis.Node,
    fetch: globalThis.fetch,
  };
  globalThis.Node = FakeNode;
  globalThis.document = document;
  globalThis.window = {
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
  };
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = (url, options) =>
    nativeFetch(
      String(url).startsWith('http') ? url : `http://127.0.0.1:${port}${url}`,
      options,
    );

  try {
    await import('../dashboard/app.js');
    const waitFor = async (id, timeoutMs = 10000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const node = document.getElementById(id);
        if (node.children.length > 0) return node;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error(
        `dashboard panel "${id}" never rendered (error banner: ${document.getElementById('error-banner').text()})`,
      );
    };

    const registry = await waitFor('registry-content');
    assert.match(
      document.getElementById('registry-count').text(),
      /9 bundles · 28 sub-skills · 65 eval cases/,
    );
    const registryText = registry.text();
    assert.match(registryText, /qa-requirement-intelligence\/requirement-decomposition/);
    assert.match(registryText, /propose: requirement/);
    assert.match(registryText, /Sub-skills/);
    assert.match(registryText, /Registry in sync/);

    const contracts = await waitFor('contracts-content');
    const contractsText = contracts.text();
    assert.match(contractsText, /1\.0\.0/);
    assert.match(contractsText, /12 asset envelopes validate/);
    assert.match(contractsText, /Trusted/);

    const evals = await waitFor('evals-content');
    const evalsText = evals.text();
    assert.match(evalsText, /65 eval cases passed their deterministic static checks/);
    assert.match(evalsText, /oracle: static_only/);
    assert.match(evalsText, /Runtime evidence: NOT_RUN/);

    const workflows = await waitFor('workflows-content');
    const workflowsText = workflows.text();
    assert.match(workflowsText, /Requirement to QA Assets/);
    assert.match(workflowsText, /Asset Governor/);

    const traceability = await waitFor('traceability-content');
    const traceabilityText = traceability.text();
    assert.match(traceabilityText, /100%/);
    assert.match(traceabilityText, /req-mfa-challenge-timeout/);

    const license = await waitFor('license-content');
    const licenseText = license.text();
    assert.match(licenseText, /MIT/);
    assert.match(licenseText, /PolyForm Noncommercial/);

    const validation = await waitFor('validation-content');
    assert.match(validation.text(), /Validation|check out/);
  } finally {
    globalThis.document = previous.document;
    globalThis.window = previous.window;
    globalThis.Node = previous.Node;
    globalThis.fetch = previous.fetch;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('index.html declares every ecosystem panel container the app renders into', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dashboard', 'index.html'), 'utf8');
  for (const id of [
    'registry-content',
    'registry-count',
    'contracts-content',
    'evals-content',
    'workflows-content',
    'traceability-content',
    'license-content',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `dashboard/index.html is missing id="${id}"`);
  }
  assert.match(html, /\/api\/ecosystem/);
});
