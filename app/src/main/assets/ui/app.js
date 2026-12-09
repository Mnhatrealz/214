/* Shield XYZ Spatial UI Runtime — 100% Fresh Architecture */
(function () {
  'use strict';

  var bridge = window.ShieldBridge || null;
  var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isReducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener('change', function (e) { isReducedMotion = e.matches; });

  var WEAPONS = [
    {
      id: 'shotgun',
      cat: 'One-Tap',
      name: 'M1887 / Shotgun',
      sensX: 2.4,
      sensY: 4.8,
      flickBoost: 2.6,
      smooth: 35,
      oneEuro: true,
      edgeReanchor: true,
      headshotCurve: true,
      aimSafe: true,
      aimSafeLevel: 22,
      icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>'
    },
    {
      id: 'smg',
      cat: 'Cận chiến',
      name: 'MP40 / UMP',
      sensX: 2.1,
      sensY: 3.9,
      flickBoost: 2.2,
      smooth: 42,
      oneEuro: true,
      edgeReanchor: true,
      headshotCurve: true,
      aimSafe: true,
      aimSafeLevel: 18,
      icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'
    },
    {
      id: 'ar',
      cat: 'Sấy tâm',
      name: 'SCAR / AK47',
      sensX: 1.7,
      sensY: 3.1,
      flickBoost: 1.7,
      smooth: 58,
      oneEuro: true,
      edgeReanchor: true,
      headshotCurve: true,
      aimSafe: true,
      aimSafeLevel: 12,
      icon: '<path d="M3 12h4l3-7 4 14 3-7h4"/>'
    },
    {
      id: 'sniper',
      cat: 'Bám đầu',
      name: 'AWM / Woodpecker',
      sensX: 1.3,
      sensY: 2.2,
      flickBoost: 1.4,
      smooth: 72,
      oneEuro: true,
      edgeReanchor: false,
      headshotCurve: false,
      aimSafe: false,
      aimSafeLevel: 8,
      icon: '<path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="5"/>'
    }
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

  /* Pause background loops when hidden */
  function syncPageVisibility() {
    document.body.classList.toggle('is-hidden', document.visibilityState === 'hidden');
  }
  document.addEventListener('visibilitychange', syncPageVisibility);
  syncPageVisibility();

  function loadState() {
    try {
      var saved = localStorage.getItem('shield_xyz_state_v2');
      if (saved) Object.assign(state, JSON.parse(saved));
    } catch (_) {}
    if (bridge && typeof bridge.getConfigJson === 'function') {
      try {
        Object.assign(state, JSON.parse(bridge.getConfigJson()));
      } catch (_) {}
    }
  }

  function persistAndSync() {
    var payload = JSON.stringify(state);
    try { localStorage.setItem('shield_xyz_state_v2', payload); } catch (_) {}
    if (bridge && typeof bridge.updateConfig === 'function') {
      bridge.updateConfig(payload);
    }
    refreshHeroReadouts();
    drawResponseCurve();
  }

  /* ==================== Toast Notifications ==================== */
  var toastStack = document.getElementById('toastStack');
  function pushToast(text) {
    while (toastStack.children.length >= 2) {
      toastStack.firstElementChild.remove();
    }
    var card = document.createElement('div');
    card.className = 'toast-item';
    card.setAttribute('role', 'status');
    card.innerHTML =
      '<span class="toast-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg></span>' +
      '<span class="toast-msg"></span>' +
      '<button type="button" class="toast-close" aria-label="Đóng thông báo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<span class="toast-bar" aria-hidden="true"></span>';
    card.querySelector('.toast-msg').textContent = text;
    var timer = 0;
    function closeToast() {
      clearTimeout(timer);
      card.remove();
    }
    card.querySelector('.toast-close').addEventListener('click', closeToast);
    toastStack.appendChild(card);
    timer = setTimeout(closeToast, 3000);
  }

  /* ==================== Theme Switcher ==================== */
  document.getElementById('themeSwitchBtn').addEventListener('click', function () {
    var root = document.documentElement;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
  });

  /* ==================== Bottom Glass Dock Navigation ==================== */
  var dockTrack = document.querySelector('.dock-track');
  var dockButtons = Array.prototype.slice.call(document.querySelectorAll('.dock-btn'));
  var views = Array.prototype.slice.call(document.querySelectorAll('.view'));
  var activeViewIdx = 0;
  var switchTimer = 0;

  function navigateTo(index, focusBtn) {
    if (index === activeViewIdx) return;
    var direction = index > activeViewIdx ? 1 : -1;
    var oldView = views[activeViewIdx];
    var newView = views[index];
    activeViewIdx = index;

    dockTrack.style.setProperty('--dock-idx', String(index));
    dockButtons.forEach(function (btn, i) {
      var selected = i === index;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
    });
    if (focusBtn) dockButtons[index].focus();

    clearTimeout(switchTimer);
    views.forEach(function (v) {
      if (v !== oldView && v !== newView) {
        v.hidden = true;
        v.inert = true;
        v.classList.remove('is-entering', 'is-leaving');
      }
    });

    if (isReducedMotion) {
      oldView.hidden = true;
      oldView.inert = true;
      newView.hidden = false;
      newView.inert = false;
      if (newView.dataset.view === 'lab') {
        resizeSandbox();
        drawResponseCurve();
      }
      return;
    }

    oldView.inert = true;
    oldView.style.setProperty('--leave-x', (-direction * 14) + 'px');
    oldView.classList.add('is-leaving');

    newView.hidden = false;
    newView.inert = false;
    newView.style.setProperty('--dir-x', (direction * 14) + 'px');
    newView.classList.add('is-entering');
    void newView.offsetWidth;
    newView.classList.remove('is-entering');

    if (newView.dataset.view === 'lab') {
      resizeSandbox();
      drawResponseCurve();
    }

    switchTimer = setTimeout(function () {
      oldView.hidden = true;
      oldView.classList.remove('is-leaving');
    }, 160);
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

  /* ==================== Reactor Power Button ==================== */
  var reactorCard = document.getElementById('reactorCard');
  var enginePowerBtn = document.getElementById('enginePowerBtn');
  var engineStateBadge = document.getElementById('engineStateBadge');
  var enginePowerLabel = document.getElementById('enginePowerLabel');
  var enginePowerHint = document.getElementById('enginePowerHint');
  var reactorTimer = 0;

  function updateReactorVisual(running) {
    state.active = running;
    reactorCard.classList.toggle('is-running', running);
    enginePowerBtn.setAttribute('aria-pressed', String(running));
    engineStateBadge.textContent = running ? 'ACTIVE' : 'STANDBY';
    enginePowerLabel.textContent = running ? 'ĐANG CHẠY' : 'KÍCH HOẠT';
    enginePowerHint.textContent = running ? 'Nhấn để tạm dừng Engine' : 'Nhấn để bật Shield NDK';
  }

  enginePowerBtn.addEventListener('click', function () {
    if (reactorCard.classList.contains('is-loading')) return;
    clearTimeout(reactorTimer);
    var nextState = !state.active;
    reactorCard.classList.add('is-loading');

    reactorTimer = setTimeout(function () {
      reactorCard.classList.remove('is-loading');
      if (bridge && typeof bridge.toggleEngine === 'function') {
        var ok = bridge.toggleEngine(nextState);
        if (!ok && nextState) {
          pushToast('Cần cấp quyền Shizuku để kích hoạt Engine');
          navigateTo(3, false);
          return;
        }
      }
      updateReactorVisual(nextState);
      persistAndSync();
      pushToast(nextState ? 'Shield XYZ Engine đã bật' : 'Shield XYZ Engine đã tắt');
    }, isReducedMotion ? 50 : 480);
  });

  function refreshHeroReadouts() {
    var peakY = state.sensY * (state.headshotCurve ? state.flickBoost : 1.0);
    document.getElementById('heroValX').textContent = state.sensX.toFixed(1) + 'x';
    document.getElementById('heroValYPeak').textContent = peakY.toFixed(1) + 'x';
    document.getElementById('heroValAimSafe').textContent = (state.aimSafe && state.aimSafeLevel > 0) ? ('+' + state.aimSafeLevel + '%') : 'OFF';
    var activeWeapon = WEAPONS.find(function (w) { return w.id === state.preset; }) || WEAPONS[0];
    document.getElementById('topPresetSummary').textContent = activeWeapon.name.split(' ')[0] + ' · Precision v2';
    document.getElementById('ffActiveBadge').textContent = activeWeapon.cat;
  }

  /* ==================== Custom Precision Faders ==================== */
  var FADER_DEFS = [
    { key: 'sensX',      title: 'Trục X (Độ đầm ngang)',     sub: 'Ổn định tâm khi lia ngang',     min: 0.5, max: 20.0, step: 0.1, fmt: function (v) { return v.toFixed(1) + 'x'; } },
    { key: 'sensY',      title: 'Trục Y (Kéo tâm lên đầu)', sub: 'Độ nhạy dọc chuyên dụng',       min: 0.5, max: 35.0, step: 0.1, fmt: function (v) { return v.toFixed(1) + 'x'; } },
    { key: 'flickBoost',   title: 'Gia tốc Flick 2 giai đoạn',  sub: 'Lực bật thêm khi vẩy tay nhanh', min: 1.0, max: 4.0,  step: 0.1, fmt: function (v) { return v.toFixed(1) + 'x'; } },
    { key: 'aimSafeLevel', title: 'Trợ lực Aim Safe (Kéo lên)',  sub: 'Nâng nhẹ lực kéo lên khi đang vuốt', min: 0, max: 35, step: 1, fmt: function (v) { return '+' + v + '%'; } },
    { key: 'smooth',       title: 'Khử rung One-Euro',         sub: 'Giảm nhiễu khi nhích chậm',     min: 0,   max: 100,  step: 5,   fmt: function (v) { return v + '%'; } }
  ];

  var faderRegistry = {};
  var faderListEl = document.getElementById('faderList');

  FADER_DEFS.forEach(function (def) {
    var row = document.createElement('div');
    row.className = 'fader-row';
    row.innerHTML =
      '<div class="fader-top">' +
      '  <div><span class="fader-title">' + def.title + '</span><span class="fader-sub">' + def.sub + '</span></div>' +
      '  <span class="fader-val-pill"></span>' +
      '</div>' +
      '<div class="fader-controls">' +
      '  <button type="button" class="step-btn" data-op="dec" aria-label="Giảm ' + def.title + '">−</button>' +
      '  <div class="fader-track" role="slider" tabindex="0" aria-label="' + def.title + '" aria-valuemin="' + def.min + '" aria-valuemax="' + def.max + '">' +
      '    <span class="fader-fill"></span>' +
      '    <span class="fader-knob"></span>' +
      '  </div>' +
      '  <button type="button" class="step-btn" data-op="inc" aria-label="Tăng ' + def.title + '">+</button>' +
      '</div>';

    var valPill = row.querySelector('.fader-val-pill');
    var track = row.querySelector('.fader-track');
    var decBtn = row.querySelector('[data-op="dec"]');
    var incBtn = row.querySelector('[data-op="inc"]');

    function renderVal(v) {
      var clamped = Math.max(def.min, Math.min(def.max, Number(v.toFixed(2))));
      var p = (clamped - def.min) / (def.max - def.min);
      track.style.setProperty('--p', p.toFixed(4));
      track.setAttribute('aria-valuenow', String(clamped));
      track.setAttribute('aria-valuetext', def.fmt(clamped));
      valPill.textContent = def.fmt(clamped);
    }

    function setVal(v, commit) {
      var rounded = Math.round(v / def.step) * def.step;
      var clamped = Math.max(def.min, Math.min(def.max, Number(rounded.toFixed(2))));
      state[def.key] = clamped;
      renderVal(clamped);
      refreshHeroReadouts();
      drawResponseCurve();
      if (commit) persistAndSync();
    }

    function fromClientX(clientX, commit) {
      var rect = track.getBoundingClientRect();
      var p = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      setVal(def.min + p * (def.max - def.min), commit);
    }

    decBtn.addEventListener('click', function () { setVal(state[def.key] - def.step, true); });
    incBtn.addEventListener('click', function () { setVal(state[def.key] + def.step, true); });

    track.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      track.setPointerCapture(e.pointerId);
      row.classList.add('is-dragging');
      fromClientX(e.clientX, false);
    });
    track.addEventListener('pointermove', function (e) {
      if (!track.hasPointerCapture(e.pointerId)) return;
      fromClientX(e.clientX, false);
    });
    function endDrag() {
      if (!row.classList.contains('is-dragging')) return;
      row.classList.remove('is-dragging');
      persistAndSync();
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('keydown', function (e) {
      var delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? def.step : (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -def.step : 0);
      if (delta) {
        e.preventDefault();
        setVal(state[def.key] + delta, true);
      }
    });

    faderListEl.appendChild(row);
    faderRegistry[def.key] = { render: function () { renderVal(state[def.key]); } };
  });

  /* ==================== Spatial Toggle Switches ==================== */
  var ENGINE_SWITCHES = [
    { key: 'aimSafe',       title: 'Aim Safe (Trợ lực lên nhẹ)',  sub: 'Tăng nhẹ lực kéo lên theo chuyển động thật của tay' },
    { key: 'oneEuro',       title: 'One-Euro Adaptive Filter',    sub: 'Khử rung tay khi ngắm chậm, 0ms trễ khi flick' },
    { key: 'edgeReanchor',  title: 'Edge Re-Anchor Thông Minh',   sub: 'Tự reset neo ảo khi chạm biên, không kẹt góc quay' },
    { key: 'headshotCurve', title: 'Dual-Stage Headshot Curve',   sub: 'Nhạy mượt 2 giai đoạn cho kéo tâm Free Fire' }
  ];

  var FF_SWITCHES = [
    { key: 'autoDetectFF', title: 'Tự kích hoạt theo Free Fire', sub: 'Nhận diện com.dts.freefireth & Free Fire MAX' },
    { key: 'perfMode',     title: 'Game Mode Performance',       sub: 'Ưu tiên xung GPU/CPU qua GameManager Android 12+' },
    { key: 'touchBoost',   title: 'Tối ưu Pointer Response',     sub: 'Đặt pointer speed tối đa qua Shizuku Shell' }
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

  mountSwitches('engineToggles', ENGINE_SWITCHES);
  mountSwitches('ffToggles', FF_SWITCHES);

  /* ==================== Free Fire Weapon Deck ==================== */
  var weaponGridEl = document.getElementById('weaponGrid');
  function renderWeaponCards() {
    weaponGridEl.innerHTML = '';
    WEAPONS.forEach(function (w) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weapon-card' + (state.preset === w.id ? ' is-selected' : '');
      var xPct = Math.min(100, (w.sensX / 5) * 100);
      var yPct = Math.min(100, (w.sensY / 6) * 100);
      btn.innerHTML =
        '<div class="weapon-top">' +
        '  <span class="weapon-cat">' + w.cat + '</span>' +
        '  <svg class="weapon-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + w.icon + '</svg>' +
        '</div>' +
        '<strong>' + w.name + '</strong>' +
        '<small>X ' + w.sensX.toFixed(1) + 'x · Y ' + w.sensY.toFixed(1) + 'x · Flick ' + w.flickBoost.toFixed(1) + 'x</small>' +
        '<div class="ratio-bars" aria-hidden="true">' +
        '  <div class="ratio-bar"><i style="width:' + xPct.toFixed(0) + '%"></i></div>' +
        '  <div class="ratio-bar"><i style="width:' + yPct.toFixed(0) + '%"></i></div>' +
        '</div>';
      btn.addEventListener('click', function () { applyWeaponPreset(w); });
      weaponGridEl.appendChild(btn);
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
    pushToast('Đã áp dụng preset: ' + w.name);
  }

  document.getElementById('launchFreeFireBtn').addEventListener('click', function () {
    persistAndSync();
    if (bridge && typeof bridge.optimizeAndLaunchFreeFire === 'function') {
      pushToast(bridge.optimizeAndLaunchFreeFire() || 'Đã tối ưu & mở Free Fire');
    } else {
      pushToast('Đã lưu cấu hình Free Fire (Chạy trên Android để mở game)');
    }
  });

  /* ==================== Aim Lab: SVG Curve Plotter + Touch Sandbox ==================== */
  var curveGridG = document.querySelector('#curvePlotSvg .curve-grid');
  var curveLinePath = document.getElementById('curveLinePath');
  var curveAreaPath = document.getElementById('curveAreaPath');
  var curvePeakDot = document.getElementById('curvePeakDot');
  var curvePeakLabel = document.getElementById('curvePeakLabel');

  (function buildCurveGrid() {
    var html = '';
    for (var x = 40; x < 340; x += 60) {
      html += '<line x1="' + x + '" y1="8" x2="' + x + '" y2="120" stroke="rgba(148,163,184,0.14)" stroke-width="1"/>';
    }
    for (var y = 28; y < 120; y += 30) {
      html += '<line x1="8" y1="' + y + '" x2="332" y2="' + y + '" stroke="rgba(148,163,184,0.14)" stroke-width="1"/>';
    }
    curveGridG.innerHTML = html;
  })();

  function drawResponseCurve() {
    var samples = [];
    for (var i = 0; i <= 24; i++) {
      var normSpeed = i / 24;
      var t = Math.max(0, Math.min(1, (normSpeed - 0.14) / 0.72));
      var ss = t * t * (3 - 2 * t);
      var boost = state.headshotCurve ? (1 + (state.flickBoost - 1) * ss) : 1;
      samples.push(state.sensY * boost);
    }
    var minV = Math.min.apply(null, samples) * 0.85;
    var maxV = Math.max.apply(null, samples);
    var span = Math.max(1.0, maxV - minV);
    var W = 324, H = 104, ox = 8, oy = 12;

    var d = samples.map(function (val, idx) {
      var px = ox + (idx / (samples.length - 1)) * W;
      var py = oy + (1 - (val - minV) / span) * H;
      return (idx === 0 ? 'M' : 'L') + px.toFixed(1) + ' ' + py.toFixed(1);
    }).join(' ');

    var lastX = ox + W;
    var lastY = oy + (1 - (samples[samples.length - 1] - minV) / span) * H;
    curveLinePath.setAttribute('d', d);
    curveAreaPath.setAttribute('d', d + ' L' + lastX.toFixed(1) + ' 124 L' + ox + ' 124 Z');
    curvePeakDot.setAttribute('cx', lastX.toFixed(1));
    curvePeakDot.setAttribute('cy', lastY.toFixed(1));
    curvePeakLabel.textContent = 'Max ' + maxV.toFixed(1) + 'x';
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
      ctx.fillText('Chạm và vuốt thử để kiểm tra thuật toán Shield XYZ', w / 2, h / 2);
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

    var dx = rawDx, dy = rawDy, freqText = 'Tắt';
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
      freqText = cutoff.toFixed(1) + ' Hz';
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

    document.getElementById('labVel').textContent = speed.toFixed(2) + ' px/ms';
    document.getElementById('labBoost').textContent = boost.toFixed(2) + 'x';
    document.getElementById('labFreq').textContent = freqText;
    document.getElementById('labCoord').textContent = Math.round(dragSession.ox) + ', ' + Math.round(dragSession.oy);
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

  /* ==================== Setup & Android Shizuku Bridge ==================== */
  window.onShieldNativeState = function (raw) {
    try {
      var st = typeof raw === 'string' ? JSON.parse(raw) : raw;
      state.shizukuGranted = Boolean(st.shizukuGranted);
      state.serviceBound = Boolean(st.serviceBound);
      state.ffInstalled = Boolean(st.ffInstalled);
      if (typeof st.active === 'boolean') updateReactorVisual(st.active);

      var dot = document.getElementById('shizukuDot');
      dot.className = 'pulse-dot ' + (state.shizukuGranted ? 'ok' : 'err');
      document.getElementById('shizukuBadgeText').textContent = state.shizukuGranted ? 'Shizuku OK' : 'Chưa cấp';

      var p1 = document.getElementById('pipeShizuku');
      p1.classList.toggle('is-ok', state.shizukuGranted);
      document.getElementById('pipeShizukuState').textContent = state.shizukuGranted ? 'OK' : 'Chưa cấp';
      document.getElementById('pipeShizukuSub').textContent = state.shizukuGranted ? 'Đã liên kết quyền Shell thành công' : 'Mở Shizuku để cấp quyền cho Shield XYZ';

      var p2 = document.getElementById('pipeService');
      p2.classList.toggle('is-ok', state.serviceBound);
      document.getElementById('pipeServiceState').textContent = state.serviceBound ? 'Sẵn sàng' : 'Dừng';

      var p3 = document.getElementById('pipeFreeFire');
      p3.classList.toggle('is-ok', state.ffInstalled);
      document.getElementById('pipeFfState').textContent = state.ffInstalled ? 'Đã cài' : 'Không thấy';

      document.getElementById('setupStatusTag').textContent = state.shizukuGranted ? 'Sẵn sàng' : 'Cần Shizuku';
    } catch (_) {}
  };

  document.getElementById('shizukuChipBtn').addEventListener('click', function () { navigateTo(3, false); });
  document.getElementById('grantShizukuBtn').addEventListener('click', function () {
    if (bridge && typeof bridge.requestShizukuPermission === 'function') {
      bridge.requestShizukuPermission();
    } else {
      pushToast('Hãy mở Shizuku trên Android để cấp quyền');
    }
  });

  document.getElementById('copyConfigBtn').addEventListener('click', function () {
    var txt = JSON.stringify(state, null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        pushToast('Đã sao chép JSON cấu hình');
      }).catch(function () {
        pushToast('Đã chuẩn bị cấu hình JSON');
      });
    } else {
      pushToast('Thiết bị không hỗ trợ clipboard');
    }
  });

  document.getElementById('factoryResetBtn').addEventListener('click', function () {
    applyWeaponPreset(WEAPONS[0]);
    pushToast('Đã khôi phục cấu hình mặc định');
  });

  function syncAllControls() {
    Object.keys(faderRegistry).forEach(function (k) { faderRegistry[k].render(); });
    Object.keys(switchRegistry).forEach(function (k) { switchRegistry[k](); });
    renderWeaponCards();
    refreshHeroReadouts();
    drawResponseCurve();
  }

  /* Init */
  loadState();
  updateReactorVisual(state.active);
  syncAllControls();
  window.addEventListener('resize', function () {
    if (activeViewIdx === 2) resizeSandbox();
  });
  if (bridge && typeof bridge.requestStatusRefresh === 'function') {
    bridge.requestStatusRefresh();
  }
})();
