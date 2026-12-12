/* Shield XYZ Streamlined UI Runtime */
(function () {
  'use strict';

  var bridge = window.ShieldBridge || null;
  var rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isReducedMotion = rmQuery.matches;
  rmQuery.addEventListener('change', function (e) { isReducedMotion = e.matches; });

  var WEAPONS = [
    { id: 'shotgun', short: 'M1887', cat: 'One-Tap',  name: 'M1887 / Shotgun',  sensX: 2.4, sensY: 4.8, flickBoost: 2.6, smooth: 35, oneEuro: true, edgeReanchor: true,  headshotCurve: true,  aimSafe: true,  aimSafeLevel: 22 },
    { id: 'smg',     short: 'MP40',  cat: 'Cận chiến', name: 'MP40 / UMP',       sensX: 2.1, sensY: 3.9, flickBoost: 2.2, smooth: 42, oneEuro: true, edgeReanchor: true,  headshotCurve: true,  aimSafe: true,  aimSafeLevel: 18 },
    { id: 'ar',      short: 'SCAR',  cat: 'Sấy tâm',  name: 'SCAR / AK47',      sensX: 1.7, sensY: 3.1, flickBoost: 1.7, smooth: 58, oneEuro: true, edgeReanchor: true,  headshotCurve: true,  aimSafe: true,  aimSafeLevel: 12 },
    { id: 'sniper',  short: 'AWM',   cat: 'Bám đầu',  name: 'AWM / Woodpecker', sensX: 1.3, sensY: 2.2, flickBoost: 1.4, smooth: 72, oneEuro: true, edgeReanchor: false, headshotCurve: false, aimSafe: false, aimSafeLevel: 8  }
  ];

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
    aimSafe: true,
    aimSafeLevel: 22,
    autoDetectFF: true,
    perfMode: true,
    touchBoost: true,
    shizukuGranted: false,
    serviceBound: false,
    ffInstalled: false
  };

  function syncVisibility() {
    document.body.classList.toggle('is-hidden', document.visibilityState === 'hidden');
  }
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();

  function loadState() {
    try {
      var saved = localStorage.getItem('shield_xyz_state_v2');
      if (saved) Object.assign(state, JSON.parse(saved));
    } catch (_) {}
    if (bridge && typeof bridge.getConfigJson === 'function') {
      try { Object.assign(state, JSON.parse(bridge.getConfigJson())); } catch (_) {}
    }
  }

  function persistAndSync() {
    var payload = JSON.stringify(state);
    try { localStorage.setItem('shield_xyz_state_v2', payload); } catch (_) {}
    if (bridge && typeof bridge.updateConfig === 'function') {
      bridge.updateConfig(payload);
    }
    refreshHeroReadouts();
    drawMiniCurve();
  }

  /* ==================== Toast ==================== */
  var toastStack = document.getElementById('toastStack');
  function pushToast(text) {
    while (toastStack.children.length >= 2) toastStack.firstElementChild.remove();
    var card = document.createElement('div');
    card.className = 'toast-item';
    card.setAttribute('role', 'status');
    card.innerHTML =
      '<span class="toast-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg></span>' +
      '<span class="toast-msg"></span>' +
      '<button type="button" class="toast-close" aria-label="Đóng"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<span class="toast-bar" aria-hidden="true"></span>';
    card.querySelector('.toast-msg').textContent = text;
    var timer = 0;
    function close() { clearTimeout(timer); card.remove(); }
    card.querySelector('.toast-close').addEventListener('click', close);
    toastStack.appendChild(card);
    timer = setTimeout(close, 2800);
  }

  /* ==================== Theme ==================== */
  function applyTheme(theme) {
    var mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    try { localStorage.setItem('shield_xyz_theme', mode); } catch (_) {}
    if (bridge && typeof bridge.setSystemBarsLight === 'function') {
      bridge.setSystemBarsLight(mode === 'light');
    }
  }
  try {
    applyTheme(localStorage.getItem('shield_xyz_theme') || 'light');
  } catch (_) {
    applyTheme('light');
  }
  document.getElementById('themeSwitchBtn').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  /* ==================== 3-Tab Navigation ==================== */
  var dockTrack = document.querySelector('.dock-track');
  var dockButtons = Array.prototype.slice.call(document.querySelectorAll('.dock-btn'));
  var views = Array.prototype.slice.call(document.querySelectorAll('.view'));
  var activeIdx = 0;
  var navTimer = 0;

  function navigateTo(index, focusBtn) {
    if (index === activeIdx) return;
    var dir = index > activeIdx ? 1 : -1;
    var prev = views[activeIdx];
    var next = views[index];
    activeIdx = index;

    dockTrack.style.setProperty('--dock-idx', String(index));
    dockButtons.forEach(function (b, i) {
      var sel = i === index;
      b.classList.toggle('is-selected', sel);
      b.setAttribute('aria-selected', String(sel));
      b.tabIndex = sel ? 0 : -1;
    });
    if (focusBtn) dockButtons[index].focus();

    clearTimeout(navTimer);
    views.forEach(function (v) {
      if (v !== prev && v !== next) {
        v.hidden = true;
        v.inert = true;
        v.classList.remove('is-entering', 'is-leaving');
      }
    });

    if (isReducedMotion) {
      prev.hidden = true; prev.inert = true;
      next.hidden = false; next.inert = false;
      if (next.dataset.view === 'lab') { resizeSandbox(); drawMiniCurve(); }
      return;
    }

    prev.inert = true;
    prev.style.setProperty('--leave-x', (-dir * 12) + 'px');
    prev.classList.add('is-leaving');

    next.hidden = false;
    next.inert = false;
    next.style.setProperty('--dir-x', (dir * 12) + 'px');
    next.classList.add('is-entering');
    void next.offsetWidth;
    next.classList.remove('is-entering');

    if (next.dataset.view === 'lab') { resizeSandbox(); drawMiniCurve(); }

    navTimer = setTimeout(function () {
      prev.hidden = true;
      prev.classList.remove('is-leaving');
    }, 150);
  }

  dockButtons.forEach(function (btn, idx) {
    btn.tabIndex = idx === 0 ? 0 : -1;
    btn.addEventListener('click', function () { navigateTo(idx, false); });
    btn.addEventListener('keydown', function (e) {
      var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) {
        e.preventDefault();
        navigateTo((idx + step + dockButtons.length) % dockButtons.length, true);
      }
    });
  });
  views.forEach(function (v, idx) { v.inert = idx !== 0; });

  /* ==================== Hero Power Orb ==================== */
  var reactorCard = document.getElementById('reactorCard');
  var enginePowerBtn = document.getElementById('enginePowerBtn');
  var engineStateBadge = document.getElementById('engineStateBadge');
  var enginePowerLabel = document.getElementById('enginePowerLabel');
  var enginePowerHint = document.getElementById('enginePowerHint');
  var orbTimer = 0;

  function updateReactorVisual(running) {
    state.active = running;
    reactorCard.classList.toggle('is-running', running);
    enginePowerBtn.setAttribute('aria-pressed', String(running));
    engineStateBadge.textContent = running ? 'ACTIVE' : 'STANDBY';
    enginePowerLabel.textContent = running ? 'TẮT' : 'BẬT';
    enginePowerHint.textContent = running ? 'Engine đang xử lý /dev/input' : 'Chạm nút tròn để chạy nền';
  }

  enginePowerBtn.addEventListener('click', function () {
    if (reactorCard.classList.contains('is-loading')) return;
    clearTimeout(orbTimer);
    var nextState = !state.active;
    reactorCard.classList.add('is-loading');

    orbTimer = setTimeout(function () {
      reactorCard.classList.remove('is-loading');
      if (bridge && typeof bridge.toggleEngine === 'function') {
        var ok = bridge.toggleEngine(nextState);
        if (!ok && nextState) {
          pushToast('Cần cấp quyền Shizuku trước khi bật');
          navigateTo(1, false);
          return;
        }
      }
      updateReactorVisual(nextState);
      persistAndSync();
      pushToast(nextState ? 'Shield XYZ Engine đang chạy' : 'Đã tạm dừng Engine');
    }, isReducedMotion ? 50 : 420);
  });

  function refreshHeroReadouts() {
    var peakY = state.sensY * (state.headshotCurve ? state.flickBoost : 1.0);
    document.getElementById('heroValX').textContent = state.sensX.toFixed(1) + 'x';
    document.getElementById('heroValYPeak').textContent = peakY.toFixed(1) + 'x';
    document.getElementById('heroValAimSafe').textContent = (state.aimSafe && state.aimSafeLevel > 0) ? ('+' + state.aimSafeLevel + '%') : 'OFF';
    document.getElementById('curvePeakLabel').textContent = peakY.toFixed(1) + 'x';

    var w = WEAPONS.find(function (item) { return item.id === state.preset; }) || WEAPONS[0];
    document.getElementById('topPresetSummary').textContent = w.short + ' · Precision v2';
    document.getElementById('ffActiveBadge').textContent = w.cat;
  }

  /* ==================== Quick Weapon Strip ==================== */
  var quickPresetBar = document.getElementById('quickPresetBar');
  function renderQuickPresets() {
    quickPresetBar.innerHTML = '';
    WEAPONS.forEach(function (w) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qpreset-btn' + (state.preset === w.id ? ' is-active' : '');
      btn.innerHTML = '<span>' + w.short + '</span><small>' + w.cat + '</small>';
      btn.addEventListener('click', function () { applyWeaponPreset(w); });
      quickPresetBar.appendChild(btn);
    });
  }

  function applyWeaponPreset(w) {
    state.preset = w.id;
    state.sensX = w.sensX;
    state.sensY = w.sensY;
    state.flickBoost = w.flickBoost;
    state.smooth = w.smooth;
    state.oneEuro = w.oneEuro;
    state.edgeReanchor = w.edgeReanchor;
    state.headshotCurve = w.headshotCurve;
    state.aimSafe = w.aimSafe;
    state.aimSafeLevel = w.aimSafeLevel;
    syncAllControls();
    persistAndSync();
    pushToast('Preset: ' + w.name);
  }

  /* ==================== Faders ==================== */
  var CORE_FADERS = [
    { key: 'sensX',        title: 'Trục X (Đầm ngang)',       min: 0.5, max: 20.0, step: 0.1, fmt: function (v) { return v.toFixed(1) + 'x'; } },
    { key: 'sensY',        title: 'Trục Y (Kéo đầu)',         min: 0.5, max: 35.0, step: 0.1, fmt: function (v) { return v.toFixed(1) + 'x'; } },
    { key: 'aimSafeLevel', title: 'Aim Safe (Trợ lực lên)',   min: 0,   max: 35,   step: 1,   fmt: function (v) { return '+' + v + '%'; } }
  ];
  var ADV_FADERS = [
    { key: 'flickBoost', title: 'Gia tốc Flick (2 giai đoạn)', min: 1.0, max: 4.0, step: 0.1, fmt: function (v) { return v.toFixed(1) + 'x'; } },
    { key: 'smooth',     title: 'Lọc rung One-Euro',           min: 0,   max: 100, step: 5,   fmt: function (v) { return v + '%'; } }
  ];

  var faderRegistry = {};
  function mountFaders(containerId, defs) {
    var host = document.getElementById(containerId);
    defs.forEach(function (def) {
      var row = document.createElement('div');
      row.className = 'fader-row';
      row.innerHTML =
        '<div class="fader-top"><span class="fader-title">' + def.title + '</span><span class="fader-val-pill"></span></div>' +
        '<div class="fader-controls">' +
        '  <button type="button" class="step-btn" data-op="dec" aria-label="Giảm ' + def.title + '">−</button>' +
        '  <div class="fader-track" role="slider" tabindex="0" aria-label="' + def.title + '" aria-valuemin="' + def.min + '" aria-valuemax="' + def.max + '">' +
        '    <span class="fader-fill"></span><span class="fader-knob"></span>' +
        '  </div>' +
        '  <button type="button" class="step-btn" data-op="inc" aria-label="Tăng ' + def.title + '">+</button>' +
        '</div>';

      var pill = row.querySelector('.fader-val-pill');
      var track = row.querySelector('.fader-track');
      var dec = row.querySelector('[data-op="dec"]');
      var inc = row.querySelector('[data-op="inc"]');

      function renderVal(v) {
        var clamped = Math.max(def.min, Math.min(def.max, Number(v.toFixed(2))));
        track.style.setProperty('--p', ((clamped - def.min) / (def.max - def.min)).toFixed(4));
        track.setAttribute('aria-valuenow', String(clamped));
        track.setAttribute('aria-valuetext', def.fmt(clamped));
        pill.textContent = def.fmt(clamped);
      }

      function setVal(v, commit) {
        var rounded = Math.round(v / def.step) * def.step;
        var clamped = Math.max(def.min, Math.min(def.max, Number(rounded.toFixed(2))));
        state[def.key] = clamped;
        renderVal(clamped);
        refreshHeroReadouts();
        drawMiniCurve();
        if (commit) persistAndSync();
      }

      function fromX(clientX, commit) {
        var r = track.getBoundingClientRect();
        var p = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
        setVal(def.min + p * (def.max - def.min), commit);
      }

      dec.addEventListener('click', function () { setVal(state[def.key] - def.step, true); });
      inc.addEventListener('click', function () { setVal(state[def.key] + def.step, true); });
      track.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        track.setPointerCapture(e.pointerId);
        row.classList.add('is-dragging');
        fromX(e.clientX, false);
      });
      track.addEventListener('pointermove', function (e) {
        if (!track.hasPointerCapture(e.pointerId)) return;
        fromX(e.clientX, false);
      });
      function end() {
        if (!row.classList.contains('is-dragging')) return;
        row.classList.remove('is-dragging');
        persistAndSync();
      }
      track.addEventListener('pointerup', end);
      track.addEventListener('pointercancel', end);
      track.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? def.step : (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -def.step : 0);
        if (d) { e.preventDefault(); setVal(state[def.key] + d, true); }
      });

      host.appendChild(row);
      faderRegistry[def.key] = function () { renderVal(state[def.key]); };
    });
  }

  mountFaders('coreFaderList', CORE_FADERS);
  mountFaders('advFaderList', ADV_FADERS);

  /* ==================== Switches ==================== */
  var CORE_SWITCHES = [
    { key: 'aimSafe',      title: 'Aim Safe (Trợ lực lên nhẹ)', sub: 'Chỉ nâng hướng lên khi tay đang kéo thật' },
    { key: 'edgeReanchor', title: 'Edge Re-Anchor',              sub: 'Tự reset neo khi chạm biên, không kẹt góc' }
  ];
  var ADV_SWITCHES = [
    { key: 'oneEuro',       title: 'One-Euro Anti-Jitter',   sub: 'Khử rung tâm lúc ngắm chậm' },
    { key: 'headshotCurve', title: 'Dual-Stage Flick Curve', sub: 'Tăng lực bật khi vẩy nhanh' }
  ];
  var FF_SWITCHES = [
    { key: 'autoDetectFF', title: 'Tự bật khi vào Free Fire', sub: 'com.dts.freefireth / freefiremax' },
    { key: 'perfMode',     title: 'Game Mode Performance',    sub: 'Tối ưu xung Android 12+' },
    { key: 'touchBoost',   title: 'Tối ưu Pointer Speed',     sub: 'Tăng phản hồi chạm qua Shizuku' }
  ];

  var switchRegistry = {};
  function mountSwitches(containerId, items) {
    var host = document.getElementById(containerId);
    items.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'toggle-item';
      row.innerHTML =
        '<div class="toggle-copy"><strong>' + item.title + '</strong><small>' + item.sub + '</small></div>' +
        '<button type="button" class="switch-btn" role="switch" aria-checked="false" aria-label="' + item.title + '"><span class="switch-thumb"></span></button>';
      var btn = row.querySelector('.switch-btn');
      btn.addEventListener('click', function () {
        state[item.key] = !state[item.key];
        btn.setAttribute('aria-checked', String(state[item.key]));
        persistAndSync();
      });
      host.appendChild(row);
      switchRegistry[item.key] = function () { btn.setAttribute('aria-checked', String(Boolean(state[item.key]))); };
    });
  }

  mountSwitches('coreToggles', CORE_SWITCHES);
  mountSwitches('advToggles', ADV_SWITCHES);
  mountSwitches('ffToggles', FF_SWITCHES);

  /* ==================== Free Fire + Shizuku Actions ==================== */
  document.getElementById('launchFreeFireBtn').addEventListener('click', function () {
    persistAndSync();
    if (bridge && typeof bridge.optimizeAndLaunchFreeFire === 'function') {
      pushToast(bridge.optimizeAndLaunchFreeFire() || 'Đã tối ưu & mở Free Fire');
    } else {
      pushToast('Đã lưu cấu hình Free Fire');
    }
  });

  document.getElementById('shizukuChipBtn').addEventListener('click', function () { navigateTo(1, false); });
  document.getElementById('grantShizukuBtn').addEventListener('click', function () {
    if (bridge && typeof bridge.requestShizukuPermission === 'function') {
      bridge.requestShizukuPermission();
    } else {
      pushToast('Mở app Shizuku trên Android để cấp quyền');
    }
  });
  document.getElementById('factoryResetBtn').addEventListener('click', function () {
    applyWeaponPreset(WEAPONS[0]);
  });

  /* ==================== Aim Lab Mini Curve + Sandbox ==================== */
  var curveLinePath = document.getElementById('curveLinePath');
  var curveAreaPath = document.getElementById('curveAreaPath');
  var curvePeakDot = document.getElementById('curvePeakDot');

  function drawMiniCurve() {
    var samples = [];
    for (var i = 0; i <= 20; i++) {
      var spd = i / 20;
      var t = Math.max(0, Math.min(1, (spd - 0.14) / 0.72));
      var ss = t * t * (3 - 2 * t);
      var boost = state.headshotCurve ? (1 + (state.flickBoost - 1) * ss) : 1;
      samples.push(state.sensY * boost);
    }
    var minV = Math.min.apply(null, samples) * 0.85;
    var maxV = Math.max.apply(null, samples);
    var span = Math.max(1.0, maxV - minV);
    var W = 324, H = 56, ox = 8, oy = 10;

    var d = samples.map(function (val, idx) {
      var px = ox + (idx / (samples.length - 1)) * W;
      var py = oy + (1 - (val - minV) / span) * H;
      return (idx === 0 ? 'M' : 'L') + px.toFixed(1) + ' ' + py.toFixed(1);
    }).join(' ');
    var lastX = ox + W;
    var lastY = oy + (1 - (samples[samples.length - 1] - minV) / span) * H;
    curveLinePath.setAttribute('d', d);
    curveAreaPath.setAttribute('d', d + ' L' + lastX.toFixed(1) + ' 74 L' + ox + ' 74 Z');
    curvePeakDot.setAttribute('cx', lastX.toFixed(1));
    curvePeakDot.setAttribute('cy', lastY.toFixed(1));
  }

  var canvas = document.getElementById('sandboxCanvas');
  var ctx = canvas.getContext('2d');
  var rawPts = [], outPts = [], dragSession = null, reanchors = 0;

  function resizeSandbox() {
    var rect = canvas.parentElement.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(280, Math.round(rect.width * dpr));
    canvas.height = Math.round(220 * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderSandbox();
  }

  function lowPassAlpha(cutoff, dtSec) {
    var tau = 1.0 / (2.0 * Math.PI * Math.max(0.01, cutoff));
    return 1.0 / (1.0 + tau / Math.max(0.001, dtSec));
  }

  function renderSandbox() {
    var w = canvas.clientWidth || 320, h = 220;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (var x = 28; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (var y = 28; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    if (rawPts.length > 1) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      rawPts.forEach(function (pt, idx) { idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y); });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (outPts.length > 1) {
      ctx.strokeStyle = '#34D399';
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
      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.font = '600 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Chạm và kéo thử trên vùng này', w / 2, h / 2);
    }
  }

  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    rawPts = [{ x: x, y: y }];
    outPts = [{ x: x, y: y, jump: false }];
    reanchors = 0;
    dragSession = { px: x, py: y, pt: performance.now(), ox: x, oy: y, fx: 0, fy: 0, edx: 0, edy: 0 };
    document.getElementById('reanchorBadge').textContent = 'Re-Anchor: 0';
    renderSandbox();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!dragSession) return;
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var now = performance.now();
    var dtMs = Math.max(4, now - dragSession.pt);
    var dtSec = dtMs / 1000;
    var rawDx = x - dragSession.px, rawDy = y - dragSession.py;
    var speed = Math.hypot(rawDx, rawDy) / dtMs;

    var dx = rawDx, dy = rawDy;
    if (state.oneEuro && state.smooth > 0) {
      var minCut = Math.max(0.8, 12.0 - (state.smooth / 100) * 10.5);
      var ad = lowPassAlpha(1.0, dtSec);
      dragSession.edx = ad * (rawDx / dtSec) + (1 - ad) * dragSession.edx;
      dragSession.edy = ad * (rawDy / dtSec) + (1 - ad) * dragSession.edy;
      var cutoff = minCut + 0.08 * (Math.hypot(dragSession.edx, dragSession.edy) / 120);
      var a = lowPassAlpha(cutoff, dtSec);
      dx = a * rawDx + (1 - a) * dragSession.fx;
      dy = a * rawDy + (1 - a) * dragSession.fy;
      dragSession.fx = dx;
      dragSession.fy = dy;
    }

    var t = Math.max(0, Math.min(1, (speed - 0.35) / 2.2));
    var ss = t * t * (3 - 2 * t);
    var boost = state.headshotCurve ? (1 + (state.flickBoost - 1) * ss) : 1;

    var effDy = dy;
    var moveMag = Math.hypot(dx, dy);
    if (state.aimSafe && state.aimSafeLevel > 0 && moveMag > 0.05) {
      var ratio = Math.max(0, Math.min(35, state.aimSafeLevel)) / 100;
      if (dy < 0) effDy = dy * (1 + ratio * 1.15);
      else if (dy > 0) effDy = dy * (1 - ratio * 0.25);
      effDy -= moveMag * (ratio * 0.35);
    }

    dragSession.ox += dx * state.sensX * boost;
    dragSession.oy += effDy * state.sensY * boost;

    var w = canvas.clientWidth || 320, h = 220, pad = 10, jumped = false;
    if (state.edgeReanchor) {
      if (dragSession.ox < pad || dragSession.ox > w - pad || dragSession.oy < pad || dragSession.oy > h - pad) {
        dragSession.ox = w / 2;
        dragSession.oy = h / 2;
        reanchors++;
        jumped = true;
      }
    } else {
      dragSession.ox = Math.max(pad, Math.min(w - pad, dragSession.ox));
      dragSession.oy = Math.max(pad, Math.min(h - pad, dragSession.oy));
    }

    rawPts.push({ x: x, y: y });
    outPts.push({ x: dragSession.ox, y: dragSession.oy, jump: jumped });
    dragSession.px = x; dragSession.py = y; dragSession.pt = now;

    document.getElementById('labVel').textContent = speed.toFixed(1) + ' px/ms';
    document.getElementById('labBoost').textContent = boost.toFixed(2) + 'x';
    document.getElementById('reanchorBadge').textContent = 'Re-Anchor: ' + reanchors;
    renderSandbox();
  });

  function stopSandbox() { dragSession = null; }
  canvas.addEventListener('pointerup', stopSandbox);
  canvas.addEventListener('pointercancel', stopSandbox);
  document.getElementById('clearLabBtn').addEventListener('click', function () {
    rawPts = []; outPts = []; reanchors = 0;
    document.getElementById('reanchorBadge').textContent = 'Re-Anchor: 0';
    renderSandbox();
  });

  /* ==================== Native State Sync ==================== */
  window.onShieldNativeState = function (raw) {
    try {
      var st = typeof raw === 'string' ? JSON.parse(raw) : raw;
      state.shizukuGranted = Boolean(st.shizukuGranted);
      state.serviceBound = Boolean(st.serviceBound);
      state.ffInstalled = Boolean(st.ffInstalled);
      if (typeof st.active === 'boolean') updateReactorVisual(st.active);

      document.getElementById('shizukuDot').className = 'pulse-dot ' + (state.shizukuGranted ? 'ok' : 'err');
      document.getElementById('shizukuBadgeText').textContent = state.shizukuGranted ? 'Shizuku OK' : 'Chưa cấp';

      document.getElementById('pipeShizuku').classList.toggle('is-ok', state.shizukuGranted);
      document.getElementById('pipeShizukuState').textContent = state.shizukuGranted ? 'OK' : 'Chưa cấp';

      document.getElementById('pipeService').classList.toggle('is-ok', state.serviceBound);
      document.getElementById('pipeServiceState').textContent = state.serviceBound ? 'Sẵn sàng' : 'Dừng';

      document.getElementById('pipeFreeFire').classList.toggle('is-ok', state.ffInstalled);
      document.getElementById('pipeFfState').textContent = state.ffInstalled ? 'Đã cài' : 'Chưa cài';

      document.getElementById('setupStatusTag').textContent = state.shizukuGranted ? 'Sẵn sàng' : 'Cần Shizuku';
    } catch (_) {}
  };

  function syncAllControls() {
    Object.keys(faderRegistry).forEach(function (k) { faderRegistry[k](); });
    Object.keys(switchRegistry).forEach(function (k) { switchRegistry[k](); });
    renderQuickPresets();
    refreshHeroReadouts();
    drawMiniCurve();
  }

  loadState();
  updateReactorVisual(state.active);
  syncAllControls();
  window.addEventListener('resize', function () {
    if (activeIdx === 2) resizeSandbox();
  });
  if (bridge && typeof bridge.requestStatusRefresh === 'function') {
    bridge.requestStatusRefresh();
  }
})();
