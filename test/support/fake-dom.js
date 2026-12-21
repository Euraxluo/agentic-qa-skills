import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * A deliberately tiny DOM shim for the dashboard's `app.js`.
 *
 * It is not a browser: it records what the app renders so a test can assert on
 * the text of every panel, on which API routes were requested, and on the
 * language switch. Anything the app touches must exist here.
 */

export class FakeNode {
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
    this.classList = { add: () => {}, remove: () => {}, contains: () => false };
    this.hidden = false;
    this.checked = true;
    this.disabled = false;
    this.open = false;
    this.value = '';
    this.title = '';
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

  /** Invoke every listener registered for `type` (used to simulate a click). */
  dispatch(type, event = {}) {
    for (const handler of this.listeners[type] ?? []) handler(event);
  }

  focus() {}

  text() {
    if (this.textContent) return this.textContent;
    return this.children.map((child) => (typeof child === 'string' ? child : child.text())).join(' ');
  }
}

export class FakeText extends FakeNode {
  constructor(text) {
    super('#text');
    this.textContent = String(text);
  }
}

export function createFakeDocument() {
  const nodes = new Map();
  const document = {
    title: '',
    visibilityState: 'visible',
    lang: '',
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

/**
 * Install the fake DOM + window + fetch for one dashboard instance.
 * Returns handles to the document, the recorded requests and a `restore()`.
 */
export function installFakeDom({ baseUrl, storage = new Map() } = {}) {
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    Node: globalThis.Node,
    fetch: globalThis.fetch,
  };
  const { document, nodes } = createFakeDocument();
  const requests = [];
  const node = (id) => document.getElementById(id);

  globalThis.Node = FakeNode;
  globalThis.document = document;
  globalThis.window = {
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
  };

  const nativeFetch = previous.fetch;
  globalThis.fetch = (url, options) => {
    const target = String(url);
    requests.push(target);
    return nativeFetch(target.startsWith('http') ? target : `${baseUrl()}${target}`, options);
  };

  const waitFor = async (id, predicate = (value) => value.children.length > 0, timeoutMs = 10000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const current = node(id);
      if (predicate(current)) return current;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(
      `dashboard panel "${id}" never rendered (error banner: ${node('error-banner').text()})`,
    );
  };

  return {
    document,
    nodes,
    node,
    requests,
    storage,
    waitFor,
    path: (relative) => path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', relative),
    restore: () => {
      globalThis.document = previous.document;
      globalThis.window = previous.window;
      globalThis.Node = previous.Node;
      globalThis.fetch = previous.fetch;
    },
  };
}
