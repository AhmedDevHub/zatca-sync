/* ZATCA sync — state, persistence and small helpers */
(function () {
  'use strict';
  var KEY = 'zatca-sync:v1';  /* legacy key: purged on boot, never written again */

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }
  function nowISO() { return new Date().toISOString(); }

  function emptyCompany(name) {
    return {
      id: uid('co'),
      name: name || '',
      createdAt: nowISO(),
      updatedAt: nowISO(),
      general: { country: 'Saudi Arabia', currency: 'SAR' },
      sources: { country: { text: 'قيمة افتراضية في النظام' }, currency: { text: 'قيمة افتراضية في النظام' } },
      branches: [],
      docs: [],
      suggestions: []
    };
  }
  function emptyBranch(name, code) {
    return {
      id: uid('br'),
      name: name || '',
      code: code || '',
      overrideVat: false,
      sources: {},
      createdAt: nowISO(),
      updatedAt: nowISO()
    };
  }

  var state = {
    companies: [],
    activeId: null,
    route: { name: 'home', params: {} },
    ui: { savedAt: 0, installing: false, docBusy: false }
  };

  /* Nothing that came from a document or a field is ever written to the device.
     The work lives in this tab's memory only: a reload starts empty, and the
     export clears the documents. Language and theme are the only preferences kept. */
  function load() {
    try { localStorage.removeItem(KEY); localStorage.removeItem('zatca-sync:last'); } catch (e) {}
    state.companies = [];
    state.activeId = null;
    single();
  }
  function clearAll() {
    state.companies = [];
    state.activeId = null;
    single();
  }

  /* one company only: create the blank profile on first run, never a list */
  function single() {
    if (!state.companies.length) {
      var co = emptyCompany('');
      state.companies = [co];
      state.activeId = co.id;
      save(true);
    }
    state.activeId = state.companies[0].id;
    return state.companies[0];
  }

  var saveTimer = null;
  function save(immediate) {
    var write = function () {
      try {
        /* deliberately not persisted: the work never outlives the tab */
        state.ui.savedAt = Date.now();
        document.dispatchEvent(new CustomEvent('zs:saved'));
      } catch (e) {
        document.dispatchEvent(new CustomEvent('zs:save-failed'));
      }
    };
    if (immediate) { clearTimeout(saveTimer); write(); return; }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(write, 350);
  }

  function active() {
    var id = state.activeId;
    return state.companies.filter(function (c) { return c.id === id; })[0] || null;
  }
  function company(id) {
    return state.companies.filter(function (c) { return c.id === id; })[0] || null;
  }
  function branch(co, id) {
    return co && (co.branches || []).filter(function (b) { return b.id === id; })[0] || null;
  }
  function addCompany(name) {
    var co = emptyCompany(name);
    state.companies = [co];
    state.activeId = co.id;
    save(true);
    return co;
  }
  function removeCompany(id) {
    state.companies = state.companies.filter(function (c) { return c.id !== id; });
    if (state.activeId === id) state.activeId = state.companies[0] ? state.companies[0].id : null;
    save(true);
  }
  function touch(co) {
    if (co) co.updatedAt = nowISO();
    save();
  }
  function exportAll() {
    return JSON.stringify({ app: 'zatca-sync', v: 1, exportedAt: nowISO(), companies: state.companies }, null, 2);
  }
  function importAll(json) {
    var data = JSON.parse(json);
    var list = data && Array.isArray(data.companies) ? data.companies : (Array.isArray(data) ? data : null);
    if (!list) throw new Error('bad file');
    list.forEach(function (c) {
      if (!c.id) c.id = uid('co');
      c.branches = c.branches || [];
      state.companies.push(c);
    });
    if (list[0]) state.activeId = list[0].id;
    save(true);
  }

  function fmtDate(iso) {
    try {
      if (!iso) return '—';
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '—';
      var diff = (Date.now() - d.getTime()) / 1000;
      if (diff < 60) return 'الآن';
      if (diff < 3600) return 'قبل ' + Math.round(diff / 60) + ' دقيقة';
      if (diff < 86400) return 'قبل ' + Math.round(diff / 3600) + ' ساعة';
      if (diff < 86400 * 7) return 'قبل ' + Math.round(diff / 86400) + ' يوم';
      return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) { return ''; }
  }
  function initials(name) {
    var s = String(name || '').trim();
    if (!s) return '؟';
    var parts = s.split(/\s+/).filter(function (p) { return p && p !== 'شركة' && p !== 'مؤسسة'; });
    return (parts[0] || s).slice(0, 2);
  }

  window.ZS = {
    state: state, uid: uid, emptyCompany: emptyCompany, emptyBranch: emptyBranch,
    load: load, single: single, clearAll: clearAll, save: save, active: active, company: company, branch: branch,
    addCompany: addCompany, removeCompany: removeCompany, touch: touch,
    exportAll: exportAll, importAll: importAll, fmtDate: fmtDate, initials: initials
  };
})();
