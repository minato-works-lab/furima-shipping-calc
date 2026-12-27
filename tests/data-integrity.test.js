'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadShippingData() {
  const code = fs.readFileSync(path.join(ROOT, 'data', 'shipping-rates.js'), 'utf8');
  const ctx = { window: {} };
  ctx.globalThis = ctx.window;
  vm.runInNewContext(code, ctx);
  return ctx.window.FURIMA_DATA;
}

test('shipping-rates.js: schema and data integrity', () => {
  const data = loadShippingData();
  assert.ok(data, 'FURIMA_DATA should be defined');
  assert.ok(Object.isFrozen(data), 'FURIMA_DATA should be frozen');

  assert.deepEqual(Object.keys(data.PLATFORMS).sort(), ['common', 'mercari', 'rakuma', 'yahoo']);
  assert.deepEqual(Object.keys(data.PRESETS).sort(), ['book', 'card', 'cosme', 'large', 'shirt', 'shoes']);
  assert.deepEqual([...data.THICKNESS_QUICK_VALUES], [1, 2, 3, 5, 7]);

  assert.equal(data.METHODS.length, 76, 'Expected 76 official shipping methods');

  const ids = new Set();
  for (const m of data.METHODS) {
    assert.equal(typeof m.id, 'string');
    assert.ok(m.id.length > 0);
    assert.ok(!ids.has(m.id), `Duplicate method id: ${m.id}`);
    ids.add(m.id);

    assert.ok(Object.prototype.hasOwnProperty.call(data.PLATFORMS, m.platform), `Invalid platform: ${m.platform}`);
    assert.equal(typeof m.carrier, 'string');
    assert.equal(typeof m.name, 'string');
    assert.equal(typeof m.anon, 'boolean');
    assert.equal(typeof m.track, 'boolean');
    assert.equal(typeof m.place, 'string');
    assert.equal(typeof m.note, 'string');
    assert.equal(typeof m.boxNote, 'string');

    for (const field of ['fee', 'boxFee', 'maxL', 'maxW', 'maxH', 'maxSum', 'maxWeight']) {
      assert.ok(Number.isFinite(m[field]) && m[field] >= 0, `${m.id}.${field} must be finite >= 0`);
    }
  }
});

test('shipping-rates.js: verified official rates spot checks (2026-12-28)', () => {
  const { METHODS } = loadShippingData();
  const byId = Object.fromEntries(METHODS.map((m) => [m.id, m]));

  assert.equal(byId.m_post_mini.fee, 160);
  assert.equal(byId.m_post_mini.boxFee, 20);
  assert.equal(byId.m_nekopos.fee, 210);
  assert.equal(byId.m_eco.fee, 730);
  assert.equal(byId.m_eco.isEco, true);

  assert.equal(byId.r_post_mini.fee, 150);
  assert.equal(byId.r_post_seal.fee, 175);
  assert.equal(byId.r_yuplus.fee, 380);
  assert.equal(byId.r_tak60.fee, 650);

  assert.equal(byId.y_post_mini.fee, 160);
  assert.equal(byId.y_nekopos.fee, 210);
  assert.equal(byId.y_post_seal.fee, 210);
  assert.equal(byId.y_yuplus.fee, 410);
  assert.equal(byId.y_compact.fee, 500);
  assert.equal(byId.y_compact_thin.fee, 500);
  assert.equal(byId.y_tak60.fee, 750);
  assert.equal(byId.y_tak80.fee, 880);
  assert.equal(byId.y_yup80.fee, 850);
  assert.equal(byId.y_tak100.fee, 1080);
  assert.equal(byId.y_tak120.fee, 1230);
  assert.equal(byId.y_yup120.fee, 1200);
  assert.equal(byId.y_tak140.fee, 1430);
  assert.equal(byId.y_tak160.fee, 1730);
  assert.equal(byId.y_tak180.fee, 2200);
  assert.equal(byId.y_tak200.fee, 2600);

  assert.equal(byId.c_teikei.fee, 110);
  assert.equal(byId.c_teikei.anon, false);
  assert.equal(byId.c_clickpost.fee, 185);
  assert.equal(byId.c_letterpack_l.fee, 430);
  assert.equal(byId.c_letterpack_p.fee, 600);
});

test('index.html: required meta tags, security, SEO, and preserved constraints', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  // 1. GSC verification tag
  assert.ok(
    html.includes('<meta name="google-site-verification" content="q5-9e9ZIeL9qII5chOtDqOf5WzGTGsuzAVTVW-B_Khg" />'),
    'GSC verification meta tag must be preserved'
  );

  // 2. No Tailwind CDN or external script tags
  assert.ok(!html.includes('cdn.tailwindcss.com'), 'Tailwind CDN must be removed');
  const scriptSrcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scriptSrcs, [
    'https://www.googletagmanager.com/gtm.js?id=GTM-KCWZ9M5N',
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8892239425269161',
    './data/shipping-rates.js',
    './assets/js/app.js'
  ]);

  // 3. CSP & referrer meta
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'), 'CSP meta tag should be present');
  assert.ok(
    html.includes('frame-src https://www.googletagmanager.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com https://ep2.adtrafficquality.google;'),
    'CSP must allow minimal GTM and AdSense frame-src'
  );
  for (const domain of [
    'https://pagead2.googlesyndication.com',
    'https://adservice.google.com',
    'https://tpc.googlesyndication.com',
    'https://googleads.g.doubleclick.net',
    'https://www.google.com',
    'https://ep1.adtrafficquality.google',
    'https://ep2.adtrafficquality.google',
    'https://csi.gstatic.com'
  ]) {
    assert.ok(html.includes(domain), `CSP missing AdSense domain ${domain}`);
  }
  assert.ok(html.includes('name="referrer" content="strict-origin-when-cross-origin"'));
  assert.ok(
    html.includes('<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-KCWZ9M5N" height="0" width="0" class="gtm-noscript" title="Google Tag Manager"></iframe></noscript>'),
    'GTM noscript iframe must use class="gtm-noscript" without inline style'
  );

  // 4. JSON-LD valid & matches FAQ count
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'JSON-LD script should exist');
  const ld = JSON.parse(ldMatch[1]);
  assert.equal(ld['@graph'].length, 2);
  assert.equal(ld['@graph'][0]['@type'], 'WebApplication');
  assert.equal(ld['@graph'][1]['@type'], 'FAQPage');
  assert.equal(ld['@graph'][1].mainEntity.length, 6);

  const faqTriggerCount = (html.match(/class="faq-trigger"/g) || []).length;
  assert.equal(faqTriggerCount, 6);

  // 5. Affiliate 10 links with rel="noopener noreferrer sponsored"
  const affMatches = [...html.matchAll(/<a\s+href="(https:\/\/(?:link\.amazon|a\.r10\.to)\/[^"]+)"([^>]*)>/g)];
  assert.equal(affMatches.length, 10, 'Must preserve all 10 affiliate links');
  for (const [, href, attrs] of affMatches) {
    assert.ok(attrs.includes('target="_blank"'), `Missing target="_blank" on ${href}`);
    assert.ok(attrs.includes('rel="noopener noreferrer sponsored"'), `Missing sponsored rel on ${href}`);
  }
  assert.ok(html.includes('PR</span>'), 'PR badge must be present');

  // 6. Official source 7 links with rel="noopener noreferrer"
  const expectedSourceUrls = [
    'https://jp-news.mercari.com/contents/1882',
    'https://help.jp.mercari.com/guide/articles/177/',
    'https://help.jp.mercari.com/guide/articles/1487/',
    'https://faq.fril.jp/hc/ja/articles/39120692440589-%E3%81%8B%E3%82%93%E3%81%9F%E3%82%93%E3%83%A9%E3%82%AF%E3%83%9E%E3%83%91%E3%83%83%E3%82%AF-%E6%97%A5%E6%9C%AC%E9%83%B5%E4%BE%BF-%E3%81%AE%E3%81%94%E5%88%A9%E7%94%A8%E6%96%B9%E6%B3%95',
    'https://faq.fril.jp/hc/ja/articles/39120722011405-%E3%81%8B%E3%82%93%E3%81%9F%E3%82%93%E3%83%A9%E3%82%AF%E3%83%9E%E3%83%91%E3%83%83%E3%82%AF-%E3%83%A4%E3%83%9E%E3%83%88%E9%81%8B%E8%BC%B8-%E3%81%AE%E3%81%94%E5%88%A9%E7%94%A8%E6%96%B9%E6%B3%95',
    'https://paypayfleamarket.yahoo.co.jp/contents/shipping',
    'https://auctions.yahoo.co.jp/guide/deliver/'
  ];
  for (const url of expectedSourceUrls) {
    assert.ok(
      html.includes(`href="${url}" target="_blank" rel="noopener noreferrer"`),
      `Official source link missing or attributes altered: ${url}`
    );
  }

  // 7. Operator, contact, portal, X & privacy policy links
  assert.ok(html.includes('Minato Works'));
  assert.ok(html.includes('minato.works.lab@gmail.com'));
  assert.ok(html.includes('https://minato-works-lab.github.io/'), 'Must link to Minato Works portal');
  assert.ok(html.includes('https://minato-works-lab.github.io/furima-template-maker/'), 'Must link to template maker');
  assert.ok(html.includes('出品文作成へ →'), 'Header nav must link to template maker');
  assert.ok(html.includes('https://minato-works-lab.github.io/privacy.html'), 'Must link to privacy policy');
  assert.ok(html.includes('href="https://x.com/minato_work_lab"'), 'Must link to official X account');
  assert.ok(html.includes('id="mobile-sticky-bar"'), 'SP sticky summary bar container must exist');
});

test('static SEO & asset files: favicon.svg, og-image.png, robots.txt, sitemap.xml', () => {
  const svg = fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8');
  assert.ok(svg.includes('<svg'));
  assert.ok(!/<script|onload=|javascript:|foreignObject/i.test(svg), 'SVG must not contain active content');

  const png = fs.readFileSync(path.join(ROOT, 'og-image.png'));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'og-image.png must have valid PNG signature');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.equal(width, 1200);
  assert.equal(height, 630);

  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Sitemap: https://minato-works-lab.github.io/furima-shipping-calc/sitemap.xml'));

  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('<loc>https://minato-works-lab.github.io/furima-shipping-calc/</loc>'));
});
