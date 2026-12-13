(function (global) {
  'use strict';

  const PLATFORMS = {
    mercari: { name: 'メルカリ', badgeClass: 'platform-mercari' },
    rakuma: { name: '楽天ラクマ', badgeClass: 'platform-rakuma' },
    yahoo: { name: 'Yahoo!フリマ', badgeClass: 'platform-yahoo' },
    common: { name: '各社共通', badgeClass: 'platform-common' }
  };

  const PRESETS = {
    card:  { l: 15, w: 10, h: 0.8, g: 30, label: 'トレカ・アクセ' },
    book:  { l: 18, w: 12, h: 2.0, g: 200, label: '文庫本・コミック' },
    shirt: { l: 30, w: 22, h: 2.8, g: 250, label: '薄手の服・Tシャツ' },
    cosme: { l: 20, w: 15, h: 6.0, g: 450, label: 'コスメ・小型雑貨' },
    shoes: { l: 33, w: 22, h: 14.0, g: 1200, label: 'スニーカー・厚手の服' },
    large: { l: 45, w: 35, h: 30.0, g: 4500, label: '小型家電・大きめ荷物' }
  };

  const THICKNESS_QUICK_VALUES = [1, 2, 3, 5, 7];

  const DEFAULTS = {
    platform: 'all',
    length: 20,
    width: 15,
    height: 2.5,
    weight: 250,
    includeBox: true,
    anonOnly: true,
    includeEco: false
  };

  // Verified official rates (2026-12-03)
  // fitRule: maxL, maxW, maxH (sorted desc dimensions), maxSum, maxWeight (g)
  const METHODS = [
    // --- Mercari ---
    { id: 'm_post_mini', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパケットポストmini', fee: 160, boxFee: 20, boxNote: '専用封筒20円', anon: true, track: true, maxL: 21.1, maxW: 16.8, maxH: 3.0, maxSum: 40.9, maxWeight: 2000, place: '郵便ポスト投函', note: '内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）' },
    { id: 'm_nekopos', platform: 'mercari', carrier: 'らくらくメルカリ便', name: 'ネコポス', fee: 210, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 1000, place: 'ヤマト営業所・セブン・ファミマ等', note: '3辺合計60cm・長辺34cm・厚さ3cm・1kg以内' },
    { id: 'm_post_seal', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパケットポスト（シール）', fee: 215, boxFee: 5, boxNote: '専用シール5円', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 2000, place: '郵便ポスト投函', note: '3辺60cm・長辺34cm・ポスト投函可・2kg以内' },
    { id: 'm_yupacket', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパケット', fee: 230, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 1000, place: '郵便局・ローソン等', note: '3辺合計60cm・長辺34cm・厚さ3cm・1kg以内' },
    { id: 'm_post_box', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパケットポスト（専用箱）', fee: 215, boxFee: 65, boxNote: '専用箱65円', anon: true, track: true, maxL: 32.7, maxW: 22.8, maxH: 3.0, maxSum: 58.5, maxWeight: 2000, place: '郵便ポスト投函', note: '専用箱32.7×22.8×3cm・2kg以内' },
    { id: 'm_compact', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便コンパクト（専用BOX）', fee: 450, boxFee: 70, boxNote: '専用BOX70円', anon: true, track: true, maxL: 24.7, maxW: 19.3, maxH: 4.7, maxSum: 48.7, maxWeight: 999999, place: 'ヤマト営業所・セブン・ファミマ等', note: '内寸24.7×19.3×4.7cm・重さ制限なし' },
    { id: 'm_compact_thin', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便コンパクト（薄型BOX）', fee: 450, boxFee: 70, boxNote: '薄型BOX70円', anon: true, track: true, maxL: 33.2, maxW: 24.0, maxH: 1.5, maxSum: 58.7, maxWeight: 999999, place: 'ヤマト営業所・セブン・ファミマ等', note: '内寸33.2×24cm（書類・薄物向け）・重さ制限なし' },
    { id: 'm_yuplus', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパケットプラス', fee: 455, boxFee: 65, boxNote: '専用箱65円', anon: true, track: true, maxL: 24.0, maxW: 17.0, maxH: 7.0, maxSum: 48.0, maxWeight: 2000, place: '郵便局・ローソン等', note: '専用箱24×17×7cm・2kg以内' },
    { id: 'm_eco', platform: 'mercari', carrier: 'エコメルカリ便', name: 'エコメルカリ便（60〜160サイズ）', fee: 730, boxFee: 0, boxNote: '資材自由', anon: true, track: true, isEco: true, maxL: 160, maxW: 160, maxH: 160, maxSum: 160, maxWeight: 10000, place: 'スマリボックス・PUDO等', note: '対象エリアかつ購入者の置き配同意時のみ（スマリ/PUDOは100サイズまで）' },
    { id: 'm_tak60', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 60サイズ', fee: 750, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 60, maxW: 60, maxH: 60, maxSum: 60, maxWeight: 2000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計60cm・2kg以内' },
    { id: 'm_yup60', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 60サイズ', fee: 750, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 60, maxW: 60, maxH: 60, maxSum: 60, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計60cm・25kg以内（重い荷物に有利）' },
    { id: 'm_tak80', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 80サイズ', fee: 850, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 80, maxW: 80, maxH: 80, maxSum: 80, maxWeight: 5000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計80cm・5kg以内' },
    { id: 'm_yup80', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 80サイズ', fee: 870, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 80, maxW: 80, maxH: 80, maxSum: 80, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計80cm・25kg以内' },
    { id: 'm_tak100', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 100サイズ', fee: 1050, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 100, maxW: 100, maxH: 100, maxSum: 100, maxWeight: 10000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計100cm・10kg以内' },
    { id: 'm_yup100', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 100サイズ', fee: 1070, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 100, maxW: 100, maxH: 100, maxSum: 100, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計100cm・25kg以内' },
    { id: 'm_tak120', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 120サイズ', fee: 1200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 120, maxW: 120, maxH: 120, maxSum: 120, maxWeight: 15000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計120cm・15kg以内' },
    { id: 'm_yup120', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 120サイズ', fee: 1200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 120, maxW: 120, maxH: 120, maxSum: 120, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計120cm・25kg以内' },
    { id: 'm_tak140', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 140サイズ', fee: 1450, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 140, maxW: 140, maxH: 140, maxSum: 140, maxWeight: 20000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計140cm・20kg以内' },
    { id: 'm_yup140', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 140サイズ', fee: 1450, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 140, maxW: 140, maxH: 140, maxSum: 140, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計140cm・25kg以内' },
    { id: 'm_tak160', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 160サイズ', fee: 1700, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 160, maxW: 160, maxH: 160, maxSum: 160, maxWeight: 25000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計160cm・25kg以内' },
    { id: 'm_yup160', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 160サイズ', fee: 1700, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 160, maxW: 160, maxH: 160, maxSum: 160, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計160cm・25kg以内' },
    { id: 'm_yup170', platform: 'mercari', carrier: 'ゆうゆうメルカリ便', name: 'ゆうパック 170サイズ', fee: 1900, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 170, maxW: 170, maxH: 170, maxSum: 170, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計170cm・25kg以内' },
    { id: 'm_tak180', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 180サイズ', fee: 2100, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 180, maxW: 180, maxH: 180, maxSum: 180, maxWeight: 30000, place: 'ヤマト営業所・集荷', note: '3辺合計180cm・30kg以内' },
    { id: 'm_tak200', platform: 'mercari', carrier: 'らくらくメルカリ便', name: '宅急便 200サイズ', fee: 2500, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 200, maxW: 200, maxH: 200, maxSum: 200, maxWeight: 30000, place: 'ヤマト営業所・集荷', note: '3辺合計200cm・30kg以内' },

    // --- Rakuten Rakuma ---
    { id: 'r_post_mini', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパケットポストmini', fee: 150, boxFee: 20, boxNote: '専用封筒20円', anon: true, track: true, maxL: 21.1, maxW: 16.8, maxH: 3.0, maxSum: 40.9, maxWeight: 2000, place: '郵便ポスト投函', note: '内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）' },
    { id: 'r_post_seal', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパケットポスト（シール）', fee: 175, boxFee: 5, boxNote: '専用シール5円', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 2000, place: '郵便ポスト投函', note: '3辺60cm・長辺34cm・ポスト投函可・2kg以内' },
    { id: 'r_nekopos', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: 'ネコポス', fee: 200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 1000, place: 'ヤマト営業所・セブン・ファミマ等', note: '3辺合計60cm・長辺34cm・厚さ3cm・1kg以内' },
    { id: 'r_yupacket', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパケット', fee: 200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 1000, place: '郵便局・ローソン等', note: '3辺合計60cm・長辺34cm・厚さ3cm・1kg以内' },
    { id: 'r_post_box', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパケットポスト（専用箱）', fee: 175, boxFee: 65, boxNote: '専用箱65円', anon: true, track: true, maxL: 32.7, maxW: 22.8, maxH: 3.0, maxSum: 58.5, maxWeight: 2000, place: '郵便ポスト投函', note: '専用箱32.7×22.8×3cm・2kg以内' },
    { id: 'r_yuplus', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパケットプラス', fee: 380, boxFee: 65, boxNote: '専用箱65円', anon: true, track: true, maxL: 24.0, maxW: 17.0, maxH: 7.0, maxSum: 48.0, maxWeight: 2000, place: '郵便局・ローソン等', note: '専用箱24×17×7cm・2kg以内' },
    { id: 'r_compact', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便コンパクト（専用BOX）', fee: 430, boxFee: 70, boxNote: '専用BOX70円', anon: true, track: true, maxL: 25.0, maxW: 20.0, maxH: 5.0, maxSum: 50.0, maxWeight: 999999, place: 'ヤマト営業所・コンビニ等', note: '専用BOX25×20×5cm・重さ制限なし' },
    { id: 'r_compact_thin', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便コンパクト（薄型BOX）', fee: 430, boxFee: 70, boxNote: '薄型BOX70円', anon: true, track: true, maxL: 34.0, maxW: 24.8, maxH: 1.5, maxSum: 60.3, maxWeight: 999999, place: 'ヤマト営業所・コンビニ等', note: '薄型BOX34×24.8cm（薄物向け）・重さ制限なし' },
    { id: 'r_tak60', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 60サイズ', fee: 650, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 60, maxW: 60, maxH: 60, maxSum: 60, maxWeight: 2000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計60cm・2kg以内' },
    { id: 'r_yup60', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパック 60サイズ', fee: 700, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 60, maxW: 60, maxH: 60, maxSum: 60, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計60cm・25kg以内' },
    { id: 'r_tak80', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 80サイズ', fee: 750, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 80, maxW: 80, maxH: 80, maxSum: 80, maxWeight: 5000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計80cm・5kg以内' },
    { id: 'r_yup80', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパック 80サイズ', fee: 800, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 80, maxW: 80, maxH: 80, maxSum: 80, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計80cm・25kg以内' },
    { id: 'r_tak100', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 100サイズ', fee: 1050, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 100, maxW: 100, maxH: 100, maxSum: 100, maxWeight: 10000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計100cm・10kg以内' },
    { id: 'r_yup100', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパック 100サイズ', fee: 1150, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 100, maxW: 100, maxH: 100, maxSum: 100, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計100cm・25kg以内' },
    { id: 'r_tak120', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 120サイズ', fee: 1200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 120, maxW: 120, maxH: 120, maxSum: 120, maxWeight: 15000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計120cm・15kg以内' },
    { id: 'r_yup120', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパック 120サイズ', fee: 1350, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 120, maxW: 120, maxH: 120, maxSum: 120, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計120cm・25kg以内' },
    { id: 'r_tak140', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 140サイズ', fee: 1400, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 140, maxW: 140, maxH: 140, maxSum: 140, maxWeight: 20000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計140cm・20kg以内' },
    { id: 'r_tak160', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 160サイズ', fee: 1500, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 160, maxW: 160, maxH: 160, maxSum: 160, maxWeight: 25000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計160cm・25kg以内' },
    { id: 'r_yup170', platform: 'rakuma', carrier: 'かんたんラクマパック(日本郵便)', name: 'ゆうパック 140〜170サイズ', fee: 1500, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 170, maxW: 170, maxH: 170, maxSum: 170, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計170cm・25kg以内（140〜170一律1,500円）' },
    { id: 'r_tak180', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 180サイズ', fee: 2800, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 170, maxW: 170, maxH: 170, maxSum: 180, maxWeight: 30000, place: 'ヤマト営業所のみ', note: '3辺合計180cm・30kg以内' },
    { id: 'r_tak200', platform: 'rakuma', carrier: 'かんたんラクマパック(ヤマト)', name: '宅急便 200サイズ', fee: 3350, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 170, maxW: 170, maxH: 170, maxSum: 200, maxWeight: 30000, place: 'ヤマト営業所のみ', note: '3辺合計200cm・30kg以内' },

    // --- Yahoo! Flea Market (Seller pays) ---
    { id: 'y_post_mini', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパケットポストmini', fee: 160, boxFee: 20, boxNote: '専用封筒20円', anon: true, track: true, maxL: 21.1, maxW: 16.8, maxH: 3.0, maxSum: 40.9, maxWeight: 2000, place: '郵便ポスト投函', note: '内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）' },
    { id: 'y_nekopos', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: 'ネコポス', fee: 210, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 1000, place: 'ヤマト営業所・セブン・ファミマ等', note: '3辺合計60cm・長辺34cm・厚さ3cm・1kg以内' },
    { id: 'y_post_seal', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパケットポスト（シール）', fee: 210, boxFee: 5, boxNote: '専用シール5円', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 2000, place: '郵便ポスト投函', note: '3辺60cm・長辺34cm・ポスト投函可・2kg以内' },
    { id: 'y_yupacket', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパケット', fee: 215, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 34.0, maxW: 26.0, maxH: 3.0, maxSum: 60.0, maxWeight: 1000, place: '郵便局・ローソン等', note: '3辺合計60cm・長辺34cm・厚さ3cm・1kg以内' },
    { id: 'y_post_box', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパケットポスト（専用箱）', fee: 210, boxFee: 65, boxNote: '専用箱65円', anon: true, track: true, maxL: 32.7, maxW: 22.8, maxH: 3.0, maxSum: 58.5, maxWeight: 2000, place: '郵便ポスト投函', note: '専用箱32.7×22.8×3cm・2kg以内' },
    { id: 'y_yuplus', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパケットプラス', fee: 410, boxFee: 65, boxNote: '専用箱65円', anon: true, track: true, maxL: 24.0, maxW: 17.0, maxH: 7.0, maxSum: 48.0, maxWeight: 2000, place: '郵便局・ローソン等', note: '専用箱24×17×7cm・2kg以内' },
    { id: 'y_compact', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便コンパクト（EAZY・専用BOX）', fee: 490, boxFee: 70, boxNote: '専用BOX70円', anon: true, track: true, maxL: 25.0, maxW: 20.0, maxH: 5.0, maxSum: 50.0, maxWeight: 999999, place: 'ヤマト営業所・コンビニ等', note: '専用BOX25×20×5cm・重さ制限なし' },
    { id: 'y_compact_thin', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便コンパクト（EAZY・薄型BOX）', fee: 490, boxFee: 70, boxNote: '薄型BOX70円', anon: true, track: true, maxL: 34.0, maxW: 24.8, maxH: 1.5, maxSum: 60.3, maxWeight: 999999, place: 'ヤマト営業所・コンビニ等', note: '薄型BOX34×24.8cm・重さ制限なし' },
    { id: 'y_tak60', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 60サイズ', fee: 750, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 60, maxW: 60, maxH: 60, maxSum: 60, maxWeight: 2000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計60cm・2kg以内' },
    { id: 'y_yup60', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 60サイズ', fee: 750, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 60, maxW: 60, maxH: 60, maxSum: 60, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計60cm・25kg以内' },
    { id: 'y_tak80', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 80サイズ', fee: 850, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 80, maxW: 80, maxH: 80, maxSum: 80, maxWeight: 5000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計80cm・5kg以内' },
    { id: 'y_yup80', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 80サイズ', fee: 850, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 80, maxW: 80, maxH: 80, maxSum: 80, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計80cm・25kg以内' },
    { id: 'y_tak100', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 100サイズ', fee: 1050, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 100, maxW: 100, maxH: 100, maxSum: 100, maxWeight: 10000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計100cm・10kg以内' },
    { id: 'y_yup100', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 100サイズ', fee: 1050, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 100, maxW: 100, maxH: 100, maxSum: 100, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計100cm・25kg以内' },
    { id: 'y_tak120', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 120サイズ', fee: 1200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 120, maxW: 120, maxH: 120, maxSum: 120, maxWeight: 15000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計120cm・15kg以内' },
    { id: 'y_yup120', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 120サイズ', fee: 1200, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 120, maxW: 120, maxH: 120, maxSum: 120, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計120cm・25kg以内' },
    { id: 'y_tak140', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 140サイズ', fee: 1400, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 140, maxW: 140, maxH: 140, maxSum: 140, maxWeight: 20000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計140cm・20kg以内' },
    { id: 'y_yup140', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 140サイズ', fee: 1400, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 140, maxW: 140, maxH: 140, maxSum: 140, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計140cm・25kg以内' },
    { id: 'y_tak160', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 160サイズ', fee: 1700, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 160, maxW: 160, maxH: 160, maxSum: 160, maxWeight: 25000, place: 'ヤマト営業所・コンビニ等', note: '3辺合計160cm・25kg以内' },
    { id: 'y_yup160', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 160サイズ', fee: 1700, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 160, maxW: 160, maxH: 160, maxSum: 160, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計160cm・25kg以内' },
    { id: 'y_yup170', platform: 'yahoo', carrier: 'おてがる配送(日本郵便)', name: 'ゆうパック 170サイズ', fee: 1900, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 170, maxW: 170, maxH: 170, maxSum: 170, maxWeight: 25000, place: '郵便局・ローソン等', note: '3辺合計170cm・25kg以内' },
    { id: 'y_tak180', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 180サイズ', fee: 2100, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 180, maxW: 180, maxH: 180, maxSum: 180, maxWeight: 30000, place: 'ヤマト営業所・集荷', note: '3辺合計180cm・30kg以内' },
    { id: 'y_tak200', platform: 'yahoo', carrier: 'おてがる配送(ヤマト)', name: '宅急便(EAZY) 200サイズ', fee: 2500, boxFee: 0, boxNote: '資材自由', anon: true, track: true, maxL: 200, maxW: 200, maxH: 200, maxSum: 200, maxWeight: 30000, place: 'ヤマト営業所・集荷', note: '3辺合計200cm・30kg以内' },

    // --- Common Non-Anonymous Options ---
    { id: 'c_teikei', platform: 'common', carrier: '日本郵便', name: '定形郵便（50g以内）', fee: 110, boxFee: 0, boxNote: '封筒自由', anon: false, track: false, maxL: 23.5, maxW: 12.0, maxH: 1.0, maxSum: 36.5, maxWeight: 50, place: '郵便ポスト・郵便局', note: '23.5×12×1cm・50g以内（追跡・匿名なし）' },
    { id: 'c_teikeigai_50', platform: 'common', carrier: '日本郵便', name: '定形外郵便 規格内（50g以内）', fee: 140, boxFee: 0, boxNote: '資材自由', anon: false, track: false, maxL: 34.0, maxW: 25.0, maxH: 3.0, maxSum: 62.0, maxWeight: 50, place: '郵便ポスト・郵便局', note: '34×25×3cm・50g以内（追跡・匿名なし）' },
    { id: 'c_teikeigai_100', platform: 'common', carrier: '日本郵便', name: '定形外郵便 規格内（100g以内）', fee: 180, boxFee: 0, boxNote: '資材自由', anon: false, track: false, maxL: 34.0, maxW: 25.0, maxH: 3.0, maxSum: 62.0, maxWeight: 100, place: '郵便ポスト・郵便局', note: '34×25×3cm・100g以内（追跡・匿名なし）' },
    { id: 'c_clickpost', platform: 'common', carrier: '日本郵便', name: 'クリックポスト', fee: 185, boxFee: 0, boxNote: '宛名印刷要', anon: false, track: true, maxL: 34.0, maxW: 25.0, maxH: 3.0, maxSum: 62.0, maxWeight: 1000, place: '郵便ポスト・郵便局', note: '34×25×3cm・1kg以内（追跡あり・非匿名）' },
    { id: 'c_smartletter', platform: 'common', carrier: '日本郵便', name: 'スマートレター', fee: 210, boxFee: 0, boxNote: '専用封筒込', anon: false, track: false, maxL: 25.0, maxW: 17.0, maxH: 2.0, maxSum: 44.0, maxWeight: 1000, place: '郵便ポスト・郵便局', note: 'A5専用封筒・厚さ2cm・1kg以内（追跡なし）' },
    { id: 'c_koneko', platform: 'common', carrier: 'ヤマト運輸', name: 'こねこ便420', fee: 420, boxFee: 0, boxNote: '専用封筒込', anon: false, track: true, maxL: 34.0, maxW: 24.8, maxH: 3.0, maxSum: 61.8, maxWeight: 999999, place: 'ヤマト営業所・集荷', note: 'A4専用封筒・厚さ3cm・重さ制限なし（追跡あり）' },
    { id: 'c_letterpack_l', platform: 'common', carrier: '日本郵便', name: 'レターパックライト', fee: 430, boxFee: 0, boxNote: '専用封筒込', anon: false, track: true, maxL: 34.0, maxW: 24.8, maxH: 3.0, maxSum: 61.8, maxWeight: 4000, place: '郵便ポスト・郵便局', note: '34×24.8×3cm・4kg以内（追跡あり・非匿名）' },
    { id: 'c_letterpack_p', platform: 'common', carrier: '日本郵便', name: 'レターパックプラス', fee: 600, boxFee: 0, boxNote: '専用封筒込', anon: false, track: true, maxL: 34.0, maxW: 24.8, maxH: 15.0, maxSum: 73.8, maxWeight: 4000, place: '郵便ポスト・郵便局', note: '34×24.8cm・厚さ制限なし(封が閉まる範囲)・4kg以内' }
  ];

  global.FURIMA_DATA = Object.freeze({
    PLATFORMS,
    PRESETS,
    THICKNESS_QUICK_VALUES,
    DEFAULTS,
    METHODS
  });
})(typeof window !== 'undefined' ? window : globalThis);
