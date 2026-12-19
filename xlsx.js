/* ZATCA sync - minimal XLSX writer (no dependencies).
   Produces a real Office Open XML workbook with exact styling control.
   Works in the browser (window.ZXLSX) and in Node (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ZXLSX = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CRC_TABLE = (function () {
    var t = new Int32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = -1;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }
  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return Uint8Array.from(Buffer.from(str, 'utf8'));
  }
  function dosTime(d) {
    var time = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() / 2)) & 0xffff;
    var date = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    return { time: time, date: date };
  }
  function zip(files) {
    var chunks = [], central = [], offset = 0;
    var now = dosTime(new Date());
    files.forEach(function (f) {
      var nameBytes = utf8(f.name);
      var data = f.data instanceof Uint8Array ? f.data : utf8(String(f.data));
      var crc = crc32(data);
      var lh = new Uint8Array(30 + nameBytes.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, now.time, true);
      dv.setUint16(12, now.date, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      chunks.push(lh, data);

      var ch = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, now.time, true);
      cv.setUint16(14, now.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    var cdSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    var all = chunks.concat(central, [eocd]);
    var total = all.reduce(function (a, c) { return a + c.length; }, 0);
    var out = new Uint8Array(total), p = 0;
    all.forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }

  var FONTS = [
    '<font><name val="Calibri"/><family val="2"/><color rgb="FF000000"/><sz val="11"/></font>',
    '<font><name val="Calibri"/><b val="1"/><color rgb="FFFFFFFF"/><sz val="15"/></font>',
    '<font><name val="Calibri"/><i val="1"/><color rgb="FFE2E8F0"/><sz val="10"/></font>',
    '<font><name val="Calibri"/><b val="1"/><color rgb="FFFFFFFF"/><sz val="11"/></font>',
    '<font><name val="Calibri"/><color rgb="FF64748B"/><sz val="10"/></font>',
    '<font><name val="Calibri"/><b val="1"/><color rgb="FF1E293B"/><sz val="11"/></font>',
    '<font><name val="Calibri"/><color rgb="FF1E293B"/><sz val="11"/></font>'
  ];
  var FILLS = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1B365D"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/><bgColor indexed="64"/></patternFill></fill>'
  ];
  var THIN = '<color rgb="FFCBD5E1"/>';
  var BORDERS = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left style="thin">' + THIN + '</left><right style="thin">' + THIN + '</right><top style="thin">' + THIN + '</top><bottom style="thin">' + THIN + '</bottom><diagonal/></border>',
    '<border><left style="thin">' + THIN + '</left><right style="thin">' + THIN + '</right><top style="medium"><color rgb="FF1B365D"/></top><bottom style="medium"><color rgb="FF1B365D"/></bottom><diagonal/></border>'
  ];
  function xf(font, fill, border, h, v, wrap, numFmt) {
    return '<xf numFmtId="' + (numFmt || 0) + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border +
      '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"' + (numFmt ? ' applyNumberFormat="1"' : '') + '>' +
      '<alignment horizontal="' + h + '" vertical="' + v + '"' + (wrap ? ' wrapText="1"' : '') + '/></xf>';
  }
  var STYLES = {
    title: xf(1, 2, 0, 'right', 'center', false),
    subtitle: xf(2, 2, 0, 'right', 'center', false),
    headNum: xf(3, 3, 2, 'center', 'center', true),
    head: xf(3, 3, 2, 'right', 'center', true),
    num: xf(4, 4, 1, 'center', 'center', true),
    numAlt: xf(4, 5, 1, 'center', 'center', true),
    field: xf(5, 4, 1, 'right', 'center', true),
    fieldAlt: xf(5, 5, 1, 'right', 'center', true),
    val: xf(6, 4, 1, 'right', 'center', true, 49),
    valAlt: xf(6, 5, 1, 'right', 'center', true, 49),
    src: xf(4, 4, 1, 'right', 'center', true),
    srcAlt: xf(4, 5, 1, 'right', 'center', true),
    sumLabel: xf(5, 4, 1, 'right', 'center', true),
    sumLabelAlt: xf(5, 5, 1, 'right', 'center', true),
    sumLabelTotal: xf(5, 6, 1, 'right', 'center', true),
    sumNum: xf(6, 4, 1, 'center', 'center', true),
    sumNumAlt: xf(6, 5, 1, 'center', 'center', true),
    sumNumTotal: xf(5, 6, 1, 'center', 'center', true),
    sumPct: xf(6, 4, 1, 'center', 'center', true, 9),
    sumPctAlt: xf(6, 5, 1, 'center', 'center', true, 9),
    sumPctTotal: xf(5, 6, 1, 'center', 'center', true, 9)
  };
  var STYLE_IDS = {};
  var CELL_XFS = [xf(0, 0, 0, 'right', 'center', false)];
  Object.keys(STYLES).forEach(function (k) { STYLE_IDS[k] = CELL_XFS.length; CELL_XFS.push(STYLES[k]); });

  var STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="' + FONTS.length + '">' + FONTS.join('') + '</fonts>' +
    '<fills count="' + FILLS.length + '">' + FILLS.join('') + '</fills>' +
    '<borders count="' + BORDERS.length + '">' + BORDERS.join('') + '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="' + CELL_XFS.length + '">' + CELL_XFS.join('') + '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
    '</styleSheet>';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function colName(n) {
    var s = '';
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  function colIndex(ref) {
    var m = /^([A-Z]+)(\d+)$/.exec(ref);
    if (!m) throw new Error('bad cell ref ' + ref);
    var letters = m[1], n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return { col: n, row: parseInt(m[2], 10) };
  }

  function Sheet(opts) {
    this.name = opts.name;
    this.rtl = opts.rtl !== false;
    this.cols = opts.cols || [];
    this.freezeRow = opts.freezeRow || 0;
    this.gridLines = opts.gridLines !== false;
    this.autoFilter = opts.autoFilter || '';
    this.cells = {};
    this.merges = [];
    this.heights = {};
  }
  Sheet.prototype.set = function (ref, spec) {
    if (spec === null || spec === undefined) return this;
    if (typeof spec !== 'object' || spec instanceof Date) spec = { v: spec };
    this.cells[ref] = spec;
    return this;
  };
  Sheet.prototype.merge = function (range) { this.merges.push(range); return this; };
  Sheet.prototype.height = function (row, h) { this.heights[row] = h; return this; };
  Sheet.prototype.xml = function () {
    var self = this;
    var maxRow = 0, maxCol = 0;
    Object.keys(this.cells).forEach(function (ref) {
      var p = colIndex(ref);
      if (p.row > maxRow) maxRow = p.row;
      if (p.col > maxCol) maxCol = p.col;
    });
    this.merges.forEach(function (m) {
      m.split(':').forEach(function (r) {
        var p = colIndex(r);
        if (p.row > maxRow) maxRow = p.row;
        if (p.col > maxCol) maxCol = p.col;
      });
    });
    var xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="A1:' + colName(maxCol) + maxRow + '"/>' +
      '<sheetViews><sheetView' + (this.rtl ? ' rightToLeft="1"' : '') + (this.gridLines ? '' : ' showGridLines="0"') + ' tabSelected="0" workbookViewId="0">';
    if (this.freezeRow) {
      xml += '<pane ySplit="' + this.freezeRow + '" topLeftCell="A' + (this.freezeRow + 1) + '" activePane="bottomLeft" state="frozen"/>';
      xml += '<selection pane="bottomLeft" activeCell="A' + (this.freezeRow + 1) + '" sqref="A' + (this.freezeRow + 1) + '"/>';
    }
    xml += '</sheetView></sheetViews>';
    xml += '<sheetFormatPr baseColWidth="8" defaultRowHeight="15"/>';
    if (this.cols.length) {
      xml += '<cols>';
      this.cols.forEach(function (w, i) {
        xml += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      });
      xml += '</cols>';
    }
    xml += '<sheetData>';
    var byRow = {};
    Object.keys(this.cells).forEach(function (ref) {
      var p = colIndex(ref);
      (byRow[p.row] = byRow[p.row] || []).push({ ref: ref, col: p.col, spec: self.cells[ref] });
    });
    var rowSet = {};
    Object.keys(byRow).forEach(function (r) { rowSet[r] = 1; });
    Object.keys(this.heights).forEach(function (r) { rowSet[r] = 1; });
    var rows = Object.keys(rowSet).map(Number).sort(function (a, b) { return a - b; });
    rows.forEach(function (r) {
      var h = self.heights[r];
      xml += '<row r="' + r + '"' + (h ? ' ht="' + h + '" customHeight="1"' : '') + '>';
      (byRow[r] || []).sort(function (a, b) { return a.col - b.col; }).forEach(function (item) {
        var spec = item.spec;
        var s = STYLE_IDS[spec.s] || 0;
        var v = spec.v;
        var attrs = ' r="' + item.ref + '" s="' + s + '"';
        if (spec.f) {
          xml += '<c' + attrs + '><f>' + esc(spec.f) + '</f>' + (v === undefined || v === null || v === '' ? '' : '<v>' + esc(v) + '</v>') + '</c>';
        } else if (v === undefined || v === null || v === '') {
          xml += '<c' + attrs + '/>';
        } else if (typeof v === 'number' && isFinite(v)) {
          xml += '<c' + attrs + '><v>' + v + '</v></c>';
        } else {
          xml += '<c' + attrs + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
        }
      });
      xml += '</row>';
    });
    xml += '</sheetData>';
    if (this.autoFilter) xml += '<autoFilter ref="' + this.autoFilter + '"/>';
    if (this.merges.length) {
      xml += '<mergeCells count="' + this.merges.length + '">' + this.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>';
    }
    xml += '<pageMargins left="0.75" right="0.75" top="1" bottom="1" header="0.5" footer="0.5"/>';
    xml += '</worksheet>';
    return xml;
  };

  function Workbook(opts) {
    opts = opts || {};
    this.sheets = [];
    this.title = opts.title || '';
    this.creator = opts.creator || '';
    this.created = opts.created || new Date();
  }
  Workbook.prototype.sheet = function (opts) {
    var s = new Sheet(opts);
    this.sheets.push(s);
    return s;
  };
  Workbook.prototype.build = function () {
    if (!this.sheets.length) throw new Error('workbook has no sheets');
    var names = this.sheets.map(function (s) { return s.name; });
    if (new Set(names).size !== names.length) throw new Error('duplicate sheet name');
    var files = [];
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      this.sheets.map(function (s, i) {
        return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      }).join('') + '</Types>';
    files.push({ name: '[Content_Types].xml', data: ct });
    files.push({ name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>' });
    var iso = this.created.toISOString().replace(/\.\d+Z$/, 'Z');
    files.push({ name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(this.title) + '</dc:title><dc:creator>' + esc(this.creator) + '</dc:creator>' +
      '<cp:lastModifiedBy>' + esc(this.creator) + '</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:modified>' +
      '</cp:coreProperties>' });
    files.push({ name: 'docProps/app.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>ZATCA sync</Application></Properties>' });
    files.push({ name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<workbookPr defaultThemeVersion="164011"/>' +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews>' +
      '<sheets>' + this.sheets.map(function (s, i) {
        return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
      }).join('') + '</sheets>' +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      this.sheets.map(function (s, i) {
        return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
      }).join('') +
      '<Relationship Id="rId' + (this.sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>' });
    files.push({ name: 'xl/styles.xml', data: STYLES_XML });
    this.sheets.forEach(function (s, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: s.xml() }); });
    return zip(files);
  };

  return { Workbook: Workbook, crc32: crc32, colName: colName };
});
