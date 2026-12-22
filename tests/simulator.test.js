'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const RATES_CODE = fs.readFileSync(path.join(ROOT, 'data', 'shipping-rates.js'), 'utf8');
const APP_CODE = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');

/**
 * Minimal DOM / Browser environment mock for testing app.js in Node without external deps.
 */
function createDomEnv(options = {}) {
  const byId = new Map();
  const bySelector = new Map();

  class ClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
    _toString() {
      return [...this._set].join(' ');
    }
    add(...names) {
      names.forEach((n) => this._set.add(n));
    }
    remove(...names) {
      names.forEach((n) => this._set.delete(n));
    }
    toggle(name, force) {
      if (force === undefined) {
        if (this._set.has(name)) {
          this._set.delete(name);
          return false;
        }
        this._set.add(name);
        return true;
      }
      if (force) {
        this._set.add(name);
        return true;
      }
      this._set.delete(name);
      return false;
    }
    contains(name) {
      return this._set.has(name);
    }
  }

  class MockNode {
    constructor(tagName) {
      this.tagName = tagName ? tagName.toUpperCase() : '#TEXT';
      this.children = [];
      this.parentNode = null;
      this.attrs = {};
      this.dataset = {};
      this.listeners = {};
      this.classList = new ClassList(this);
      this.style = {};
      this.hidden = false;
      this.disabled = false;
      this.checked = false;
      this.open = false;
      this.tabIndex = 0;
      this.value = '';
      this._text = '';
    }
    get className() {
      return this.classList._toString();
    }
    set className(val) {
      this.classList._syncFromString(val);
    }
    get firstChild() {
      return this.children[0] || null;
    }
    get textContent() {
      if (this.tagName === '#TEXT') return this._text;
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this.children = [];
      this._text = String(val ?? '');
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    setAttribute(k, v) {
      const val = String(v);
      this.attrs[k] = val;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = val;
      }
    }
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    }
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    }
    dispatchEvent(type) {
      const list = this.listeners[type] || [];
      for (const fn of list) fn({ target: this, currentTarget: this });
    }
    click() {
      this.dispatchEvent('click');
    }
    focus() {}
    select() {}
    scrollIntoView() {}
    querySelector(sel) {
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        for (const c of this.children) {
          if (c.classList && c.classList.contains(cls)) return c;
          if (c.querySelector) {
            const nested = c.querySelector(sel);
            if (nested) return nested;
          }
        }
      }
      return null;
    }
    querySelectorAll(sel) {
      const res = [];
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        const walk = (node) => {
          for (const c of node.children || []) {
            if (c.classList && c.classList.contains(cls)) res.push(c);
            walk(c);
          }
        };
        walk(this);
      }
      return res;
    }
  }

  function makeEl(tag, id, attrs = {}) {
    const el = new MockNode(tag);
    if (id) {
      el.attrs.id = id;
      byId.set(id, el);
    }
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  // Create static elements referenced by app.js
  makeEl('input', 'input-length', { value: '20' }).value = '20';
  makeEl('input', 'input-width', { value: '15' }).value = '15';
  makeEl('input', 'input-height', { value: '2.5' }).value = '2.5';
  makeEl('input', 'input-weight', { value: '250' }).value = '250';
  makeEl('strong', 'dim-sum');
  makeEl('strong', 'weight-kg');
  makeEl('span', 'sample-input-badge').hidden = false;

  const box = makeEl('input', 'opt-include-box');
  box.checked = true;
  const anon = makeEl('input', 'opt-anon-only');
  anon.checked = true;
  const eco = makeEl('input', 'opt-include-eco');
  eco.checked = false;
  const save = makeEl('input', 'opt-save-prefs');
  save.checked = false;

  makeEl('div', 'best-result-container', { class: 'status-slot is-empty' });
  const savingEl = makeEl('div', 'saving-advice-container');
  savingEl.hidden = true;
  makeEl('section', 'results-section');
  const resultsHeading = makeEl('h2', 'results-heading');
  resultsHeading.tabIndex = -1;
  makeEl('div', 'results-list');
  makeEl('div', 'show-more-container');
  makeEl('span', 'match-count');
  makeEl('button', 'copy-result-btn');
  makeEl('button', 'reset-btn');
  makeEl('div', 'toast');
  makeEl('div', 'mobile-sticky-bar', { class: 'mobile-sticky-bar is-hidden' });
  makeEl('button', 'toggle-table-btn', { 'aria-expanded': 'false', 'aria-controls': 'rate-table-panel' });
  const ratePanel = makeEl('div', 'rate-table-panel');
  ratePanel.hidden = true;
  const advOptions = makeEl('details', 'advanced-options');
  advOptions.open = false;
  const advSummary = makeEl('summary');
  advSummary.className = 'advanced-summary';
  advOptions.appendChild(advSummary);
  const closeAdvBtn = makeEl('button', 'close-advanced-btn');
  advOptions.appendChild(closeAdvBtn);
  makeEl('span', 'advanced-summary-meta');

  const platformBtns = ['all', 'mercari', 'rakuma', 'yahoo'].map((p) => {
    const b = makeEl('button', null, { 'data-platform': p, 'aria-pressed': p === 'all' ? 'true' : 'false' });
    b.className = p === 'all' ? 'platform-btn tab-active' : 'platform-btn';
    return b;
  });
  bySelector.set('.platform-btn', platformBtns);

  const presetBtns = ['card', 'book', 'shirt', 'cosme', 'shoes', 'large'].map((p) => {
    const b = makeEl('button', null, { 'data-preset': p, 'aria-pressed': 'false' });
    b.className = 'preset-btn';
    return b;
  });
  bySelector.set('.preset-btn', presetBtns);

  const thicknessBtns = [1, 2, 3, 5, 7].map((t) => {
    const b = makeEl('button', null, { 'data-thickness': String(t), 'aria-pressed': 'false' });
    b.className = 'thickness-btn';
    return b;
  });
  bySelector.set('.thickness-btn', thicknessBtns);

  const faqBtns = [1, 2, 3, 4, 5, 6].map((i) => {
    const panel = makeEl('div', `faq-panel-${i}`);
    panel.hidden = true;
    const b = makeEl('button', null, { 'aria-expanded': 'false', 'aria-controls': `faq-panel-${i}` });
    b.className = 'faq-trigger';
    const icon = makeEl('span');
    icon.className = 'chevron-icon';
    b.appendChild(icon);
    return b;
  });
  bySelector.set('.faq-trigger', faqBtns);

  const storageMap = new Map(Object.entries(options.initialStorage || {}));
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };

  let copiedText = null;
  const navigatorMock = {
    clipboard: {
      writeText: (txt) => {
        copiedText = txt;
        return Promise.resolve();
      }
    }
  };

  const documentMock = {
    body: new MockNode('body'),
    getElementById: (id) => byId.get(id) || null,
    querySelectorAll: (sel) => bySelector.get(sel) || [],
    createElement: (tag) => new MockNode(tag),
    createTextNode: (txt) => {
      const t = new MockNode('#TEXT');
      t._text = String(txt);
      return t;
    },
    execCommand: () => true
  };

  let intersectionCb = null;
  class IntersectionObserverMock {
    constructor(cb) {
      intersectionCb = cb;
    }
    observe() {}
    disconnect() {}
  }

  const windowObj = {
    localStorage,
    navigator: navigatorMock,
    document: documentMock,
    IntersectionObserver: IntersectionObserverMock,
    matchMedia: () => ({ matches: false })
  };

  const sandbox = {
    window: windowObj,
    globalThis: windowObj,
    document: documentMock,
    navigator: navigatorMock,
    setTimeout: () => 1,
    clearTimeout: () => {},
    console
  };

  if (!options.skipRates) {
    vm.runInNewContext(RATES_CODE, sandbox);
  } else if (options.customData !== undefined) {
    windowObj.FURIMA_DATA = options.customData;
  }
  vm.runInNewContext(APP_CODE, sandbox);

  return {
    byId,
    bySelector,
    storageMap,
    getCopiedText: () => copiedText,
    setInputs(l, w, h, g) {
      const setVal = (id, val) => {
        const el = byId.get(id);
        el.value = String(val);
        el.dispatchEvent('input');
      };
      if (l !== undefined) setVal('input-length', l);
      if (w !== undefined) setVal('input-width', w);
      if (h !== undefined) setVal('input-height', h);
      if (g !== undefined) setVal('input-weight', g);
    },
    setToggle(id, checked) {
      const el = byId.get(id);
      el.checked = checked;
      el.dispatchEvent('change');
    },
    getBestText: () => {
      const statusText = byId.get('best-result-container').textContent;
      if (statusText) return statusText;
      const firstItem = byId.get('results-list').children[0];
      return firstItem ? firstItem.textContent : '';
    },
    getStatusEl: () => byId.get('best-result-container'),
    getSavingText: () => byId.get('saving-advice-container').textContent,
    getListItems: () => byId.get('results-list').children,
    triggerIntersection: (isIntersecting, top = 100) => {
      if (intersectionCb) {
        intersectionCb([{ isIntersecting, boundingClientRect: { top } }]);
      }
    }
  };
}

test('Normal: initial boot renders defaults and cheapest method (Rakuma Yu-Packet Post mini 170 yen)', () => {
  const env = createDomEnv();
  assert.equal(env.byId.get('sample-input-badge').hidden, false);
  assert.equal(env.byId.get('dim-sum').textContent, '37.5');
  assert.equal(env.byId.get('weight-kg').textContent, '0.25');
  assert.equal(env.byId.get('copy-result-btn').disabled, false);

  assert.equal(env.getStatusEl().classList.contains('is-empty'), true);
  assert.equal(env.getStatusEl().textContent, '');
  const bestText = env.getBestText();
  assert.ok(bestText.includes('楽天ラクマ'));
  assert.ok(bestText.includes('ゆうパケットポストmini'));
  assert.ok(bestText.includes('170円'));
  assert.ok(bestText.includes('内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）'));
  assert.ok(env.byId.get('match-count').textContent.includes('ヒット'));
  assert.equal(env.byId.get('advanced-summary-meta').textContent, '計37.5cm・資材込・匿名');
  const items = env.getListItems();
  assert.equal(items.length, 5);
  assert.equal(items[0].querySelector('.result-diff-line'), null);
  assert.equal(items[1].querySelector('.result-diff-line').textContent, '1位より10円高い');
  assert.ok(items[1].textContent.includes('内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）'));
  assert.ok(items[2].textContent.includes('内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）'));

  // Tie scenario: 120-size parcel (45x35x30, 4500g) gives 同額最安 to all 4 tied cards (1,200 yen); y_tak120 is 1,230 yen (+30)
  env.setInputs(45, 35, 30, 4500);
  assert.equal(env.byId.get('sample-input-badge').hidden, true);
  const tieItems = env.getListItems();
  assert.equal(tieItems[1].querySelector('.result-diff-line').textContent, '1位と同額');
  assert.ok(tieItems[0].textContent.includes('同額最安'));
  assert.ok(tieItems[1].textContent.includes('同額最安'));
  assert.ok(tieItems[2].textContent.includes('同額最安'));
  assert.ok(tieItems[3].textContent.includes('同額最安'));
  assert.equal(tieItems[4].textContent.includes('同額最安'), false);
  assert.equal(tieItems[4].querySelector('.result-diff-line').textContent, '1位より30円高い');
  const tieSticky = env.byId.get('mobile-sticky-bar');
  assert.ok(tieSticky.textContent.includes('同額最安（4件）'));
  assert.ok(tieSticky.textContent.includes('同額：ラクマ 1,200円'));
});

test('Normal: presets update dimensions, aria-pressed, and cheapest results', () => {
  const env = createDomEnv();
  const presets = env.bySelector.get('.preset-btn');

  // Click 'card' preset (15x10x0.8, 30g) -> Yu-Packet Post mini (170 yen with box)
  presets[0].click();
  assert.equal(presets[0].getAttribute('aria-pressed'), 'true');
  assert.ok(env.getBestText().includes('ゆうパケットポストmini'));
  assert.ok(env.getBestText().includes('170円'));

  // Click 'shoes' preset (33x22x14, 1200g, sum=69cm -> 80 size) -> Rakuma Takkyubin 80 (750 yen)
  presets[4].click();
  assert.equal(presets[0].getAttribute('aria-pressed'), 'false');
  assert.equal(presets[4].getAttribute('aria-pressed'), 'true');
  assert.ok(env.getBestText().includes('宅急便 80サイズ'));
  assert.ok(env.getBestText().includes('750円'));
});

test('Normal: platform tabs, thickness quick buttons, and toggles', () => {
  const env = createDomEnv();
  const platforms = env.bySelector.get('.platform-btn');
  const thicknessBtns = env.bySelector.get('.thickness-btn');

  // Switch to Mercari (20x15x2.5 -> m_post_mini 180 yen; 25x20x2.5 -> Nekopos 210 yen)
  platforms[1].click();
  assert.equal(platforms[1].getAttribute('aria-pressed'), 'true');
  assert.ok(platforms[1].classList.contains('tab-active'));
  assert.ok(env.getBestText().includes('メルカリ'));
  assert.ok(env.getBestText().includes('ゆうパケットポストmini'));
  assert.ok(env.getBestText().includes('180円'));

  env.setInputs(25, 20, 2.5, 250);
  assert.ok(env.getBestText().includes('ネコポス'));
  assert.ok(env.getBestText().includes('210円'));

  // Toggle includeBox OFF -> Rakuma Yu-Packet Post mini becomes 150 yen
  platforms[2].click(); // Rakuma
  env.setToggle('opt-include-box', false);
  env.setInputs(15, 10, 2, 100);
  assert.ok(env.getBestText().includes('ゆうパケットポストmini'));
  assert.ok(env.getBestText().includes('150円'));

  // Toggle anonOnly OFF -> Teikeigai 50g (140 yen) or Teikei 50g (110 yen) for thin/light
  env.setToggle('opt-anon-only', false);
  env.setInputs(15, 10, 0.8, 30);
  assert.ok(env.getBestText().includes('定形郵便'));
  assert.ok(env.getBestText().includes('110円'));

  // Thickness quick button 5cm
  thicknessBtns[3].click(); // 5cm
  assert.equal(String(env.byId.get('input-height').value), '5');
  assert.equal(thicknessBtns[3].getAttribute('aria-pressed'), 'true');

  // Eco Mercari toggle ON for 80cm 5kg Mercari
  platforms[1].click(); // Mercari
  env.setToggle('opt-anon-only', true);
  env.setToggle('opt-include-eco', true);
  env.setInputs(33, 22, 14, 1200);
  assert.ok(env.getBestText().includes('エコメルカリ便'));
  assert.ok(env.getBestText().includes('730円'));
});

test('Normal: saving advice triggers for thickness, weight, and 3-side sum thresholds', () => {
  const env = createDomEnv();
  const platforms = env.bySelector.get('.platform-btn');
  platforms[1].click(); // Mercari

  // 1) Thickness +0.5cm over 3.0cm -> suggests Yu-Packet Post Seal / Nekopos
  env.setInputs(20, 15, 3.5, 250);
  assert.equal(env.byId.get('saving-advice-container').hidden, false);
  assert.ok(env.getSavingText().includes('厚さをあと 0.5cm 抑えると'));

  // 2) Weight +50g over 1000g -> suggests Nekopos (210) vs Yu-Packet Post Seal (220)
  env.setInputs(30, 22, 2.8, 1050);
  assert.equal(env.byId.get('saving-advice-container').hidden, false);
  assert.ok(env.getSavingText().includes('重さをあと 50g 軽くすると'));

  // 3) 3-side sum +3cm over 60cm (25+20+18 = 63cm, 1000g) -> suggests 60 size (750 vs 850)
  env.setInputs(25, 20, 18, 1000);
  assert.equal(env.byId.get('saving-advice-container').hidden, false);
  assert.ok(env.getSavingText().includes('3辺合計をあと 3cm 縮めると'));

  // 4) Already cheapest (15x10x0.8, 30g) -> no saving advice
  env.setInputs(15, 10, 0.8, 30);
  assert.equal(env.byId.get('saving-advice-container').hidden, true);
});

test('Normal: show-more pagination, reset, copy, and accordions', async () => {
  const env = createDomEnv();
  env.setToggle('opt-anon-only', false);
  env.setInputs(15, 10, 0.8, 30);

  // Initially capped at 5 items
  assert.equal(env.getListItems().length, 5);
  const showMoreBtn = env.byId.get('show-more-container').children[0];
  assert.ok(showMoreBtn, 'Show more button should appear when > 5 results');
  assert.equal(showMoreBtn.getAttribute('aria-expanded'), 'false');

  showMoreBtn.click();
  assert.ok(env.getListItems().length > 5);
  assert.equal(env.byId.get('show-more-container').children[0].getAttribute('aria-expanded'), 'true');

  // Copy button
  env.byId.get('copy-result-btn').click();
  await Promise.resolve();
  assert.ok(env.getCopiedText().includes('【フリマ送料最安結果】'));

  // Reset button
  env.byId.get('reset-btn').click();
  assert.equal(String(env.byId.get('input-length').value), '20');
  assert.equal(env.byId.get('opt-anon-only').checked, true);

  // Rate table & FAQ accordions
  const toggleTable = env.byId.get('toggle-table-btn');
  toggleTable.click();
  assert.equal(toggleTable.getAttribute('aria-expanded'), 'true');
  assert.equal(env.byId.get('rate-table-panel').hidden, false);

  const faq0 = env.bySelector.get('.faq-trigger')[0];
  faq0.click();
  assert.equal(faq0.getAttribute('aria-expanded'), 'true');
  assert.equal(env.byId.get('faq-panel-1').hidden, false);
});

test('Boundary values: min/max dimensions, weight, dimension rotation, and 3-side sum limits', () => {
  const env = createDomEnv();

  // Min valid: 0.1 x 0.1 x 0.1, 1g
  env.setInputs(0.1, 0.1, 0.1, 1);
  assert.equal(env.byId.get('input-length').getAttribute('aria-invalid'), 'false');
  assert.equal(env.byId.get('copy-result-btn').disabled, false);

  // Max valid: 200 x 0.1 x 0.1 (sum 200.2 > 200) -> valid input, empty state
  env.setInputs(200, 0.1, 0.1, 30000);
  assert.equal(env.byId.get('input-length').getAttribute('aria-invalid'), 'false');
  assert.equal(env.byId.get('input-weight').getAttribute('aria-invalid'), 'false');
  assert.ok(env.getBestText().includes('見つかりませんでした'));

  // Exact 200cm sum: 100 x 50 x 50, 30000g -> fits Takkyubin 200
  env.setInputs(100, 50, 50, 30000);
  assert.ok(env.getBestText().includes('宅急便'));
  assert.ok(env.getBestText().includes('200サイズ'));

  // Dimension rotation invariance: 3.0 x 34.0 x 20.0 (sum 57 <= 60) fits Nekopos
  env.setInputs(3.0, 34.0, 20.0, 500);
  assert.ok(env.getBestText().includes('ゆうパケットポスト（シール）'));

  // 3-side sum > 60 even when each side fits: 34.0 x 26.0 x 3.0 (sum 63.0 > 60) -> NOT Nekopos
  env.setInputs(34.0, 26.0, 3.0, 500);
  const names = env.getListItems().map((el) => el.textContent);
  assert.ok(!names.some((t) => t.includes('ネコポス')));
});

test('Abnormal & error cases: invalid inputs, empty-state recovery, and XSS/bad storage', () => {
  const env = createDomEnv();

  for (const bad of ['', '0', '-5', 'NaN', 'Infinity', '1e2', 'abc', '<script>alert(1)</script>', '200.1']) {
    env.setInputs(bad, 15, 2.5, 250);
    assert.equal(env.byId.get('input-length').getAttribute('aria-invalid'), 'true', `Expected invalid for ${bad}`);
    assert.equal(env.byId.get('copy-result-btn').disabled, true);
    assert.ok(env.getBestText().includes('正しい数値を入力してください'));
    assert.equal(env.getListItems().length, 0);
  }

  // Weight out of range
  env.setInputs(20, 15, 2.5, 30001);
  assert.equal(env.byId.get('input-weight').getAttribute('aria-invalid'), 'true');
  assert.equal(env.byId.get('copy-result-btn').disabled, true);

  // Empty state: >200cm sum shows guidance
  env.setInputs(200, 1, 1, 1000);
  assert.ok(env.getBestText().includes('条件に合う配送方法が見つかりませんでした'));
  assert.ok(env.getBestText().includes('梱包・発送たのメル便'));

  // Empty state recovery: Rakuma selected with 175x2x2, 1000g (Rakuma maxL=170, Mercari maxL=180)
  env.bySelector.get('.platform-btn')[2].click(); // Rakuma
  env.setInputs(175, 2, 2, 1000);
  assert.ok(env.getBestText().includes('すべてのアプリで比較'));
  const allBtn = env.byId.get('best-result-container').querySelector('.recovery-btn');
  allBtn.click();
  assert.ok(env.getBestText().includes('宅急便'));
});

test('Security & persistence: opt-in localStorage and corrupted data resilience', () => {
  // 1. Corrupted localStorage is wiped and falls back to defaults
  const envCorrupt = createDomEnv({
    initialStorage: {
      furima_calc_prefs_v2: JSON.stringify({ platform: '<img src=x>', length: 9999, width: 10, height: 2, weight: 100 })
    }
  });
  assert.equal(envCorrupt.storageMap.has('furima_calc_prefs_v2'), false);
  assert.equal(String(envCorrupt.byId.get('input-length').value), '20');

  // 2. Opt-in save and restore
  const env = createDomEnv();
  assert.equal(env.storageMap.has('furima_calc_prefs_v2'), false);
  env.setToggle('opt-save-prefs', true);
  env.setInputs(18, 12, 2, 200);
  assert.equal(env.storageMap.has('furima_calc_prefs_v2'), true);

  const savedJson = env.storageMap.get('furima_calc_prefs_v2');
  const envReloaded = createDomEnv({ initialStorage: { furima_calc_prefs_v2: savedJson } });
  assert.equal(String(envReloaded.byId.get('input-length').value), '18');
  assert.equal(envReloaded.byId.get('opt-save-prefs').checked, true);
  assert.equal(envReloaded.byId.get('sample-input-badge').hidden, true);

  // Turning OFF removes stored key
  envReloaded.setToggle('opt-save-prefs', false);
  assert.equal(envReloaded.storageMap.has('furima_calc_prefs_v2'), false);

  // 3. Invalid FURIMA_DATA shows error alert gracefully
  const envBadData = createDomEnv({ skipRates: true, customData: { METHODS: [] } });
  assert.ok(envBadData.getBestText().includes('料金データの読み込みまたは検証に失敗しました'));
});

test('UX handoff & SP sticky summary bar: box param, list links, IME input, IntersectionObserver & runner-up', () => {
  const env = createDomEnv();
  const stickyEl = env.byId.get('mobile-sticky-bar');
  assert.ok(stickyEl.textContent.includes('楽天ラクマ'));
  assert.ok(stickyEl.textContent.includes('最安'));
  assert.ok(stickyEl.textContent.includes('170円'));
  assert.ok(stickyEl.textContent.includes('2位：メルカリ 180円'));
  assert.ok(stickyEl.textContent.includes('比較を見る ↓'));

  // IntersectionObserver hides sticky bar whenever 1st card is visible, even if advanced options is open
  env.triggerIntersection(true, 100);
  assert.equal(stickyEl.classList.contains('is-hidden'), true);
  const adv = env.byId.get('advanced-options');
  adv.open = true;
  adv.dispatchEvent('toggle');
  assert.equal(stickyEl.classList.contains('is-hidden'), true);
  env.triggerIntersection(false, -120);
  assert.equal(stickyEl.classList.contains('is-hidden'), false);
  assert.ok(stickyEl.textContent.includes('比較を見る ↑'));
  env.triggerIntersection(false, 680);
  assert.ok(stickyEl.textContent.includes('比較を見る ↓'));
  env.byId.get('close-advanced-btn').click();
  assert.equal(adv.open, false);

  // Full-width Japanese IME inputs normalize cleanly & hide sample badge until reset
  env.setInputs('２０', '１５', '３．５', '２５０');
  assert.equal(env.byId.get('input-length').getAttribute('aria-invalid'), 'false');
  assert.equal(env.byId.get('saving-advice-container').hidden, false);
  assert.equal(env.byId.get('sample-input-badge').hidden, true);
  env.byId.get('reset-btn').click();
  assert.equal(env.byId.get('sample-input-badge').hidden, false);

  // First card & all comparison list cards include .result-profit-link with &box=1 when includeBox=true
  const listItemsOn = env.getListItems();
  assert.ok(listItemsOn.length > 0);
  const bestHrefOn = listItemsOn[0].querySelector('.result-profit-link').getAttribute('href');
  assert.ok(bestHrefOn.includes('shipping=post_mini'));
  assert.ok(bestHrefOn.includes('box=1'));

  for (const card of listItemsOn) {
    const link = card.querySelector('.result-profit-link');
    assert.ok(link, 'Each comparison card should contain a subtle profit-calc text link');
    assert.equal(link.textContent, '利益計算 →');
    const href = link.getAttribute('href');
    assert.ok(
      href.includes('box=1') || href.includes('shipping=custom'),
      `Expected box=1 or custom fallback in ${href}`
    );
  }

  // Toggle includeBox OFF -> preset hrefs switch to box=0 and sticky bar reflects 150円
  env.setToggle('opt-include-box', false);
  const bestHrefOff = env.getListItems()[0].querySelector('.result-profit-link').getAttribute('href');
  assert.ok(bestHrefOff.includes('box=0'));
  assert.ok(stickyEl.textContent.includes('150円'));
  assert.ok(env.byId.get('advanced-summary-meta').textContent.includes('送料のみ'));

  // Invalid input updates status slot and sticky bar error state
  env.setInputs('', 15, 2.5, 250);
  assert.equal(env.getStatusEl().classList.contains('is-empty'), false);
  assert.equal(stickyEl.classList.contains('is-deficit'), true);
  assert.ok(stickyEl.textContent.includes('サイズ・重さの入力値を確認してください'));

  // Empty result updates status slot and sticky bar empty state
  env.setInputs(200, 1, 1, 1000);
  assert.equal(env.getStatusEl().classList.contains('is-empty'), false);
  assert.equal(stickyEl.classList.contains('is-deficit'), true);
  assert.ok(stickyEl.textContent.includes('該当なし（0件）'));
});
