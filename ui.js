/* ZATCA sync — icons and shared UI pieces */
(function () {
  'use strict';

  var P = {
    logo: '<path d="M7 3.2h6.2L18 7.9V20a.8.8 0 01-.8.8H7a.8.8 0 01-.8-.8V4a.8.8 0 01.8-.8z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M13 3.4V8.2h4.6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M9.4 12.4h5.4M9.4 15.8h3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    check: '<path d="M4.5 12.5l5 5 10-11" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    chevron: '<path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    chevronLeft: '<path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 01-.5.5h-10A.5.5 0 017 20V4a.5.5 0 01.5-.5z" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M14 3.5V8h4" stroke="currentColor" stroke-width="1.7" fill="none"/>',
    alert: '<path d="M12 8v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.4" r="1.1" fill="currentColor"/><path d="M12 3.6l8.4 15.1a1 1 0 01-.9 1.5H4.5a1 1 0 01-.9-1.5L12 3.6z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
    info: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M12 11v5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="8" r="1.1" fill="currentColor"/>',
    x: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    download: '<path d="M12 4v11m0 0l4-4m-4 4l-4-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M5 19h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    upload: '<path d="M12 16V5m0 0L8 9m4-4l4 4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M5 19h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    trash: '<path d="M5 7h14M9 7V5h6v2m-8 0l1 12h8l1-12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    edit: '<path d="M4 20h4l10-10-4-4L4 16v4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/>',
    install: '<rect x="4" y="4" width="16" height="12" rx="2" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M9 20h6M12 16v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    grip: '<circle cx="9" cy="6.5" r="1.4" fill="currentColor"/><circle cx="15" cy="6.5" r="1.4" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="currentColor"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/><circle cx="9" cy="17.5" r="1.4" fill="currentColor"/><circle cx="15" cy="17.5" r="1.4" fill="currentColor"/>',
    sun: '<circle cx="12" cy="12" r="4.2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    moon: '<path d="M20 14.2A8.2 8.2 0 019.8 4 8.6 8.6 0 1020 14.2z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    back: '<path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    building: '<path d="M5 20V6.5L12 3l7 3.5V20" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><path d="M9 20v-5h6v5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M9 9h1.5M13.5 9H15M9 12h1.5M13.5 12H15" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none"/>',
    image: '<rect x="4" y="5" width="16" height="14" rx="2" stroke="currentColor" stroke-width="1.7" fill="none"/><circle cx="9" cy="10" r="1.6" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M5 17l4.5-4.5L13 16l2.5-2.5L20 18" stroke="currentColor" stroke-width="1.6" fill="none"/>',
    more: '<circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/>',
    clock: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
  };

  function icon(name, size) {
    var s = size || 18;
    return '<svg data-i="' + name + '" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true" focusable="false">' + (P[name] || '') + '</svg>';
  }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function ring(pct, size, stroke) {
    var s = size || 92, w = stroke || 8, r = (s - w) / 2, c = 2 * Math.PI * r;
    var p = Math.max(0, Math.min(1, pct || 0));
    var color = p >= 0.99 ? '#067647' : (p >= 0.6 ? '#0F766E' : '#C57A0C');
    return '<div class="ring" style="width:' + s + 'px;height:' + s + 'px">' +
      '<svg width="' + s + '" height="' + s + '">' +
      '<circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" fill="none" stroke="#EDF1F2" stroke-width="' + w + '"/>' +
      '<circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + w +
      '" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + (c * (1 - p)) + '"/>' +
      '</svg><div class="ring-txt" style="font-size:' + Math.round(s / 4.6) + 'px">' + Math.round(p * 100) + '%</div></div>';
  }
  function pctText(p) { return Math.round((p || 0) * 100) + '%'; }

  function toast(msg, kind) {
    var root = document.getElementById('toasts');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = icon(kind === 'err' ? 'alert' : 'check', 16) + '<span>' + esc(msg) + '</span>';
    root.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .25s, transform .25s';
      el.style.opacity = '0'; el.style.transform = 'translateY(6px)';
      setTimeout(function () { el.remove(); }, 260);
    }, 2600);
  }

  function modal(opts) {
    var root = document.getElementById('modal-root');
    var back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || '') + '">' +
      '<div class="modal-head"><div class="modal-title">' + esc(opts.title || '') + '</div>' +
      '<button class="btn btn-ghost btn-icon" data-close aria-label="إغلاق">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      (opts.foot ? '<div class="modal-foot">' + opts.foot + '</div>' : '') + '</div>';
    root.appendChild(back);
    function close() { back.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.closest('[data-close]')) close();
    });
    document.addEventListener('keydown', onKey);
    if (opts.onMount) opts.onMount(back, close);
    return { el: back, close: close };
  }

  function confirmBox(opts) {
    return new Promise(function (resolve) {
      var m = modal({
        title: opts.title || 'تأكيد',
        body: '<p style="font-size:14px;color:var(--ink-2);line-height:1.7">' + esc(opts.body || '') + '</p>',
        foot: '<button class="btn btn-danger" data-yes>' + esc(opts.yes || 'تأكيد') + '</button>' +
              '<button class="btn btn-ghost" data-close>إلغاء</button>',
        onMount: function (el, close) {
          el.querySelector('[data-yes]').addEventListener('click', function () { close(); resolve(true); });
        },
        onClose: function () { resolve(false); }
      });
      return m;
    });
  }

  window.ZUI = {
    icon: icon, esc: esc, ring: ring, pctText: pctText, toast: toast, modal: modal, confirm: confirmBox
  };
})();
