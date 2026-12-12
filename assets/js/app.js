(function () {
  'use strict';

  const DATA = window.FURIMA_DATA;
  const STORAGE_KEY = 'furima_calc_prefs_v2';
  const INITIAL_VISIBLE_COUNT = 5;
  const ALLOWED_PLATFORMS = new Set(['all', 'mercari', 'rakuma', 'yahoo']);

  const DIM_MIN = 0.1;
  const DIM_MAX = 200;
  const WEIGHT_MIN = 1;
  const WEIGHT_MAX = 30000;

  const SAVING_THRESHOLD_THICKNESS = 1.0;
  const SAVING_THRESHOLD_WEIGHT = 100;
  const SAVING_THRESHOLD_SUM = 5.0;

  // --- Data Schema Validation ---
  function validateRateData(data) {
    if (!data || typeof data !== 'object') return false;
    if (!data.PLATFORMS || !data.PRESETS || !data.DEFAULTS) return false;
    if (!Array.isArray(data.THICKNESS_QUICK_VALUES) || !Array.isArray(data.METHODS)) return false;
    if (data.METHODS.length === 0) return false;

    const numericFields = ['fee', 'boxFee', 'maxL', 'maxW', 'maxH', 'maxSum', 'maxWeight'];
    for (const m of data.METHODS) {
      if (!m || typeof m !== 'object') return false;
      if (typeof m.id !== 'string' || typeof m.name !== 'string') return false;
      if (!Object.prototype.hasOwnProperty.call(data.PLATFORMS, m.platform)) return false;
      for (const field of numericFields) {
        if (!Number.isFinite(m[field]) || m[field] < 0) return false;
      }
    }
    return true;
  }

  // --- DOM Helper (XSS-safe: no innerHTML) ---
  function createEl(tag, options, children) {
    const node = document.createElement(tag);
    if (options) {
      if (options.className) node.className = options.className;
      if (options.text !== undefined) node.textContent = String(options.text);
      if (options.attrs) {
        Object.keys(options.attrs).forEach((key) => {
          const val = options.attrs[key];
          if (val !== undefined && val !== null) {
            node.setAttribute(key, String(val));
          }
        });
      }
      if (options.onClick) {
        node.addEventListener('click', options.onClick);
      }
    }
    if (Array.isArray(children)) {
      children.forEach((child) => {
        if (child !== null && child !== undefined) {
          node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
        }
      });
    }
    return node;
  }

  function clearEl(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  // --- Validation & Formatting ---
  function normalizeNumberInput(raw) {
    if (typeof raw === 'number') return raw;
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/．/g, '.')
      .replace(/[,，\s　]/g, '')
      .trim();
  }

  function parseStrictNumber(raw) {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? raw : NaN;
    }
    if (typeof raw !== 'string') return NaN;
    const normalized = normalizeNumberInput(raw);
    if (normalized === '' || /[eE]/.test(normalized)) return NaN;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : NaN;
  }

  function validateDimension(raw) {
    const num = parseStrictNumber(raw);
    if (!Number.isFinite(num)) return null;
    const rounded = Math.round(num * 100) / 100;
    if (rounded < DIM_MIN || rounded > DIM_MAX) return null;
    return rounded;
  }

  function validateWeight(raw) {
    const num = parseStrictNumber(raw);
    if (!Number.isFinite(num)) return null;
    const rounded = Math.round(num * 10) / 10;
    if (rounded < WEIGHT_MIN || rounded > WEIGHT_MAX) return null;
    return rounded;
  }

  function formatYen(n) {
    return n.toLocaleString('ja-JP') + '円';
  }

  function formatNumber(n, digits) {
    return Number(n.toFixed(digits)).toString();
  }

  // --- DOM References ---
  const elLength = document.getElementById('input-length');
  const elWidth = document.getElementById('input-width');
  const elHeight = document.getElementById('input-height');
  const elWeight = document.getElementById('input-weight');
  const elDimSum = document.getElementById('dim-sum');
  const elWeightKg = document.getElementById('weight-kg');
  const elSampleBadge = document.getElementById('sample-input-badge');
  const elIncludeBox = document.getElementById('opt-include-box');
  const elAnonOnly = document.getElementById('opt-anon-only');
  const elIncludeEco = document.getElementById('opt-include-eco');
  const elSavePrefs = document.getElementById('opt-save-prefs');
  const elBest = document.getElementById('best-result-container');
  const elSaving = document.getElementById('saving-advice-container');
  const elResultsSection = document.getElementById('results-section');
  const elResultsHeading = document.getElementById('results-heading');
  const elList = document.getElementById('results-list');
  const elShowMoreWrap = document.getElementById('show-more-container');
  const elCount = document.getElementById('match-count');
  const elCopyBtn = document.getElementById('copy-result-btn');
  const elResetBtn = document.getElementById('reset-btn');
  const elToast = document.getElementById('toast');
  const elToggleTableBtn = document.getElementById('toggle-table-btn');
  const elRateTablePanel = document.getElementById('rate-table-panel');
  const elAdvancedOptions = document.getElementById('advanced-options');
  const elCloseAdvancedBtn = document.getElementById('close-advanced-btn');
  const elAdvancedSummaryMeta = document.getElementById('advanced-summary-meta');
  const elMobileStickyBar = document.getElementById('mobile-sticky-bar');

  const platformButtons = Array.from(document.querySelectorAll('.platform-btn'));
  const presetButtons = Array.from(document.querySelectorAll('.preset-btn'));
  const thicknessButtons = Array.from(document.querySelectorAll('.thickness-btn'));
  const faqButtons = Array.from(document.querySelectorAll('.faq-trigger'));

  if (!validateRateData(DATA)) {
    if (elBest) {
      clearEl(elBest);
      elBest.appendChild(
        createEl('div', {
          className: 'alert-card alert-warning',
          attrs: { role: 'alert' },
          text: '料金データの読み込みまたは検証に失敗しました。ページを再読み込みしてください。'
        })
      );
    }
    return;
  }

  const { PLATFORMS, PRESETS, THICKNESS_QUICK_VALUES, DEFAULTS, METHODS } = DATA;
  const ALLOWED_THICKNESS = new Set(THICKNESS_QUICK_VALUES);

  const state = {
    platform: DEFAULTS.platform,
    length: DEFAULTS.length,
    width: DEFAULTS.width,
    height: DEFAULTS.height,
    weight: DEFAULTS.weight,
    includeBox: DEFAULTS.includeBox,
    anonOnly: DEFAULTS.anonOnly,
    includeEco: DEFAULTS.includeEco,
    savePrefs: false,
    showAllResults: false,
    lastBest: null
  };

  let isSampleValue = true;
  let firstCardVisible = false;
  let firstCardAboveViewport = false;
  let firstCardObserver = null;

  function shouldShowStickyBar() {
    return !firstCardVisible;
  }

  function syncSampleBadge() {
    if (elSampleBadge) {
      elSampleBadge.hidden = !isSampleValue;
    }
  }

  function markUserEdited() {
    if (isSampleValue) {
      isSampleValue = false;
      syncSampleBadge();
    }
  }

  function getShortPlatformName(pid) {
    return (
      {
        mercari: 'メルカリ',
        rakuma: 'ラクマ',
        yahoo: 'Yahoo!',
        common: '各社共通'
      }[pid] || PLATFORMS[pid].name
    );
  }

  function scrollToElementAccessible(targetEl, focusEl) {
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
    if (focusEl && typeof focusEl.focus === 'function') {
      focusEl.focus({ preventScroll: true });
    }
  }

  function setStatusAlert(cardNode) {
    clearEl(elBest);
    if (!cardNode) {
      elBest.classList.add('is-empty');
      return;
    }
    elBest.classList.remove('is-empty');
    elBest.appendChild(cardNode);
  }

  // --- Opt-in localStorage Persistence ---
  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_e) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_e) {
      // Ignore storage quota or private mode errors
    }
  }

  function safeStorageRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_e) {
      // Ignore storage errors
    }
  }

  function loadSavedPreferences() {
    const raw = safeStorageGet(STORAGE_KEY);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        safeStorageRemove(STORAGE_KEY);
        return;
      }

      const validPlatform = ALLOWED_PLATFORMS.has(parsed.platform) ? parsed.platform : DEFAULTS.platform;
      const validL = validateDimension(parsed.length);
      const validW = validateDimension(parsed.width);
      const validH = validateDimension(parsed.height);
      const validG = validateWeight(parsed.weight);

      if (validL === null || validW === null || validH === null || validG === null) {
        safeStorageRemove(STORAGE_KEY);
        return;
      }

      state.platform = validPlatform;
      state.length = validL;
      state.width = validW;
      state.height = validH;
      state.weight = validG;
      state.includeBox = typeof parsed.includeBox === 'boolean' ? parsed.includeBox : DEFAULTS.includeBox;
      state.anonOnly = typeof parsed.anonOnly === 'boolean' ? parsed.anonOnly : DEFAULTS.anonOnly;
      state.includeEco = typeof parsed.includeEco === 'boolean' ? parsed.includeEco : DEFAULTS.includeEco;
      state.savePrefs = true;
      isSampleValue = false;
    } catch (_e) {
      safeStorageRemove(STORAGE_KEY);
    }
  }

  function persistPreferences() {
    if (!state.savePrefs) {
      safeStorageRemove(STORAGE_KEY);
      return;
    }
    const l = validateDimension(state.length);
    const w = validateDimension(state.width);
    const h = validateDimension(state.height);
    const g = validateWeight(state.weight);
    if (l === null || w === null || h === null || g === null) return;

    const payload = {
      platform: ALLOWED_PLATFORMS.has(state.platform) ? state.platform : DEFAULTS.platform,
      length: l,
      width: w,
      height: h,
      weight: g,
      includeBox: Boolean(state.includeBox),
      anonOnly: Boolean(state.anonOnly),
      includeEco: Boolean(state.includeEco)
    };
    safeStorageSet(STORAGE_KEY, JSON.stringify(payload));
  }

  // --- Core Calculation ---
  function fitsMethod(m, l, w, h, weight) {
    const dims = [l, w, h].sort((a, b) => b - a);
    const sum = dims[0] + dims[1] + dims[2];
    return (
      dims[0] <= m.maxL + 1e-6 &&
      dims[1] <= m.maxW + 1e-6 &&
      dims[2] <= m.maxH + 1e-6 &&
      sum <= m.maxSum + 1e-6 &&
      weight <= m.maxWeight
    );
  }

  function getEffectiveCost(m) {
    return state.includeBox ? m.fee + m.boxFee : m.fee;
  }

  function filterByPlatformAndOptions(m, opts) {
    if (opts.platform !== 'all' && m.platform !== opts.platform && m.platform !== 'common') {
      return false;
    }
    if (opts.anonOnly && !m.anon) return false;
    if (!opts.includeEco && m.isEco) return false;
    return true;
  }

  function findSavingAdvices(l, w, h, g, bestCost) {
    const dims = [l, w, h].sort((a, b) => b - a);
    const sum = dims[0] + dims[1] + dims[2];
    const advices = [];

    for (const m of METHODS) {
      if (!filterByPlatformAndOptions(m, state)) continue;
      if (fitsMethod(m, l, w, h, g)) continue;

      const candidateCost = getEffectiveCost(m);
      const saving = bestCost - candidateCost;
      if (saving <= 0) continue;

      // 1) Thickness (smallest dimension) reduction <= 1.0cm
      const thicknessDiffRaw = dims[2] - m.maxH;
      const thicknessDiff = Math.round(thicknessDiffRaw * 10) / 10;
      if (thicknessDiff > 0 && thicknessDiff <= SAVING_THRESHOLD_THICKNESS) {
        if (
          dims[0] <= m.maxL + 1e-6 &&
          dims[1] <= m.maxW + 1e-6 &&
          sum - thicknessDiffRaw <= m.maxSum + 1e-6 &&
          g <= m.maxWeight
        ) {
          advices.push({
            method: m,
            saving,
            reason: `厚さをあと ${formatNumber(thicknessDiff, 1)}cm 抑えると`,
            metricWeight: thicknessDiff
          });
          continue;
        }
      }

      // 2) Weight reduction <= 100g
      const weightDiffRaw = g - m.maxWeight;
      const weightDiff = Math.ceil(weightDiffRaw);
      if (weightDiff > 0 && weightDiff <= SAVING_THRESHOLD_WEIGHT) {
        if (
          dims[0] <= m.maxL + 1e-6 &&
          dims[1] <= m.maxW + 1e-6 &&
          dims[2] <= m.maxH + 1e-6 &&
          sum <= m.maxSum + 1e-6
        ) {
          advices.push({
            method: m,
            saving,
            reason: `重さをあと ${weightDiff}g 軽くすると`,
            metricWeight: weightDiff / 100
          });
          continue;
        }
      }

      // 3) 3-side sum reduction <= 5.0cm
      const sumDiffRaw = sum - m.maxSum;
      const sumDiff = Math.round(sumDiffRaw * 10) / 10;
      if (sumDiff > 0 && sumDiff <= SAVING_THRESHOLD_SUM) {
        if (
          dims[0] <= m.maxL + 1e-6 &&
          dims[1] <= m.maxW + 1e-6 &&
          dims[2] <= m.maxH + 1e-6 &&
          g <= m.maxWeight
        ) {
          advices.push({
            method: m,
            saving,
            reason: `3辺合計をあと ${formatNumber(sumDiff, 1)}cm 縮めると`,
            metricWeight: sumDiff
          });
        }
      }
    }

    advices.sort((a, b) => b.saving - a.saving || a.metricWeight - b.metricWeight);
    return advices.slice(0, 1);
  }

  // --- UI Sync ---
  function syncInputsFromState() {
    elLength.value = state.length;
    elWidth.value = state.width;
    elHeight.value = state.height;
    elWeight.value = state.weight;
    elIncludeBox.checked = Boolean(state.includeBox);
    elAnonOnly.checked = Boolean(state.anonOnly);
    elIncludeEco.checked = Boolean(state.includeEco);
    elSavePrefs.checked = Boolean(state.savePrefs);
  }

  function syncPressedStates(l, w, h, g) {
    platformButtons.forEach((btn) => {
      const isActive = btn.dataset.platform === state.platform;
      btn.classList.toggle('tab-active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    presetButtons.forEach((btn) => {
      const key = btn.dataset.preset;
      const p = Object.prototype.hasOwnProperty.call(PRESETS, key) ? PRESETS[key] : null;
      const isMatch =
        p !== null &&
        l === p.l &&
        w === p.w &&
        h === p.h &&
        g === p.g;
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    thicknessButtons.forEach((btn) => {
      const val = Number(btn.dataset.thickness);
      const isMatch = h !== null && Number.isFinite(val) && Math.abs(h - val) < 1e-6;
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  function renderSavingBanner(advices) {
    clearEl(elSaving);
    if (!advices || advices.length === 0) {
      elSaving.hidden = true;
      return;
    }

    const top = advices[0];
    const pf = PLATFORMS[top.method.platform];
    const textBody = `${top.reason}「${pf.name}・${top.method.name}」(${formatYen(getEffectiveCost(top.method))}) が使えて ${formatYen(top.saving)} おトクになります。`;

    elSaving.hidden = false;
    elSaving.appendChild(
      createEl('div', { className: 'saving-banner' }, [
        createEl('span', { className: 'saving-icon', attrs: { 'aria-hidden': 'true' }, text: '💡' }),
        createEl('div', { className: 'saving-content' }, [
          createEl('span', { className: 'saving-title', text: '節約アドバイス：' }),
          createEl('span', { text: textBody })
        ])
      ])
    );
  }

  function buildProfitCalcUrl(best) {
    const base = 'https://minato-works-lab.github.io/furima-profit-calc/';
    const id = best && best.id ? best.id : '';
    const suffixMap = [
      ['_post_mini', 'post_mini'],
      ['_nekopos', 'nekopos'],
      ['_post_seal', 'post_seal'],
      ['_yuplus', 'yuplus'],
      ['_compact_thin', 'compact'],
      ['_compact', 'compact'],
      ['_tak60', 'tak60'],
      ['_tak80', 'tak80'],
      ['_tak100', 'tak100']
    ];
    for (const [suffix, presetId] of suffixMap) {
      if (id.endsWith(suffix)) {
        return `${base}?shipping=${encodeURIComponent(presetId)}&box=${state.includeBox ? '1' : '0'}`;
      }
    }
    const cost = best && Number.isFinite(best.totalCost) ? Math.max(0, Math.round(best.totalCost)) : 0;
    return `${base}?shipping=custom&customShipping=${cost}`;
  }

  function renderEmptyState(l, w, h, g) {
    clearEl(elSaving);
    elSaving.hidden = true;

    const sum = l + w + h;
    const actions = [];

    if (state.anonOnly) {
      const hasNonAnon = METHODS.some(
        (m) =>
          filterByPlatformAndOptions(m, { ...state, anonOnly: false }) &&
          fitsMethod(m, l, w, h, g)
      );
      if (hasNonAnon) {
        actions.push(
          createEl('button', {
            className: 'recovery-btn',
            attrs: { type: 'button' },
            text: '非匿名配送も含めて検索',
            onClick: () => {
              markUserEdited();
              state.anonOnly = false;
              elAnonOnly.checked = false;
              persistPreferences();
              render();
            }
          })
        );
      }
    }

    if (state.platform !== 'all') {
      const hasAnyPlatform = METHODS.some(
        (m) =>
          filterByPlatformAndOptions(m, { ...state, platform: 'all' }) &&
          fitsMethod(m, l, w, h, g)
      );
      if (hasAnyPlatform) {
        actions.push(
          createEl('button', {
            className: 'recovery-btn',
            attrs: { type: 'button' },
            text: 'すべてのアプリで比較',
            onClick: () => {
              markUserEdited();
              state.platform = 'all';
              persistPreferences();
              render();
            }
          })
        );
      }
    }

    const descText =
      sum > 200 || g > 30000
        ? '3辺合計200cmまたは重量30kgを超えています。メルカリの「梱包・発送たのメル便」やYahoo!フリマの「おまかせ配送」（〜450サイズ）をご検討ください。'
        : '条件に一致する配送方法がありませんでした。サイズや絞り込み条件を見直してください。';

    const emptyBox = createEl('div', { className: 'alert-card alert-empty', attrs: { role: 'status' } }, [
      createEl('p', { className: 'alert-title', text: '条件に合う配送方法が見つかりませんでした' }),
      createEl('p', { className: 'alert-desc', text: descText })
    ]);

    if (actions.length > 0) {
      emptyBox.appendChild(createEl('div', { className: 'recovery-actions' }, actions));
    }

    setStatusAlert(emptyBox);
  }

  function renderResultsList(matched, bestCost, tiedCount) {
    clearEl(elList);
    clearEl(elShowMoreWrap);

    const visibleItems = state.showAllResults
      ? matched
      : matched.slice(0, INITIAL_VISIBLE_COUNT);
    const isTiedBest = tiedCount > 1;

    visibleItems.forEach((m, idx) => {
      const pf = PLATFORMS[m.platform];
      const diff = m.totalCost - bestCost;
      const isBest = m.totalCost === bestCost;
      const boxText =
        m.boxFee > 0
          ? `送料${formatYen(m.fee)}＋${m.boxNote}`
          : `送料のみ（${m.boxNote}）`;

      const metaChildren = [];
      if (isBest) {
        metaChildren.push(
          createEl('span', {
            className: 'badge badge-best-sm',
            text: isTiedBest ? '同額最安' : '最安'
          })
        );
      }
      metaChildren.push(
        createEl('span', { className: `platform-name-tag ${pf.badgeClass}`, text: pf.name })
      );

      const mainChildren = [
        createEl('div', { className: 'result-meta' }, metaChildren),
        createEl('div', { className: 'result-hero-row' }, [
          createEl('span', {
            className: `result-price${isBest ? ' is-cheapest-price' : ''}`,
            text: formatYen(m.totalCost)
          }),
          createEl('span', { className: 'result-name', text: m.name })
        ])
      ];

      if (idx > 0) {
        mainChildren.push(
          createEl('div', {
            className: 'result-diff-line',
            text: diff === 0 ? '1位と同額' : `1位より${formatYen(diff)}高い`
          })
        );
      }

      mainChildren.push(
        createEl('div', {
          className: 'result-carrier',
          text: `${m.carrier}・${m.anon ? '匿名' : '非匿名'}・${m.track ? '追跡あり' : '追跡なし'}`
        }),
        createEl('div', {
          className: 'result-note',
          text: `${m.note} ／ 発送：${m.place}`
        }),
        createEl('div', { className: 'result-foot-row' }, [
          createEl('span', { className: 'result-breakdown', text: boxText }),
          createEl('a', {
            className: 'result-profit-link',
            text: '利益計算 →',
            attrs: {
              href: buildProfitCalcUrl(m),
              'aria-label': `${pf.name} ${m.name}の送料で利益計算する`
            }
          })
        ])
      );

      const item = createEl(
        'article',
        { className: `result-item${isBest ? ' is-cheapest' : ''}` },
        [createEl('div', { className: 'result-main' }, mainChildren)]
      );

      elList.appendChild(item);
    });

    if (matched.length > INITIAL_VISIBLE_COUNT) {
      const remaining = matched.length - INITIAL_VISIBLE_COUNT;
      const label = state.showAllResults
        ? `上位${INITIAL_VISIBLE_COUNT}件のみ表示に戻す`
        : `すべて表示（残り${remaining}件）`;

      elShowMoreWrap.appendChild(
        createEl('button', {
          className: 'show-more-btn',
          attrs: {
            type: 'button',
            'aria-expanded': state.showAllResults ? 'true' : 'false'
          },
          text: label,
          onClick: () => {
            state.showAllResults = !state.showAllResults;
            render();
          }
        })
      );
    }

    observeFirstCard();
  }

  function applyStickyBarVisibility(visible) {
    if (!elMobileStickyBar) return;
    elMobileStickyBar.classList.toggle('is-hidden', !visible);
    elMobileStickyBar.setAttribute('aria-hidden', String(!visible));
    const btn = elMobileStickyBar.querySelector
      ? elMobileStickyBar.querySelector('.sticky-bar-btn')
      : null;
    if (btn) {
      btn.tabIndex = visible ? 0 : -1;
    }
  }

  function updateStickyArrowButton() {
    if (!elMobileStickyBar || !elMobileStickyBar.querySelector) return;
    const btn = elMobileStickyBar.querySelector('.sticky-bar-btn');
    if (!btn) return;
    const text = btn.textContent || '';
    if (text.startsWith('比較を見る')) {
      btn.textContent = firstCardAboveViewport ? '比較を見る ↑' : '比較を見る ↓';
    }
  }

  function clearFirstCardObserver() {
    if (firstCardObserver) {
      firstCardObserver.disconnect();
    }
    firstCardVisible = false;
    firstCardAboveViewport = false;
  }

  function observeFirstCard() {
    if (!elMobileStickyBar || typeof window.IntersectionObserver !== 'function') return;
    if (!firstCardObserver) {
      firstCardObserver = new window.IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            firstCardVisible = Boolean(entry.isIntersecting);
            firstCardAboveViewport =
              !entry.isIntersecting &&
              Boolean(entry.boundingClientRect && entry.boundingClientRect.top < 0);
            applyStickyBarVisibility(shouldShowStickyBar());
            updateStickyArrowButton();
          }
        },
        { threshold: 0.05 }
      );
    } else {
      firstCardObserver.disconnect();
    }
    const bestCard =
      elList && elList.querySelector ? elList.querySelector('.is-cheapest') : null;
    if (bestCard) {
      firstCardObserver.observe(bestCard);
    } else {
      firstCardVisible = false;
      firstCardAboveViewport = false;
      applyStickyBarVisibility(shouldShowStickyBar());
    }
  }

  function renderMobileStickyBar(status, best, hitCount, runnerUp, tiedCount = 1) {
    if (!elMobileStickyBar) return;
    clearEl(elMobileStickyBar);
    const isWarning = status === 'invalid' || status === 'empty';
    elMobileStickyBar.classList.toggle('is-deficit', isWarning);

    const info = createEl('div', { className: 'sticky-bar-info' });
    if (status === 'invalid') {
      info.appendChild(
        createEl('div', {
          className: 'sticky-bar-label sticky-bar-label-deficit',
          text: '入力値エラー'
        })
      );
      info.appendChild(
        createEl('div', {
          className: 'sticky-bar-error',
          text: 'サイズ・重さの入力値を確認してください'
        })
      );
      const btn = createEl('button', {
        className: 'sticky-bar-btn',
        text: '入力欄へ',
        attrs: { type: 'button' },
        onClick: () => scrollToElementAccessible(elLength, elLength)
      });
      elMobileStickyBar.appendChild(info);
      elMobileStickyBar.appendChild(btn);
      applyStickyBarVisibility(shouldShowStickyBar());
      return;
    }

    if (status === 'empty' || !best) {
      info.appendChild(
        createEl('div', {
          className: 'sticky-bar-label sticky-bar-label-deficit',
          text: '該当なし（0件）'
        })
      );
      info.appendChild(
        createEl('div', {
          className: 'sticky-bar-error',
          text: '規格内の配送方法がありません'
        })
      );
      const btn = createEl('button', {
        className: 'sticky-bar-btn',
        text: '条件を見る',
        attrs: { type: 'button' },
        onClick: () => scrollToElementAccessible(elBest, elLength)
      });
      elMobileStickyBar.appendChild(info);
      elMobileStickyBar.appendChild(btn);
      applyStickyBarVisibility(shouldShowStickyBar());
      return;
    }

    const isTiedBest = tiedCount > 1;
    const labelLine = createEl('div', { className: 'sticky-bar-label' }, [
      createEl('span', {
        className: 'sticky-bar-platform',
        text: isTiedBest ? `${PLATFORMS[best.platform].name}他` : PLATFORMS[best.platform].name
      }),
      createEl('span', { text: isTiedBest ? `同額最安（${tiedCount}件）` : '最安' })
    ]);

    const valueRow = createEl('div', { className: 'sticky-bar-value-row' }, [
      createEl('span', { className: 'sticky-bar-value', text: formatYen(best.totalCost) }),
      createEl('span', {
        className: 'sticky-bar-subcount',
        text: `（他${Math.max(0, hitCount - 1)}件）`
      })
    ]);

    info.appendChild(labelLine);
    info.appendChild(valueRow);

    if (runnerUp) {
      const isTiedRunnerUp = runnerUp.totalCost === best.totalCost;
      info.appendChild(
        createEl('div', {
          className: 'sticky-bar-runnerup',
          text: isTiedRunnerUp
            ? `同額：${getShortPlatformName(runnerUp.platform)} ${formatYen(runnerUp.totalCost)}`
            : `2位：${getShortPlatformName(runnerUp.platform)} ${formatYen(runnerUp.totalCost)}`
        })
      );
    }

    const btn = createEl('button', {
      className: 'sticky-bar-btn',
      text: firstCardAboveViewport ? '比較を見る ↑' : '比較を見る ↓',
      attrs: { type: 'button' },
      onClick: () => scrollToElementAccessible(elResultsSection || elList, elResultsHeading)
    });
    elMobileStickyBar.appendChild(info);
    elMobileStickyBar.appendChild(btn);
    applyStickyBarVisibility(shouldShowStickyBar());
  }

  function updateAdvancedSummaryMeta(sumText) {
    if (!elAdvancedSummaryMeta) return;
    const parts = [];
    if (sumText) {
      parts.push(`計${sumText}cm`);
    }
    parts.push(state.includeBox ? '資材込' : '送料のみ');
    parts.push(state.anonOnly ? '匿名' : '非匿名含');
    if (state.includeEco) {
      parts.push('エコ便');
    }
    elAdvancedSummaryMeta.textContent = parts.join('・');
  }

  function render() {
    const l = validateDimension(state.length);
    const w = validateDimension(state.width);
    const h = validateDimension(state.height);
    const g = validateWeight(state.weight);

    elLength.setAttribute('aria-invalid', l === null ? 'true' : 'false');
    elWidth.setAttribute('aria-invalid', w === null ? 'true' : 'false');
    elHeight.setAttribute('aria-invalid', h === null ? 'true' : 'false');
    elWeight.setAttribute('aria-invalid', g === null ? 'true' : 'false');

    syncPressedStates(l, w, h, g);

    if (l === null || w === null || h === null || g === null) {
      state.lastBest = null;
      elDimSum.textContent = '-';
      elWeightKg.textContent = '-';
      updateAdvancedSummaryMeta(null);
      elCount.textContent = '(0件)';
      elCopyBtn.disabled = true;

      clearEl(elSaving);
      elSaving.hidden = true;
      clearEl(elList);
      clearEl(elShowMoreWrap);
      clearFirstCardObserver();

      setStatusAlert(
        createEl('div', { className: 'alert-card alert-warning', attrs: { role: 'alert' } }, [
          createEl('p', { className: 'alert-title', text: '入力値を確認してください' }),
          createEl('p', {
            className: 'alert-desc',
            text: '縦・横・厚さ（0.1〜200cm）、重さ（1〜30,000g）に正しい数値を入力してください。'
          })
        ])
      );
      renderMobileStickyBar('invalid', null, 0, null);
      return;
    }

    const sum = l + w + h;
    const sumText = sum.toFixed(1).replace(/\.0$/, '');
    elDimSum.textContent = sumText;
    elWeightKg.textContent = (g / 1000).toFixed(2).replace(/\.?0+$/, '') || '0';
    updateAdvancedSummaryMeta(sumText);

    const matched = METHODS.filter((m) => {
      if (!filterByPlatformAndOptions(m, state)) return false;
      return fitsMethod(m, l, w, h, g);
    }).map((m) => ({
      ...m,
      totalCost: getEffectiveCost(m)
    }));

    matched.sort((a, b) => a.totalCost - b.totalCost || a.fee - b.fee);
    elCount.textContent = `(${matched.length}件ヒット)`;

    if (matched.length === 0) {
      state.lastBest = null;
      elCopyBtn.disabled = true;
      clearEl(elList);
      clearEl(elShowMoreWrap);
      clearFirstCardObserver();
      renderEmptyState(l, w, h, g);
      renderMobileStickyBar('empty', null, 0, null);
      return;
    }

    const best = matched[0];
    state.lastBest = best;
    elCopyBtn.disabled = false;

    const tiedBestItems = matched.filter((m) => m.totalCost === best.totalCost);
    const stickyRunnerUp =
      tiedBestItems.length > 1
        ? matched.find(
            (m, i) => i > 0 && m.totalCost === best.totalCost && m.platform !== best.platform
          ) || matched[1] || null
        : matched[1] || null;

    setStatusAlert(null);
    const advices = findSavingAdvices(l, w, h, g, best.totalCost);
    renderSavingBanner(advices);
    renderResultsList(matched, best.totalCost, tiedBestItems.length);
    renderMobileStickyBar('ok', best, matched.length, stickyRunnerUp, tiedBestItems.length);
  }

  // --- Toast & Clipboard ---
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('is-visible');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      elToast.classList.remove('is-visible');
    }, 2200);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('最安結果をコピーしました');
    } catch (_e) {
      showToast('コピーに失敗しました');
    }
    document.body.removeChild(ta);
  }

  // --- Event Listeners ---
  platformButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPlatform = btn.dataset.platform;
      if (!ALLOWED_PLATFORMS.has(nextPlatform)) return;
      markUserEdited();
      state.platform = nextPlatform;
      state.showAllResults = false;
      persistPreferences();
      render();
    });
  });

  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      if (!Object.prototype.hasOwnProperty.call(PRESETS, key)) return;
      markUserEdited();
      const p = PRESETS[key];
      state.length = p.l;
      state.width = p.w;
      state.height = p.h;
      state.weight = p.g;
      state.showAllResults = false;
      syncInputsFromState();
      persistPreferences();
      render();
    });
  });

  thicknessButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.thickness);
      if (!ALLOWED_THICKNESS.has(val)) return;
      markUserEdited();
      state.height = val;
      elHeight.value = val;
      state.showAllResults = false;
      persistPreferences();
      render();
    });
  });

  elResetBtn.addEventListener('click', () => {
    state.platform = DEFAULTS.platform;
    state.length = DEFAULTS.length;
    state.width = DEFAULTS.width;
    state.height = DEFAULTS.height;
    state.weight = DEFAULTS.weight;
    state.includeBox = DEFAULTS.includeBox;
    state.anonOnly = DEFAULTS.anonOnly;
    state.includeEco = DEFAULTS.includeEco;
    state.showAllResults = false;
    isSampleValue = true;
    syncSampleBadge();
    syncInputsFromState();
    persistPreferences();
    render();
    showToast('入力条件を初期値にリセットしました');
  });

  [
    [elLength, 'length'],
    [elWidth, 'width'],
    [elHeight, 'height'],
    [elWeight, 'weight']
  ].forEach(([el, key]) => {
    el.addEventListener('focus', () => {
      if (typeof el.select === 'function') {
        setTimeout(() => {
          if (typeof el.select === 'function') el.select();
        }, 0);
      }
    });
    el.addEventListener('mouseup', (e) => {
      if (e && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
    });
    el.addEventListener('input', () => {
      markUserEdited();
      state[key] = normalizeNumberInput(el.value);
      state.showAllResults = false;
      persistPreferences();
      render();
    });
  });

  elIncludeBox.addEventListener('change', () => {
    markUserEdited();
    state.includeBox = Boolean(elIncludeBox.checked);
    persistPreferences();
    render();
  });

  elAnonOnly.addEventListener('change', () => {
    markUserEdited();
    state.anonOnly = Boolean(elAnonOnly.checked);
    state.showAllResults = false;
    persistPreferences();
    render();
  });

  elIncludeEco.addEventListener('change', () => {
    markUserEdited();
    state.includeEco = Boolean(elIncludeEco.checked);
    state.showAllResults = false;
    persistPreferences();
    render();
  });

  elSavePrefs.addEventListener('change', () => {
    state.savePrefs = Boolean(elSavePrefs.checked);
    persistPreferences();
    showToast(state.savePrefs ? '入力条件の保存をONにしました' : '保存データを削除しOFFにしました');
  });

  elToggleTableBtn.addEventListener('click', () => {
    const isExpanded = elToggleTableBtn.getAttribute('aria-expanded') === 'true';
    const nextExpanded = !isExpanded;
    elToggleTableBtn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
    elRateTablePanel.hidden = !nextExpanded;
  });

  faqButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const panelId = btn.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;
      if (!panel) return;
      const isExpanded = btn.getAttribute('aria-expanded') === 'true';
      const nextExpanded = !isExpanded;
      btn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
      panel.hidden = !nextExpanded;
    });
  });

  if (elCloseAdvancedBtn && elAdvancedOptions) {
    elCloseAdvancedBtn.addEventListener('click', () => {
      elAdvancedOptions.open = false;
      const summaryEl = elAdvancedOptions.querySelector
        ? elAdvancedOptions.querySelector('.advanced-summary')
        : null;
      if (summaryEl && typeof summaryEl.focus === 'function') {
        summaryEl.focus();
      }
    });
  }

  elCopyBtn.addEventListener('click', () => {
    if (!state.lastBest) {
      showToast('コピーできる結果がありません');
      return;
    }
    const l = validateDimension(state.length);
    const w = validateDimension(state.width);
    const h = validateDimension(state.height);
    const g = validateWeight(state.weight);
    if (l === null || w === null || h === null || g === null) {
      showToast('コピーできる結果がありません');
      return;
    }

    const b = state.lastBest;
    const pName = PLATFORMS[b.platform].name;
    const text = `【フリマ送料最安結果】サイズ ${l}×${w}×${h}cm / ${g}g → ${pName}「${b.name}」${formatYen(b.totalCost)}（送料${formatYen(b.fee)}${b.boxFee > 0 ? '＋' + b.boxNote : ''}）`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast('最安結果をコピーしました'))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  });

  // --- Initial Boot ---
  loadSavedPreferences();
  syncSampleBadge();
  syncInputsFromState();
  render();
})();
