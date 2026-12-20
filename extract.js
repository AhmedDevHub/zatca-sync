/* ZATCA sync — reading the documents he already has.
   PDFs are parsed in the browser (no upload, no server): text is pulled out with
   pdf.js and matched to fields. Images are shown for manual transcription. */
(function () {
  'use strict';

  var PDFJS = null;
  async function pdfjs() {
    if (PDFJS) return PDFJS;
    PDFJS = await import('./vendor/pdf.min.mjs');
    PDFJS.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
    return PDFJS;
  }

  function norm(s) {
    var t = String(s || '').normalize('NFKC');
    t = t.replace(/[\u200b-\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ');
    t = t.replace(/([\u0627\u0623\u0625\u0622])([\u0623\u0625])(\u0644)/g, '$1$3$2');
    return t.replace(/\s+/g, ' ').trim();
  }
  function isArabic(s) { return /[\u0600-\u06FF]/.test(s); }

  /* every label, pattern, gate, threshold and preparation setting lives in
     config/extraction.json so a certificate redesign is an edit, not a release */
  var CFG = null;
  var DEFAULTS = {
    confidence: { threshold: 0.85, textLayer: 0.99 },
    preprocess: { target: 2200, window: 41, k: 0.12, maxSkew: 6, minRun: 26, upscale: true, denoise: true },
    ocr: { languages: ['ara', 'eng'], digitWhitelist: '0123456789', psm: '6', psmLine: '7', cropScale: 3 },
    labels: [],
    labelPrefixes: '^(VAT|CR|Tax|Contact|Taxpayer|Effective|Address|Name|Customer|Reg\\.|Proof|Original|Expiration|Building|Street|Secondary|District|Postal|City|Short|Kingdom|To Verify)',
    types: {},
    patterns: {},
    gates: { ocrNearChars: 90, fields: {} },
    addressProof: { labels: {}, numeric: [], lengths: {}, requireAgreement: true }
  };
  var CFG_LOADING = null;
  function cfg() {
    var c = CFG || {};
    return {
      confidence: c.confidence || DEFAULTS.confidence,
      preprocess: c.preprocess || DEFAULTS.preprocess,
      ocr: c.ocr || DEFAULTS.ocr,
      labels: (c.labels && c.labels.length) ? c.labels : DEFAULTS.labels,
      labelPrefixes: c.labelPrefixes || DEFAULTS.labelPrefixes,
      types: (c.types && Object.keys(c.types).length) ? c.types : DEFAULTS.types,
      patterns: c.patterns || DEFAULTS.patterns,
      gates: c.gates || DEFAULTS.gates,
      addressProof: c.addressProof || DEFAULTS.addressProof
    };
  }
  function loadConfig() {
    if (CFG) return Promise.resolve(CFG);
    if (CFG_LOADING) return CFG_LOADING;
    CFG_LOADING = fetch(new URL('./config/extraction.json', document.baseURI).href)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) CFG = j; return CFG; })
      .catch(function () { return null; });
    return CFG_LOADING;
  }

  var LABELS = [
    'اسم المكلف', 'اسم التسجيل الضريبي', 'الرقم الضريبي', 'رقم التسجيل الضريبي', 'رقم السجل التجاري',
    'السجل التجاري', 'عنوان المكلف', 'العنوان', 'الرمز البريدي', 'رقم المبنى', 'الرقم الفرعي', 'الحي',
    'المدينة', 'الشارع', 'اسم الشارع', 'العنوان المختصر', 'تاريخ الإصدار', 'تاريخ نفاذ التسجيل',
    'الفترة الضريبية', 'البيانات الأساسية للسجل التجاري', 'صفات الشركة', 'حالة السجل', 'نوع الكيان',
    'اسم', 'رقم الحساب', 'تاريخ التسجيل', 'بيانات صاحب العنوان', 'تفاصيل العنوان'
  ];
  function isLabel(s) {
    var t = norm(s).replace(/[:：]/g, '').trim();
    if (!t) return true;
    var labels = (CFG && CFG.labels && CFG.labels.length) ? CFG.labels : LABELS;
    for (var i = 0; i < labels.length; i++) if (t === labels[i] || t.indexOf(labels[i]) === 0) return true;
    if (new RegExp(cfg().labelPrefixes, 'i').test(t)) return true;
    if (/^[\d\s\/\-\.,:]+$/.test(t)) return true;
    return false;
  }


  /* ---------------- OCR (Tesseract.js, bundled with the app) ---------------- */
  /* One worker for the whole session. The 4 MB core and the two fast models are
     fetched once, then reused for every file, so the second document costs nothing. */
  var tessLoading = null;
  function tessBase() { return new URL('./vendor/tesseract/', document.baseURI).href; }

  function loadTesseract(onStage) {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tessLoading) return tessLoading;
    if (ocrStage) ocrStage('download', 0.03);
    tessLoading = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = tessBase() + 'tesseract.min.js';
      sc.onload = function () { window.Tesseract ? resolve(window.Tesseract) : reject(new Error('tesseract missing')); };
      sc.onerror = function () { tessLoading = null; reject(new Error('tesseract failed to load')); };
      document.head.appendChild(sc);
    });
    return tessLoading;
  }

  var ocrWorker = null, ocrStarting = null, ocrStage = null;

  // tesseract reports its own stages: the model download is not "reading", say so
  function tessLogger(m) {
    if (!ocrStage || !m) return;
    var st = String(m.status || '');
    var pr = typeof m.progress === 'number' ? m.progress : 0;
    if (/loading|initializ|core/i.test(st)) ocrStage('download', pr);
    else if (/recogni/i.test(st)) ocrStage('ocr', pr);
  }

  function ocrWorkerReady(onStage) {
    if (ocrWorker) return Promise.resolve(ocrWorker);
    if (ocrStarting) return ocrStarting;
    ocrStarting = (async function () {
      var T = await loadTesseract(onStage);
      var base = tessBase();
      var w = await T.createWorker(['ara', 'eng'], 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base,
        gzip: true,
        logger: tessLogger
      });
      try { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); } catch (e) {}
      ocrWorker = w;
      return w;
    })();
    return ocrStarting.catch(function (e) { ocrStarting = null; throw e; });
  }

  // start fetching the reader and the models before a file needs them
  function prewarm(onStage) {
    return ocrWorkerReady(onStage).catch(function () { return null; });
  }

  // the worker can only run one page at a time: queue the calls instead of racing them
  var ocrQueue = Promise.resolve();
  function withOcrLock(fn) {
    var run = ocrQueue.then(fn, fn);
    ocrQueue = run.then(function () {}, function () {});
    return run;
  }

  function toCanvas(source, maxSide) {
    return new Promise(function (resolve) {
      var url = typeof source === 'string' ? source : URL.createObjectURL(source);
      var img = new Image();
      img.onload = function () {
        var longSide = Math.max(img.width, img.height);
        var target = maxSide || 1600;
        var scale = longSide > target ? target / longSide : 1;
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.imageSmoothingQuality = 'high';
        // greyscale and a touch of contrast, done by the canvas itself. The old
        // per-pixel JS loop over a 2400 px photo was seconds of frozen UI on a phone.
        try { ctx.filter = 'grayscale(1) contrast(1.12)'; } catch (e) {}
        ctx.drawImage(img, 0, 0, c.width, c.height);
        try { ctx.filter = 'none'; } catch (e) {}
        if (typeof source !== 'string') URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = function () { if (typeof source !== 'string') URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  // one OCR pass on an already prepared canvas
  var lastWords = [];

  async function ocrCanvas(canvas, onStage, psm) {
    if (!canvas) return '';
    return withOcrLock(async function () {
      // claim the progress channel before the worker exists, so the model download
      // is reported as a download and never looks like a frozen "preparing" step
      ocrStage = onStage || null;
      if (ocrStage && !ocrWorker) ocrStage('download', 0.02);
      var w = await ocrWorkerReady();
      try {
        var params = { tessedit_pageseg_mode: psm || cfg().ocr.psm };
        // always set it, even empty: the worker is shared, and a whitelist left over
        // from a digits-only crop would poison the next document
        params.tessedit_char_whitelist = (canvas && canvas._params && canvas._params.whitelist) || '';
        await w.setParameters(params);
        var res = await w.recognize(canvas);
        var data = (res && res.data) || {};
        lastWords = (data.words || []).map(function (wd) {
          return {
            text: wd.text || '',
            confidence: typeof wd.confidence === 'number' ? wd.confidence : 0,
            bbox: wd.bbox || null
          };
        });
        return data.text || '';
      } finally {
        ocrStage = null;
      }
    });
  }

  /* how sure the reader is about this exact string: the mean confidence of the
     words it was assembled from, on the reader's own 0-100 scale */
  function valueConf(value, words) {
    if (!words || !words.length) return 0;
    var clean = function (s) { return String(s || '').replace(/[^\w\u0600-\u06FF]/g, ''); };
    var v = clean(value);
    if (!v) return 0;
    var total = 0, weight = 0;
    for (var i = 0; i < words.length; i++) {
      var w = clean(words[i].text);
      if (!w || w.length > v.length) continue;
      if (v.indexOf(w) < 0) continue;
      total += words[i].confidence * w.length;
      weight += w.length;
    }
    if (!weight) return 0;
    return Math.max(0, Math.min(1, (total / weight) / 100));
  }

  /* digits printed in separate boxes come back as "1 7 4 4 1"; they are one number */
  function joinDigitRuns(t) {
    return String(t || '').replace(/(^|[\s|])(\d(?:\s+\d){2,})(?=$|[\s|])/g, function (m, pre, run) {
      return pre + run.replace(/\s+/g, '');
    });
  }

  function linesFromText(text) {
    return joinDigitRuns(String(text || '')).split(/\r?\n/).map(function (l) { return norm(l); }).filter(Boolean)
      .map(function (l) { return { y: 0, segs: [l], text: l }; });
  }

  function arabicRatio(text) {
    var t = String(text || '');
    var letters = t.replace(/[^\p{L}]/gu, '');
    if (!letters.length) return 0;
    var ar = (letters.match(/[\u0600-\u06FF]/g) || []).length;
    return ar / letters.length;
  }
  function textQuality(text) {
    var t = String(text || '');
    if (t.replace(/\s/g, '').length < 40) return 0;
    return arabicRatio(t);
  }

  async function pdfPageCanvas(file, pageNo, maxSide) {
    var lib = await pdfjs();
    var buf = new Uint8Array(await file.arrayBuffer());
    var doc = await lib.getDocument({ data: buf, isEvalSupported: false, useSystemFonts: true }).promise;
    try {
      if (pageNo > doc.numPages) return null;
      var page = await doc.getPage(pageNo);
      var vp = page.getViewport({ scale: 2 });
      var scale = Math.min(1, (maxSide || 2000) / Math.max(vp.width, vp.height));
      var v = page.getViewport({ scale: 2 * scale });
      var c = document.createElement('canvas');
      c.width = Math.round(v.width);
      c.height = Math.round(v.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      return c;
    } finally {
      try { doc.destroy(); } catch (e) {}
    }
  }

  async function pdfCanvasFromBytes(bytes, maxSide) {
    var lib = await pdfjs();
    var doc = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false, useSystemFonts: true }).promise;
    try {
      var page = await doc.getPage(1);
      var vp = page.getViewport({ scale: 2 });
      var scale = Math.min(1, (maxSide || 1600) / Math.max(vp.width, vp.height));
      var v = page.getViewport({ scale: 2 * scale });
      var c = document.createElement('canvas');
      c.width = Math.round(v.width);
      c.height = Math.round(v.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      return c;
    } finally {
      try { doc.destroy(); } catch (e) {}
    }
  }

  async function pdfOcrPages(file, maxPages, onProgress) {
    var lib = await pdfjs();
    var buf = new Uint8Array(await file.arrayBuffer());
    var doc = await lib.getDocument({ data: buf, isEvalSupported: false, useSystemFonts: true }).promise;
    var total = Math.min(doc.numPages, maxPages || 2);
    var pages = [];
    try {
      for (var i = 1; i <= total; i++) {
        var page = await doc.getPage(i);
        var vp0 = page.getViewport({ scale: 2 });
        var sc = Math.min(1, 1800 / Math.max(vp0.width, vp0.height));
        var v = page.getViewport({ scale: 2 * sc });
        var c = document.createElement('canvas');
        c.width = Math.round(v.width);
        c.height = Math.round(v.height);
        await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
        var txt = await ocrCanvas(c, function (pr, st) {
          if (onProgress) onProgress(((i - 1) + pr) / total, st);
        });
        pages.push(linesFromText(txt));
      }
    } finally {
      try { doc.destroy(); } catch (e) {}
    }
    return pages;
  }

  async function pdfLines(file) {
    var lib = await pdfjs();
    var buf = new Uint8Array(await file.arrayBuffer());
    var doc = await lib.getDocument({ data: buf, isEvalSupported: false, useSystemFonts: true }).promise;
    var pages = [];
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var tc = await page.getTextContent();
      var groups = new Map();
      tc.items.forEach(function (it) {
        if (!it.str || !it.str.trim()) return;
        var y = Math.round(it.transform[5] / 3) * 3;
        if (!groups.has(y)) groups.set(y, []);
        groups.get(y).push({ x: it.transform[4], w: it.width, h: it.height, s: norm(it.str) });
      });
      var ys = Array.from(groups.keys()).sort(function (a, b) { return b - a; });
      var lines = ys.map(function (y) {
        // pdf.js returns items in content-stream order, which for Arabic is the logical
        // reading order; sorting by x would reverse it, so keep the order as given.
        var items = groups.get(y);
        var total = items.reduce(function (n, o) { return n + o.s.length; }, 0);
        var glyphLevel = items.length > 6 && total / items.length < 2.6;
        if (glyphLevel) {
          var vis = items.slice().sort(function (a, b) { return a.x - b.x; });
          var spaceAt = [];
          for (var gi = 0; gi < vis.length - 1; gi++) {
            var cur = vis[gi], nxt = vis[gi + 1];
            var adv = (typeof cur.w === 'number' && cur.w > 0) ? cur.w : (nxt.x - cur.x);
            var gap = nxt.x - (cur.x + adv);
            spaceAt.push(gap > 0.12 * (cur.h || 10));
          }
          var logical = vis.slice().reverse();
          var logicalSpace = spaceAt.slice().reverse();
          var text = '';
          for (var li = 0; li < logical.length; li++) {
            text += logical[li].s;
            if (li < logical.length - 1 && logicalSpace[li]) text += ' ';
          }
          text = text.replace(/[ \t]+/g, ' ').trim();
          return { y: y, segs: [text], text: text };
        }
        var segs = items.map(function (o) { return o.s; });
        return { y: y, segs: segs, text: segs.join(' | ') };
      });
      pages.push(lines);
    }
    try { doc.destroy(); } catch (e) {}
    return pages;
  }

  function allSegments(pages) {
    var out = [];
    pages.forEach(function (lines, pi) {
      lines.forEach(function (ln) {
        ln.segs.forEach(function (s) { out.push({ s: s, page: pi + 1 }); });
      });
    });
    return out;
  }

  function looksLikeMetadata(s) {
    if (/[:：]/.test(s)) return true;
    if (/^(نوع|حالة|صفات|تاريخ|رقم|الفترة|البيانات|إصدار|العنوان|تفاصيل|بيانات)/.test(s.trim())) return true;
    if (/ذات مسؤولية|مسؤولية محدودة|ذاتمسؤولية/.test(s)) return true;
    if (s.length > 70) return true;
    return false;
  }
  function findArabicName(segs) {
    var best = '';
    segs.forEach(function (o) {
      var s = (o.s || '').trim();
      if (!isArabic(s) || isLabel(s) || looksLikeMetadata(s)) return;
      var words = s.split(' ').filter(Boolean);
      if (words.length < 2) return;
      if (/^(شركة|مؤسسة|مصنع|محل)/.test(s) && s.length > best.length) best = s;
    });
    if (!best) {
      segs.forEach(function (o) {
        var s = (o.s || '').trim();
        if (!isArabic(s) || isLabel(s) || looksLikeMetadata(s)) return;
        if (s.split(' ').length >= 3 && s.length > best.length) best = s;
      });
    }
    return best;
  }

  function detectType(text) {
    var t = norm(text).replace(/[ \t]+/g, ' ');
    var types = cfg().types;
    var order = ['vat', 'cr', 'address'];
    for (var k = 0; k < order.length; k++) {
      var list = types[order[k]] || [];
      for (var m = 0; m < list.length; m++) {
        if (list[m] && t.indexOf(list[m]) >= 0) return order[k];
      }
    }
    return 'unknown';
  }

  var memPdfs = {};
  var TYPE_LABEL = { vat: 'شهادة ضريبة القيمة المضافة', cr: 'شهادة السجل التجاري', address: 'إثبات العنوان الوطني', unknown: 'مستند' };

  /* The national address proof prints each digit in its own box and repeats every
     field in Arabic and English. Reading it needs the label as a window rather than
     a strict neighbour, and the short address is the anchor: its last four digits
     are the building number. */
  function addressProof(text, words) {
    var t = norm(text);
    var out = [];
    var LABEL_WORDS = /الرقم|الفرعي|الشارع|المبنى|المدينة|الحي|البريدي|المختصر|الاسم|رقم|اسم|تفاصيل|بيانات|صاحب/;
    function emit(key, label, value, source) {
      if (!value) return;
      value = String(value).trim();
      if (!value) return;
      if (LABEL_WORDS.test(value)) return;           // never accept a label as a value
      var c = valueConf(value, words);
      out.push({ scope: 'branch', key: key, label: label, value: value, source: source || 'إثبات العنوان الوطني', confidence: 'ocr', ocr: true, conf: Math.round(c * 100) / 100, lowConf: c < cfg().confidence.threshold });
    }
    function after(enLabel, span) {
      var m = t.match(enLabel);
      if (!m) return '';
      return t.slice(m.index + m[0].length, m.index + m[0].length + (span || 80));
    }
    function digitsRun(win, n) {
      var m = win.match(new RegExp('(?:^|\\s)((?:\\d\\s+){' + (n - 1) + '}\\d)(?:\\s|$)'));
      if (m) return m[1].replace(/\s+/g, '');
      var m2 = win.match(new RegExp('(?:^|\\s)(\\d{' + n + '})(?:\\s|$)'));
      return m2 ? m2[1] : '';
    }
    // short address: four letters then four digits, printed one per box
    var sa = t.match(/\b([A-Za-z])\s+([A-Za-z])\s+([A-Za-z])\s+([A-Za-z])\s+(\d)\s+(\d)\s+(\d)\s+(\d)\b/);
    var short = sa ? (sa[1] + sa[2] + sa[3] + sa[4] + sa[5] + sa[6] + sa[7] + sa[8]).toUpperCase() : '';
    if (short && /^[A-Z]{4}\d{4}$/.test(short)) emit('shortAddress', 'العنوان المختصر', short, 'إثبات العنوان الوطني — العنوان المختصر');
    var building = digitsRun(after(/Building\s*No\.?/i, 60), 4);
    if (!building && short) building = short.slice(4);
    if (building) emit('buildingNumber', 'رقم المبنى', building);
    var secondary = digitsRun(after(/Secondary\s*No\.?/i, 60), 4);
    if (secondary) emit('secondaryNumber', 'الرقم الفرعي', secondary);
    var post = digitsRun(after(/Postal\s*Code/i, 90), 5);
    if (post) emit('postalCode', 'الرمز البريدي', post);
    var cityEn = after(/City/i, 40).match(/([A-Z][A-Za-z]{2,}(?:\s+[A-Z][A-Za-z]+)?)/);
    var cityAr = after(/City/i, 40).match(/([\u0600-\u06FF]{3,}(?:\s+[\u0600-\u06FF]{2,})?)/);
    if (cityAr) emit('city', 'المدينة', cityAr[1]);
    else if (cityEn) emit('city', 'المدينة', cityEn[1]);
    var distAr = after(/District/i, 40).match(/([\u0600-\u06FF]{3,}(?:\s+[\u0600-\u06FF]{2,})?)/);
    if (distAr) emit('district', 'الحي', distAr[1]);
    var streetAr = after(/Street/i, 60).match(/([\u0600-\u06FF]{3,}(?:\s+[\u0600-\u06FF]{2,}){0,4})/);
    if (streetAr && streetAr[1].length > 6) emit('street', 'اسم الشارع', streetAr[1]);
    return out;
  }

  /* ---------- positional reading of a printed form -------------------------
     The national address proof puts every value in its own box, with the label
     far away and the same value printed twice (Arabic side and English side).
     Text-stream proximity cannot read that. This reads by geometry: find the
     band of words carrying the label, take the value box in that band, crop it
     out of the prepared image, and read that crop alone with a digit whitelist.
     Two printings that disagree means the reader is not sure, and an unsure
     value is not emitted. */
  function bandsFromWords(words) {
    var ws = (words || []).filter(function (w) { return w.bbox && w.text && w.text.replace(/\s/g, ''); });
    ws.sort(function (a, b) { return a.bbox.y0 - b.bbox.y0; });
    var bands = [];
    ws.forEach(function (w) {
      var h = Math.max(2, w.bbox.y1 - w.bbox.y0);
      var placed = false;
      for (var i = bands.length - 1; i >= 0 && i >= bands.length - 6; i--) {
        var b = bands[i];
        var ov = Math.min(b.y1, w.bbox.y1) - Math.max(b.y0, w.bbox.y0);
        var smaller = Math.min(b.y1 - b.y0, h);
        if (ov > smaller * 0.5) {
          b.words.push(w);
          b.y0 = Math.min(b.y0, w.bbox.y0);
          b.y1 = Math.max(b.y1, w.bbox.y1);
          b.h = Math.max(b.h, h);
          placed = true;
          break;
        }
      }
      if (!placed) bands.push({ y0: w.bbox.y0, y1: w.bbox.y1, h: h, words: [w] });
    });
    bands.forEach(function (b) { b.words.sort(function (a, c) { return a.bbox.x0 - c.bbox.x0; }); });
    return bands;
  }

  function bandForLabel(bands, labels) {
    for (var i = 0; i < bands.length; i++) {
      var joined = bands[i].words.map(function (w) { return w.text; }).join(' ').toLowerCase();
      for (var j = 0; j < labels.length; j++) {
        if (joined.indexOf(String(labels[j]).toLowerCase()) >= 0) return bands[i];
      }
    }
    return null;
  }

  /* on this form the caption sits ABOVE its boxes, so a label band often carries
     no digits of its own: the value lives in the next band down */
  function bandsNearLabel(bands, labels, span) {
    var idx = -1;
    for (var i = 0; i < bands.length && idx < 0; i++) {
      var joined = bands[i].words.map(function (w) { return w.text; }).join(' ').toLowerCase();
      for (var j = 0; j < labels.length; j++) {
        if (joined.indexOf(String(labels[j]).toLowerCase()) >= 0) { idx = i; break; }
      }
    }
    if (idx < 0) return [];
    var out = [];
    for (var k = 0; k <= (span || 2) && idx + k < bands.length; k++) out.push(bands[idx + k]);
    return out;
  }

  function valueClusters(band) {
    var out = [], cur = null, prevX1 = null;
    band.words.forEach(function (w) {
      var txt = String(w.text || '').replace(/\s/g, '');
      var hasDigit = /\d/.test(txt);
      var hasLetter = /[A-Za-z\u0600-\u06FF]/.test(txt);
      if (!hasDigit && !hasLetter) return;
      if (!hasDigit) { prevX1 = w.bbox.x1; cur = null; return; }
      var gap = prevX1 === null ? 0 : w.bbox.x0 - prevX1;
      if (cur && gap < Math.max(6, band.h * 1.1)) {
        cur.text += txt.replace(/[^\d]/g, '');
        cur.conf.push(w.confidence);
        cur.box.x1 = Math.max(cur.box.x1, w.bbox.x1);
        cur.box.y1 = Math.max(cur.box.y1, w.bbox.y1);
      } else {
        cur = {
          text: txt.replace(/[^\d]/g, ''),
          conf: [w.confidence],
          box: { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }
        };
        out.push(cur);
      }
      prevX1 = w.bbox.x1;
    });
    return out.filter(function (c) { return c.text; });
  }

  function cropFrom(src, box, pad, scale) {
    if (!src || !box) return null;
    var x0 = Math.max(0, Math.floor(box.x0 - pad));
    var y0 = Math.max(0, Math.floor(box.y0 - pad));
    var x1 = Math.min(src.width, Math.ceil(box.x1 + pad));
    var y1 = Math.min(src.height, Math.ceil(box.y1 + pad));
    var w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    var c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
    return c;
  }

  /* find the printed cell borders in a row: the vertical rules that separate the
     digit boxes. They are the columns that are dark down most of the row height. */
  function findCells(src, box, count) {
    if (!src || !box) return [];
    // the word box covers only the ink; the printed cells extend past it on both
    // sides, so widen the search before looking for the rules
    var wBox = box.x1 - box.x0;
    var hBox = box.y1 - box.y0;
    var expX = count ? (wBox / count) * 1.2 : wBox * 0.3;
    var x0 = Math.max(0, Math.floor(box.x0 - expX));
    var x1 = Math.min(src.width, Math.ceil(box.x1 + expX));
    var y0 = Math.max(0, Math.floor(box.y0 - hBox * 0.6));
    var y1 = Math.min(src.height, Math.ceil(box.y1 + hBox * 0.6));
    var w = x1 - x0, h = y1 - y0;
    if (w < 12 || h < 8) return [];
    var d = src.getContext('2d').getImageData(x0, y0, w, h).data;
    var dark = new Float32Array(w);
    var x, y, n;
    for (x = 0; x < w; x++) {
      n = 0;
      for (y = 0; y < h; y++) { if (d[(y * w + x) * 4] < 210) n++; }
      dark[x] = n / h;
    }
    var groups = [];
    for (x = 0; x < w; x++) {
      if (dark[x] > 0.55) {
        var g = groups[groups.length - 1];
        if (g && x - g[g.length - 1] <= 2) g.push(x);
        else groups.push([x]);
      }
    }
    var centers = groups.map(function (gg) { return x0 + (gg[0] + gg[gg.length - 1]) / 2; });
    var cells = [];
    for (var i = 0; i < centers.length - 1; i++) {
      cells.push({ x0: centers[i], x1: centers[i + 1], y0: y0, y1: y1 });
    }
    if (cells.length > 2) {
      var widths = cells.map(function (c) { return c.x1 - c.x0; }).sort(function (a, b) { return a - b; });
      var med = widths[Math.floor(widths.length / 2)];
      cells = cells.filter(function (c) {
        var cw = c.x1 - c.x0;
        return cw > med * 0.55 && cw < med * 1.7;
      });
    }
    return cells;
  }

  /* Each digit on this form sits in its own printed square. Reading the row as one
     string makes the reader treat the borders as noise and turn 4s into 6s. So the
     row is split into equal cells, each cell is cropped on its own, magnified hard
     and read as a single character, then the cells are joined in reading order. */
  async function cellRead(src, box, count, whitelist, scale, inset, k) {
    if (!src || !box || !count) return { text: '', conf: 0 };
    if (k && k !== 1) {
      box = { x0: box.x0 * k, x1: box.x1 * k, y0: box.y0 * k, y1: box.y1 * k };
    }
    var cells = findCells(src, box, count);
    var bh = box.y1 - box.y0;
    var total = box.x1 - box.x0;
    var bh = box.y1 - box.y0;
    var ranges = [];
    if (cells.length >= count) {
      // the same row is printed twice on this form (once per column), so the rules
      // come back as two runs of boxes; the left-hand run is the one beside the
      // label. Take the first `count` boxes and step inside the outer rules.
      var cw = 0;
      for (var ci = 0; ci < count; ci++) cw += cells[ci].x1 - cells[ci].x0;
      cw = cw / count;
      ranges.push([cells[0].x0 + cw * 0.35, cells[count - 1].x1 - cw * 0.35]);
    }
    // the word box hugs the ink, so this second range only pads it; both are read
    // and the answer has to come back from more than one crop
    var pad = Math.max(3, total * 0.03);
    ranges.push([box.x0 - pad, box.x1 + pad]);
    // The digit ink box ends above the bottom of every digit, so a crop that stops
    // at the ink slices the digits off. Each range is read with the box extended
    // below the ink by different amounts.
    var variants = [[0.4, 1.4], [0.6, 1.0], [0.6, 1.4]];
    var reads = [];
    for (var ri = 0; ri < ranges.length; ri++) {
      for (var vi = 0; vi < variants.length; vi++) {
        var row = { x0: ranges[ri][0] + 1, x1: ranges[ri][1] - 1, y0: box.y0 - bh * variants[vi][0], y1: box.y1 + bh * variants[vi][1] };
        var cv = cropFrom(src, row, 1, scale || 8);
        if (!cv) continue;
        cv._params = { whitelist: whitelist };
        var t = String(await ocrCanvas(cv, null, '7') || '').replace(/[^0-9A-Za-z\u0600-\u06FF]/g, '');
        if (t) reads.push(t);
      }
    }
    var confs = lastWords.map(function (x) { return x.confidence; });
    var pageConf = confs.length ? confs.reduce(function (a, b) { return a + b; }, 0) / confs.length / 100 : 0;
    if (!reads.length) return { text: '', conf: 0, cells: cells.length };
    var tally = {};
    reads.forEach(function (r) { tally[r] = (tally[r] || 0) + 1; });
    var best = '', bestN = 0;
    Object.keys(tally).forEach(function (r) {
      if (tally[r] > bestN || (tally[r] === bestN && r.length === count && best.length !== count)) { best = r; bestN = tally[r]; }
    });
    // agreement is what makes a read trustworthy: one pass alone, on this form,
    // turns a 4 into a 6
    var conf = bestN >= 2 ? 0.95 : (bestN === 1 ? Math.min(0.7, Math.max(0.5, pageConf)) : 0);
    return { text: best, conf: conf, cells: cells.length, votes: tally };
  }



  /* Rows of printed cells, found from the geometry of the form itself. Every boxed
     field on the national address proof is a row of squares: 4 for the building
     number, 4 for the secondary number, 5 for the postal code, 8 for the short
     address (four letters then four digits). So the rows are located by their cell
     count and their order down the page instead of by a text window around a label,
     which is what kept grabbing the neighbouring row. */
  function rowBands(src) {
    if (!src || !src.width) return [];
    if (src._rowBands) return src._rowBands;
    var W = src.width, H = src.height, x, y;
    var d = src.getContext('2d').getImageData(0, 0, W, H).data;
    var rowFrac = new Float32Array(H);
    for (y = 0; y < H; y++) {
      var n = 0;
      for (x = 0; x < W; x++) { if (d[(y * W + x) * 4] < 205) n++; }
      rowFrac[y] = n / W;
    }
    var runs = [];
    for (y = 0; y < H; y++) {
      if (rowFrac[y] > 0.18) {
        var g = runs[runs.length - 1];
        if (g && y - g[g.length - 1] <= 2) g.push(y); else runs.push([y]);
      }
    }
    var lines = runs.map(function (g) { return Math.round((g[0] + g[g.length - 1]) / 2); });
    var out = [];
    for (var i = 0; i < lines.length - 1; i++) {
      var y0 = lines[i] + 2, y1 = lines[i + 1] - 2, h = y1 - y0;
      if (h < 22 || h > 120) continue;
      var colFrac = new Float32Array(W);
      for (x = 0; x < W; x++) {
        var c = 0;
        for (y = y0; y < y1; y++) { if (d[(y * W + x) * 4] < 205) c++; }
        colFrac[x] = c / h;
      }
      var cols = [];
      for (x = 0; x < W; x++) {
        if (colFrac[x] > 0.5) {
          var r = cols[cols.length - 1];
          if (r && x - r[r.length - 1] <= 2) r.push(x); else cols.push([x]);
        }
      }
      var centers = cols.map(function (r) { return (r[0] + r[r.length - 1]) / 2; });
      if (centers.length < 3) continue;
      var gaps = [];
      for (var k = 1; k < centers.length; k++) gaps.push(centers[k] - centers[k - 1]);
      var med = gaps.slice().sort(function (a, b) { return a - b; })[Math.floor(gaps.length / 2)];
      var blocks = [], cur = [centers[0]];
      for (var k2 = 1; k2 < centers.length; k2++) {
        if (centers[k2] - centers[k2 - 1] > med * 1.8) { blocks.push(cur); cur = [centers[k2]]; }
        else cur.push(centers[k2]);
      }
      blocks.push(cur);
      out.push({
        y0: y0, y1: y1,
        blocks: blocks.map(function (bl) {
          return { x0: bl[0], x1: bl[bl.length - 1], cells: bl.length - 1, pitch: (bl[bl.length - 1] - bl[0]) / Math.max(1, bl.length - 1), rules: bl.slice() };
        })
      });
    }
    src._rowBands = out;
    return out;
  }

  /* read one printed row from its own cells, magnified, with several crops inside
     the cell; a read is accepted only when more than one crop returns it */
  /* the ink inside a region: the crop is built from this, so no digit is clipped */
  function inkBox(src, x0, x1, y0, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(src.width, Math.ceil(x1)); y1 = Math.min(src.height, Math.ceil(y1));
    var w = x1 - x0, h = y1 - y0;
    if (w < 4 || h < 4) return null;
    var d = src.getContext('2d').getImageData(x0, y0, w, h).data;
    var minx = 1e9, maxx = -1, miny = 1e9, maxy = -1;
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        if (d[(yy * w + xx) * 4] < 150) {
          if (xx < minx) minx = xx; if (xx > maxx) maxx = xx;
          if (yy < miny) miny = yy; if (yy > maxy) maxy = yy;
        }
      }
    }
    if (maxx < 0) return null;
    // a taller window can reach the line above; keep the run of rows that carries
    // the most ink, which is the digit itself
    var rowInk = new Float32Array(h);
    for (yy = 0; yy < h; yy++) {
      var cnt = 0;
      for (xx = minx; xx <= maxx; xx++) { if (d[(yy * w + xx) * 4] < 150) cnt++; }
      rowInk[yy] = cnt;
    }
    var bestA = -1, bestB = -1, bestSum = -1, runA = -1;
    for (yy = 0; yy <= h; yy++) {
      if (yy < h && rowInk[yy] > 0) { if (runA < 0) runA = yy; }
      else if (runA >= 0) {
        var sum = 0;
        for (var t2 = runA; t2 < yy; t2++) sum += rowInk[t2];
        if (sum > bestSum) { bestSum = sum; bestA = runA; bestB = yy - 1; }
        runA = -1;
      }
    }
    if (bestA >= 0) { miny = bestA; maxy = bestB; }
    return { x0: x0 + minx, x1: x0 + maxx, y0: y0 + miny, y1: y0 + maxy };
  }

  async function readRowCells(src, band, block, count, whitelist, scale) {
    if (!block || !band) return { text: '', conf: 0 };
    // the cells give the column; the ink inside them gives the exact crop, stepped
    // in from the outer rules so a border never reads as a digit
    var ib = inkBox(src, block.x0 + block.pitch * 0.18, block.x1 - block.pitch * 0.18, band.y0 - 8, band.y1 + 8);
    if (!ib) return { text: '', conf: 0, votes: {}, n: 0 };
    var x0 = ib.x0 - 3, x1 = ib.x1 + 3;
    var h = ib.y1 - ib.y0;
    var vars = [[0.02, 0.98], [0.02, 0.8], [0.12, 0.98], [0.12, 0.8]];
    var baseY0 = ib.y0 - h * 0.12;
    var reads = [];
    for (var vi = 0; vi < vars.length; vi++) {
      var row = { x0: x0, x1: x1, y0: baseY0 + h * vars[vi][0], y1: baseY0 + h * vars[vi][1] + h * 0.15 };
      var cv = cropFrom(src, row, 1, scale || 8);
      if (!cv) continue;
      cv._params = { whitelist: whitelist };
      var t = String(await ocrCanvas(cv, null, '7') || '').replace(/[^0-9A-Za-z]/g, '');
      if (t) reads.push(t);
    }
    var tally = {};
    reads.forEach(function (r) { tally[r] = (tally[r] || 0) + 1; });
    var best = '', bestN = 0;
    Object.keys(tally).forEach(function (r) {
      var good = r.length === count;
      var bestGood = best.length === count;
      if (tally[r] > bestN || (tally[r] === bestN && good && !bestGood)) { best = r; bestN = tally[r]; }
    });
    return { text: best, conf: bestN >= 2 ? 0.95 : (bestN === 1 ? 0.6 : 0), votes: tally, n: reads.length };
  }

  /* One character per printed cell. Each cell is cropped on its own from both the
     prepared image and the untouched one, magnified hard, and read as a single
     character; a cell counts only when more than one of those reads agree. That is
     what stops a 4 turning into a 6 and an L into a 1. */
  /* the columns of ink inside a row: each printed character is its own run */
  function inkColumns(src, x0, x1, y0, y1, gapMax) {
    var gm = gapMax || 2;
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(src.width, Math.ceil(x1)); y1 = Math.min(src.height, Math.ceil(y1));
    var w = x1 - x0, h = y1 - y0;
    if (w < 6 || h < 6) return [];
    var d = src.getContext('2d').getImageData(x0, y0, w, h).data;
    var col = new Float32Array(w);
    for (var x = 0; x < w; x++) {
      var n = 0;
      for (var y = 0; y < h; y++) { if (d[(y * w + x) * 4] < 160) n++; }
      col[x] = n / h;
    }
    var runs = [];
    for (x = 0; x < w; x++) {
      if (col[x] > 0.04) {
        var g = runs[runs.length - 1];
        if (g && x - g[g.length - 1] <= gm) g.push(x); else runs.push([x]);
      }
    }
    return runs.map(function (g) { return { x0: x0 + g[0], x1: x0 + g[g.length - 1], w: g[g.length - 1] - g[0] + 1 }; });
  }

  /* One character per printed character: the columns of ink inside the row give the
     characters, each one is cropped on its own from the prepared image and the
     untouched one, magnified hard, and read as a single character. A character
     counts only when more than one of those reads agree, which is what stops a 4
     turning into a 6 and an L into a 1. */
  async function readCellsOneByOne(raw, band, block, count, whitelist, scale, whitelists) {
    if (!block || !band || !count) return { text: '', conf: 0, per: [] };
    var prep = raw._prepCanvas || null;
    var kx = prep ? prep.width / raw.width : 1, ky = prep ? prep.height / raw.height : 1;
    var pitch = block.pitch;
    // on the wide short-address row the printed cells are the box itself, so the
    // search stays inside the rules and never reaches the label line above
    var y0 = pitch > 60 ? band.y0 + 2 : band.y0 - 18;
    var y1 = pitch > 60 ? band.y1 - 2 : band.y1 + 8;
    // the printed cells give one slot per character, in order; on the wide short
    // address row the characters are far apart, so the ink runs themselves are the
    // more exact slots
    var cells = [];
    // the printed rules themselves give the cell boundaries, in order; dividing the
    // row into equal parts drifts when the cells are not exactly equal
    for (var c2 = 0; c2 < count; c2++) cells.push({ x0: block.x0 + pitch * c2, x1: block.x0 + pitch * (c2 + 1), w: pitch });
    var per = [];
    for (var i = 0; i < cells.length; i++) {
      var cl = cells[i];
      var wl = (whitelists && whitelists[i]) ? whitelists[i] : whitelist;
      var pad = Math.max(2, cl.w * 0.12);
      var reads = [];
      var sources = [[raw, 1, 1]];
      if (prep) sources.push([prep, kx, ky]);
      for (var si = 0; si < sources.length; si++) {
        var src = sources[si][0], sx = sources[si][1], sy = sources[si][2];
        var ib = inkBox(src, (cl.x0 - pad) * sx, (cl.x1 + pad) * sx, y0 * sy, y1 * sy);
        if (!ib) ib = { x0: (cl.x0 - pad) * sx, x1: (cl.x1 + pad) * sx, y0: y0 * sy, y1: y1 * sy };
        var cw = ib.x1 - ib.x0, ch = ib.y1 - ib.y0;
        var vars = [[0.0, 1.0], [-0.1, 1.1], [0.08, 1.18]];
        for (var vi = 0; vi < vars.length; vi++) {
          var row = { x0: ib.x0 - 2, x1: ib.x1 + 2, y0: ib.y0 + ch * vars[vi][0] - 2, y1: ib.y1 + ch * vars[vi][1] + 2 };
          var cv = cropFrom(src, row, 1, scale || 10);
          if (!cv) continue;
          cv._params = { whitelist: wl };
          var t = String(await ocrCanvas(cv, null, '10') || '').replace(/[^0-9A-Za-z]/g, '');
          if (t.length === 1) reads.push(t);
        }
      }
      var tally = {}, best = '', bestN = 0;
      var count2 = function () {
        tally = {}; best = ''; bestN = 0;
        reads.forEach(function (r) { tally[r] = (tally[r] || 0) + 1; });
        Object.keys(tally).forEach(function (r) { if (tally[r] > bestN) { best = r; bestN = tally[r]; } });
      };
      count2();
      // one crop alone is not agreement; a cell that came back thin is read again
      // with more crops before it is allowed to count
      if (bestN < 2) {
        for (var s2 = 0; s2 < sources.length; s2++) {
          var src2 = sources[s2][0], sx2 = sources[s2][1], sy2 = sources[s2][2];
          var ib2 = inkBox(src2, (cl.x0 - pad) * sx2, (cl.x1 + pad) * sx2, y0 * sy2, y1 * sy2);
          if (!ib2) continue;
          var ch2 = ib2.y1 - ib2.y0;
          var more = [[0.04, 1.04], [-0.05, 1.05], [0.1, 1.24]];
          for (var v2 = 0; v2 < more.length; v2++) {
            var r2 = { x0: ib2.x0 - 2, x1: ib2.x1 + 2, y0: ib2.y0 + ch2 * more[v2][0] - 2, y1: ib2.y1 + ch2 * more[v2][1] + 2 };
            var cv2 = cropFrom(src2, r2, 1, scale || 10);
            if (!cv2) continue;
            cv2._params = { whitelist: wl };
            var t2 = String(await ocrCanvas(cv2, null, '10') || '').replace(/[^0-9A-Za-z]/g, '');
            if (t2.length === 1) reads.push(t2);
          }
        }
        count2();
      }
      per.push({ ch: best, votes: tally, n: reads.length });
    }
    var okAll = per.length === count && per.every(function (p2) { return p2.ch && (p2.votes[p2.ch] || 0) >= 2; });
    var text = per.map(function (p2) { return p2.ch || '?'; }).join('');
    return { text: okAll ? text : '', conf: okAll ? 0.95 : 0, per: per, raw: text };
  }

  /* The short address row: eight printed cells, four letters then four digits. Reading
     the row whole fails because the printed rules between the cells are seen as
     characters and the first two letters are dropped. So the cells are cut out with a
     wide inset that leaves the rules behind, stitched back with a small gap, and read
     as one line. Only a string that fits the Saudi shape (four letters, four digits)
     and comes back from more than one crop is accepted. */
  async function readShortAddressRow(raw, band, block) {
    if (!raw || !band || !block || !block.rules || block.rules.length !== 9) return null;
    var rules = block.rules;
    var y0 = band.y0 + 6, y1 = band.y1 - 6;
    var stitch = function (inset, gap, scale) {
      var cells = [];
      for (var i = 0; i < 8; i++) {
        var x0 = rules[i] + inset, x1 = rules[i + 1] - inset;
        if (x1 - x0 < 6) return null;
        cells.push({ x0: x0, x1: x1, w: x1 - x0 });
      }
      var totalW = 0;
      cells.forEach(function (c) { totalW += c.w + gap; });
      var h = y1 - y0;
      var cv = document.createElement('canvas');
      cv.width = Math.round(totalW * scale);
      cv.height = Math.round(h * scale);
      var g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cv.width, cv.height);
      var x = 0;
      cells.forEach(function (c) {
        g.drawImage(raw, c.x0, y0, c.w, h, Math.round(x * scale), 0, Math.round(c.w * scale), Math.round(h * scale));
        x += c.w + gap;
      });
      return cv;
    };
    var configs = [
      [22, 14, 4, '7'], [22, 14, 4, '6'], [22, 18, 4, '7'], [20, 14, 4, '7'], [24, 14, 4, '7']
    ];
    var votes = {};
    for (var ci = 0; ci < configs.length; ci++) {
      var cfg1 = configs[ci];
      var cv1 = stitch(cfg1[0], cfg1[1], cfg1[2]);
      if (!cv1) continue;
      cv1._params = { whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' };
      var t = String(await ocrCanvas(cv1, null, cfg1[3]) || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
      if (/^[A-Z]{4}\d{4}$/.test(t)) votes[t] = (votes[t] || 0) + 1;
    }
    var best = '', bestN = 0;
    Object.keys(votes).forEach(function (k) { if (votes[k] > bestN) { best = k; bestN = votes[k]; } });
    if (bestN >= 2) return { text: best, conf: bestN >= 3 ? 0.95 : 0.9, votes: votes };
    return null;
  }

  /* the address proof's numeric fields and short address, located by cell count */
  async function geoFields(raw) {
    var bands = rowBands(raw);
    if (!bands.length) return {};
    var out = {};
    var four = [], five = [], eight = [];
    bands.forEach(function (bd) {
      bd.blocks.forEach(function (bl) {
        if (bl.cells === 4 && bl.pitch > 30 && bl.pitch < 60) four.push({ band: bd, block: bl });
        if (bl.cells === 5) five.push({ band: bd, block: bl });
        if (bl.cells === 8) eight.push({ band: bd, block: bl });
      });
    });
    var byY = function (a, b) { return a.band.y0 - b.band.y0; };
    four.sort(byY); five.sort(byY); eight.sort(byY);
    // the left column is the one the labels sit beside; keep the leftmost block per row
    var dedupe = function (arr) {
      var seen = {}, out2 = [];
      arr.forEach(function (o) { var k = Math.round(o.band.y0 / 6); if (!seen[k]) { seen[k] = 1; out2.push(o); } });
      return out2;
    };
    four = dedupe(four); five = dedupe(five); eight = dedupe(eight);
    var r;
    if (four[0]) { r = await readCellsOneByOne(raw, four[0].band, four[0].block, 4, '0123456789', 10); out.buildingNumber = r; }
    if (four[1]) { r = await readCellsOneByOne(raw, four[1].band, four[1].block, 4, '0123456789', 10); out.secondaryNumber = r; }
    if (five[0]) { r = await readCellsOneByOne(raw, five[0].band, five[0].block, 5, '0123456789', 10); out.postalCode = r; }
    if (eight[0]) {
      var bl = eight[0].block, bd = eight[0].band;
      var sa = await readShortAddressRow(raw, bd, bl);
      if (sa) out.shortAddress = sa;
    }
    return out;
  }

  async function positionalRead(src, raw, words, onStage) {
    var c0 = cfg();
    var ap = c0.addressProof || {};
    var labels = ap.labels || {};
    var lengths = ap.lengths || {};
    var bands = bandsFromWords(words);
    var out = [];
    var warnings = [];
    var threshold = c0.confidence.threshold;
    var keys = Object.keys(labels);
    var geo = {};
    try { geo = await geoFields(raw); } catch (e) { geo = {}; }
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (geo[key] && geo[key].conf >= 0.9) {
        var gv = geo[key].text;
        var okLen = (lengths[key] ? gv.length === lengths[key] : true) && (key !== 'shortAddress' || /^[A-Z]{4}\d{4}$/.test(gv));
        if (okLen) {
          out.push({ scope: 'branch', key: key, label: { city: 'المدينة', district: 'الحي', street: 'اسم الشارع', buildingNumber: 'رقم المبنى', secondaryNumber: 'الرقم الفرعي', postalCode: 'الرمز البريدي', shortAddress: 'العنوان المختصر' }[key], value: gv, source: 'إثبات العنوان الوطني — قراءة الخانات', confidence: 'ocr', ocr: true, conf: 0.95, lowConf: false });
          continue;
        }
      }
      var band = bandForLabel(bands, labels[key]);
      if (!band) continue;
      if (key === 'shortAddress') {
        var lbl = (labels[key] || []).map(function (x) { return String(x).toLowerCase(); });
        var isLbl = function (w) {
          var t2 = String(w.text || '').toLowerCase().replace(/[^a-z\u0600-\u06ff]/g, '');
          if (!t2) return false;
          for (var z = 0; z < lbl.length; z++) {
            if (lbl[z].replace(/[^a-z\u0600-\u06ff]/g, '').indexOf(t2) === 0) return true;
          }
          return false;
        };
        var toks = band.words.filter(function (w) { return !isLbl(w); })
          .map(function (w) { return String(w.text || '').replace(/[^A-Za-z0-9]/g, ''); })
          .filter(Boolean);
        var sa = toks.join('').toUpperCase();
        if (!/^[A-Z]{4}\d{4}$/.test(sa) && toks.length) {
          // read the box on its own, bigger, letters and digits together
          var bx = band.words.filter(function (w) { return !isLbl(w) && w.bbox; });
          if (bx.length) {
            var ub = bx.reduce(function (a, c) {
              return { x0: Math.min(a.x0, c.bbox.x0), y0: Math.min(a.y0, c.bbox.y0), x1: Math.max(a.x1, c.bbox.x1), y1: Math.max(a.y1, c.bbox.y1) };
            }, { x0: 1e9, y0: 1e9, x1: -1, y1: -1 });
            var cells = await cellRead(src, ub, 8, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 4, 0.08, 1);
            var cand = String(cells.text || '').toUpperCase();
            if (/^[A-Z]{4}\d{4}$/.test(cand)) sa = cand;
          }
        }
        if (/^[A-Z]{4}\d{4}$/.test(sa)) {
          out.push({ scope: 'branch', key: 'shortAddress', label: 'العنوان المختصر', value: sa, source: 'إثبات العنوان الوطني — العنوان المختصر', confidence: 'ocr', ocr: true, conf: 0.9, lowConf: false });
        } else {
          warnings.push('العنوان المختصر غير واضح في المستند — انسخه يدويًا.');
        }
        continue;
      }
      if (key === 'city' || key === 'district' || key === 'street') {
        // The form prints these bilingually: the Latin value and the Arabic value on
        // the same printed line. The Latin line reads clean, so the Arabic is taken
        // from the line that carries both, and only from the untouched image, which
        // reads the Arabic far better than the prepared one.
        var idxB = -1;
        for (var ib2 = 0; ib2 < bands.length; ib2++) if (bands[ib2] === band) { idxB = ib2; break; }
        var found = null;
        // start on the line below the label: the label line carries the Arabic label,
        // not the value
        for (var bi2 = idxB + 1; bi2 <= idxB + 2 && bi2 < bands.length && !found; bi2++) {
          var bd2 = bands[bi2];
          var lat = bd2.words.filter(function (w) { return /[A-Za-z]{3,}/.test(String(w.text)); });
          var arw = bd2.words.filter(function (w) { return /[\u0600-\u06FF]{2,}/.test(String(w.text)); });
          if (lat.length && arw.length) found = { lat: lat, ar: arw, raw: src === raw };
        }
        if (found && found.raw) {
          var allLabels2 = (cfg().labels || []).concat(['الحي', 'الشارع', 'الرقم', 'الفرعي', 'المبنى', 'المدينة', 'البريدي', 'المختصر', 'المملكة', 'العربية', 'السعودية']);
          var clean2 = function (t) {
            return String(t).replace(/[\u200b-\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[^\u0600-\u06FF\s]/g, '').replace(/\s+/g, ' ').trim();
          };
          var isLabel2 = function (t) {
            for (var li2 = 0; li2 < allLabels2.length; li2++) {
              if (t === allLabels2[li2] || ('ال' + t) === allLabels2[li2] || ('ا' + t) === allLabels2[li2]) return true;
            }
            return false;
          };
          var rawVals = found.ar.map(function (w) { return clean2(w.text); }).filter(function (t) { return t && t.length >= 2; });
          var hasValue = rawVals.some(function (t) { return !isLabel2(t); });
          // a label word can also be part of the value (حي القدس), so the label is
          // only dropped when the line holds nothing but labels
          var arVals = hasValue ? rawVals.slice(0, 4) : [];
          // a district or a street is more than one word; a single word there is a
          // fragment of the line, so it stays empty rather than half-right
          if (arVals.length && (key === 'city' || arVals.length >= 2)) {
            // the line is printed right to left and the reader returns it left to
            // right, so the words come back in reverse order
            var val2 = arVals.reverse().join(' ').trim();
            var latTxt = found.lat.map(function (w) { return w.text; }).join(' ');
            out.push({
              scope: 'branch', key: key,
              label: { city: 'المدينة', district: 'الحي', street: 'اسم الشارع' }[key],
              value: val2, source: 'إثبات العنوان الوطني — السطر ثنائي اللغة (' + latTxt.slice(0, 40) + ')',
              confidence: 'ocr', ocr: true, conf: 0.9, lowConf: false
            });
          }
        }
        continue;
      }
      var need = lengths[key] || 4;
      var boxes = [];
      var near = bandsNearLabel(bands, labels[key], 2);
      for (var nb = 0; nb < near.length && !boxes.length; nb++) boxes = valueClusters(near[nb]);
      if (!boxes.length) boxes = valueClusters(band);
      // On this form the label sits on its own line and the printed value is one or
      // two lines below it, so the fixed band window can miss it. Fallback: take the
      // label's own word, then the nearest line of digits under it that sits in the
      // same column, and read that line.
      if (!boxes.length && words && words.length) {
        var lw = null;
        var aliases = labels[key] || [];
        for (var ai = 0; ai < aliases.length && !lw; ai++) {
          var head = String(aliases[ai]).split(/\s+/)[0].toLowerCase();
          for (var wi = 0; wi < words.length; wi++) {
            var wt = String(words[wi].text || '').replace(/[^A-Za-z\u0600-\u06FF]/g, '').toLowerCase();
            if (wt && wt.indexOf(head) === 0) { lw = words[wi]; break; }
          }
        }
        if (lw && lw.bbox) {
          var lh = Math.max(6, lw.bbox.y1 - lw.bbox.y0);
          var cands = words.filter(function (w) {
            return /^\d{2,}$/.test(String(w.text || '').trim()) && w.bbox &&
              w.bbox.y0 > lw.bbox.y1 - 2 && w.bbox.y0 < lw.bbox.y1 + lh * 3.5 &&
              w.bbox.x0 > lw.bbox.x0 - 60 && w.bbox.x0 < lw.bbox.x0 + lw.bbox.x1 - lw.bbox.x0 + 500;
          }).sort(function (a, b) { return a.bbox.y0 - b.bbox.y0; });
          if (cands.length) {
            var fy = cands[0].bbox.y0;
            var sameRow = cands.filter(function (w) { return Math.abs(w.bbox.y0 - fy) < lh; });
            var bx0 = Math.min.apply(null, sameRow.map(function (w) { return w.bbox.x0; }));
            var bx1 = Math.max.apply(null, sameRow.map(function (w) { return w.bbox.x1; }));
            var by0 = Math.min.apply(null, sameRow.map(function (w) { return w.bbox.y0; }));
            var by1 = Math.max.apply(null, sameRow.map(function (w) { return w.bbox.y1; }));
            boxes = [{ text: sameRow.map(function (w) { return String(w.text).replace(/\D/g, ''); }).join(''), conf: sameRow.map(function (w) { return w.confidence; }), box: { x0: bx0, y0: by0, x1: bx1, y1: by1 } }];
          }
        }
      }
      var reads = [];
      boxes.forEach(function (c) {
        if (c.text.length === need) reads.push({ text: c.text, conf: c.conf.reduce(function (n, v) { return n + v; }, 0) / c.conf.length / 100, from: 'page' });
      });
      // every box in the row is read again on its own, magnified and digits-only:
      // the full-page pass loses digits where the box borders touch them
      for (var bi = 0; bi < boxes.length; bi++) {
        var kk = (raw && src && raw.width !== src.width) ? raw.width / src.width : 1;
        var cellRes = await cellRead(raw || src, boxes[bi].box, need, c0.ocr.digitWhitelist, 8, 0.1, kk);
        if (cellRes.text.length === need) reads.push({ text: cellRes.text, conf: cellRes.conf, from: 'row' });
      }
      // a magnified row read that agrees across crops is stronger evidence than a
      // whole-page word: on this form the page pass turns a 4 into a 6
      var strong = reads.filter(function (r) { return r.from === 'row' && r.conf >= 0.9; });
      if (strong.length) reads = strong;
      var uniq = [];
      var votes = {};
      reads.forEach(function (r) {
        if (uniq.indexOf(r.text) < 0) uniq.push(r.text);
        votes[r.text] = (votes[r.text] || 0) + 1;
      });
      var chosen = '';
      var chosenConf = 0;
      if (uniq.length === 1) {
        chosen = uniq[0];
        chosenConf = reads.reduce(function (m, r) { return Math.max(m, r.conf); }, 0);
        if (reads.length > 1) chosenConf = Math.max(chosenConf, 0.9);
      } else if (uniq.length > 1) {
        uniq.sort(function (a, b) { return (votes[b] || 0) - (votes[a] || 0); });
        chosen = uniq[0];
        chosenConf = 0.7;
        warnings.push(key + ': قراءات مختلفة (' + uniq.join(' / ') + ') — راجعه من المستند.');
      }
      if (!chosen && uniq.length) {
        // the box read could not confirm it, so it never lands above the line:
        // it is shown, yellow, with a warning, for the clerk to check
        chosen = uniq[0];
        chosenConf = 0.7;
        warnings.push(key + ': لم نصل إلى قراءة مؤكدة (' + chosen + ') — راجعه من المستند.');
      }
      if (!chosen) {
        warnings.push(key + ': لم نصل إلى قراءة مؤكدة — راجعه من المستند.');
        continue;
      }
      var cap = (c0.addressProof.caps || {})[key];
      if (cap) chosenConf = Math.min(chosenConf, cap);
      out.push({ scope: 'branch', key: key, label: { buildingNumber: 'رقم المبنى', secondaryNumber: 'الرقم الفرعي', postalCode: 'الرمز البريدي' }[key], value: chosen, source: 'إثبات العنوان الوطني', confidence: 'ocr', ocr: true, conf: Math.round(chosenConf * 100) / 100, lowConf: chosenConf < cfg().confidence.threshold });
    }
    return { out: out, warnings: warnings };
  }

  function candidates(pages, type, opts) {
    opts = opts || {};
    var segs = allSegments(pages);
    var flat = segs.map(function (o) { return o.s; }).join(' \n ');
    var out = [];
    var OCR_CHECK = {
      vatNumber: function (v) { return /^3\d{13}3$/.test(v.replace(/\D/g, '')); },
      crNumber: function (v) { return /^\d{10}$/.test(v.replace(/\D/g, '')); },
      postalCode: function (v) { return /^\d{5}$/.test(v.replace(/\D/g, '')); },
      shortAddress: function (v) { return /^[A-Z]{4}\d{4}$/.test(v.replace(/\s/g, '').toUpperCase()); }
    };
    function ocrNameOk(v) {
      if (!v || v.length < 8 || v.length > 70) return false;
      if (!/[\u0600-\u06FF]/.test(v)) return false;
      if (arabicRatio(v) < 0.75) return false;
      if (!/(شركة|مؤسسة|مصنع|محل|مطعم|مقهى)/.test(v)) return false;
      if (/الفرع|الرمز|الرقم|البريدي|العنوان|التصنيف|التسجيل|الفاتورة|تطبيق|حقل|عام/.test(v)) return false;
      return true;
    }
    function add(scope, key, label, value, source, confidence) {
      if (!value) return;
      value = String(value).trim();
      if (!value) return;
      if (opts.ocr) {
        if (/[<>»«|#{}\[\]~^]/.test(value)) return;
        if (OCR_CHECK[key] && !OCR_CHECK[key](value)) return;
        if (key === 'taxRegName' || key === 'workName') { if (!ocrNameOk(value)) return; }
        if (key === 'address' || key === 'addressHint') {
          if (arabicRatio(value) < 0.6 || !/\d{5}/.test(value) || value.length < 12) return;
        }
        var near = function (labelRe, maxGap) {
          var i = flat.indexOf(value);
          if (i < 0) return false;
          var re = new RegExp(labelRe, 'g');
          var m;
          while ((m = re.exec(flat))) {
            if (Math.abs(m.index - i) <= (maxGap || cfg().gates.ocrNearChars)) return true;
          }
          return false;
        };
        if (key === 'crNumber' && !near('السجل\\s*التجاري|Commercial\\s*Registration|\\bCR\\b')) return;
        if (key === 'vatNumber' && !near('الضريبي|VAT|Tax\\s*Registration')) return;
        if (key === 'postalCode' && !near('الرمز\\s*البريدي|Postal')) return;
        if (key === 'shortAddress' && !near('العنوان\\s*المختصر|Short\\s*Address')) return;
      }
      var conf = opts.ocr ? valueConf(value, opts.words) : cfg().confidence.textLayer;
      for (var i = 0; i < out.length; i++) {
        if (out[i].scope === scope && out[i].key === key) {
          if (conf > (out[i].conf || 0)) { out[i].value = value; out[i].conf = Math.round(conf * 100) / 100; out[i].lowConf = conf < cfg().confidence.threshold; }
          return;
        }
      }
      out.push({
        scope: scope, key: key, label: label, value: value, source: source,
        confidence: opts.ocr ? 'ocr' : (confidence || 'high'), ocr: !!opts.ocr,
        conf: Math.round(conf * 100) / 100, lowConf: conf < cfg().confidence.threshold
      });
    }
    var vat = (flat.match(/(?<!\d)3\d{13}3(?!\d)/) || [])[0];
    var tenAll = [];
    var tenRe = /(?<!\d)(\d{10})(?!\d)/g, tm;
    while ((tm = tenRe.exec(flat))) {
      var cand = tm[1];
      if (vat && vat.indexOf(cand) !== -1) continue;
      if (tenAll.indexOf(cand) === -1) tenAll.push(cand);
    }
    var ten = tenAll[0] || '';
    var postal = (flat.match(/(?<!\d)\d{5}(?!\d)/) || [])[0];
    var short = (flat.match(/(?<![A-Za-z0-9])[A-Z]{4}\d{4}(?![0-9])/) || [])[0];
    var name = findArabicName(segs);
    var ocrAccount = '';
    if (opts.ocr && name) {
      var m2 = name.match(/^(.*[^\d\s])\s*(\d{5,10})$/);
      if (m2 && /[\u0600-\u06FF]/.test(m2[1])) { name = m2[1].trim(); ocrAccount = m2[2]; }
    }
    var addrLine = '';
    pages.forEach(function (lines) {
      lines.forEach(function (ln) {
        if (/،/.test(ln.text) && /\d{5}/.test(ln.text) && ln.text.length < 160 && !addrLine) {
          var hit = ln.text.split(' | ').filter(function (s) { return /،/.test(s); })[0];
          if (hit) addrLine = hit;
        }
      });
    });

    if (type === 'vat' || type === 'unknown' || type === 'any') {
      add('general', 'vatNumber', 'الرقم الضريبي', vat, TYPE_LABEL[type] + ' — رقم التسجيل الضريبي', 'high');
      add('general', 'taxRegName', 'اسم التسجيل الضريبي', name, TYPE_LABEL[type] + ' — اسم المكلف', 'medium');
      add('general', 'workName', 'اسم العمل', name, TYPE_LABEL[type] + ' — اسم المكلف', 'medium');
      add('general', 'crNumber', 'رقم السجل التجاري', ten, TYPE_LABEL[type] + ' — رقم السجل التجاري', 'high');
      if (addrLine) {
        add('general', 'addressHint', 'العنوان', addrLine, TYPE_LABEL[type] + ' — عنوان المكلف', 'medium');
        var parts = addrLine.split('،').map(function (x) { return norm(x); }).filter(Boolean);
        var post = (addrLine.match(/(?<!\d)\d{5}(?!\d)/) || [])[0];
        var cityPart = parts[0] || '';
        var districtPart = '';
        var streetPart = '';
        parts.forEach(function (x) {
          if (!districtPart && /^حي/.test(x)) districtPart = x;
          if (!streetPart && /(طريق|شارع)/.test(x)) streetPart = x;
        });
        if (cityPart && cityPart.length < 30 && !/\d/.test(cityPart)) add('branch', 'city', 'المدينة', cityPart, TYPE_LABEL[type] + ' — عنوان المكلف', 'medium');
        if (districtPart) add('branch', 'district', 'الحي', districtPart, TYPE_LABEL[type] + ' — عنوان المكلف', 'medium');
        if (streetPart) add('branch', 'street', 'اسم الشارع', streetPart, TYPE_LABEL[type] + ' — عنوان المكلف', 'medium');
        if (post) add('branch', 'postalCode', 'الرمز البريدي', post, TYPE_LABEL[type] + ' — عنوان المكلف', 'medium');
        add('branch', 'address', 'العنوان', addrLine, TYPE_LABEL[type] + ' — عنوان المكلف', 'medium');
      }
    }
    if (type === 'cr' || type === 'any') {
      add('general', 'crNumber', 'رقم السجل التجاري', ten, 'شهادة السجل التجاري — الرقم الوطني الموحد', 'high');
      add('general', 'workName', 'اسم العمل', name, 'شهادة السجل التجاري — اسم الشركة', 'medium');
      add('general', 'taxRegName', 'اسم التسجيل الضريبي', name, 'شهادة السجل التجاري — اسم الشركة', 'medium');
    }
    if (type === 'address' || type === 'any') {
      add('branch', 'shortAddress', 'العنوان المختصر', short, TYPE_LABEL[type], 'high');
      add('branch', 'postalCode', 'الرمز البريدي', postal, TYPE_LABEL[type], 'high');
      if (addrLine) add('branch', 'address', 'العنوان', addrLine, TYPE_LABEL[type], 'medium');
    }
    return out;
  }

  function shrink(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 900;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var out = c.toDataURL('image/jpeg', 0.72);
        URL.revokeObjectURL(url);
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }


  /* Every dropped picture is normalised into a single-page PDF, so one document
     model runs through review and export. The page embeds the very raster the
     reader works on, so nothing about the reading changes: the OCR still runs on
     these pixels, through the preprocessing and the box geometry. The PDF buys a
     uniform pipeline, not accuracy, and the copy says so. */
  function buildPdfFromJpeg(jpeg, w, h) {
    var enc = new TextEncoder();
    var parts = [];
    var len = 0;
    function push(u8) { parts.push(u8); len += u8.length; }
    function str(t) { push(enc.encode(t)); }
    var off = [];
    str('%PDF-1.4\n');
    off[1] = len; str('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    off[2] = len; str('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    off[3] = len; str('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    off[4] = len;
    str('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    push(jpeg);
    str('\nendstream\nendobj\n');
    var content = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im0 Do Q';
    off[5] = len;
    str('5 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
    var xref = len;
    var x = 'xref\n0 6\n0000000000 65535 f \n';
    for (var i = 1; i <= 5; i++) x += ('0000000000' + off[i]).slice(-10) + ' 00000 n \n';
    x += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    str(x);
    var out = new Uint8Array(len);
    var o = 0;
    for (var j = 0; j < parts.length; j++) { out.set(parts[j], o); o += parts[j].length; }
    return out;
  }

  async function imageToPdf(file) {
    var src = await toCanvas(file, 2200);
    if (!src) return null;
    var c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    var g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0);
    var url = c.toDataURL('image/jpeg', 0.95);
    var b64 = String(url).split(',')[1] || '';
    if (!b64) return null;
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { pdf: buildPdfFromJpeg(bytes, c.width, c.height), canvas: c, w: c.width, h: c.height };
  }

  async function readDoc(file, onStage) {
    await loadConfig();
    function stage(name, pct) { if (onStage) onStage(name, pct); }
    var isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
    var isImg = /^image\//.test(file.type);
    var doc = {
      id: 'doc_' + Math.random().toString(36).slice(2, 9),
      name: file.name,
      size: file.size,
      kind: isPdf ? 'pdf' : (isImg ? 'image' : 'other'),
      type: 'unknown',
      typeLabel: 'مستند',
      addedAt: new Date().toISOString(),
      status: 'done',
      message: '',
      candidates: []
    };
    if (isPdf) {
      try {
        stage('pdf-text', 0.08);
        var pages = await pdfLines(file);
        var text = pages.map(function (l) { return l.map(function (x) { return x.text; }).join(' '); }).join(' ');
        var quality = textQuality(text);
        var ocrPages = null;
        if (quality < 0.35) {
          // no usable text layer: read the pages as pictures instead
          stage('pdf-ocr', 0.15);
          ocrPages = await pdfOcrPages(file, 2, function (pr) { stage('ocr', pr); });
          var ocrText = ocrPages.map(function (l) { return l.map(function (x) { return x.text; }).join(' '); }).join(' ');
          if (textQuality(ocrText) > quality) { pages = ocrPages; text = ocrText; doc.ocr = true; }
        }
        stage('extract', 0.92);
        doc.type = detectType(text);
        doc.typeLabel = TYPE_LABEL[doc.type];
        doc.candidates = candidates(pages, doc.ocr ? 'any' : doc.type, { ocr: !!doc.ocr });
        if (!doc.candidates.length) {
          doc.status = 'empty';
          doc.message = 'قرأنا الملف لكن لم نجد قيمًا نعرفها. أدخل البيانات يدويًا.';
        }
      } catch (e) {
        doc.status = 'failed';
        doc.message = 'تعذر قراءة هذا الملف. جرّب نسخة أوضح أو أدخل البيانات يدويًا.';
      }
    } else if (isImg) {
      doc.preview = await shrink(file);
      try {
        stage('prepare', 0.04);
        var norm = null;
        try { norm = await imageToPdf(file); } catch (e) { norm = null; }
        if (norm) {
          // the document is a one-page PDF from here on; the pixels the reader
          // sees are the same ones the page carries
          memPdfs[doc.id] = norm.pdf;
          doc.pipeline = 'pdf';
          doc.pdfBytes = norm.pdf.length;
          doc.pdfPage = { w: norm.w, h: norm.h };
        }
        var canvas = norm ? norm.canvas : await toCanvas(file, 2200);
        var prepared = canvas;
        if (canvas) canvas._prepCanvas = null;
        if (window.ZPRE && canvas) {
          try { prepared = window.ZPRE.run(canvas, cfg().preprocess); } catch (e) { prepared = canvas; }
          if (prepared && prepared._steps) doc.prep = prepared._steps.join(' · ');
          if (canvas && prepared && prepared !== canvas) canvas._prepCanvas = prepared;
        }
        var passes = [];
        var wordSets = [];
        // pass one: prepared with the box and table rules erased (digits come out clean)
        // pass two: prepared without that step (letters and Arabic come out clean)
        // both are cheap and the better-confidence reading of each field wins
        passes.push(await ocrCanvas(prepared, function (st, pr) { stage(st, (pr || 0) * 0.5); }, '6'));
        wordSets.push(lastWords);
        // pass two is the untouched picture: preparation helps a printed form and
        // can hurt a phone photo of a screen, so both readings are kept
        passes.push(await ocrCanvas(canvas, function (st, pr) { stage(st, 0.5 + (pr || 0) * 0.5); }, '6'));
        wordSets.push(lastWords);
        var merged = [];
        var seen = {};
        var addrDoc = false;
        var warns = [];
        for (var pi = 0; pi < passes.length; pi++) {
          var t = passes[pi];
          if (!t) continue;
          var got = candidates([linesFromText(t)], 'any', { ocr: true, words: wordSets[pi] });
          var isAddr = detectType(t) === 'address';
          if (isAddr) addrDoc = true;
          if (isAddr) {
            // on a printed form the positional reader owns these fields: a text-stream
            // guess must not outrank it just because it scored higher
            var apc = cfg().addressProof || {};
            var owned = (apc.numeric || []).concat(['shortAddress']);
            got = got.filter(function (c) { return owned.indexOf(c.key) < 0; });
            try {
              var pos = await positionalRead(pi === 0 ? prepared : canvas, canvas, wordSets[pi], stage);
              got = got.concat(pos.out);
              pos.warnings.forEach(function (w) { if (warns.indexOf(w) < 0) warns.push(w); });
            } catch (e) {}
          }
          got.forEach(function (c) {
            var k = c.scope + '.' + c.key;
            if (!seen[k] || (c.conf || 0) > (seen[k].conf || 0)) { seen[k] = c; }
          });
        }
        merged = Object.keys(seen).map(function (k) { return seen[k]; });
        if (addrDoc) {
          // on the national address form a numeric field either comes back confirmed or
          // it stays empty and flagged: a plausible wrong digit is worse than a blank
          var apf = cfg().addressProof || {};
          var ownedF = (apf.numeric || []).concat(['shortAddress']);
          var thr = cfg().confidence.threshold;
          merged = merged.filter(function (c) {
            if (ownedF.indexOf(c.key) < 0) return true;
            if ((c.conf || 0) >= thr) return true;
            if (!warns.some(function (w) { return w.indexOf(c.key) < 0 && w.indexOf({ buildingNumber: 'رقم المبنى', secondaryNumber: 'الرقم الفرعي', postalCode: 'الرمز البريدي', shortAddress: 'العنوان المختصر' }[c.key] || '\u0000') >= 0; })) {
              warns.push(c.key + ': لم نصل إلى قراءة مؤكدة — اتركه فارغًا أو راجعه من المستند.');
            }
            return false;
          });
        }
        if (warns.length) doc.warnings = warns;
        doc.debugPasses = passes.map(function (t) { return String(t || '').length + ':' + String(t || '').slice(0, 120); });
        var txt = passes.filter(Boolean).sort(function (a, b) { return b.length - a.length; })[0] || '';
        stage('extract', 0.95);
        if (txt && txt.trim()) {
          doc.ocr = true;
          doc.type = detectType(txt);
          doc.typeLabel = TYPE_LABEL[doc.type];
          doc.candidates = merged;
          doc.text = norm(txt).slice(0, 4000);
          if (doc.type === 'address') {
            // one national address per document: if the page repeats the address block
            // we say so instead of picking one at random
            var postalHits = (String(txt).match(/Postal\s*Code/gi) || []).length;
            var cityHits = (String(txt).match(/\bCity\b/g) || []).length;
            if (postalHits > 1 || cityHits > 1) {
              doc.warnings = (doc.warnings || []).concat(['هذا المستند يحمل أكثر من عنوان. أُنشئ فرع واحد منه — ارفع كل عنوان في ملف منفصل ليأخذ فرعه.']);
            }
          }
          if (!doc.candidates.length) {
            doc.status = 'empty';
            doc.message = 'قرأنا الصورة لكن لم نجد قيمًا نعرفها. انسخها يدويًا من الصورة.';
          }
        } else {
          doc.status = 'image';
          doc.typeLabel = 'صورة — للمراجعة اليدوية';
          doc.message = 'لم نستطع قراءة نص من الصورة. انسخ القيم يدويًا.';
        }
      } catch (e) {
        doc.status = 'image';
        doc.typeLabel = 'صورة — للمراجعة اليدوية';
        doc.message = 'تعذر تشغيل قراءة الصور. انسخ القيم يدويًا من الصورة.';
      }
    } else {
      doc.status = 'failed';
      doc.message = 'نوع الملف غير مدعوم. استخدم PDF أو صورة.';
    }
    return doc;
  }

  window.ZEXTRACT = { readDoc: readDoc, pdfFor: function (id) { return memPdfs[id] || null; }, _imgToPdf: imageToPdf, _pdfCanvas: pdfCanvasFromBytes, prewarm: prewarm, TYPE_LABEL: TYPE_LABEL, _pos: positionalRead, _cells: findCells, _bands: bandsFromWords, _clusters: valueClusters, _crop: cropFrom, _ocr: ocrCanvas, _geo: geoFields, _rowBands: rowBands, _sa: readShortAddressRow, _prep: function (c, o) { return window.ZPRE.run(c, o); }, _canvas: toCanvas, _cfg: cfg, _lastWords: function () { return lastWords; } };
})();
