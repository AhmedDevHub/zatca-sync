/* ZATCA sync - shared schema, validation and Excel export.
   Runs in the browser (window.ZCORE) and in Node (module.exports). */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./xlsx.js') : root.ZXLSX);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ZCORE = api;
})(typeof self !== 'undefined' ? self : this, function (ZXLSX) {
  'use strict';

  var NOT_AVAILABLE = 'غير متوفر في المستندات المرفقة';
  var MANUAL = 'إدخال يدوي';

  var GENERAL_FIELDS = [
    { k: 'workName', label: 'اسم العمل', type: 'text' },
    { k: 'accountNumber', label: 'رقم الحساب', type: 'text', ltr: true },
    { k: 'companyCategory', label: 'تصنيف الشركة', type: 'text' },
    { k: 'secondaryCategory', label: 'التصنيف الثانوي', type: 'text' },
    { k: 'taxRegName', label: 'اسم التسجيل الضريبي', type: 'text' },
    { k: 'crNumber', label: 'رقم السجل التجاري', type: 'cr', ltr: true },
    { k: 'vatNumber', label: 'الرقم الضريبي', type: 'vat', ltr: true },
    { k: 'country', label: 'الدولة', type: 'text', def: 'Saudi Arabia', defSrc: 'العنوان الوطني (المملكة العربية السعودية)' },
    { k: 'currency', label: 'العملة', type: 'text', def: 'SAR', defSrc: 'الريال السعودي (محددة مسبقاً في النظام)' }
  ];

  var BRANCH_FIELDS = [
    { k: 'taxGroup', label: 'مجموعة ضريبية', type: 'text' },
    { k: 'branchTaxRegName', label: 'اسم التسجيل الضريبي للفرع', type: 'text' },
    { k: 'branchVatNumber', label: 'الرقم الضريبي للفرع', type: 'vat', ltr: true },
    { k: 'workStart', label: 'بداية العمل', type: 'time', ltr: true },
    { k: 'workEnd', label: 'نهاية العمل', type: 'time', ltr: true },
    { k: 'inventoryDayEnd', label: 'نهاية يوم المخزون', type: 'time', ltr: true },
    { k: 'phone', label: 'الهاتف', type: 'phone', ltr: true },
    { k: 'address', label: 'العنوان', type: 'text' },
    { k: 'street', label: 'اسم الشارع', type: 'text' },
    { k: 'buildingNumber', label: 'رقم المبنى', type: 'building', ltr: true },
    { k: 'secondaryNumber', label: 'الرقم الفرعي', type: 'secondary', ltr: true },
    { k: 'city', label: 'المدينة', type: 'text' },
    { k: 'district', label: 'الحي', type: 'text' },
    { k: 'postalCode', label: 'الرمز البريدي', type: 'postal', ltr: true },
    { k: 'crNumber', label: 'رقم السجل التجاري', type: 'cr', ltr: true },
    { k: 'lat', label: 'خط العرض', type: 'lat', ltr: true },
    { k: 'lng', label: 'خط الطول', type: 'lng', ltr: true },
    { k: 'ordersApp', label: 'تطبيق عارض الطلبات', type: 'text' },
    { k: 'invoiceTop', label: 'أعلى الفاتورة', type: 'text' },
    { k: 'invoiceBottom', label: 'أسفل الفاتورة', type: 'text' }
  ];

  /* ------------- validation ------------- */
  var RX = {
    vat: /^3\d{13}3$/,
    cr: /^\d{10}$/,
    postal: /^\d{5}$/,
    shortAddress: /^[A-Za-z]{4}\d{4}$/,
    building: /^\d{4}$/,
    secondary: /^\d{4}$/,
    time: /^([01]\d|2[0-3]):[0-5]\d$/,
    phone: /^(?:\+?966|0)?5\d{8}$|^(?:\+?966|0)?1[1-7]\d{6}$/
  };

  function digitsOf(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  function arabicDigitsToLatin(s) {
    return String(s || '').replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function clean(v) { return String(v === undefined || v === null ? '' : v).trim(); }

  function validateField(field, value, ctx) {
    var v = clean(value);
    var errors = [];
    if (!v) return errors;
    var t = field.type;
    if (t === 'vat') {
      var vd = digitsOf(arabicDigitsToLatin(v));
      if (!RX.vat.test(vd)) errors.push('الرقم الضريبي يجب أن يكون 15 رقمًا ويبدأ وينتهي بالرقم 3.');
    } else if (t === 'cr') {
      if (!RX.cr.test(digitsOf(arabicDigitsToLatin(v)))) errors.push('رقم السجل التجاري يجب أن يكون 10 أرقام.');
    } else if (t === 'postal') {
      if (!RX.postal.test(digitsOf(arabicDigitsToLatin(v)))) errors.push('الرمز البريدي يجب أن يكون 5 أرقام.');
    } else if (t === 'building') {
      if (!RX.building.test(digitsOf(arabicDigitsToLatin(v)))) errors.push('رقم المبنى يجب أن يكون 4 أرقام.');
    } else if (t === 'secondary') {
      if (!RX.secondary.test(digitsOf(arabicDigitsToLatin(v)))) errors.push('الرقم الفرعي يجب أن يكون 4 أرقام.');
    } else if (t === 'time') {
      if (!RX.time.test(v)) errors.push('الوقت يجب أن يكون بصيغة 24 ساعة مثل 09:30.');
    } else if (t === 'lat') {
      var la = parseFloat(v);
      if (isNaN(la) || la < -90 || la > 90) errors.push('خط العرض يجب أن يكون رقمًا بين -90 و 90.');
    } else if (t === 'lng') {
      var ln = parseFloat(v);
      if (isNaN(ln) || ln < -180 || ln > 180) errors.push('خط الطول يجب أن يكون رقمًا بين -180 و 180.');
    } else if (t === 'phone') {
      if (!RX.phone.test(digitsOf(arabicDigitsToLatin(v)).replace(/^0+/, '0')) && !RX.phone.test(digitsOf(arabicDigitsToLatin(v)))) {
        errors.push('الهاتف يجب أن يكون رقمًا سعوديًا صحيحًا (مثال: 0551234567 أو 0112345678).');
      }
    }
    return errors;
  }

  // National address: the short address must agree with the parts typed in.
  function validateNationalAddress(branch) {
    var out = [];
    var sa = clean(branch.shortAddress).toUpperCase();
    var building = digitsOf(arabicDigitsToLatin(clean(branch.buildingNumber)));
    var postal = digitsOf(arabicDigitsToLatin(clean(branch.postalCode)));
    var secondary = digitsOf(arabicDigitsToLatin(clean(branch.secondaryNumber)));
    if (sa && !RX.shortAddress.test(sa)) {
      out.push({ field: 'shortAddress', level: 'error', msg: 'العنوان المختصر يجب أن يكون 4 أحرف إنجليزية ثم 4 أرقام (مثال: RRAA1234).' });
    }
    if (sa && RX.shortAddress.test(sa) && building && sa.slice(4) !== building) {
      out.push({ field: 'shortAddress', level: 'error', msg: 'آخر 4 أرقام في العنوان المختصر (' + sa.slice(4) + ') لا تطابق رقم المبنى (' + building + ').' });
    }
    if (sa && RX.shortAddress.test(sa) && !building) {
      out.push({ field: 'buildingNumber', level: 'error', msg: 'رقم المبنى مطلوب للتحقق من تطابقه مع العنوان المختصر.' });
    }
    var parts = ['street', 'district', 'city', 'postalCode'];
    if (sa) {
      parts.forEach(function (p) {
        if (!clean(branch[p])) {
          var labels = { street: 'اسم الشارع', district: 'الحي', city: 'المدينة', postalCode: 'الرمز البريدي' };
          out.push({ field: p, level: 'error', msg: labels[p] + ' مطلوب لأن هناك عنوانًا مختصرًا مسجّلًا للفرع.' });
        }
      });
    }
    // The address line should contain the district and city that were typed separately.
    var addr = clean(branch.address);
    if (addr) {
      if (clean(branch.city) && addr.indexOf(clean(branch.city)) === -1) {
        out.push({ field: 'address', level: 'warn', msg: 'سطر العنوان لا يذكر المدينة المكتوبة في حقل المدينة (' + clean(branch.city) + ').' });
      }
      if (clean(branch.district) && addr.indexOf(clean(branch.district).replace(/^حي\s+/, '')) === -1) {
        out.push({ field: 'address', level: 'warn', msg: 'سطر العنوان لا يذكر الحي المكتوب في حقل الحي (' + clean(branch.district) + ').' });
      }
      if (postal && addr.indexOf(postal) === -1) {
        out.push({ field: 'address', level: 'warn', msg: 'سطر العنوان لا يذكر الرمز البريدي (' + postal + ').' });
      }
      var addrPostal = addr.match(/\b\d{5}\b/);
      if (addrPostal && postal && addrPostal[0] !== postal) {
        out.push({ field: 'address', level: 'error', msg: 'الرمز البريدي داخل العنوان (' + addrPostal[0] + ') لا يطابق حقل الرمز البريدي (' + postal + ').' });
      }
    }
    if (secondary && secondary.length !== 4) {
      out.push({ field: 'secondaryNumber', level: 'error', msg: 'الرقم الفرعي في العنوان الوطني 4 أرقام.' });
    }
    return out;
  }

  function validateCompany(company) {
    var issues = [];
    GENERAL_FIELDS.forEach(function (f) {
      validateField(f, company.general[f.k]).forEach(function (m) {
        issues.push({ scope: 'general', field: f.k, label: f.label, level: 'error', msg: m });
      });
    });
    var companyVat = digitsOf(arabicDigitsToLatin(clean(company.general.vatNumber)));
    (company.branches || []).forEach(function (b, i) {
      BRANCH_FIELDS.forEach(function (f) {
        validateField(f, b[f.k]).forEach(function (m) {
          issues.push({ scope: 'branch', branchId: b.id, branchIndex: i, field: f.k, label: f.label, level: 'error', msg: m });
        });
      });
      validateNationalAddress(b).forEach(function (x) {
        var label = (BRANCH_FIELDS.filter(function (f) { return f.k === x.field; })[0] || {}).label || x.field;
        if (x.field === 'shortAddress') label = 'العنوان المختصر';
        issues.push({ scope: 'branch', branchId: b.id, branchIndex: i, field: x.field, label: label, level: x.level, msg: x.msg });
      });
      var bVat = digitsOf(arabicDigitsToLatin(clean(b.branchVatNumber)));
      if (bVat && companyVat && bVat !== companyVat && !b.overrideVat) {
        issues.push({
          scope: 'branch', branchId: b.id, branchIndex: i, field: 'branchVatNumber', label: 'الرقم الضريبي للفرع', level: 'error',
          msg: 'الرقم الضريبي للفرع مختلف عن الرقم الضريبي للشركة. لو ده مقصود فعّل «تجاوز مقصود» على الحقل.'
        });
      }
      if (!b.overrideVat && bVat && !companyVat) {
        issues.push({ scope: 'branch', branchId: b.id, branchIndex: i, field: 'branchVatNumber', label: 'الرقم الضريبي للفرع', level: 'warn', msg: 'الرقم الضريبي للشركة غير مسجّل، فلا يمكن التأكد من تطابق رقم الفرع معه.' });
      }
      if (b.crNumber && company.general.crNumber && digitsOf(arabicDigitsToLatin(b.crNumber)) !== digitsOf(arabicDigitsToLatin(company.general.crNumber))) {
        issues.push({ scope: 'branch', branchId: b.id, branchIndex: i, field: 'crNumber', label: 'رقم السجل التجاري', level: 'warn', msg: 'سجل الفرع مختلف عن سجل الشركة. طبيعي لو للفرع سجل مستقل، تأكد فقط أنه مقصود.' });
      }
    });
    return issues;
  }

  /* ------------- completion ------------- */
  function stats(company) {
    var gTotal = GENERAL_FIELDS.length;
    var gFilled = GENERAL_FIELDS.filter(function (f) { return clean(valueOf(company, 'general', null, f.k)); }).length;
    var branches = (company.branches || []).map(function (b) {
      var total = BRANCH_FIELDS.length;
      var filled = BRANCH_FIELDS.filter(function (f) { return clean(b[f.k]); }).length;
      return { id: b.id, name: b.name || 'فرع', total: total, filled: filled, empty: total - filled, pct: total ? filled / total : 0 };
    });
    var bTotal = branches.reduce(function (a, b) { return a + b.total; }, 0);
    var bFilled = branches.reduce(function (a, b) { return a + b.filled; }, 0);
    return {
      general: { total: gTotal, filled: gFilled, empty: gTotal - gFilled, pct: gTotal ? gFilled / gTotal : 0 },
      branches: branches,
      branch: { total: bTotal, filled: bFilled, empty: bTotal - bFilled, pct: bTotal ? bFilled / bTotal : 0 },
      all: { total: gTotal + bTotal, filled: gFilled + bFilled, empty: gTotal + bTotal - gFilled - bFilled, pct: (gTotal + bTotal) ? (gFilled + bFilled) / (gTotal + bTotal) : 0 }
    };
  }

  function valueOf(company, scope, branch, key) {
    if (scope === 'general') {
      var v = company.general ? company.general[key] : '';
      if (clean(v)) return v;
      var f = GENERAL_FIELDS.filter(function (x) { return x.k === key; })[0];
      return f && f.def ? f.def : '';
    }
    return branch ? branch[key] : '';
  }

  function sourceOf(company, scope, branch, key) {
    var src = scope === 'general' ? (company.sources || {})[key] : ((branch && branch.sources) || {})[key];
    if (src && clean(src.text)) return clean(src.text);
    var f = GENERAL_FIELDS.filter(function (x) { return x.k === key; })[0];
    if (scope === 'general' && f && f.defSrc) return f.defSrc;
    return '';
  }

  /* ------------- excel export ------------- */
  var COLS = [8, 32, 48, 34];
  var SUM_COLS = [24, 18, 18, 18, 18];

  function safeSheetName(name, used) {
    var base = String(name || 'ورقة').replace(/[\\\/\?\*\[\]:]/g, ' ').trim().slice(0, 31) || 'ورقة';
    var n = base, i = 2;
    while (used.indexOf(n) !== -1) {
      var suffix = ' ' + i;
      n = base.slice(0, 31 - suffix.length) + suffix;
      i++;
    }
    used.push(n);
    return n;
  }

  function fillSheet(sh, title, subtitle, fields, rowOf, srcOf) {
    sh.merge('A1:D1'); sh.merge('A2:D2');
    sh.height(1, 34); sh.height(2, 22); sh.height(3, 10); sh.height(4, 28);
    sh.set('A1', { v: title, s: 'title' });
    sh.set('A2', { v: subtitle, s: 'subtitle' });
    sh.set('A4', { v: 'م', s: 'headNum' });
    sh.set('B4', { v: 'اسم الحقل', s: 'head' });
    sh.set('C4', { v: 'الإجابة', s: 'head' });
    sh.set('D4', { v: 'المصدر / ملاحظات', s: 'head' });
    fields.forEach(function (f, i) {
      var r = 5 + i;
      var alt = i % 2 === 1;
      var value = rowOf(f);
      var src = srcOf(f);
      sh.height(r, 26);
      sh.set('A' + r, { v: i + 1, s: alt ? 'numAlt' : 'num' });
      sh.set('B' + r, { v: f.label, s: alt ? 'fieldAlt' : 'field' });
      sh.set('C' + r, { v: clean(value), s: alt ? 'valAlt' : 'val' });
      sh.set('D' + r, { v: clean(value) ? (src || MANUAL) : NOT_AVAILABLE, s: alt ? 'srcAlt' : 'src' });
    });
  }

  function buildWorkbook(company) {
    var wb = new ZXLSX.Workbook({ title: 'بيانات فودكس - ' + (company.name || ''), creator: 'ZATCA sync' });
    var used = [];
    var companyName = clean(company.name) || clean(company.general.workName) || 'الشركة';

    // sheet 1: general settings
    var s1 = wb.sheet({ name: safeSheetName('الإعدادات العامة', used), cols: COLS, freezeRow: 4, rtl: true, autoFilter: 'A4:D' + (4 + GENERAL_FIELDS.length) });
    fillSheet(
      s1,
      'بيانات الإعدادات العامة (عام) - فودكس',
      companyName + ' | الحقول التي لا تتوفر لها بيانات في المستندات تُركت فارغة',
      GENERAL_FIELDS,
      function (f) { return valueOf(company, 'general', null, f.k); },
      function (f) { return sourceOf(company, 'general', null, f.k); }
    );

    // one sheet per branch
    var branchSheets = [];
    (company.branches || []).forEach(function (b, i) {
      var name = i === 0 ? 'تعديل الفرع' : 'تعديل الفرع ' + (i + 1);
      var sh = wb.sheet({ name: safeSheetName(name, used), cols: COLS, freezeRow: 4, rtl: true, autoFilter: 'A4:D' + (4 + BRANCH_FIELDS.length) });
      var many = (company.branches || []).length > 1;
      var sub = companyName + (many ? ' | ' + (clean(b.name) || 'الفرع ' + (i + 1)) : '') + ' | مرتبة حسب ظهورها في شاشة تعديل الفرع';
      fillSheet(
        sh,
        'بيانات تعديل الفرع - فودكس',
        sub,
        BRANCH_FIELDS,
        function (f) { return clean(b[f.k]); },
        function (f) { return sourceOf(company, 'branch', b, f.k); }
      );
      branchSheets.push({ sheet: sh, branch: b, index: i });
    });

    // summary last
    var s3 = wb.sheet({ name: safeSheetName('ملخص البيانات', used), cols: SUM_COLS, rtl: true });
    s3.merge('A1:E1'); s3.height(1, 34); s3.height(2, 12); s3.height(3, 28);
    s3.set('A1', { v: 'ملخص تعبئة بيانات فودكس - ' + companyName, s: 'title' });
    s3.set('A3', { v: 'القسم', s: 'headNum' });
    s3.set('B3', { v: 'إجمالي الحقول', s: 'headNum' });
    s3.set('C3', { v: 'الحقول المكتملة', s: 'headNum' });
    s3.set('D3', { v: 'الحقول الفارغة', s: 'headNum' });
    s3.set('E3', { v: 'نسبة الاكتمال', s: 'headNum' });

    var gLast = 4 + GENERAL_FIELDS.length; // B5:B13 when 9 fields
    var bLast = 4 + BRANCH_FIELDS.length;

    s3.height(4, 26); s3.height(5, 26);
    s3.set('A4', { v: 'الإعدادات العامة', s: 'sumLabel' });
    s3.set('B4', { f: "COUNTA('الإعدادات العامة'!B5:B" + gLast + ")" , s: 'sumNum' });
    s3.set('C4', { f: "COUNTA('الإعدادات العامة'!C5:C" + gLast + ")", s: 'sumNum' });
    s3.set('D4', { f: "COUNTBLANK('الإعدادات العامة'!C5:C" + gLast + ")", s: 'sumNum' });
    s3.set('E4', { f: 'IF(B4=0,0,C4/B4)', s: 'sumPct' });

    var branchName = 'تعديل الفرع';
    var totalFields = (company.branches || []).length * BRANCH_FIELDS.length;
    var bTotal = [], bFilled = [], bBlank = [];
    branchSheets.forEach(function (bs) {
      var q = "'" + bs.sheet.name.replace(/'/g, "''") + "'";
      bTotal.push('COUNTA(' + q + '!B5:B' + bLast + ')');
      bFilled.push('COUNTA(' + q + '!C5:C' + bLast + ')');
      bBlank.push('COUNTBLANK(' + q + '!C5:C' + bLast + ')');
    });
    s3.set('A5', { v: 'تعديل الفرع', s: 'sumLabelAlt' });
    s3.set('B5', { f: bTotal.length ? bTotal.join('+') : '0', s: 'sumNumAlt' });
    s3.set('C5', { f: bFilled.length ? bFilled.join('+') : '0', s: 'sumNumAlt' });
    s3.set('D5', { f: bBlank.length ? bBlank.join('+') : '0', s: 'sumNumAlt' });
    s3.set('E5', { f: 'IF(B5=0,0,C5/B5)', s: 'sumPctAlt' });

    s3.height(6, 26);
    s3.set('A6', { v: 'الإجمالي الكلي', s: 'sumLabelTotal' });
    s3.set('B6', { f: 'SUM(B4:B5)', s: 'sumNumTotal' });
    s3.set('C6', { f: 'SUM(C4:C5)', s: 'sumNumTotal' });
    s3.set('D6', { f: 'SUM(D4:D5)', s: 'sumNumTotal' });
    s3.set('E6', { f: 'IF(B6=0,0,C6/B6)', s: 'sumPctTotal' });

    // per-branch breakdown, only when there is more than one branch
    if (branchSheets.length > 1) {
      s3.height(8, 28);
      s3.set('A8', { v: 'تفصيل الفروع', s: 'headNum' });
      s3.set('B8', { v: 'إجمالي الحقول', s: 'headNum' });
      s3.set('C8', { v: 'الحقول المكتملة', s: 'headNum' });
      s3.set('D8', { v: 'الحقول الفارغة', s: 'headNum' });
      s3.set('E8', { v: 'نسبة الاكتمال', s: 'headNum' });
      branchSheets.forEach(function (bs, i) {
        var r = 9 + i;
        var q = "'" + bs.sheet.name.replace(/'/g, "''") + "'";
        s3.height(r, 26);
        s3.set('A' + r, { v: clean(bs.branch.name) || 'الفرع ' + (i + 1), s: i % 2 ? 'sumLabelAlt' : 'sumLabel' });
        s3.set('B' + r, { f: 'COUNTA(' + q + '!B5:B' + bLast + ')', s: i % 2 ? 'sumNumAlt' : 'sumNum' });
        s3.set('C' + r, { f: 'COUNTA(' + q + '!C5:C' + bLast + ')', s: i % 2 ? 'sumNumAlt' : 'sumNum' });
        s3.set('D' + r, { f: 'COUNTBLANK(' + q + '!C5:C' + bLast + ')', s: i % 2 ? 'sumNumAlt' : 'sumNum' });
        s3.set('E' + r, { f: 'IF(B' + r + '=0,0,C' + r + '/B' + r + ')', s: i % 2 ? 'sumPctAlt' : 'sumPct' });
      });
    }
    return wb.build();
  }

  return {
    GENERAL_FIELDS: GENERAL_FIELDS,
    BRANCH_FIELDS: BRANCH_FIELDS,
    NOT_AVAILABLE: NOT_AVAILABLE,
    MANUAL: MANUAL,
    RX: RX,
    clean: clean,
    digitsOf: digitsOf,
    arabicDigitsToLatin: arabicDigitsToLatin,
    validateField: validateField,
    validateNationalAddress: validateNationalAddress,
    validateCompany: validateCompany,
    stats: stats,
    valueOf: valueOf,
    sourceOf: sourceOf,
    buildWorkbook: buildWorkbook
  };
});
