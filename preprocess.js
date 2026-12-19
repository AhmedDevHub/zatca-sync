/* ZATCA sync — image preparation before OCR.
   Runs entirely in the browser on a canvas: grayscale, contrast stretch, deskew,
   upscale, adaptive threshold and denoise. No library, no network, no model. */
(function () {
  'use strict';

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function copy(src) {
    var c = mk(src.width, src.height);
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  /* ---- 1. grayscale + 2. contrast stretch ------------------------------- */
  function grayStretch(src) {
    var c = copy(src);
    var ctx = c.getContext('2d');
    var d = ctx.getImageData(0, 0, c.width, c.height);
    var px = d.data;
    var n = px.length / 4;
    var hist = new Uint32Array(256);
    var i, g;
    for (i = 0; i < px.length; i += 4) {
      g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
      px[i] = px[i + 1] = px[i + 2] = g;
      hist[g | 0]++;
    }
    // 2nd and 98th percentile: the paper is white and the ink is dark, anything
    // outside that band is lighting, so stretch it back to full range
    var lo = 0, hi = 255, acc = 0, loT = n * 0.02, hiT = n * 0.98;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= loT) { lo = i; break; } }
    acc = 0;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= hiT) { hi = i; break; } }
    if (hi - lo < 16) { lo = 0; hi = 255; }
    var scale = 255 / (hi - lo);
    var lut = new Uint8Array(256);
    for (i = 0; i < 256; i++) {
      var v = (i - lo) * scale;
      lut[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    for (i = 0; i < px.length; i += 4) {
      var s = lut[px[i]];
      px[i] = px[i + 1] = px[i + 2] = s;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }

  /* ---- 3. deskew: pick the angle whose horizontal projection is sharpest -- */
  function skewAngle(src, maxDeg) {
    var small = mk(600, Math.round(600 * src.height / src.width));
    small.getContext('2d').drawImage(src, 0, 0, small.width, small.height);
    var sd = small.getContext('2d').getImageData(0, 0, small.width, small.height).data;
    var W = small.width, H = small.height;
    function score(deg) {
      var rad = deg * Math.PI / 180, tan = Math.tan(rad);
      var rows = new Float64Array(H);
      for (var y = 0; y < H; y++) {
        var sum = 0;
        for (var x = 0; x < W; x += 2) {
          var sx = Math.round(x + (y - H / 2) * tan);
          if (sx < 0 || sx >= W) continue;
          var o = (y * W + sx) * 4;
          if (sd[o] < 128) sum++;
        }
        rows[y] = sum;
      }
      var mean = 0, k;
      for (k = 0; k < H; k++) mean += rows[k];
      mean /= H;
      var v = 0;
      for (k = 0; k < H; k++) { var dd = rows[k] - mean; v += dd * dd; }
      return v;
    }
    var best = 0, bestScore = -1;
    for (var a = -(maxDeg || 6); a <= (maxDeg || 6); a += 0.5) {
      var s = score(a);
      if (s > bestScore) { bestScore = s; best = a; }
    }
    return best;
  }

  function rotate(src, deg) {
    if (!deg) return src;
    var rad = deg * Math.PI / 180;
    var w = src.width, h = src.height;
    var nw = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
    var nh = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
    var c = mk(nw, nh);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(-rad);
    ctx.drawImage(src, -w / 2, -h / 2);
    return c;
  }

  /* ---- 4. adaptive threshold (integral image, mean of a local window) ---- */
  function threshold(src, win, k) {
    var c = copy(src);
    var ctx = c.getContext('2d');
    var d = ctx.getImageData(0, 0, c.width, c.height);
    var px = d.data, W = c.width, H = c.height;
    var integral = new Float64Array((W + 1) * (H + 1));
    var x, y, i;
    for (y = 1; y <= H; y++) {
      var rowSum = 0;
      for (x = 1; x <= W; x++) {
        rowSum += px[((y - 1) * W + (x - 1)) * 4];
        integral[y * (W + 1) + x] = integral[(y - 1) * (W + 1) + x] + rowSum;
      }
    }
    var r = Math.max(4, Math.floor((win || 41) / 2));
    var kk = (k === undefined ? 0.12 : k);
    var out = new Uint8Array(W * H);
    for (y = 0; y < H; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(H - 1, y + r);
      for (x = 0; x < W; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r);
        var area = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = integral[(y1 + 1) * (W + 1) + (x1 + 1)] - integral[y0 * (W + 1) + (x1 + 1)] -
          integral[(y1 + 1) * (W + 1) + x0] + integral[y0 * (W + 1) + x0];
        var mean = sum / area;
        out[y * W + x] = px[(y * W + x) * 4] > mean * (1 - kk) ? 255 : 0;
      }
    }
    for (i = 0; i < out.length; i++) {
      var v = out[i];
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
      px[i * 4 + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }

  /* ---- 4b. drop long straight runs: table and box borders ----------------
     The national address prints every digit in its own box. Those borders come
     back as glyphs ("17|» 4| 1") and eat the digits, so any black run longer than
     a letter stroke is erased: borders and rules go, text stays. */
  function removeLines(src, minRun) {
    var c = copy(src);
    var ctx = c.getContext('2d');
    var d = ctx.getImageData(0, 0, c.width, c.height);
    var px = d.data, W = c.width, H = c.height;
    var limit = minRun || Math.max(26, Math.round(W / 60));
    var x, y, run, i;
    // horizontal
    for (y = 0; y < H; y++) {
      run = 0;
      for (x = 0; x < W; x++) {
        if (px[(y * W + x) * 4] < 128) run++;
        else {
          if (run >= limit) for (i = x - run; i < x; i++) { var o1 = (y * W + i) * 4; px[o1] = px[o1 + 1] = px[o1 + 2] = 255; }
          run = 0;
        }
      }
      if (run >= limit) for (i = W - run; i < W; i++) { var o2 = (y * W + i) * 4; px[o2] = px[o2 + 1] = px[o2 + 2] = 255; }
    }
    // vertical
    for (x = 0; x < W; x++) {
      run = 0;
      for (y = 0; y < H; y++) {
        if (px[(y * W + x) * 4] < 128) run++;
        else {
          if (run >= limit) for (i = y - run; i < y; i++) { var o3 = (i * W + x) * 4; px[o3] = px[o3 + 1] = px[o3 + 2] = 255; }
          run = 0;
        }
      }
      if (run >= limit) for (i = H - run; i < H; i++) { var o4 = (i * W + x) * 4; px[o4] = px[o4 + 1] = px[o4 + 2] = 255; }
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }

  /* ---- 5. denoise: 3x3 median on the binary image (kills speckle) -------- */
  function median(src) {
    var c = copy(src);
    var ctx = c.getContext('2d');
    var d = ctx.getImageData(0, 0, c.width, c.height);
    var px = d.data, W = c.width, H = c.height;
    var src2 = new Uint8Array(W * H);
    var i, x, y;
    for (i = 0; i < W * H; i++) src2[i] = px[i * 4];
    var win = new Uint8Array(9);
    for (y = 1; y < H - 1; y++) {
      for (x = 1; x < W - 1; x++) {
        var n = 0;
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) win[n++] = src2[(y + dy) * W + (x + dx)];
        }
        // 9 values, insertion sort, take the middle
        for (var a = 1; a < 9; a++) {
          var v = win[a], b = a - 1;
          while (b >= 0 && win[b] > v) { win[b + 1] = win[b]; b--; }
          win[b + 1] = v;
        }
        var m = win[4];
        var o = (y * W + x) * 4;
        px[o] = px[o + 1] = px[o + 2] = m;
      }
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }

  /* ---- full pipeline ----------------------------------------------------- */
  function run(src, opt) {
    opt = opt || {};
    var steps = [];
    if (!src) return null;
    var c = src;
    // upscale first: small print needs more pixels before anything else
    var target = opt.target || 2200;
    var longSide = Math.max(c.width, c.height);
    if (opt.upscale !== false && longSide < target) {
      var f = Math.min(2.5, target / longSide);
      var up = mk(c.width * f, c.height * f);
      var uctx = up.getContext('2d');
      uctx.imageSmoothingEnabled = true;
      uctx.imageSmoothingQuality = 'high';
      uctx.drawImage(c, 0, 0, up.width, up.height);
      c = up;
      steps.push('upscale x' + f.toFixed(1));
    }
    if (opt.gray !== false) { c = grayStretch(c); steps.push('gray+stretch'); }
    if (opt.deskew !== false) {
      var ang = skewAngle(c, opt.maxSkew || 6);
      if (Math.abs(ang) >= 0.5) { c = rotate(c, ang); steps.push('deskew ' + ang.toFixed(1) + 'deg'); }
    }
    if (opt.threshold !== false) { c = threshold(c, opt.window || 41, opt.k === undefined ? 0.12 : opt.k); steps.push('adaptive threshold'); }
    if (opt.delines !== false) { c = removeLines(c, opt.minRun); steps.push('remove box/table rules'); }
    if (opt.denoise !== false) { c = median(c); steps.push('median denoise'); }
    c._steps = steps;
    return c;
  }

  window.ZPRE = { run: run, grayStretch: grayStretch, threshold: threshold, removeLines: removeLines, median: median, skewAngle: skewAngle, rotate: rotate };
})();
