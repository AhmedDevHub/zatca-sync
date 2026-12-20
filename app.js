/* ZATCA sync — one working screen: drop documents, edit what they fill, export the workbook */
(function () {
  'use strict';
  var C = window.ZCORE, S = window.ZS, U = window.ZUI;
  var esc = U.esc, icon = U.icon;
  var installPrompt = null;
  var memPreviews = {};
  var queue = [];
  var qseq = 0;
  var collapsed = {};
  var lastFocus = null;

  /* ---------------- shell ---------------- */
  function headerHtml() {
    var isEn = window.ZI18N && window.ZI18N.lang() === 'en';
    var langBtn = '<button class="btn btn-ghost btn-icon lang-btn" data-action="lang" title="' + (isEn ? 'العربية' : 'English') + '" aria-label="' + (isEn ? 'العربية' : 'English') + '">' + (isEn ? 'ع' : 'EN') + '</button>';
    var themeBtn = '<button class="btn btn-ghost btn-icon" data-action="theme" title="' + (isEn ? 'Dark mode' : 'الوضع الداكن') + '" aria-label="' + (isEn ? 'Dark mode' : 'الوضع الداكن') + '">' + icon('moon', 18) + '</button>';
    var installBtn = '<button class="btn btn-ghost btn-icon" data-action="install" title="' + (isEn ? 'Install app' : 'تثبيت التطبيق') + '" aria-label="' + (isEn ? 'Install app' : 'تثبيت التطبيق') + '">' + icon('install', 18) + '</button>';
    var aboutBtn = '<button class="btn btn-ghost btn-icon" data-action="about" title="' + (isEn ? 'About' : 'عن الأداة') + '" aria-label="' + (isEn ? 'About' : 'عن الأداة') + '">' + icon('info', 18) + '</button>';
    return '<header class="topbar"><div class="topbar-inner">' +
      '<a class="brand" href="#/">' +
        '<span class="brand-mark">' + icon('logo', 18) + '</span>' +
        '<span class="brand-text"><span class="brand-name">ZATCA sync</span></span>' +
      '</a>' +
      '<span class="flow-tag">' + (isEn ? 'PDF · image → .xlsx' : 'PDF · صورة → .xlsx') + '</span>' +
      '<div class="topbar-actions">' + langBtn + themeBtn + installBtn + aboutBtn + '</div>' +
    '</div></header>';
  }

  function footerHtml() {
    return '<footer class="footer"><div class="footer-inner">' +
      '<div class="copy">© 2026 Ahmed Ashraf — جميع الحقوق محفوظة</div>' +
      '<div class="row" style="gap:14px">' +
        '<a href="#" data-action="about">عن الأداة</a>' +
        '<span class="hide-sm" style="opacity:.6">|</span>' +
        '<span class="hide-sm">بياناتك في هذا التاب فقط وتُمسح عند الإغلاق</span>' +
      '</div>' +
    '</div></footer>';
  }

  /* ---------------- pieces ---------------- */
  function statusChip(co, key, value, scope, branch) {
    if (!C.clean(value)) return '<span class="chip missing">' + icon('alert', 12) + '<span class="txt">ناقص</span></span>';
    var src = C.sourceOf(co, scope, branch, key);
    if (!src) return '<span class="chip manual">' + icon('edit', 12) + '<span class="txt">إدخال يدوي</span></span>';
    return '<span class="chip doc">' + icon('doc', 12) + '<span class="txt">' + esc(src) + '</span></span>';
  }

  function fieldHtml(o) {
    var id = 'f_' + o.scope + '_' + (o.branchId || 'x') + '_' + o.key;
    var val = o.value === undefined || o.value === null ? '' : o.value;
    var dirAttr = o.ltr ? ' dir="ltr" inputmode="numeric" autocomplete="off"' : ' autocomplete="off"';
    var input = o.textarea
      ? '<textarea class="textarea" id="' + id + '" rows="2" data-f="' + o.scope + ':' + (o.branchId || '') + ':' + o.key + '" placeholder="' + esc(o.placeholder || '') + '">' + esc(val) + '</textarea>'
      : (o.select
        ? '<select class="select" id="' + id + '" data-f="' + o.scope + ':' + (o.branchId || '') + ':' + o.key + '">' + o.select + '</select>'
        : '<input class="input' + (o.ltr ? ' mono' : '') + '" id="' + id + '" type="text" value="' + esc(val) + '"' + dirAttr + ' data-f="' + o.scope + ':' + (o.branchId || '') + ':' + o.key + '" placeholder="' + esc(o.placeholder || '') + '">');
    return '<div class="field' + (o.wide ? ' wide' : '') + '" data-wrap="' + o.scope + ':' + (o.branchId || '') + ':' + o.key + '">' +
      '<label for="' + id + '">' + esc(o.label) + (o.optional ? ' <span class="req">اختياري</span>' : '') + '</label>' +
      input +
      '<div class="meta-line" data-meta>' + (o.chip || '') + '</div>' +
      '<div data-msgs></div>' +
    '</div>';
  }

  function stats(co) { return C.stats(co); }
  function issueCount(co) {
    var list = C.validateCompany(co);
    return {
      errs: list.filter(function (i) { return i.level === 'error'; }).length,
      warns: list.filter(function (i) { return i.level === 'warn'; }).length
    };
  }

  /* ---------------- documents block ---------------- */
  var STAGE_TEXT = {
    'download': 'تنزيل قارئ الصور',
    'prepare': 'تحضير الملف',
    'pdf-text': 'قراءة نص الملف',
    'pdf-ocr': 'تحويل الصفحات إلى صور',
    'ocr': 'قراءة الصورة',
    'extract': 'استخراج القيم'
  };

  function queueHtml() {
    if (!queue.length) return '';
    return '<div class="queue" id="doc-queue">' + queue.map(function (q) {
      var badge;
      if (q.status === 'reading') {
        var label = STAGE_TEXT[q.stage] || 'جارٍ القراءة';
        if (q.stage === 'download') {
          // the reader is ~12 MB and is kept on the device after the first time, so
          // say that plainly and show the seconds ticking instead of a stuck percent
          var secs = Math.max(0, Math.round((Date.now() - (q.startedAt || Date.now())) / 1000));
          badge = '<span class="pill neutral"><span class="spinner"></span>' + esc(label) +
            ' <span data-q-elapsed="' + q.id + '">' + secs + 'ث</span> · أول مرة فقط</span>';
        } else {
          badge = '<span class="pill neutral"><span class="spinner"></span>' + esc(label) + (q.pct ? ' ' + q.pct + '%' : '') + '</span>';
        }
      } else if (q.status === 'failed') {
        badge = '<span class="pill err">تعذرت القراءة</span>';
      } else {
        badge = '<span class="pill ok">' + esc(q.note || '') + '</span>';
      }
      return '<div class="queue-row ' + q.status + '">' +
        '<span class="q-icon">' + icon('doc', 15) + '</span>' +
        '<span class="q-name">' + esc(q.name) + '</span>' +
        '<span class="q-size">' + Math.max(1, Math.round(q.size / 1024)) + ' كيلوبايت</span>' +
        badge +
        (q.status === 'failed' && q.file ? '<button class="btn btn-sm btn-ghost" data-retry="' + q.id + '">إعادة المحاولة</button>' : '') +
        '</div>';
    }).join('') + '</div>';
  }
  /* the bottom bar is outside the re-rendered area, so it is updated on its own */
  function updateCount() {
    var el = document.querySelector('.actionbar .count');
    if (!el) return;
    var co = S.active();
    var docs = (co && co.docs) ? co.docs : [];
    var reading = queue.filter(function (q) { return q.status === 'reading'; }).length;
    var ready = docs.filter(function (d) { return d.status !== 'failed'; }).length;
    var isEn = window.ZI18N && window.ZI18N.lang() === 'en';
    el.textContent = isEn
      ? ready + ' of ' + (docs.length + reading) + ' ready'
      : ready + ' من ' + (docs.length + reading) + ' جاهزة';
  }
  var qTicker = null;
  function queueTicker() {
    var anyDownload = queue.some(function (q) { return q.status === 'reading' && q.stage === 'download'; });
    if (anyDownload && !qTicker) {
      qTicker = setInterval(function () {
        var live = queue.filter(function (q) { return q.status === 'reading' && q.stage === 'download'; });
        if (!live.length) { clearInterval(qTicker); qTicker = null; return; }
        live.forEach(function (q) {
          var el = document.querySelector('[data-q-elapsed="' + q.id + '"]');
          if (el) el.textContent = Math.max(0, Math.round((Date.now() - (q.startedAt || Date.now())) / 1000)) + 'ث';
        });
      }, 1000);
    }
  }
  function paintQueue() {
    var el = document.getElementById('doc-queue');
    var html = queueHtml();
    if (el) { if (el.outerHTML !== html) el.outerHTML = html; }
    else if (html) {
      var host = document.getElementById('dropzone');
      if (host && host.parentNode) host.insertAdjacentHTML('afterend', html);
    }
    var q = document.getElementById('doc-queue');
    if (q && window.ZI18N) window.ZI18N.apply(q);
    queueTicker();
    updateCount();
  }

  function docCards(co) {
    var docs = co.docs || [];
    var isEn = window.ZI18N && window.ZI18N.lang() === 'en';
    if (!docs.length) return '';
    return '<div class="stack" style="margin-top:14px">' + docs.map(function (d) {
      var src = memPreviews[d.id] || d.preview;
      var thumb = d.kind === 'image' && src
        ? '<div class="doc-thumb"><img src="' + src + '" alt=""></div>'
        : '<div class="doc-thumb">' + icon(d.kind === 'image' ? 'image' : 'doc', 20) + '</div>';
      var failed = d.status === 'failed';
      var readOk = !failed && (d.status === 'ok' || (d.candidates || []).length > 0);
      var statusIcon = readOk ? 'check' : 'alert';
      var statusTone = failed ? ' err' : (readOk ? '' : ' warn');
      var msg = failed
        ? (d.message || (isEn ? 'Could not read this document.' : 'تعذرت قراءة هذا المستند.'))
        : ((d.warnings && d.warnings.length) ? d.warnings.join(' · ')
          : (d.message || ((d.candidates || []).length + (isEn ? ' values found' : ' قيمة مقروءة') + (d.ocr ? ' · OCR' : ''))));
      var kb = Math.max(1, Math.round(d.size / 1024));
      return '<div class="doc-card">' +
        '<div class="doc-main">' + thumb +
          '<div class="grow" style="min-width:0">' +
            '<div class="doc-name">' + esc(d.name) + '</div>' +
            '<div class="doc-size">' + kb + ' KB · ' + esc(isEn ? (d.kind === 'image' ? 'Image' : 'PDF') : d.typeLabel) + '</div>' +
          '</div>' +
          '<button class="doc-x" data-del-doc="' + d.id + '" title="' + (isEn ? 'Remove' : 'إزالة') + '" aria-label="' + (isEn ? 'Remove' : 'إزالة') + '">' + icon('x', 18) + '</button>' +
        '</div>' +
        '<div class="doc-status">' +
          '<span class="msg' + statusTone + '">' + icon(statusIcon, 15) + '<span>' + esc(msg) + '</span></span>' +
          '<button class="pill-btn" data-review="' + d.id + '">' + icon('doc', 15) + (isEn ? 'Review' : 'مراجعة') + '</button>' +
        '</div>' +
        ((d.kind === 'image' || d.text) ? '<div class="doc-tools">' +
          (d.kind === 'image' ? '<button class="btn btn-sm btn-ghost" data-preview-doc="' + d.id + '">' + icon('image', 14) + (d.pipeline === 'pdf' ? (isEn ? ' View document' : ' عرض المستند') : (isEn ? ' View image' : ' عرض الصورة')) + '</button>' : '') +
          (d.text ? '<button class="btn btn-sm btn-ghost" data-doc-text="' + d.id + '">' + icon('doc', 14) + (isEn ? ' Read text' : ' النص المقروء') + '</button>' : '') +
        '</div>' : '') +
        (d.text ? '<div class="doc-text" data-doc-text-box="' + d.id + '" hidden>' + esc(d.text) + '</div>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function suggestionsBlock(co) {
    var docs = co.docs || [];
    var branchOpts = co.branches.map(function (b) { return '<option value="' + b.id + '">' + esc(b.name || 'فرع') + '</option>'; }).join('');
    var html = '';
    docs.forEach(function (d) {
      var list = (d.candidates || []).filter(function (c) { return !c.dismissed; });
      if (!list.length) return;
      html += '<div class="sugg-group"><div class="row" style="gap:8px;margin-bottom:8px;flex-wrap:wrap">' +
        '<span class="chip doc">' + icon('doc', 12) + '<span class="txt">' + esc(d.name) + '</span></span>' +
        '<span class="sugg-doc-type">' + esc(d.typeLabel) + '</span></div>' +
        list.map(function (c) {
          var i = d.candidates.indexOf(c);
          var target = c.scope === 'branch'
            ? '<select class="select" data-sugg-branch="' + d.id + ':' + i + '" style="padding:5px 8px;font-size:12.5px;width:auto;margin-top:5px">' + branchOpts + '</select>'
            : '<div style="margin-top:4px"><span class="pill neutral">الشركة</span></div>';
          var confTxt = (typeof c.conf === 'number') ? c.conf.toFixed(2) : '';
          var low = !!c.lowConf && !c.applied;
          if (c.applied) {
            // an accepted value keeps its place and says so, so scrolling back finds it
            return '<div class="sugg ok" data-acc-row="' + d.id + ':' + i + '">' +
              '<div><div class="sugg-label">' + esc(c.label) + '</div>' +
                '<div class="sugg-src">' + esc(c.source) + '</div></div>' +
              '<div><div class="sugg-val">' + esc(c.value) + '</div></div>' +
              '<div class="sugg-actions"><span class="accepted-tick">' + icon('check', 14) + (c.auto ? ' تلقائي' : ' معتمد') + '</span></div>' +
              '</div>';
          }
          return '<div class="sugg' + (low ? ' low' : '') + '">' +
            '<div><div class="sugg-label">' + esc(c.label) +
              (c.ocr ? ' <span class="pill warn">من OCR — راجعها</span>' : '') +
              (confTxt ? ' <span class="pill ' + (low ? 'warn' : 'neutral') + '">' + confTxt + '</span>' : '') +
              '</div><div class="sugg-src">' + esc(c.source) + '</div></div>' +
            '<div><div class="sugg-val">' + esc(c.value) + '</div>' + target + '</div>' +
            '<div class="sugg-actions">' +
              '<button class="btn btn-sm btn-primary" data-apply="' + d.id + ':' + i + '">اعتماد</button>' +
              '<button class="btn btn-sm btn-ghost" data-dismiss="' + d.id + ':' + i + '">تجاهل</button>' +
            '</div></div>';
        }).join('') + '</div>';
    });
    if (!html) return '';
    return '<div class="sugg-panel"><div class="sugg-title">اقتراحات من المستندات</div>' +
      '<div class="sugg-hint">راجع كل قيمة قبل اعتمادها. ما تعتمده يُسجَّل مع مصدره في ملف Excel.</div>' + html + '</div>';
  }

  function docsBlock(co) {
    var isEn = window.ZI18N && window.ZI18N.lang() === 'en';
    return '<section class="drop-card" id="docs">' +
        '<div class="dropzone" id="dropzone">' +
          '<div class="dz-circle">' + icon('upload', 24) + '</div>' +
          '<div class="dz-title">' + (isEn ? 'Add documents' : 'أضف المستندات') + '</div>' +
          '<div class="dz-sub">' + (isEn
            ? 'PDF, JPG, PNG or WEBP<span class="sep">·</span>up to 20 MB<span class="sep">·</span>several at once'
            : 'PDF أو صورة<span class="sep">·</span>حتى 20 ميجابايت<span class="sep">·</span>عدة ملفات معًا') + '</div>' +
          '<input type="file" id="file-input" accept="application/pdf,image/*" multiple hidden>' +
        '</div>' +
        queueHtml() + docCards(co) + suggestionsBlock(co) +
      '</section>';
  }

  /* ---------------- data block ---------------- */
  var TAX_GROUPS = ['ضريبة القيمة المضافه', 'ضريبة القيمة المضافة 15%', 'معفاة من الضريبة', 'نسبة صفرية'];
  function selectHtml(key, value, options) {
    return options.map(function (o) {
      return '<option value="' + esc(o) + '"' + (o === value ? ' selected' : '') + '>' + esc(o) + '</option>';
    }).join('');
  }

  function generalBlock(co) {
    var fields = C.GENERAL_FIELDS.map(function (f) {
      var val = (co.general && co.general[f.k]) || '';
      return fieldHtml({
        scope: 'general', key: f.k, label: f.label, value: val, ltr: f.ltr,
        placeholder: f.def || '', chip: statusChip(co, f.k, C.valueOf(co, 'general', null, f.k), 'general', null)
      });
    }).join('');
    return '<section class="card group-card" id="general">' +
      '<div class="card-head"><div><div class="card-title">بيانات الشركة</div>' +
        '<div class="card-hint">نفس ترتيب شاشة «عام» في فودكس. كل قيمة تظهر مع مصدرها.</div></div>' +
        '<span class="pill neutral">' + C.GENERAL_FIELDS.length + ' حقول</span>' +
      '</div><div class="card-body"><div class="form-grid">' + fields + '</div></div></section>';
  }

  function branchBody(co, b) {
    function F(key, label, opts) {
      var f = C.BRANCH_FIELDS.filter(function (x) { return x.k === key; })[0] || {};
      opts = opts || {};
      return fieldHtml({
        scope: 'branch', branchId: b.id, key: key, label: label || f.label,
        value: b[key] || '', ltr: opts.ltr !== undefined ? opts.ltr : f.ltr,
        textarea: opts.textarea, wide: opts.wide, placeholder: opts.placeholder || (f.type === 'time' ? '00:00' : ''),
        chip: statusChip(co, key, b[key], 'branch', b)
      });
    }
    var tax = '<div class="section"><div class="section-head"><span class="section-num">1</span>' +
      '<div><div class="section-title">البيانات الضريبية</div></div></div><div class="form-grid">' +
        fieldHtml({ scope: 'branch', branchId: b.id, key: 'taxGroup', label: 'مجموعة ضريبية', value: b.taxGroup || '', select: selectHtml('taxGroup', b.taxGroup, TAX_GROUPS), chip: statusChip(co, 'taxGroup', b.taxGroup, 'branch', b) }) +
        F('branchTaxRegName', 'اسم التسجيل الضريبي للفرع') +
        F('branchVatNumber', 'الرقم الضريبي للفرع') +
        '<div class="field"><label>تجاوز مقصود</label><label class="switch"><input type="checkbox" data-override="' + b.id + '"' + (b.overrideVat ? ' checked' : '') + '>' +
          '<span class="track"></span><span>الرقم الضريبي للفرع مختلف عن الشركة بشكل مقصود</span></label>' +
          '<div class="meta-line"><span class="chip">' + icon('info', 12) + '<span class="txt">اتركه مغلقًا ليطابق رقم الشركة تلقائيًا</span></span></div></div>' +
      '</div></div>';
    var addr = '<div class="section"><div class="section-head"><span class="section-num">2</span>' +
      '<div><div class="section-title">العنوان الوطني</div><div class="section-sub">لكل فرع عنوانه الوطني المستقل</div></div></div>' +
      '<div class="form-grid">' +
        fieldHtml({ scope: 'branch', branchId: b.id, key: 'shortAddress', label: 'العنوان المختصر', value: b.shortAddress || '', ltr: true, placeholder: 'RRAA1234', chip: statusChip(co, 'shortAddress', b.shortAddress, 'branch', b) }) +
        F('postalCode') +
        F('address', 'العنوان', { wide: true, textarea: true, placeholder: 'الرياض، حي العليا، طريق الملك فهد، 12211' }) +
        F('street') + F('buildingNumber', 'رقم المبنى', { placeholder: '1234' }) +
        F('secondaryNumber', 'الرقم الفرعي', { placeholder: '5678' }) + F('city', 'المدينة', { placeholder: 'الرياض' }) +
        F('district', 'الحي', { placeholder: 'حي العليا' }) +
      '</div></div>';
    var extra = '<div class="section"><div class="section-head"><span class="section-num">3</span>' +
      '<div><div class="section-title">بيانات إضافية</div></div></div><div class="form-grid">' +
        F('crNumber') +
      '</div></div>';
    return tax + addr + extra;
  }

  function branchCard(co, b, i) {
    var filled = C.BRANCH_FIELDS.filter(function (f) { return C.clean(b[f.k]); }).length;
    var pct = Math.round((filled / C.BRANCH_FIELDS.length) * 100);
    var isOpen = !collapsed[b.id];
    return '<article class="card branch-card" data-bid="' + b.id + '">' +
      '<div class="branch-head" data-branch-toggle="' + b.id + '">' +
        '<span class="grip" title="اسحب للترتيب" aria-hidden="true">' + icon('grip', 16) + '</span>' +
        '<div class="branch-badge">' + esc(b.code || ('0' + (i + 1))) + '</div>' +
        '<div class="grow" style="min-width:0">' +
          '<div class="branch-name">' + esc(b.name || 'فرع بدون اسم') + '</div>' +
          '<div class="branch-sub">' + filled + ' من ' + C.BRANCH_FIELDS.length + ' حقل · ' + pct + '%</div>' +
        '</div>' +
        '<div class="branch-side">' +
          '<span class="mover">' +
            (i > 0 ? '<button class="btn btn-sm btn-ghost btn-icon" data-move="up" data-bid="' + b.id + '" title="لأعلى">' + icon('chevron', 14) + '</button>' : '') +
            (i < co.branches.length - 1 ? '<button class="btn btn-sm btn-ghost btn-icon" data-move="down" data-bid="' + b.id + '" title="لأسفل">' + icon('chevron', 14) + '</button>' : '') +
          '</span>' +
          (co.branches.length > 1 ? '<button class="btn btn-sm btn-ghost btn-icon" data-action="delete-branch" data-bid="' + b.id + '" title="حذف الفرع">' + icon('trash', 15) + '</button>' : '') +
          '<button class="btn btn-sm btn-ghost btn-icon" data-branch-toggle="' + b.id + '" aria-label="' + (isOpen ? 'collapse' : 'expand') + '">' + icon('chevron', 16) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="branch-body"' + (isOpen ? '' : ' hidden') + '>' +
        '<div class="form-grid" style="margin-bottom:6px">' +
          fieldHtml({ scope: 'branch', branchId: b.id, key: 'name', label: 'اسم الفرع', value: b.name || '', placeholder: 'مثال: الرياض - حي العليا' }) +
          fieldHtml({ scope: 'branch', branchId: b.id, key: 'code', label: 'رقم الفرع في فودكس', value: b.code || '', ltr: true, placeholder: 'B01' }) +
        '</div>' + branchBody(co, b) +
      '</div>' +
    '</article>';
  }

  function branchesBlock(co) {
    var list = co.branches.length
      ? '<div class="branch-list">' + co.branches.map(function (b, i) { return branchCard(co, b, i); }).join('') + '</div>'
      : '<div class="empty"><div class="em-icon">' + icon('building', 24) + '</div>' +
        '<h3>لا يوجد فروع بعد</h3><p>أضف الفرع الأول، ثم املأ بياناته من شاشة «تعديل الفرع» في فودكس.</p>' +
        '<button class="btn btn-primary" data-action="new-branch">' + icon('plus', 16) + ' إضافة فرع</button></div>';
    return '<section class="branches-wrap">' +
      '<div class="branches-head">' +
        '<div><div class="card-title">الفروع</div><div class="card-hint">لكل فرع عنوانه الوطني وبياناته الضريبية. اسحب الصفوف لترتيبها.</div></div>' +
        '<button class="btn btn-primary btn-sm" data-action="new-branch">' + icon('plus', 15) + ' إضافة فرع</button>' +
      '</div>' + list + '</section>';
  }

  function exportBlock(co) {
    var st = stats(co);
    var n = issueCount(co);
    var canExport = n.errs === 0;
    return '<section class="card export-card" id="export">' +
      '<div class="summary-hero">' + U.ring(st.all.pct, 92, 8) +
        '<div class="grow"><div class="summary-title">جاهزية الملف</div>' +
          '<div class="summary-sub">' +
            (canExport ? (n.warns ? 'لا أخطاء تمنع التصدير. ' + n.warns + ' ملاحظة تحتاج نظرة.' : 'لا أخطاء تمنع التصدير. كل شيء سليم.')
                        : n.errs + ' خطأ يجب إصلاحه قبل التصدير.') +
          '</div>' +
          '<div class="kpis" style="margin-top:12px">' +
            '<div class="kpi"><div class="k">إجمالي الحقول</div><div class="v">' + st.all.total + '</div></div>' +
            '<div class="kpi"><div class="k">مكتملة</div><div class="v" style="color:var(--ok)">' + st.all.filled + '</div></div>' +
            '<div class="kpi"><div class="k">فارغة</div><div class="v" style="color:var(--warn)">' + st.all.empty + '</div></div>' +
          '</div></div>' +
        '<div class="export-side">' +
          '<button class="btn btn-primary btn-lg" data-action="export"' + (canExport ? '' : ' disabled') + '>' + icon('download', 17) + ' تصدير ملف Excel</button>' +
          '<div class="export-note">ورقة عامة + ورقة لكل فرع + ملخص</div>' +
        '</div>' +
      '</div>' +
      '<div class="export-foot row" style="gap:10px;flex-wrap:wrap">' +
        '<button class="btn btn-sm" data-action="backup">' + icon('download', 15) + ' تنزيل نسخة JSON</button>' +
        '<button class="btn btn-sm" data-action="import-backup">' + icon('upload', 15) + ' استيراد نسخة</button>' +
        '<span class="grow"></span>' +
        '<span class="hint" data-save-state>في الذاكرة فقط</span>' +
      '</div></section>';
  }

  /* ---------------- page ---------------- */
  function render() {
    var app = document.getElementById('app');
    var co = S.active();
    if (!co && S.single) { try { co = S.single(); } catch (e) {} }
    if (!co) { app.innerHTML = headerHtml() + '<main class="main"><div class="card"><div class="empty"><h3>ZATCA sync</h3></div></div></main>' + footerHtml(); return; }
    var st = stats(co);
    var n = issueCount(co);

    var isEn = window.ZI18N && window.ZI18N.lang() === 'en';
    var head = '<div class="page-head work-head">' +
      '<div style="min-width:0">' +
        '<h2 class="company-line">' + esc(co.name || (isEn ? 'Untitled company' : 'شركة بدون اسم')) + '</h2>' +
        '<div class="page-sub">' +
          (co.general && co.general.vatNumber ? (isEn ? 'VAT ' : 'الرقم الضريبي ') + esc(co.general.vatNumber) + ' · ' : '') +
          co.branches.length + (isEn ? (co.branches.length === 1 ? ' branch · ' : ' branches · ') : ' فرع · ') + Math.round(st.all.pct * 100) + '%</div>' +
      '</div>' +
      '<div class="row" style="gap:8px">' +
        '<span class="pill ' + (n.errs ? 'err' : 'ok') + '">' + (n.errs ? n.errs + (isEn ? ' errors' : ' خطأ') : (isEn ? 'Valid' : 'سليم')) + '</span>' +
        '<button class="btn btn-sm" data-action="rename-company">' + icon('edit', 15) + '<span class="hide-sm">' + (isEn ? 'Rename' : 'تعديل الاسم') + '</span></button>' +
      '</div>' +
    '</div>';

    var hero = '<section class="hero">' +
      '<h1>' + (isEn ? 'Company papers in,<br>Excel sheet out.' : 'مستندات الشركة داخلة،<br>وملف الإكسل خارج.') + '</h1>' +
      '<p>' + (isEn
        ? 'Add the commercial registration, VAT and national address certificates, or Foodics screenshots. Every value is read from the document itself, Arabic and English, and you check it before you download.'
        : 'أضف شهادة السجل التجاري وشهادة الضريبة وإثبات العنوان الوطني، أو صور شاشات فودكس. تُقرأ كل قيمة من المستند نفسه، عربي وإنجليزي، وتراجعها قبل التنزيل.') + '</p>' +
    '</section>';

    var docsReady = (co.docs || []).filter(function (d) { return d.status !== 'failed'; }).length;
    var bar = '<div class="actionbar"><div class="actionbar-inner">' +
      '<span class="count"></span>' +
      '<span class="grow"></span>' +
      '<a class="btn btn-ghost" href="#export">' + (isEn ? 'Summary' : 'الملخص') + '</a>' +
      '<button class="btn btn-primary" data-action="export"' + ((n.errs || !docsReady) ? ' disabled' : '') + '>' + icon('download', 16) + (isEn ? ' Download Excel' : ' تنزيل Excel') + '</button>' +
    '</div></div>';

    var headOut = (co.docs && co.docs.length) ? head : '';
    app.innerHTML = headerHtml() + '<main class="main work">' + hero + headOut + docsBlock(co) + generalBlock(co) + branchesBlock(co) + exportBlock(co) + '</main>' + bar + footerHtml();

    updateCount();
    bindDocEvents(co);
    bindBranchDrag(co);
    refreshValidation();
    if (window.ZI18N) { window.ZI18N.apply(app); window.ZI18N.applyTheme(); }
  }

  /* ---------------- validation paint ---------------- */
  function wrapKey(scope, branchId, key) { return scope + ':' + (branchId || '') + ':' + key; }
  function refreshValidation() {
    var co = S.active();
    if (!co) return;
    var wraps = document.querySelectorAll('[data-wrap]');
    wraps.forEach(function (w) {
      w.classList.remove('bad', 'warn');
      var box = w.querySelector('[data-msgs]');
      if (box) box.innerHTML = '';
    });
    var issues = C.validateCompany(co);
    var grouped = {};
    issues.forEach(function (i) {
      var k = wrapKey(i.scope, i.branchId, i.field);
      (grouped[k] = grouped[k] || []).push(i);
    });
    Object.keys(grouped).forEach(function (k) {
      var w = document.querySelector('[data-wrap="' + k + '"]');
      if (!w) return;
      var list = grouped[k];
      var hasErr = list.some(function (i) { return i.level === 'error'; });
      w.classList.add(hasErr ? 'bad' : 'warn');
      var box = w.querySelector('[data-msgs]');
      if (box) {
        box.innerHTML = list.map(function (i) {
          return '<div class="msg ' + (i.level === 'error' ? 'err' : 'warn') + '">' +
            icon(i.level === 'error' ? 'alert' : 'info', 12) + '<span>' + esc(i.msg) + '</span></div>';
        }).join('');
      }
    });
    if (window.ZI18N && window.ZI18N.lang() === 'en') {
      wraps.forEach(function (w) {
        var box = w.querySelector('[data-msgs]');
        if (box) window.ZI18N.apply(box);
      });
    }
  }
  function updateMeta(scope, branchId, key, value) {
    var w = document.querySelector('[data-wrap="' + wrapKey(scope, branchId, key) + '"]');
    if (!w) return;
    var meta = w.querySelector('[data-meta]');
    if (!meta) return;
    var co = S.active();
    var branch = branchId ? S.branch(co, branchId) : null;
    meta.innerHTML = statusChip(co, key, value, scope, branch);
    if (window.ZI18N) window.ZI18N.apply(meta);
  }

  /* ---------------- documents: read, drop, preview ---------------- */
  function bindDocEvents(co) {
    var dz = document.getElementById('dropzone');
    var input = document.getElementById('file-input');
    if (!dz || !input) return;
    dz.addEventListener('click', function (e) {
      if (e.target.closest('button') || e.target === input) return;
      input.click();
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('hot'); });
    });
    ['dragleave'].forEach(function (ev) {
      dz.addEventListener(ev, function () { dz.classList.remove('hot'); });
    });
    dz.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.remove('hot');
      document.body.classList.remove('dropping');
      if (e.dataTransfer && e.dataTransfer.files.length) handleFiles(co, e.dataTransfer.files);
    });
    input.addEventListener('change', function () {
      if (input.files) handleFiles(co, input.files);
    });
  }

  function hasFiles(e) {
    var t = e.dataTransfer && e.dataTransfer.types;
    if (!t) return false;
    for (var i = 0; i < t.length; i++) if (t[i] === 'Files') return true;
    return false;
  }
  var dragDepth = 0;
  function initGlobalDrop() {
    document.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      document.body.setAttribute('data-drop-label', window.ZI18N && window.ZI18N.lang() === 'en' ? 'Drop the files here' : 'أفلت الملفات هنا');
      document.body.classList.add('dropping');
    });
    document.addEventListener('dragover', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });
    document.addEventListener('dragleave', function () {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) document.body.classList.remove('dropping');
    });
    document.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove('dropping');
      var co = S.active();
      if (!co || !e.dataTransfer || !e.dataTransfer.files.length) return;
      handleFiles(co, e.dataTransfer.files);
    });
  }

  function timeoutAfter(ms) {
    var t;
    var p = new Promise(function (_, reject) {
      t = setTimeout(function () { reject(new Error('timeout')); }, ms);
    });
    p.cancel = function () { clearTimeout(t); };
    return p;
  }

  /* A value that clears the confidence threshold lands in its field by itself: the
     point of the tool is that a confident read needs no press. Below the threshold
     it stays a yellow suggestion with its accept control. Every auto-filled field
     keeps its source and score so he can still see where it came from. */
  function newBranchFor(co) {
    var n = (co.branches || []).length + 1;
    var nb = S.emptyBranch((window.ZI18N && ZI18N.lang() === 'en' ? 'Branch ' : 'فرع ') + n, 'B' + String(n).padStart(2, '0'));
    nb.taxGroup = 'ضريبة القيمة المضافه';
    nb.branchTaxRegName = co.general.taxRegName || '';
    nb.branchVatNumber = co.general.vatNumber || '';
    nb.crNumber = co.general.crNumber || '';
    // provenance has to be true: a copied value is not the reviewer's own typing
    nb.sources = nb.sources || {};
    nb.sources.taxGroup = { text: 'قيمة افتراضية في النظام' };
    if (nb.branchTaxRegName) nb.sources.branchTaxRegName = { text: 'من بيانات الشركة' };
    if (nb.branchVatNumber) nb.sources.branchVatNumber = { text: 'من بيانات الشركة' };
    if (nb.crNumber) nb.sources.crNumber = { text: 'من بيانات الشركة' };
    co.branches = co.branches || [];
    co.branches.push(nb);
    return nb;
  }

  /* Which branch a document fills. A national address document claims a branch of
     its own, in the order it was dropped, and is remembered on the branch so a
     second address never lands in the same one. Other documents (a VAT or CR
     certificate) fill the first branch, creating it if there is none. */
  function branchForDoc(co, doc) {
    if (doc.branchId) {
      var known = S.branch(co, doc.branchId);
      if (known) return known;
    }
    if (doc.type === 'address') {
      var free = (co.branches || []).filter(function (b) { return !b.claimDocId; })[0];
      if (!free) free = newBranchFor(co);
      free.claimDocId = doc.id;
      doc.branchId = free.id;
      return free;
    }
    if (co.branches && co.branches.length) {
      doc.branchId = co.branches[0].id;
      return co.branches[0];
    }
    var nb = newBranchFor(co);
    doc.branchId = nb.id;
    return nb;
  }

  function autoApply(co, doc) {
    var thr = 0.85;
    try { thr = window.ZEXTRACT._cfg().confidence.threshold; } catch (e) {}
    var applied = 0;
    var kept = 0;
    (doc.candidates || []).forEach(function (c) {
      if (c.applied || c.dismissed) return;
      var conf = (typeof c.conf === 'number') ? c.conf : 0;
      if (conf < thr) { kept++; return; }
      var src = { text: c.source + ' · تلقائي ' + conf.toFixed(2), auto: true, conf: conf };
      if (c.scope === 'general') {
        co.general[c.key] = c.value;
        co.sources = co.sources || {};
        co.sources[c.key] = src;
        if (c.key === 'addressHint') delete co.general.addressHint;
      } else {
        var t = branchForDoc(co, doc);
        t[c.key] = c.value;
        t.sources = t.sources || {};
        t.sources[c.key] = src;
      }
      c.applied = true;
      c.auto = true;
      c.lowConf = false;
      applied++;
    });
    if (applied) S.touch(co);
    doc.autoApplied = applied;
    doc.keptForReview = kept;
    return applied;
  }

  // One file, on its own. Nothing here can hold another file up.
  async function readOne(item, co) {
    var file = item.file;
    var isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
    // a phone gets a generous but finite wait: never an endless spinner. A first
    // visit may still be downloading the reader (~12 MB), so the bootstrap gets its
    // own budget: download time must never be spent against the read, which is what
    // left a first document with every field empty.
    var BOOT_LIMIT = 300000;
    var READ_LIMIT = isPdf ? 45000 : 120000;
    var WORK = { 'pdf-text': 1, 'pdf-ocr': 1, 'ocr': 1, 'extract': 1 };
    var gate = (function () {
      var t = null, rejectFn;
      var p = new Promise(function (_, reject) { rejectFn = reject; });
      return {
        promise: p,
        arm: function (ms) { clearTimeout(t); t = setTimeout(function () { rejectFn(new Error('timeout')); }, ms); },
        cancel: function () { clearTimeout(t); }
      };
    })();
    gate.arm(BOOT_LIMIT);
    var working = false;
    try {
      var doc = await Promise.race([
        window.ZEXTRACT.readDoc(file, function (stage, pr) {
          if (item.status !== 'reading') return;
          if (!working && stage && WORK[stage]) { working = true; gate.arm(READ_LIMIT); }
          var pct = Math.max(1, Math.min(99, Math.round((pr || 0) * 100)));
          var changed = (item.stage !== stage) || (item.pct !== pct);
          if (stage) item.stage = stage;
          item.pct = pct;
          if (changed) paintQueue();
        }),
        gate.promise
      ]);
      gate.cancel();
      if (doc.preview) memPreviews[doc.id] = doc.preview;
      delete doc.preview;
      co.docs = co.docs || [];
      co.docs.push(doc);
      if (doc.status !== 'failed') autoApply(co, doc);
      item.status = doc.status === 'failed' ? 'failed' : 'done';
      item.note = doc.status === 'failed' ? '' : ((doc.candidates || []).length + ' قيمة');
      // the row and the bottom-bar count must follow the document the moment it lands,
      // not at the next unrelated repaint
      paintQueue();
      S.touch(co);
    } catch (e) {
      gate.cancel();
      item.status = 'failed';
      item.note = '';
      paintQueue();
    }
    paintQueue();
    render();
  }

  async function handleFiles(co, files) {
    var list = Array.prototype.slice.call(files).slice(0, 8);
    if (!list.length) return;
    queue = list.map(function (f) {
      return {
        id: 'q' + (++qseq), file: f, name: f.name, size: f.size,
        status: 'reading', stage: '', pct: 0, note: '', startedAt: Date.now()
      };
    });
    paintQueue();
    // the reader is needed for photos: start fetching it while the PDFs read
    if (list.some(function (f) { return /^image\//.test(f.type); })) {
      try { window.ZEXTRACT.prewarm(); } catch (e) {}
    }
    await Promise.all(queue.map(function (item) { return readOne(item, co); }));
    var ok = queue.filter(function (q) { return q.status === 'done'; }).length;
    var bad = queue.length - ok;
    U.toast(bad ? ok + ' مستند تم، ' + bad + ' تعذرت قراءته' : 'تمت إضافة المستندات', bad ? 'warn' : 'ok');
    // finished rows tidy themselves away, a failed row stays so its retry button is there
    var mine = queue;
    setTimeout(function () {
      if (queue !== mine) return;
      if (mine.some(function (q) { return q.status === 'failed'; })) return;
      queue = [];
      paintQueue();
    }, 2600);
  }

  function retryDoc(id) {
    var item = queue.filter(function (q) { return q.id === id; })[0];
    var co = S.active();
    if (!item || !item.file || !co) return;
    item.status = 'reading';
    item.stage = '';
    item.pct = 0;
    item.note = '';
    paintQueue();
    readOne(item, co);
  }

  function applySuggestion(co, docId, idx, branchId) {
    var doc = (co.docs || []).filter(function (d) { return d.id === docId; })[0];
    if (!doc) return;
    var c = doc.candidates[idx];
    if (!c) return;
    var src = { text: c.source };
    if (c.scope === 'general') {
      co.general[c.key] = c.value;
      co.sources = co.sources || {};
      co.sources[c.key] = src;
      if (c.key === 'addressHint') { delete co.general.addressHint; }
    } else {
      var target = branchId ? S.branch(co, branchId) : co.branches[0];
      if (!target) { U.toast('أضف فرعًا أولًا', 'err'); return; }
      target[c.key] = c.value;
      target.sources = target.sources || {};
      target.sources[c.key] = src;
    }
    c.applied = true;
    c.lowConf = false;
    S.touch(co);
    render();
    var accRow = document.querySelector('[data-acc-row="' + docId + ':' + idx + '"]');
    if (accRow) accRow.classList.add('just');
    U.toast('تم اعتماد «' + c.label + '»', 'ok');
    advanceToNext(co);
  }

  function pendingList(co) {
    var out = [];
    (co.docs || []).forEach(function (d) {
      (d.candidates || []).forEach(function (c) {
        if (c.applied || c.dismissed) return;
        out.push({ docId: d.id, idx: d.candidates.indexOf(c), c: c });
      });
    });
    return out;
  }

  function advanceToNext(co) {
    var nx = pendingList(co)[0];
    if (!nx) {
      U.toast('اعتمدت كل الاقتراحات — صدّر ملف Excel من الشريط السفلي', 'ok');
      var bar = document.querySelector('[data-action="export"]') || document.querySelector('[data-export]');
      if (bar) { bar.classList.add('pulse'); bar.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    var btn = document.querySelector('[data-apply="' + nx.docId + ':' + nx.idx + '"]');
    if (!btn) return;
    var rowEl = btn.closest('.sugg');
    if (rowEl) { rowEl.classList.add('focus'); rowEl.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    var sel = document.querySelector('[data-sugg-branch="' + nx.docId + ':' + nx.idx + '"]');
    if (sel) sel.focus({ preventScroll: true });
    else btn.focus({ preventScroll: true });
  }

  function previewDoc(co, docId) {
    var d = (co.docs || []).filter(function (x) { return x.id === docId; })[0];
    if (!d) return;
    var src = memPreviews[d.id] || d.preview;
    function show(img, note) {
      U.modal({
        title: d.name,
        wide: true,
        body: '<div class="preview-wrap"><img src="' + img + '" alt=""></div>' +
          '<p style="font-size:12.5px;color:var(--muted);margin-top:10px">' + note + '</p>',
        foot: '<button class="btn btn-primary" data-close>إغلاق</button>'
      });
    }
    var bytes = (window.ZEXTRACT && ZEXTRACT.pdfFor) ? ZEXTRACT.pdfFor(d.id) : null;
    if (bytes && ZEXTRACT._pdfCanvas) {
      // the picture was normalised into a one-page PDF on drop, so show that page
      ZEXTRACT._pdfCanvas(bytes, 1600).then(function (c) {
        show(c.toDataURL('image/jpeg', 0.9), 'هذه صفحة PDF الموحّدة التي قُرئت منها القيم. انسخ ما تحتاجه إلى الحقول.');
      }).catch(function () {
        if (src) show(src, 'انسخ القيم من الصورة إلى الحقول. لا يتم استخراجها تلقائيًا.');
        else U.toast('أعد رفع الصورة لعرضها', 'err');
      });
      return;
    }
    if (!src) { U.toast('أعد رفع الصورة لعرضها', 'err'); return; }
    show(src, 'انسخ القيم من الصورة إلى الحقول. لا يتم استخراجها تلقائيًا.');
  }

  /* ---------------- branch ordering ---------------- */
  function bindBranchDrag(co) {
    var list = document.querySelector('.branch-list');
    if (!list) return;
    var dragging = null;
    function clear() { list.querySelectorAll('.branch-card').forEach(function (r) { r.classList.remove('over', 'drag'); }); }
    list.querySelectorAll('.branch-card').forEach(function (card) {
      card.setAttribute('draggable', 'true');
      card.addEventListener('dragstart', function (e) {
        dragging = card;
        card.classList.add('drag');
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', card.getAttribute('data-bid')); } catch (x) {} }
      });
      card.addEventListener('dragend', function () { clear(); dragging = null; });
      card.addEventListener('dragover', function (e) {
        if (!dragging || dragging === card) return;
        e.preventDefault();
        e.stopPropagation();
        card.classList.add('over');
      });
      card.addEventListener('dragleave', function () { card.classList.remove('over'); });
      card.addEventListener('drop', function (e) {
        if (!dragging || dragging === card) return;
        e.preventDefault();
        e.stopPropagation();
        var from = -1, to = -1;
        co.branches.forEach(function (b, i) {
          if (b.id === dragging.getAttribute('data-bid')) from = i;
          if (b.id === card.getAttribute('data-bid')) to = i;
        });
        clear();
        if (from < 0 || to < 0) return;
        var moved = co.branches.splice(from, 1)[0];
        co.branches.splice(to, 0, moved);
        S.touch(co);
        render();
        U.toast('تم ترتيب الفروع', 'ok');
      });
    });
  }
  function moveBranch(co, id, dir) {
    var from = -1;
    co.branches.forEach(function (b, i) { if (b.id === id) from = i; });
    var to = from + (dir === 'up' ? -1 : 1);
    if (from < 0 || to < 0 || to >= co.branches.length) return;
    var moved = co.branches.splice(from, 1)[0];
    co.branches.splice(to, 0, moved);
    S.touch(co);
    render();
  }

  /* ---------------- actions ---------------- */
  function download(bytes, filename, mime) {
    var blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function fileNameFor(co) {
    var n = (co.name || 'شركة').replace(/[\\\/:*?"<>|]/g, ' ').trim();
    return 'بيانات فودكس - ' + n + '.xlsx';
  }
  function doExport(co) {
    co = co || S.active();
    if (!co) return;
    var issues = C.validateCompany(co);
    var errs = issues.filter(function (i) { return i.level === 'error'; });
    if (errs.length) {
      U.toast('فيه ' + errs.length + ' خطأ لازم يتصلح قبل التصدير', 'err');
      var first = document.querySelector('.field.bad');
      if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    var btns = document.querySelectorAll('[data-action="export"]');
    btns.forEach(function (b) { b.classList.add('busy'); b.disabled = true; });
    document.body.classList.add('exporting');
    setTimeout(function () {
      try {
        var bytes = C.buildWorkbook(co);
        download(bytes, fileNameFor(co), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        var had = (co.docs || []).length;
        co.docs = [];
        memPreviews = {};
        try { queue = []; paintQueue(); } catch (e) {}
        S.touch(co);
        render();
        U.toast(had ? 'تم إنشاء الملف، ومُسحت المستندات من الذاكرة' : 'تم إنشاء الملف', 'ok');
      } catch (e) {
        U.toast('تعذر إنشاء الملف: ' + e.message, 'err');
      } finally {
        document.body.classList.remove('exporting');
        btns.forEach(function (b) { b.classList.remove('busy'); b.disabled = false; });
      }
    }, 120);
  }

  function reviewModal(co, docId) {
    var d = (co.docs || []).filter(function (x) { return x.id === docId; })[0];
    if (!d) return;
    var src = memPreviews[d.id] || d.preview || '';
    var side = src
      ? '<div class="review-doc"><img src="' + src + '" alt=""></div>'
      : '<div class="review-doc empty">لا توجد صورة محفوظة لهذا المستند — افتح الملف الأصلي بجانب هذه النافذة.</div>';
    var list = (d.candidates || []).filter(function (c) { return !c.dismissed; });
    var rows = list.length ? list.map(function (c) {
      var i = d.candidates.indexOf(c);
      var confTxt = (typeof c.conf === 'number') ? c.conf.toFixed(2) : '';
      var low = !!c.lowConf && !c.applied;
      var chip = c.applied
        ? '<span class="pill ok">' + icon('check', 12) + ' معتمد</span>'
        : (confTxt ? ' <span class="pill ' + (low ? 'warn' : 'neutral') + '">' + confTxt + '</span>' : '');
      return '<div class="review-row' + (low ? ' low' : '') + (c.applied ? ' ok' : '') + '" data-review-row="' + i + '">' +
        '<div class="review-k">' + esc(c.label) + chip + '</div>' +
        '<input class="input" data-review-val="' + i + '" value="' + esc(c.value) + '">' +
        '<button class="btn btn-sm ' + (c.applied ? 'btn-ghost' : 'btn-primary') + '" data-review-apply="' + i + '"' + (c.applied ? ' disabled' : '') + '>' + (c.applied ? icon('check', 14) + ' مُعتمد' : 'اعتماد') + '</button>' +
        '</div>';
    }).join('') : '<div class="page-sub">لم نجد قيمًا في هذا المستند.</div>';
    U.modal({
      title: 'مراجعة: ' + d.name,
      wide: true,
      body: '<div class="review">' + side + '<div class="review-fields">' +
        '<div class="sugg-hint">قارن كل قيمة بالصورة وصحّح الحرف قبل الاعتماد. القيم الصفراء ثقتها أقل من 0.85.</div>' +
        rows + '</div></div>',
      foot: '<button class="btn btn-ghost" data-close>إغلاق</button>',
      onMount: function (el, close) {
        el.addEventListener('click', function (ev) {
          var ap = ev.target.closest && ev.target.closest('[data-review-apply]');
          if (!ap) return;
          var i = parseInt(ap.getAttribute('data-review-apply'), 10);
          var inp = el.querySelector('[data-review-val="' + i + '"]');
          var c = d.candidates[i];
          if (!c) return;
          if (inp && inp.value !== c.value) c.value = inp.value.trim();
          applySuggestion(co, d.id, i, null);
          // stay in the review and move down the list: the same accepted state as the
          // suggestion panel, so both views read alike
          var row = el.querySelector('[data-review-row="' + i + '"]');
          if (row) {
            row.classList.add('ok', 'just');
            row.classList.remove('low');
            var k = row.querySelector('.review-k');
            if (k) {
              k.querySelectorAll('.pill').forEach(function (x) { x.remove(); });
              var chip = document.createElement('span');
              chip.className = 'pill ok';
              chip.innerHTML = U.icon ? U.icon('check', 12) + ' معتمد' : 'معتمد';
              k.appendChild(chip);
            }
            ap.setAttribute('disabled', 'disabled');
            ap.classList.remove('btn-primary');
            ap.classList.add('btn-ghost');
            ap.innerHTML = (U.icon ? U.icon('check', 14) : '') + ' مُعتمد';
            if (inp) inp.value = c.value;
          }
          var nextBtn = el.querySelector('[data-review-apply]:not([disabled])');
          if (nextBtn) {
            var nextRow = nextBtn.closest('.review-row');
            el.querySelectorAll('.review-row.focus').forEach(function (x) { x.classList.remove('focus'); });
            if (nextRow) {
              nextRow.classList.add('focus');
              nextRow.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }
            var nextInp = nextRow ? nextRow.querySelector('input') : null;
            (nextInp || nextBtn).focus({ preventScroll: true });
          } else if (!el.querySelector('.review-done')) {
            var done = document.createElement('div');
            done.className = 'review-done';
            done.textContent = 'اعتمدت كل القيم في هذا المستند — أغلق النافذة وصدّر ملف Excel من الشريط السفلي.';
            el.querySelector('.review-fields').appendChild(done);
            done.scrollIntoView({ block: 'nearest' });
          }
        });
      }
    });
  }

  function renameModal(co) {
    U.modal({
      title: 'اسم الشركة',
      body: '<div class="field"><label>اسم الشركة</label>' +
        '<input class="input" id="rn" value="' + esc(co.name || '') + '" autocomplete="off"></div>',
      foot: '<button class="btn btn-primary" data-save>حفظ</button><button class="btn btn-ghost" data-close>إلغاء</button>',
      onMount: function (el, close) {
        var inp = el.querySelector('#rn');
        setTimeout(function () { inp.focus(); inp.select(); }, 60);
        el.querySelector('[data-save]').addEventListener('click', function () {
          co.name = inp.value.trim();
          S.touch(co);
          close();
          render();
        });
      }
    });
  }

  function installFlow() {
    if (installPrompt) {
      installPrompt.prompt();
      installPrompt.userChoice.then(function () { installPrompt = null; });
      return;
    }
    var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    U.modal({
      title: 'تثبيت ZATCA sync',
      body: '<div class="stack">' +
        '<span class="pill neutral">قابل للتثبيت على الشاشة الرئيسية</span>' +
        '<p style="font-size:13.5px;line-height:1.9;color:var(--ink-2)">' +
          (isIos
            ? 'من سفاري: اضغط زر المشاركة <b>⬆︎</b> ثم «إضافة إلى الشاشة الرئيسية».'
            : 'من Chrome أو Edge: اضغط أيقونة التثبيت في شريط العنوان، أو من القائمة ⋮ اختر «تثبيت التطبيق».') +
        '</p>' +
        '<div class="row" style="gap:8px"><span class="pill ok">يعمل بدون إنترنت</span><span class="pill neutral">بياناتك على جهازك</span></div>' +
      '</div>',
      foot: '<button class="btn btn-primary" data-close>تمام</button>'
    });
  }

  function aboutModal() {
    U.modal({
      title: 'ZATCA sync',
      wide: true,
      body: '<div class="stack">' +
        '<div class="page-sub">فحص وتصدير بيانات فودكس في ملف Excel</div>' +
        '<p style="font-size:13.5px;line-height:1.9;color:var(--ink-2)">أداة تجمع بيانات الشركة والفروع (السجل التجاري، الرقم الضريبي، العنوان الوطني)، تفحصها قبل التصدير، وتُخرج ملف Excel بنفس ترتيب وصياغة شيت بيانات فودكس: ورقة للإعدادات العامة، وورقة لكل فرع، وورقة ملخص في النهاية.</p>' +
        '<div class="section"><div class="section-head"><span class="section-num">!</span><div class="section-title">قواعد الفحص</div></div>' +
        '<ul class="rules">' +
          '<li>الرقم الضريبي: 15 رقمًا، يبدأ وينتهي بالرقم 3.</li>' +
          '<li>رقم السجل التجاري: 10 أرقام.</li>' +
          '<li>الرمز البريدي: 5 أرقام.</li>' +
          '<li>العنوان المختصر: 4 أحرف إنجليزية ثم 4 أرقام، وآخر 4 أرقام تطابق رقم المبنى.</li>' +
          '<li>أجزاء العنوان الوطني (الشارع، الحي، المدينة، الرمز البريدي) لا بد أن تتوافق مع العنوان المختصر وسطر العنوان.</li>' +
          '<li>الرقم الضريبي للفرع يطابق رقم الشركة إلا إذا فعّلت «تجاوز مقصود».</li>' +
        '</ul></div>' +
        '<p style="font-size:13.5px">© 2026 Ahmed Ashraf — جميع الحقوق محفوظة</p>' +
      '</div>',
      foot: '<button class="btn btn-primary" data-close>إغلاق</button>'
    });
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;

    var mv = t.closest('[data-move]');
    if (mv) {
      e.preventDefault();
      e.stopPropagation();
      var mco = S.active();
      if (mco) moveBranch(mco, mv.getAttribute('data-bid'), mv.getAttribute('data-move'));
      return;
    }
    var act = t.closest('[data-action]');
    if (act) {
      var a = act.getAttribute('data-action');
      var c = S.active();
      if (a === 'lang') {
        window.ZI18N.setLang(window.ZI18N.lang() === 'en' ? 'ar' : 'en');
        render();
        return;
      }
      if (a === 'theme') { window.ZI18N.setTheme(window.ZI18N.resolvedTheme() === 'dark' ? 'light' : 'dark'); return; }
      if (a === 'about') { e.preventDefault(); aboutModal(); return; }
      if (a === 'install') { installFlow(); return; }
      if (a === 'rename-company' && c) { renameModal(c); return; }
      if (a === 'new-branch' && c) {
        var nb = S.emptyBranch((window.ZI18N && window.ZI18N.lang() === 'en' ? 'Branch ' : 'فرع ') + (c.branches.length + 1), 'B' + String(c.branches.length + 1).padStart(2, '0'));
        nb.taxGroup = 'ضريبة القيمة المضافه';
        nb.branchTaxRegName = c.general.taxRegName || '';
        nb.branchVatNumber = c.general.vatNumber || '';
        nb.crNumber = c.general.crNumber || '';
        if (nb.branchTaxRegName) nb.sources.branchTaxRegName = { text: 'من بيانات الشركة' };
        if (nb.branchVatNumber) nb.sources.branchVatNumber = { text: 'من بيانات الشركة' };
        if (nb.crNumber) nb.sources.crNumber = { text: 'من بيانات الشركة' };
        c.branches.push(nb);
        delete collapsed[nb.id];
        S.touch(c);
        render();
        var card = document.querySelector('.branch-card[data-bid="' + nb.id + '"]');
        if (card) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      if (a === 'delete-branch' && c) {
        var bid = act.getAttribute('data-bid');
        var bb = S.branch(c, bid);
        if (!bb) return;
        U.confirm({ title: 'حذف الفرع', body: 'سيتم حذف «' + (bb.name || 'الفرع') + '» من هذا الجهاز.', yes: 'حذف' }).then(function (ok) {
          if (!ok) return;
          c.branches = c.branches.filter(function (x) { return x.id !== bb.id; });
          S.touch(c); render(); U.toast('تم حذف الفرع');
        });
        return;
      }
      if (a === 'export') { e.preventDefault(); doExport(S.active()); return; }
      if (a === 'backup') { download(new Blob([S.exportAll()], { type: 'application/json' }), 'zatca-sync-backup.json'); return; }
      if (a === 'import-backup') {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'application/json,.json';
        inp.onchange = function () {
          var f = inp.files[0]; if (!f) return;
          var fr = new FileReader();
          fr.onload = function () {
            try { S.importAll(String(fr.result)); render(); U.toast('تم استيراد النسخة', 'ok'); }
            catch (err) { U.toast('الملف غير صالح', 'err'); }
          };
          fr.readAsText(f);
        };
        inp.click();
        return;
      }
      if (a === 'pick-files') { var fi = document.getElementById('file-input'); if (fi) fi.click(); return; }
    }

    var toggle = t.closest('[data-branch-toggle]');
    if (toggle) {
      var tid = toggle.getAttribute('data-branch-toggle');
      collapsed[tid] = !collapsed[tid];
      var cardEl = toggle.closest('.branch-card');
      var body = cardEl ? cardEl.querySelector('.branch-body') : null;
      if (body) body.hidden = !!collapsed[tid];
      return;
    }
    var ap = t.closest('[data-apply]');
    if (ap) {
      var co2 = S.active();
      var pair = ap.getAttribute('data-apply').split(':');
      var sel = document.querySelector('[data-sugg-branch="' + pair[0] + ':' + pair[1] + '"]');
      applySuggestion(co2, pair[0], parseInt(pair[1], 10), sel ? sel.value : null);
      return;
    }
    var dis = t.closest('[data-dismiss]');
    if (dis) {
      var co3 = S.active();
      var p2 = dis.getAttribute('data-dismiss').split(':');
      var d3 = (co3.docs || []).filter(function (x) { return x.id === p2[0]; })[0];
      if (d3 && d3.candidates[p2[1]]) { d3.candidates[p2[1]].dismissed = true; S.touch(co3); render(); }
      return;
    }
    var del = t.closest('[data-del-doc]');
    if (del) {
      var co4 = S.active();
      var did = del.getAttribute('data-del-doc');
      co4.docs = (co4.docs || []).filter(function (x) { return x.id !== did; });
      S.touch(co4); render(); U.toast('تم حذف المستند');
      return;
    }
    var rv = t.closest('[data-review]');
    if (rv) { reviewModal(S.active(), rv.getAttribute('data-review')); return; }
    var rt = t.closest('[data-retry]');
    if (rt) { retryDoc(rt.getAttribute('data-retry')); return; }
    var dt = t.closest('[data-doc-text]');
    if (dt) {
      var box = document.querySelector('[data-doc-text-box="' + dt.getAttribute('data-doc-text') + '"]');
      if (box) box.hidden = !box.hidden;
      return;
    }
    var pv = t.closest('[data-preview-doc]');
    if (pv) { previewDoc(S.active(), pv.getAttribute('data-preview-doc')); return; }
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el.matches('[data-f]')) return;
    var parts = el.getAttribute('data-f').split(':');
    var scope = parts[0], branchId = parts[1], key = parts[2];
    var co = S.active();
    if (!co) return;
    var val = el.value;
    if (scope === 'general') {
      co.general[key] = val;
      co.sources = co.sources || {};
      co.sources[key] = val ? { text: C.MANUAL } : null;
    } else {
      var b = S.branch(co, branchId);
      if (!b) return;
      b[key] = val;
      b.sources = b.sources || {};
      b.sources[key] = val ? { text: C.MANUAL } : null;
      if (key === 'name') {
        var card = document.querySelector('.branch-card[data-bid="' + branchId + '"] .branch-name');
        if (card) card.textContent = val || 'فرع بدون اسم';
      }
    }
    S.touch(co);
    updateMeta(scope, branchId, key, val);
    refreshValidation();
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.matches('[data-override]')) {
      var co = S.active();
      var b = S.branch(co, el.getAttribute('data-override'));
      if (b) { b.overrideVat = el.checked; S.touch(co); refreshValidation(); }
    }
  });

  document.addEventListener('zs:saved', function () {
    document.querySelectorAll('[data-save-state]').forEach(function (n) { n.textContent = 'في الذاكرة فقط'; });
  });
  document.addEventListener('zs:save-failed', function () {
    U.toast('تعذر الحفظ على هذا الجهاز — المساحة ممتلئة؟', 'err');
  });
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installPrompt = e;
  });

  S.load();
  initGlobalDrop();
  render();

  if ('serviceWorker' in navigator && !/^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
    // ask the service worker to keep the OCR reader on the device, so the second
    // document never downloads 7 MB again. Skipped on a metered or slow connection.
    var warm = function () {
      try {
        var c = navigator.connection || {};
        if (c.saveData) return;
        if (/^(slow-2g|2g)$/.test(c.effectiveType || '')) return;
        var sw = navigator.serviceWorker.controller;
        if (sw) sw.postMessage({ type: 'warm-reader' });
      } catch (e) {}
    };
    if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 6000 });
    else setTimeout(warm, 4000);
  }
})();
