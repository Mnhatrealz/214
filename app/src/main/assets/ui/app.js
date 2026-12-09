/*
 * Shield XYZ UI Controller
 * Incorporates Lucian UX/UI Prompt elements (#001, #013, #017, #039, #098, #435)
 * MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/
 * Motion governed by Animate UI tokens & rules (reduced motion, inert hidden panels, visibility pause)
 */
(function () {
  'use strict';

  var rmMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  var rm = rmMedia.matches;
  rmMedia.addEventListener('change', function (e) { rm = e.matches; });

  var bridge = window.ShieldBridge || null;

  var PRESETS = {
    shotgun: { name: 'M1887 / Shotgun', sensX: 2.4, sensY: 4.8, flickBoost: 2.6, smooth: 35, oneEuro: true, edgeReanchor: true, headshotCurve: true },
    smg:     { name: 'MP40 / UMP',      sensX: 2.1, sensY: 3.9, flickBoost: 2.2, smooth: 42, oneEuro: true, edgeReanchor: true, headshotCurve: true },
    ar:      { name: 'SCAR / AK47',     sensX: 1.7, sensY: 3.1, flickBoost: 1.7, smooth: 58, oneEuro: true, edgeReanchor: true, headshotCurve: true },
    sniper:  { name: 'AWM / Woodpecker',sensX: 1.3, sensY: 2.2, flickBoost: 1.4, smooth: 72, oneEuro: true, edgeReanchor: false, headshotCurve: false }
  };

  var state = {
    active: false,
    preset: 'shotgun',
    sensX: 2.4,
    sensY: 4.8,
    flickBoost: 2.6,
    smooth: 35,
    oneEuro: true,
    edgeReanchor: true,
    headshotCurve: true,
    autoDetectFF: true,
    perfMode: true,
    touchBoost: true,
    shizukuGranted: false,
    serviceBound: false,
    ffInstalled: false
  };

  /* Animate UI Rule A4: Pause infinite CSS loops when hidden */
  function syncVisibility() {
    document.body.classList.toggle('is-page-hidden', document.visibilityState === 'hidden');
  }
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();

  function syncToNative() {
    var payload = JSON.stringify(state);
    try { localStorage.setItem('shieldxyz_cfg', payload); } catch (_) {}
    if (bridge && typeof bridge.updateConfig === 'function') {
      bridge.updateConfig(payload);
    }
    refreshTelemetryPills();
    refreshMetricReadout();
  }

  function loadInitialConfig() {
    try {
      var saved = localStorage.getItem('shieldxyz_cfg');
      if (saved) Object.assign(state, JSON.parse(saved));
    } catch (_) {}
    if (bridge && typeof bridge.getConfigJson === 'function') {
      try {
        var nativeCfg = JSON.parse(bridge.getConfigJson());
        Object.assign(state, nativeCfg);
      } catch (_) {}
    }
  }

  /* --------------------------------------------------------------------------
   * Theme Switcher (Animate UI Rule B6/spin SVG icon swap)
   * -------------------------------------------------------------------------- */
  var themeBtn = document.getElementById('themeToggle');
  themeBtn.addEventListener('click', function () {
    var rootEl = document.documentElement;
    var next = rootEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    rootEl.setAttribute('data-theme', next);
    themeBtn.setAttribute('aria-pressed', String(next === 'light'));
  });

  /* --------------------------------------------------------------------------
   * Lucian #435 · Toast notifications
   * -------------------------------------------------------------------------- */
  var toastRg = document.getElementById('toastRegion');
  var toasts = [];
  function showToast(msg) {
    var LIFE = 3200, MAX = 3;
    var el = document.createElement('div');
    el.className = 'u435-t is-in';
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<span class="u435-ic" aria-hidden="true"><span class="ok"><svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg></span></span>' +
      '<span class="u435-tx"><b></b></span>' +
      '<button type="button" class="u435-x" aria-label="Đóng thông báo"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<span class="u435-pb" aria-hidden="true"><i style="animation-duration:' + LIFE + 'ms"></i></span>';
    el.querySelector('.u435-tx b').textContent = msg;
    var t = { el: el, gone: false };
    function dismiss() {
      if (t.gone) return;
      t.gone = true;
      clearTimeout(t.tm);
      el.style.pointerEvents = 'none';
      if (!rm && el.animate) {
        el.animate(
          [{ opacity: 1 }, { transform: 'translate3d(0,14px,0) scale(0.96)', opacity: 0, filter: 'blur(4px)' }],
          { duration: 200, easing: 'cubic-bezier(0.33, 0.17, 0.67, 0.5)', fill: 'forwards' }
        ).onfinish = function () {
          el.remove();
          var i = toasts.indexOf(t);
          if (i >= 0) toasts.splice(i, 1);
          layout();
        };
      } else {
        el.remove();
        var i = toasts.indexOf(t);
        if (i >= 0) toasts.splice(i, 1);
        layout();
      }
    }
    function layout() {
      var live = toasts.filter(function (x) { return !x.gone; }), n = live.length;
      live.forEach(function (x, k) {
        var i = n - 1 - k;
        x.el.style.setProperty('--y', (-i * 10) + 'px');
        x.el.style.setProperty('--s', (1 - i * 0.05).toFixed(3));
        x.el.style.setProperty('--o', i < MAX ? 1 : 0);
        x.el.style.zIndex = String(80 - i);
        x.el.classList.toggle('is-back', i > 0);
      });
    }
    el.querySelector('.u435-x').addEventListener('click', dismiss);
    t.tm = setTimeout(dismiss, LIFE);
    toasts.push(t);
    if (!rm) {
      el.style.setProperty('--y', '52px');
      el.style.setProperty('--s', '.96');
      el.style.setProperty('--o', '0');
      el.style.transition = 'none';
      toastRg.appendChild(el);
      void el.offsetWidth;
      el.style.transition = '';
    } else {
      toastRg.appendChild(el);
    }
    var live = toasts.filter(function (x) { return !x.gone; });
    if (live.length > MAX) live[0].el.querySelector('.u435-x').click();
    layout();
  }

  /* --------------------------------------------------------------------------
   * Lucian #039 + Animate UI GPU Compositor Tabs & Directional Panel Handoff
   * -------------------------------------------------------------------------- */
  var navRoot = document.getElementById('mainNav');
  var navTabs = Array.prototype.slice.call(navRoot.querySelectorAll('.u039-tab'));
  var navContainer = navRoot.querySelector('.u039-tabs');
  var panels = Array.prototype.slice.call(document.querySelectorAll('.tab-panel'));
  var curTab = 0;
  var switchTimer = 0;

  function selectTab(idx, focusTab) {
    if (idx === curTab) return;
    var dir = idx > curTab ? 1 : -1;
    var prevPanel = panels[curTab];
    var nextPanel = panels[idx];
    curTab = idx;

    navContainer.style.setProperty('--idx', String(idx));
    navTabs.forEach(function (t, i) {
      t.setAttribute('aria-selected', String(i === idx));
      t.tabIndex = i === idx ? 0 : -1;
    });
    if (focusTab) navTabs[idx].focus();

    clearTimeout(switchTimer);
    panels.forEach(function (p) {
      if (p !== prevPanel && p !== nextPanel) {
        p.hidden = true;
        p.inert = true;
        p.classList.remove('is-entering', 'is-leaving');
      }
    });

    if (rm) {
      prevPanel.hidden = true;
      prevPanel.inert = true;
      nextPanel.hidden = false;
      nextPanel.inert = false;
      if (nextPanel.dataset.panel === 'lab') resizeLabCanvas();
      return;
    }

    prevPanel.inert = true;
    prevPanel.style.setProperty('--leave-x', (-dir * 12) + 'px');
    prevPanel.classList.add('is-leaving');

    nextPanel.hidden = false;
    nextPanel.inert = false;
    nextPanel.style.setProperty('--enter-x', (dir * 12) + 'px');
    nextPanel.classList.add('is-entering');
    void nextPanel.offsetWidth;
    nextPanel.classList.remove('is-entering');

    if (nextPanel.dataset.panel === 'lab') resizeLabCanvas();

    switchTimer = setTimeout(function () {
      prevPanel.hidden = true;
      prevPanel.classList.remove('is-leaving');
    }, 160);
  }

  navTabs.forEach(function (t, i) {
    t.tabIndex = i === 0 ? 0 : -1;
    t.addEventListener('click', function () { selectTab(i, false); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) {
        e.preventDefault();
        selectTab((i + d + navTabs.length) % navTabs.length, true);
      }
    });
  });
  panels.forEach(function (p, i) { p.inert = i !== 0; });

  /* --------------------------------------------------------------------------
   * Lucian #001 · Liquid glass button
   * -------------------------------------------------------------------------- */
  var actWrap = document.getElementById('activateBtnWrap');
  var actBtn = document.getElementById('activateEngineBtn');
  var actMag = actWrap.querySelector('.u001-mag');
  var actLabel = document.getElementById('activateBtnLabel');
  var actDoneLabel = document.getElementById('activateDoneLabel');
  var actLive = actWrap.querySelector('.u001-live');
  var modeChip = document.getElementById('modeChip');
  var actTimers = [];

  function setEngineVisual(running) {
    state.active = running;
    actWrap.classList.toggle('is-active-engine', running);
    actLabel.textContent = running ? 'Tắt Shield Engine' : 'Bật Shield Engine';
    modeChip.textContent = running ? 'Đang hoạt động' : 'Sẵn sàng';
    modeChip.style.color = running ? 'var(--ux-mint)' : 'var(--ux-accent)';
  }

  /* Hover radial highlight only for fine pointer devices (Animate UI Rule A3) */
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  actWrap.addEventListener('pointermove', function (e) {
    if (!finePointer.matches) return;
    var r = actBtn.getBoundingClientRect();
    var dx = e.clientX - (r.left + r.width / 2);
    var dy = e.clientY - (r.top + r.height / 2);
    var pull = rm ? 0 : Math.max(0, 1 - Math.hypot(dx, dy) / 190);
    actMag.style.transform = 'translate3d(' + (dx * 0.14 * pull).toFixed(1) + 'px,' + (dy * 0.14 * pull).toFixed(1) + 'px,0)';
    actBtn.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    actBtn.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  });
  actWrap.addEventListener('pointerleave', function () { actMag.style.transform = ''; });

  actBtn.addEventListener('click', function () {
    if (actWrap.dataset.state === 'load') return;
    actTimers.forEach(clearTimeout);
    actTimers = [];
    var targetActive = !state.active;
    actWrap.dataset.state = 'load';
    actBtn.setAttribute('aria-busy', 'true');
    actLive.textContent = 'Đang xử lý';
    actTimers.push(setTimeout(function () {
      if (bridge && typeof bridge.toggleEngine === 'function') {
        var res = bridge.toggleEngine(targetActive);
        if (!res && targetActive) {
          actWrap.dataset.state = 'idle';
          actBtn.removeAttribute('aria-busy');
          showToast('Cần cấp quyền Shizuku để chạy dịch vụ nền');
          selectTab(3, false);
          return;
        }
      }
      setEngineVisual(targetActive);
      actDoneLabel.textContent = targetActive ? 'Đã kích hoạt' : 'Đã tạm dừng';
      actWrap.dataset.state = 'ok';
      actBtn.removeAttribute('aria-busy');
      actLive.textContent = actDoneLabel.textContent;
      showToast(targetActive ? 'Shield XYZ Engine đang chạy nền' : 'Đã tạm dừng Shield XYZ Engine');
      syncToNative();
    }, rm ? 60 : 620));
    actTimers.push(setTimeout(function () {
      actWrap.dataset.state = 'idle';
      actLive.textContent = '';
    }, rm ? 700 : 1900));
  });

  function refreshTelemetryPills() {
    document.getElementById('telLatency').textContent = state.oneEuro ? '0.2 ms' : '0.0 ms';
    document.getElementById('telFilter').textContent = state.oneEuro ? ('One-Euro ' + state.smooth + '%') : 'Tắt lọc';
    document.getElementById('telEdge').textContent = state.edgeReanchor ? 'Re-Anchor' : 'Clamp biên';
  }

  /* --------------------------------------------------------------------------
   * Lucian #017 · Tilting value bubble slider factory
   * -------------------------------------------------------------------------- */
  function createTiltingSlider(containerId, opts) {
    var host = document.getElementById(containerId);
    host.className = 'u017';
    var ticksHtml = opts.ticks.map(function (t) { return '<span>' + t + '</span>'; }).join('');
    host.innerHTML =
      '<div class="u017-head"><b>' + opts.title + '</b><span>' + opts.subtitle + '</span></div>' +
      '<div class="u017-track">' +
      '  <span class="u017-fill" aria-hidden="true"></span>' +
      '  <span class="u017-bub" aria-hidden="true"><span class="u017-val"></span></span>' +
      '  <span class="u017-thumb" role="slider" tabindex="0" aria-label="' + opts.title + '" aria-valuemin="' + opts.min + '" aria-valuemax="' + opts.max + '"></span>' +
      '</div>' +
      '<div class="u017-ticks" aria-hidden="true">' + ticksHtml + '</div>';

    var track = host.querySelector('.u017-track');
    var thumb = host.querySelector('.u017-thumb');
    var bub = host.querySelector('.u017-bub');
    var out = host.querySelector('.u017-val');
    var ticks = Array.prototype.slice.call(host.querySelectorAll('.u017-ticks span'));
    var v = opts.value, lastX = 0, lastT = 0, still = 0;

    function render() {
      var p = (v - opts.min) / (opts.max - opts.min);
      host.style.setProperty('--v', Math.max(0, Math.min(1, p)).toFixed(4));
      var label = opts.format(v);
      out.textContent = label;
      thumb.setAttribute('aria-valuenow', String(v));
      thumb.setAttribute('aria-valuetext', label);
      ticks.forEach(function (t, i) { t.classList.toggle('on', i / (ticks.length - 1) <= p + 0.01); });
    }
    function tilt(deg) {
      if (rm) return;
      bub.style.setProperty('--tilt', Math.max(-20, Math.min(20, deg)).toFixed(1) + 'deg');
      clearTimeout(still);
      still = setTimeout(function () { bub.style.setProperty('--tilt', '0deg'); }, 90);
    }
    function fromX(x) {
      var r = track.getBoundingClientRect();
      var p = Math.max(0, Math.min(1, (x - r.left) / r.width));
      var raw = opts.min + p * (opts.max - opts.min);
      v = Number((Math.round(raw / opts.step) * opts.step).toFixed(2));
      v = Math.max(opts.min, Math.min(opts.max, v));
      render();
      opts.onChange(v);
    }
    track.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      track.setPointerCapture(e.pointerId);
      host.classList.add('is-drag');
      lastX = e.clientX; lastT = performance.now();
      fromX(e.clientX);
    });
    track.addEventListener('pointermove', function (e) {
      if (!track.hasPointerCapture(e.pointerId)) return;
      var now = performance.now();
      var vel = (e.clientX - lastX) / Math.max(8, now - lastT);
      lastX = e.clientX; lastT = now;
      tilt(-vel * 14);
      fromX(e.clientX);
    });
    function end() { host.classList.remove('is-drag'); bub.style.setProperty('--tilt', '0deg'); syncToNative(); }
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    thumb.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? opts.step : (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -opts.step : 0);
      if (!d) return;
      e.preventDefault();
      v = Math.max(opts.min, Math.min(opts.max, Number((v + d).toFixed(2))));
      tilt(d > 0 ? -9 : 9);
      render();
      opts.onChange(v);
      syncToNative();
    });

    render();
    return { setValue: function (nv) { v = Math.max(opts.min, Math.min(opts.max, nv)); render(); } };
  }

  /* --------------------------------------------------------------------------
   * Lucian #013 · GPU Transform-Only Stretchy switch factory
   * -------------------------------------------------------------------------- */
  function createStretchySwitch(containerId, opts) {
    var host = document.getElementById(containerId);
    host.className = 'u013';
    host.innerHTML =
      '<div class="u013-txt">' +
      '  <b class="u013-lab">' + opts.title + '</b>' +
      '  <span class="u013-sub" aria-live="polite"><span>' + opts.offSub + '</span><span>' + opts.onSub + '</span></span>' +
      '</div>' +
      '<button class="u013-sw" type="button" role="switch" aria-checked="false">' +
      '  <span class="u013-knob" aria-hidden="true">' +
      '    <svg viewBox="0 0 24 24"><path class="u013-x" d="M7.5 7.5l9 9M16.5 7.5l-9 9"/><path class="u013-v" d="M5.5 12.5l4.5 4.5 8.5-9"/></svg>' +
      '  </span>' +
      '</button>';

    var sw = host.querySelector('.u013-sw');
    var knob = host.querySelector('.u013-knob');
    var on = Boolean(opts.value), t = 0, drag = null, dragX = 0;

    function apply(v, notify) {
      on = Boolean(v);
      host.classList.toggle('is-on', on);
      sw.setAttribute('aria-checked', String(on));
      if (!rm && notify) {
        host.classList.add('is-stretch');
        clearTimeout(t);
        t = setTimeout(function () { host.classList.remove('is-stretch'); }, 150);
      }
      if (notify) {
        opts.onChange(on);
        syncToNative();
      }
    }

    sw.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      drag = { x: e.clientX, moved: false, start: on ? 38 : 0 };
      dragX = drag.start;
      sw.setPointerCapture(e.pointerId);
    });
    sw.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (Math.abs(dx) > 4) drag.moved = true;
      if (!drag.moved) return;
      host.classList.add('is-drag');
      dragX = Math.max(0, Math.min(38, drag.start + dx));
      var stretch = rm ? 1 : (1 + Math.min(0.24, Math.abs(dx) * 0.008));
      knob.style.transform = 'translateX(' + dragX.toFixed(1) + 'px) scaleX(' + stretch.toFixed(3) + ')';
    });
    function end() {
      if (!drag) return;
      var d = drag; drag = null;
      host.classList.remove('is-drag');
      knob.style.transform = '';
      if (d.moved) { apply(dragX > 19, true); sw._skip = true; }
    }
    sw.addEventListener('pointerup', end);
    sw.addEventListener('pointercancel', end);
    sw.addEventListener('click', function () {
      if (sw._skip) { sw._skip = false; return; }
      apply(!on, true);
    });

    apply(on, false);
    return { setValue: function (nv) { apply(nv, false); } };
  }

  /* --------------------------------------------------------------------------
   * Lucian #098 · Live metric with rolling digits
   * -------------------------------------------------------------------------- */
  var metricCard = document.getElementById('liveMetricCard');
  var mNum = metricCard.querySelector('.u098-num');
  var mTitle = document.getElementById('metricTitle');
  var mBd = metricCard.querySelector('.u098-bd');
  var mBdv = mBd.querySelector('b');
  var mTabs = metricCard.querySelector('.u098-tabs');
  var mLn = metricCard.querySelector('.u098-ln');
  var mAr = metricCard.querySelector('.u098-ar');
  var mHd = metricCard.querySelector('.u098-hd');
  var mPp = metricCard.querySelector('.u098-pp');
  var metricIdx = 0, shownStr = '', metricPaused = false;
  mPp.innerHTML = '<svg viewBox="0 0 14 14"><rect x="3" y="2.5" width="3" height="9" rx="1"/><rect x="8" y="2.5" width="3" height="9" rx="1"/></svg>';

  function renderDigits(str) {
    if (rm) {
      mNum.textContent = str;
      shownStr = str;
      return;
    }
    var cols = mNum.querySelectorAll('.u098-col');
    var same = shownStr.replace(/\d/g, '0') === str.replace(/\d/g, '0');
    if (!same) {
      mNum.innerHTML = '';
      str.split('').forEach(function (ch, i) {
        var s = document.createElement('span');
        if (/\d/.test(ch)) {
          s.className = 'u098-col'; s.style.setProperty('--d', 0); s.style.setProperty('--i', i);
          s.innerHTML = '<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>';
        } else {
          s.className = 'u098-sym' + (ch === 'x' || ch === '%' ? ' sm' : '');
          s.textContent = ch;
        }
        mNum.appendChild(s);
      });
      void mNum.offsetWidth;
      cols = mNum.querySelectorAll('.u098-col');
    }
    var j = 0;
    str.split('').forEach(function (ch) { if (/\d/.test(ch) && cols[j]) cols[j++].style.setProperty('--d', ch); });
    shownStr = str;
  }

  function buildResponseCurvePoints() {
    var pts = [];
    for (var i = 0; i <= 20; i++) {
      var spd = i / 20;
      var t = Math.max(0, Math.min(1, (spd - 0.15) / 0.75));
      var ss = t * t * (3 - 2 * t);
      var boost = state.headshotCurve ? (1.0 + (state.flickBoost - 1.0) * ss) : 1.0;
      pts.push(state.sensY * boost);
    }
    return pts;
  }

  function paintSparkline() {
    var vals = buildResponseCurvePoints();
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var span = Math.max(0.5, mx - mn);
    var W = 340, H = 86, STEP = W / (vals.length - 1);
    var ys = vals.map(function (v) { return 10 + (1 - (v - mn) / span) * (H - 20); });
    var d = ys.map(function (y, i) { return (i ? 'L' : 'M') + (i * STEP).toFixed(1) + ' ' + y.toFixed(1); }).join('');
    mLn.setAttribute('d', d);
    mAr.setAttribute('d', d + 'L' + W + ' ' + (H + 4) + 'L0 ' + (H + 4) + 'Z');
    mHd.setAttribute('cx', W);
    mHd.setAttribute('cy', ys[ys.length - 1].toFixed(1));
  }

  function refreshMetricReadout() {
    var maxY = state.sensY * (state.headshotCurve ? state.flickBoost : 1.0);
    var cards = [
      { name: 'Trục Y Max', title: 'Độ nhạy đỉnh kéo tâm Y', val: maxY.toFixed(1) + 'x', delta: '+' + Math.round((maxY - 1) * 100) + '%' },
      { name: 'Trục X Đầm', title: 'Độ nhạy ngang trục X',  val: state.sensX.toFixed(1) + 'x', delta: '+' + Math.round((state.sensX - 1) * 100) + '%' },
      { name: 'Chống Rung', title: 'Mức lọc One-Euro Anti-Jitter', val: (state.oneEuro ? state.smooth : 0) + '%', delta: state.oneEuro ? 'ON' : 'OFF' }
    ];
    var cur = cards[metricIdx];
    mTitle.textContent = cur.title;
    renderDigits(cur.val);
    mBd.style.setProperty('--c', 'var(--ux-mint)');
    mBdv.textContent = cur.delta;
    mTabs.innerHTML = '';
    cards.forEach(function (c, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'u098-tb';
      b.setAttribute('aria-pressed', String(idx === metricIdx));
      b.innerHTML = '<small>' + c.name + '</small><b>' + c.val + '</b><em>' + c.delta + '</em>';
      b.addEventListener('click', function () { metricIdx = idx; refreshMetricReadout(); });
      mTabs.appendChild(b);
    });
    paintSparkline();
  }

  mPp.addEventListener('click', function () {
    metricPaused = !metricPaused;
    metricCard.classList.toggle('paused', metricPaused);
    mPp.setAttribute('aria-pressed', String(metricPaused));
  });

  /* --------------------------------------------------------------------------
   * Bind Controls
   * -------------------------------------------------------------------------- */
  loadInitialConfig();

  var slX = createTiltingSlider('sliderSensX', {
    title: 'Độ nhạy ngang (Trục X)',
    subtitle: 'Giữ tâm ngang ổn định',
    min: 0.5, max: 20.0, step: 0.1, value: state.sensX,
    ticks: ['0.5x', '5x', '10x', '15x', '20x'],
    format: function (v) { return v.toFixed(1) + 'x'; },
    onChange: function (v) { state.sensX = v; refreshMetricReadout(); }
  });

  var slY = createTiltingSlider('sliderSensY', {
    title: 'Độ nhạy dọc (Trục Y · Kéo Đầu)',
    subtitle: 'Kéo tâm lên đầu Free Fire',
    min: 0.5, max: 35.0, step: 0.1, value: state.sensY,
    ticks: ['0.5x', '9x', '18x', '26x', '35x'],
    format: function (v) { return v.toFixed(1) + 'x'; },
    onChange: function (v) { state.sensY = v; refreshMetricReadout(); }
  });

  var slFlick = createTiltingSlider('sliderFlickBoost', {
    title: 'Gia tốc Flick (Đường cong 2 giai đoạn)',
    subtitle: 'Bật lực kéo khi vẩy nhanh',
    min: 1.0, max: 4.0, step: 0.1, value: state.flickBoost,
    ticks: ['1.0x', '1.8x', '2.5x', '3.2x', '4.0x'],
    format: function (v) { return v.toFixed(1) + 'x'; },
    onChange: function (v) { state.flickBoost = v; refreshMetricReadout(); }
  });

  var slSmooth = createTiltingSlider('sliderSmooth', {
    title: 'Lọc rung One-Euro Anti-Jitter',
    subtitle: 'Khử rung tay khi nhích chậm',
    min: 0, max: 100, step: 5, value: state.smooth,
    ticks: ['0%', '25%', '50%', '75%', '100%'],
    format: function (v) { return v + '%'; },
    onChange: function (v) { state.smooth = v; refreshTelemetryPills(); refreshMetricReadout(); }
  });

  var swOneEuro = createStretchySwitch('switchOneEuro', {
    title: 'One-Euro Adaptive Filter',
    offSub: 'Tắt khử rung thích ứng',
    onSub: 'Chậm = êm tâm · Nhanh = 0ms trễ',
    value: state.oneEuro,
    onChange: function (v) { state.oneEuro = v; }
  });

  var swEdge = createStretchySwitch('switchEdgeReanchor', {
    title: 'Edge Re-Anchor (Chống kẹt mép)',
    offSub: 'Clamp biên như Nebula gốc',
    onSub: 'Tự reset neo ảo khi chạm biên',
    value: state.edgeReanchor,
    onChange: function (v) { state.edgeReanchor = v; }
  });

  var swCurve = createStretchySwitch('switchHeadshotCurve', {
    title: 'Dual-Stage Headshot Curve',
    offSub: 'Nhạy tuyến tính đồng đều',
    onSub: 'Micro-aim ổn định + Flick lên đầu mạnh',
    value: state.headshotCurve,
    onChange: function (v) { state.headshotCurve = v; refreshMetricReadout(); }
  });

  var swAutoFF = createStretchySwitch('switchAutoDetectFF', {
    title: 'Tự kích hoạt khi vào Free Fire',
    offSub: 'Bật thủ công trong app',
    onSub: 'Tự nhận diện com.dts.freefireth / MAX',
    value: state.autoDetectFF,
    onChange: function (v) { state.autoDetectFF = v; }
  });

  var swPerf = createStretchySwitch('switchPerfMode', {
    title: 'Free Fire Game Mode Performance',
    offSub: 'Chế độ hệ thống mặc định',
    onSub: 'Kích hoạt GameManager PERFORMANCE',
    value: state.perfMode,
    onChange: function (v) { state.perfMode = v; }
  });

  var swTouchBoost = createStretchySwitch('switchTouchBoost', {
    title: 'Tối ưu Pointer Speed & Response',
    offSub: 'Giữ pointer speed gốc',
    onSub: 'Ưu tiên luồng xử lý cảm ứng',
    value: state.touchBoost,
    onChange: function (v) { state.touchBoost = v; }
  });

  /* --------------------------------------------------------------------------
   * Free Fire Presets
   * -------------------------------------------------------------------------- */
  var presetCards = Array.prototype.slice.call(document.querySelectorAll('.preset-card'));
  var weaponBadge = document.getElementById('activeWeaponBadge');

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    state.preset = key;
    state.sensX = p.sensX;
    state.sensY = p.sensY;
    state.flickBoost = p.flickBoost;
    state.smooth = p.smooth;
    state.oneEuro = p.oneEuro;
    state.edgeReanchor = p.edgeReanchor;
    state.headshotCurve = p.headshotCurve;

    slX.setValue(p.sensX);
    slY.setValue(p.sensY);
    slFlick.setValue(p.flickBoost);
    slSmooth.setValue(p.smooth);
    swOneEuro.setValue(p.oneEuro);
    swEdge.setValue(p.edgeReanchor);
    swCurve.setValue(p.headshotCurve);

    weaponBadge.textContent = p.name;
    presetCards.forEach(function (c) { c.classList.toggle('active', c.dataset.preset === key); });
    syncToNative();
    showToast('Đã nạp preset: ' + p.name);
  }

  presetCards.forEach(function (card) {
    card.addEventListener('click', function () { applyPreset(card.dataset.preset); });
  });

  document.getElementById('applyFfBoostBtn').addEventListener('click', function () {
    syncToNative();
    if (bridge && typeof bridge.optimizeAndLaunchFreeFire === 'function') {
      var msg = bridge.optimizeAndLaunchFreeFire();
      showToast(msg || 'Đã áp dụng tối ưu Free Fire');
    } else {
      showToast('Đã lưu cấu hình tối ưu Free Fire');
    }
  });

  /* --------------------------------------------------------------------------
   * Interactive Aim Lab Canvas
   * -------------------------------------------------------------------------- */
  var canvas = document.getElementById('aimCanvas');
  var ctx = canvas.getContext('2d');
  var rawPts = [], outPts = [], labDrag = null, reanchorCount = 0;

  function resizeLabCanvas() {
    var r = canvas.parentElement.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(300, Math.round(r.width * dpr));
    canvas.height = Math.round(220 * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLab();
  }

  function lowPassAlpha(cutoff, dtSec) {
    var tau = 1.0 / (2.0 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / Math.max(0.001, dtSec));
  }

  function drawLab() {
    var w = canvas.clientWidth || 320, h = 220;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(140,140,165,0.14)';
    ctx.lineWidth = 1;
    for (var gx = 32; gx < w; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (var gy = 32; gy < h; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    if (rawPts.length > 1) {
      ctx.strokeStyle = '#8E8A97';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      rawPts.forEach(function (pt, idx) { idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y); });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (outPts.length > 1) {
      ctx.strokeStyle = '#7EE8C0';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      outPts.forEach(function (pt, idx) {
        if (idx === 0 || pt.jump) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    if (rawPts.length === 0) {
      ctx.fillStyle = 'rgba(142,138,151,0.78)';
      ctx.font = '600 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Chạm và kéo thử để mô phỏng đường nhạy Shield XYZ', w / 2, h / 2);
    }
  }

  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    rawPts = [{ x: x, y: y }];
    outPts = [{ x: x, y: y, jump: false }];
    reanchorCount = 0;
    labDrag = { prevX: x, prevY: y, prevT: performance.now(), outX: x, outY: y, fx: 0, fy: 0, edx: 0, edy: 0 };
    document.getElementById('labReanchorCount').textContent = 'Re-anchor: 0';
    drawLab();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!labDrag) return;
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var now = performance.now();
    var dtMs = Math.max(4, now - labDrag.prevT);
    var dtSec = dtMs / 1000.0;
    var rawDx = x - labDrag.prevX, rawDy = y - labDrag.prevY;
    var speed = Math.hypot(rawDx, rawDy) / dtMs;

    var dx = rawDx, dy = rawDy, cutoffShown = 'Tắt';
    if (state.oneEuro && state.smooth > 0) {
      var minCutoff = Math.max(0.8, 12.0 - (state.smooth / 100) * 10.5);
      var beta = 0.08;
      var ad = lowPassAlpha(1.0, dtSec);
      labDrag.edx = ad * (rawDx / dtSec) + (1 - ad) * labDrag.edx;
      labDrag.edy = ad * (rawDy / dtSec) + (1 - ad) * labDrag.edy;
      var magD = Math.hypot(labDrag.edx, labDrag.edy);
      var cutoff = minCutoff + beta * (magD / 120.0);
      var a = lowPassAlpha(cutoff, dtSec);
      dx = a * rawDx + (1 - a) * labDrag.fx;
      dy = a * rawDy + (1 - a) * labDrag.fy;
      labDrag.fx = dx; labDrag.fy = dy;
      cutoffShown = cutoff.toFixed(1) + ' Hz';
    }

    var t = Math.max(0, Math.min(1, (speed - 0.35) / 2.2));
    var ss = t * t * (3 - 2 * t);
    var boost = state.headshotCurve ? (1.0 + (state.flickBoost - 1.0) * ss) : 1.0;

    labDrag.outX += dx * state.sensX * boost;
    labDrag.outY += dy * state.sensY * boost;

    var w = canvas.clientWidth || 320, h = 220, margin = 10, jumped = false;
    if (state.edgeReanchor) {
      if (labDrag.outX < margin || labDrag.outX > w - margin || labDrag.outY < margin || labDrag.outY > h - margin) {
        labDrag.outX = w / 2;
        labDrag.outY = h / 2;
        reanchorCount++;
        jumped = true;
      }
    } else {
      labDrag.outX = Math.max(margin, Math.min(w - margin, labDrag.outX));
      labDrag.outY = Math.max(margin, Math.min(h - margin, labDrag.outY));
    }

    rawPts.push({ x: x, y: y });
    outPts.push({ x: labDrag.outX, y: labDrag.outY, jump: jumped });
    labDrag.prevX = x; labDrag.prevY = y; labDrag.prevT = now;

    document.getElementById('labVelVal').textContent = speed.toFixed(2) + ' px/ms';
    document.getElementById('labBoostVal').textContent = boost.toFixed(2) + 'x';
    document.getElementById('labCutoffVal').textContent = cutoffShown;
    document.getElementById('labOutVal').textContent = Math.round(labDrag.outX) + ', ' + Math.round(labDrag.outY);
    document.getElementById('labReanchorCount').textContent = 'Re-anchor: ' + reanchorCount;
    drawLab();
  });

  function endLab() { labDrag = null; }
  canvas.addEventListener('pointerup', endLab);
  canvas.addEventListener('pointercancel', endLab);
  document.getElementById('clearCanvasBtn').addEventListener('click', function () {
    rawPts = []; outPts = []; reanchorCount = 0;
    document.getElementById('labReanchorCount').textContent = 'Re-anchor: 0';
    drawLab();
  });

  /* --------------------------------------------------------------------------
   * System Status & Bridge Sync
   * -------------------------------------------------------------------------- */
  window.onShieldNativeState = function (jsonStr) {
    try {
      var st = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      state.shizukuGranted = Boolean(st.shizukuGranted);
      state.serviceBound = Boolean(st.serviceBound);
      state.ffInstalled = Boolean(st.ffInstalled);
      if (typeof st.active === 'boolean') setEngineVisual(st.active);

      var dot = document.getElementById('shizukuDot');
      var txt = document.getElementById('shizukuText');
      dot.className = 'status-dot ' + (state.shizukuGranted ? 'ok' : 'err');
      txt.textContent = state.shizukuGranted ? 'Shizuku OK' : 'Chưa cấp';

      var sysShiz = document.getElementById('sysShizuku');
      sysShiz.textContent = state.shizukuGranted ? 'Đã kết nối' : 'Chưa cấp';
      sysShiz.className = state.shizukuGranted ? 'good' : 'warn';

      var sysSvc = document.getElementById('sysService');
      sysSvc.textContent = state.serviceBound ? 'Đang chạy' : 'Đang dừng';
      sysSvc.className = state.serviceBound ? 'good' : 'warn';

      document.getElementById('sysFfInstalled').textContent = state.ffInstalled ? 'Đã cài đặt' : 'Chưa phát hiện';
      document.getElementById('nativeStatusChip').textContent = state.shizukuGranted ? 'Sẵn sàng' : 'Cần Shizuku';
    } catch (_) {}
  };

  document.getElementById('shizukuStatusBtn').addEventListener('click', function () { selectTab(3, false); });
  document.getElementById('reqShizukuBtn').addEventListener('click', function () {
    if (bridge && typeof bridge.requestShizukuPermission === 'function') {
      bridge.requestShizukuPermission();
    } else {
      showToast('Mở app Shizuku và cấp quyền cho Shield XYZ');
    }
  });
  document.getElementById('resetDefaultBtn').addEventListener('click', function () {
    applyPreset('shotgun');
    showToast('Đã khôi phục thông số tối ưu mặc định');
  });

  setEngineVisual(state.active);
  refreshTelemetryPills();
  refreshMetricReadout();
  if (bridge && typeof bridge.requestStatusRefresh === 'function') {
    bridge.requestStatusRefresh();
  }
})();
