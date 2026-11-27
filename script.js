(() => {
  const SAVE_KEY = 'logic_slice_save_v3';
  const THEME_COLORS = { cyan: '#5EEAD4', crimson: '#FB7185', amber: '#FBBF24' };

  const LEVELS = [
    { name: 'Square', tier: 'NOVICE', target: 50, tol: 7, pts: [[-1,-1],[1,-1],[1,1],[-1,1]] },
    { name: 'Wide Slab', tier: 'NOVICE', target: 50, tol: 6.5, pts: [[-1.3,-0.8],[1.3,-0.8],[1.3,0.8],[-1.3,0.8]] },
    { name: 'Triangle', tier: 'NOVICE', target: 50, tol: 6.5, pts: [[0,-1.15],[1.15,0.95],[-1.15,0.95]] },
    { name: 'Diamond', tier: 'NOVICE', target: 50, tol: 6, pts: [[0,-1.2],[1.05,0],[0,1.2],[-1.05,0]] },
    { name: 'Square Third', tier: 'NOVICE', target: 33, tol: 6, pts: [[-1,-1],[1,-1],[1,1],[-1,1]] },
    { name: 'Pentagon', tier: 'ADEPT', target: 50, tol: 5.5, pts: Array.from({length:5}, (_,i)=> [Math.sin(i*2*Math.PI/5)*1.12, -Math.cos(i*2*Math.PI/5)*1.12]) },
    { name: 'Hexagon', tier: 'ADEPT', target: 50, tol: 5.5, pts: Array.from({length:6}, (_,i)=> [Math.cos(i*Math.PI/3)*1.15, Math.sin(i*Math.PI/3)*1.15]) },
    { name: 'Trapezoid', tier: 'ADEPT', target: 40, tol: 5.5, pts: [[-0.7,-0.95],[0.7,-0.95],[1.25,0.95],[-1.25,0.95]] },
    { name: 'Octagon Quarter', tier: 'ADEPT', target: 25, tol: 5, pts: Array.from({length:8}, (_,i)=> [Math.cos((i+0.5)*Math.PI/4)*1.15, Math.sin((i+0.5)*Math.PI/4)*1.15]) },
    { name: 'Kite', tier: 'ADEPT', target: 50, tol: 5, pts: [[0,-1.25],[0.95,-0.2],[0,1.25],[-0.95,-0.2]] },
    { name: 'Shield', tier: 'MASTER', target: 30, tol: 4.5, pts: [[-1,-1],[1,-1],[1,0.2],[0,1.25],[-1,0.2]] },
    { name: 'Crystal', tier: 'MASTER', target: 50, tol: 4.2, pts: [[0,-1.28],[0.85,-0.55],[0.85,0.55],[0,1.28],[-0.85,0.55],[-0.85,-0.55]] },
    { name: 'Wedge', tier: 'MASTER', target: 20, tol: 4.2, pts: [[-1.2,0.9],[1.2,0.9],[0.6,-1.1],[-0.8,-0.5]] },
    { name: 'Heptagon', tier: 'MASTER', target: 35, tol: 4.0, pts: Array.from({length:7}, (_,i)=> [Math.sin(i*2*Math.PI/7)*1.15, -Math.cos(i*2*Math.PI/7)*1.15]) },
    { name: 'Apex Gem', tier: 'MASTER', target: 25, tol: 4.0, pts: [[0,-1.3],[1.1,-0.3],[0.7,1.1],[-0.7,1.1],[-1.1,-0.3]] }
  ];

  let state = {
    levelIdx: 0,
    starsByLevel: {},
    bestAccuracyByLevel: {},
    totalCuts: 0,
    perfectCuts: 0,
    streak: 0,
    bestStreak: 0,
    sound: true,
    showGuide: false,
    theme: 'cyan'
  };

  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) state = { ...state, ...JSON.parse(raw) };
  } catch (e) {}

  document.body.setAttribute('data-theme', state.theme || 'cyan');
  document.getElementById('themeSelect').value = state.theme || 'cyan';

  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const stageWrap = document.getElementById('stageWrap');

  let width = 400, height = 400, dpr = 1;
  let dragging = false, dragStart = null, dragEnd = null;
  let cutResult = null, splitAnim = 0, shake = 0, paused = false, audioCtx = null;
  let hintLine = null, hintUntil = 0;
  const sparks = [];

  function playTone(freq, dur, type = 'sine') {
    if (!state.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.09, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }

  function spawnSparks(x, y, color) {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2, spd = 40 + Math.random() * 140;
      sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 1, color });
    }
  }

  function polyArea(poly) {
    if (poly.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) * 0.5;
  }

  function polyCentroid(poly) {
    let sx = 0, sy = 0;
    for (const [x, y] of poly) { sx += x; sy += y; }
    return [sx / poly.length, sy / poly.length];
  }

  function clipPolygon(poly, a, b, keepLeft) {
    const sign = keepLeft ? 1 : -1;
    const side = (p) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const curr = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      const dc = side(curr), dp = side(prev);
      if (dc >= 0) {
        if (dp < 0) {
          const t = dp / (dp - dc);
          out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
        }
        out.push(curr);
      } else if (dp >= 0) {
        const t = dp / (dp - dc);
        out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
      }
    }
    return out;
  }

  function getEdgeIntersections(poly, a, b) {
    const hits = [];
    const x1 = a[0], y1 = a[1], x2 = b[0], y2 = b[1];
    for (let i = 0; i < poly.length; i++) {
      const [x3, y3] = poly[i], [x4, y4] = poly[(i + 1) % poly.length];
      const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
      const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        hits.push([x1 + t * (x2 - x1), y1 + t * (y2 - y1)]);
      }
    }
    return hits;
  }

  function getWorldPolygon() {
    const lvl = LEVELS[state.levelIdx];
    const scale = Math.min(width, height) * 0.30;
    const cx = width / 2, cy = height / 2;
    return lvl.pts.map(([x, y]) => [cx + x * scale, cy + y * scale]);
  }

  function computeHintLine() {
    const poly = getWorldPolygon(), total = polyArea(poly);
    const targetPct = LEVELS[state.levelIdx].target;
    const xs = poly.map((p) => p[0]);
    let lo = Math.min(...xs), hi = Math.max(...xs);
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const leftA = polyArea(clipPolygon(poly, [mid, 0], [mid, height], true));
      const pct = (leftA / total) * 100;
      if (pct < targetPct) lo = mid; else hi = mid;
    }
    const bestX = (lo + hi) / 2;
    return [[bestX, height * 0.14], [bestX, height * 0.86]];
  }

  function updateHUD() {
    const lvl = LEVELS[state.levelIdx];
    document.getElementById('levelNum').textContent = String(state.levelIdx + 1);
    document.getElementById('tierPill').textContent = lvl.tier;
    document.getElementById('targetTitle').textContent = `Cut exactly ${lvl.target}%`;
    const bestAcc = state.bestAccuracyByLevel[state.levelIdx];
    document.getElementById('bestAccPill').textContent = bestAcc !== undefined ? `Best: ${bestAcc.toFixed(1)}%` : 'Best: —';
    const totalStars = Object.values(state.starsByLevel).reduce((a, b) => a + b, 0);
    document.getElementById('totalStars').textContent = String(totalStars);
    document.getElementById('soundBtn').textContent = state.sound ? '🔊' : '🔇';
    document.getElementById('modalSoundBtn').textContent = state.sound ? 'On' : 'Off';
    document.getElementById('guideToggleBtn').textContent = state.showGuide ? 'On' : 'Off';
    const sp = document.getElementById('streakPill');
    if (state.streak >= 2) { sp.textContent = `🔥 STREAK x${state.streak}`; sp.classList.remove('hidden'); }
    else sp.classList.add('hidden');
  }

  function resetRound() {
    cutResult = null; dragStart = null; dragEnd = null; dragging = false; splitAnim = 0; shake = 0; hintLine = null;
    const prompt = document.getElementById('promptText');
    prompt.className = 'prompt-text';
    prompt.textContent = 'Calculate your cut carefully';
    document.getElementById('retryBtn').classList.add('hidden');
    document.getElementById('nextBtn').classList.add('hidden');
    draw();
  }

  function drawPoly(poly, strokeColor, fillColor, offsetX = 0, offsetY = 0) {
    if (poly.length < 3) return;
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.shadowColor = strokeColor;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 3;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    const accent = THEME_COLORS[state.theme] || '#5EEAD4';
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 8, (Math.random() - 0.5) * shake * 8);

    const worldPoly = getWorldPolygon();

    if (state.showGuide && !cutResult) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(width / 2, 20); ctx.lineTo(width / 2, height - 20);
      ctx.moveTo(20, height / 2); ctx.lineTo(width - 20, height / 2);
      ctx.stroke();
      ctx.restore();
    }

    if (!cutResult) {
      drawPoly(worldPoly, accent, '#161B24');

      if (hintLine && Date.now() < hintUntil) {
        ctx.save();
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(hintLine[0][0], hintLine[0][1]);
        ctx.lineTo(hintLine[1][0], hintLine[1][1]);
        ctx.stroke();
        ctx.restore();
      }

      if (dragging && dragStart && dragEnd) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(dragStart[0], dragStart[1]);
        ctx.lineTo(dragEnd[0], dragEnd[1]);
        ctx.strokeStyle = '#FFFFFF';
        ctx.shadowColor = accent;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.stroke();

        // Intersection dots
        const hits = getEdgeIntersections(worldPoly, dragStart, dragEnd);
        ctx.fillStyle = '#FBBF24';
        hits.forEach(([hx, hy]) => {
          ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
        });

        // Touch crosshair & angle readout
        ctx.setLineDash([]);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(dragEnd[0], dragEnd[1], 14, 0, Math.PI * 2); ctx.stroke();

        const deg = Math.round(Math.abs(Math.atan2(dragEnd[1] - dragStart[1], dragEnd[0] - dragStart[0]) * 180 / Math.PI));
        ctx.font = '700 12px Inter, sans-serif';
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(`${deg}°`, dragEnd[0] + 18, dragEnd[1] - 10);
        ctx.restore();
      }
    } else {
      const { polyA, polyB, pctA, pctB, normal, passed } = cutResult;
      const sep = splitAnim * 12;
      drawPoly(polyA, passed ? '#34D399' : accent, 'rgba(45, 212, 191, 0.14)', normal[0] * sep, normal[1] * sep);
      drawPoly(polyB, passed ? accent : '#FB7185', 'rgba(251, 113, 133, 0.12)', -normal[0] * sep, -normal[1] * sep);

      const cA = polyCentroid(polyA), cB = polyCentroid(polyB);
      ctx.save();
      ctx.font = '800 16px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${pctA.toFixed(1)}%`, cA[0] + normal[0] * sep, cA[1] + normal[1] * sep);
      ctx.fillText(`${pctB.toFixed(1)}%`, cB[0] - normal[0] * sep, cB[1] - normal[1] * sep);
      ctx.restore();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      ctx.save();
      ctx.globalAlpha = sp.life;
      ctx.fillStyle = sp.color;
      ctx.fillRect(sp.x, sp.y, 4, 4);
      ctx.restore();
    }
    ctx.restore();
  }

  function animateEffects() {
    let active = false;
    if (cutResult && splitAnim < 1) { splitAnim = Math.min(1, splitAnim + 0.12); active = true; }
    if (shake > 0) { shake = Math.max(0, shake - 0.08); active = true; }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.x += sp.vx * 0.016; sp.y += sp.vy * 0.016; sp.life -= 0.04;
      if (sp.life <= 0) sparks.splice(i, 1);
      else active = true;
    }
    draw();
    if (active) requestAnimationFrame(animateEffects);
  }

  function evaluateCut(a, b) {
    const poly = getWorldPolygon(), total = polyArea(poly);
    const polyA = clipPolygon(poly, a, b, true), polyB = clipPolygon(poly, a, b, false);
    const areaA = polyArea(polyA), areaB = polyArea(polyB);

    if (areaA < total * 0.01 || areaB < total * 0.01) {
      const prompt = document.getElementById('promptText');
      prompt.className = 'prompt-text error';
      prompt.textContent = 'Drag all the way across the shape to slice it!';
      playTone(220, 0.14, 'triangle');
      draw();
      return;
    }

    const pctA = (areaA / total) * 100, pctB = (areaB / total) * 100;
    const target = LEVELS[state.levelIdx].target;
    const err = Math.min(Math.abs(pctA - target), Math.abs(pctB - target));
    const accuracy = Math.max(0, 100 - err);
    const tol = LEVELS[state.levelIdx].tol;

    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const normal = [-dy / len, dx / len];

    let stars = 0;
    if (err <= 1.5) stars = 3;
    else if (err <= 3.5) stars = 2;
    else if (err <= tol) stars = 1;

    state.totalCuts += 1;
    if (stars === 3) state.perfectCuts += 1;

    const prevBest = state.bestAccuracyByLevel[state.levelIdx] || 0;
    if (accuracy > prevBest) state.bestAccuracyByLevel[state.levelIdx] = Number(accuracy.toFixed(1));

    const passed = stars > 0;
    cutResult = { polyA, polyB, pctA, pctB, normal, passed };
    splitAnim = 0;
    shake = passed ? 0.6 : 1.0;
    spawnSparks((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, passed ? '#34D399' : '#FB7185');
    animateEffects();

    const prompt = document.getElementById('promptText');
    if (passed) {
      const prevStars = state.starsByLevel[state.levelIdx] || 0;
      if (stars > prevStars) state.starsByLevel[state.levelIdx] = stars;
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
      persist();
      updateHUD();
      prompt.className = 'prompt-text success';
      prompt.textContent = `${pctA.toFixed(1)}% / ${pctB.toFixed(1)}% · ${accuracy.toFixed(1)}% Acc · ${'★'.repeat(stars)}`;
      playTone(587.33, 0.14);
      setTimeout(() => playTone(880, 0.22), 90);
      document.getElementById('retryBtn').classList.remove('hidden');
      document.getElementById('nextBtn').classList.remove('hidden');
      document.getElementById('nextBtn').textContent = state.levelIdx < LEVELS.length - 1 ? 'Next Level →' : 'Play Again ↻';
    } else {
      state.streak = 0;
      persist();
      updateHUD();
      prompt.className = 'prompt-text error';
      prompt.textContent = `${pctA.toFixed(1)}% / ${pctB.toFixed(1)}% · Off by ${err.toFixed(1)}% — Try again!`;
      playTone(210, 0.2, 'sawtooth');
      document.getElementById('retryBtn').classList.remove('hidden');
    }
  }

  function getCanvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (paused || cutResult) return;
    dragging = true; dragStart = getCanvasPoint(e); dragEnd = dragStart;
    canvas.setPointerCapture(e.pointerId);
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || paused) return;
    dragEnd = getCanvasPoint(e);
    draw();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false; dragEnd = getCanvasPoint(e);
    if (Math.hypot(dragEnd[0] - dragStart[0], dragEnd[1] - dragStart[1]) > 20) evaluateCut(dragStart, dragEnd);
    else draw();
  });

  function resize() {
    const rect = stageWrap.getBoundingClientRect();
    width = Math.max(240, rect.width); height = Math.max(240, rect.height);
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr); canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  document.getElementById('hintBtn').addEventListener('click', () => {
    if (paused || cutResult) return;
    hintLine = computeHintLine();
    hintUntil = Date.now() + 2500;
    draw();
    playTone(740, 0.14);
    setTimeout(() => draw(), 2550);
  });

  document.getElementById('retryBtn').addEventListener('click', resetRound);
  document.getElementById('restartBtn').addEventListener('click', resetRound);
  document.getElementById('nextBtn').addEventListener('click', () => {
    state.levelIdx = (state.levelIdx + 1) % LEVELS.length;
    persist(); updateHUD(); resetRound();
  });

  function toggleSound() {
    state.sound = !state.sound; persist(); updateHUD();
    if (state.sound) playTone(660, 0.12);
  }
  document.getElementById('soundBtn').addEventListener('click', toggleSound);
  document.getElementById('modalSoundBtn').addEventListener('click', toggleSound);
  document.getElementById('guideToggleBtn').addEventListener('click', () => {
    state.showGuide = !state.showGuide; persist(); updateHUD(); draw();
  });
  document.getElementById('themeSelect').addEventListener('change', (e) => {
    state.theme = e.target.value;
    document.body.setAttribute('data-theme', state.theme);
    persist(); draw();
  });

  const pauseModal = document.getElementById('pauseModal');
  const pauseContent = document.getElementById('pauseContent');
  const levelSelectContent = document.getElementById('levelSelectContent');
  const statsContent = document.getElementById('statsContent');

  function openPause(mode) {
    paused = true;
    pauseContent.classList.add('hidden');
    levelSelectContent.classList.add('hidden');
    statsContent.classList.add('hidden');

    if (mode === 'levels') {
      document.getElementById('modalTitle').textContent = 'Select Level';
      levelSelectContent.classList.remove('hidden');
      const grid = document.getElementById('levelGrid');
      grid.innerHTML = LEVELS.map((l, idx) => {
        const st = state.starsByLevel[idx] || 0;
        const acc = state.bestAccuracyByLevel[idx];
        return `<button type="button" class="lvl-chip ${idx === state.levelIdx ? 'active' : ''}" data-lvl="${idx}">
          L${idx + 1} · ${l.name}<br>
          <span style="color:#F43F5E;font-size:11px;">${'★'.repeat(st) || '·'}</span>
          <span style="color:#94A3B8;font-size:10px;">${acc !== undefined ? acc.toFixed(1) + '%' : ''}</span>
        </button>`;
      }).join('');
      grid.querySelectorAll('.lvl-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.levelIdx = Number(btn.dataset.lvl);
          persist(); paused = false; pauseModal.classList.remove('open'); updateHUD(); resetRound();
        });
      });
    } else if (mode === 'stats') {
      document.getElementById('modalTitle').textContent = 'Accuracy Statistics';
      statsContent.classList.remove('hidden');
      const accs = Object.values(state.bestAccuracyByLevel);
      const avgAcc = accs.length ? (accs.reduce((a, b) => a + b, 0) / accs.length).toFixed(1) + '%' : '—';
      document.getElementById('statsSummary').innerHTML = `
        <div class="stat-card"><strong>${state.totalCuts}</strong><span>Total Cuts</span></div>
        <div class="stat-card"><strong>${state.perfectCuts}</strong><span>3-Star Cuts</span></div>
        <div class="stat-card"><strong>${avgAcc}</strong><span>Avg Best Accuracy</span></div>
        <div class="stat-card"><strong>${state.bestStreak}</strong><span>Best Streak</span></div>
      `;
    } else {
      document.getElementById('modalTitle').textContent = mode === 'settings' ? 'Settings' : 'Game Paused';
      pauseContent.classList.remove('hidden');
    }
    pauseModal.classList.add('open');
  }

  document.getElementById('pauseBtn').addEventListener('click', () => openPause('pause'));
  document.getElementById('settingsBtn').addEventListener('click', () => openPause('settings'));
  document.getElementById('levelPill').addEventListener('click', () => openPause('levels'));
  document.getElementById('statsBtn').addEventListener('click', () => openPause('stats'));
  document.getElementById('resumeBtn').addEventListener('click', () => { paused = false; pauseModal.classList.remove('open'); });
  document.getElementById('closeLevelBtn').addEventListener('click', () => { paused = false; pauseModal.classList.remove('open'); });
  document.getElementById('closeStatsBtn').addEventListener('click', () => { paused = false; pauseModal.classList.remove('open'); });
  document.getElementById('resetAllBtn').addEventListener('click', () => {
    state = { levelIdx: 0, starsByLevel: {}, bestAccuracyByLevel: {}, totalCuts: 0, perfectCuts: 0, streak: 0, bestStreak: 0, sound: state.sound, showGuide: state.showGuide, theme: state.theme };
    persist(); paused = false; pauseModal.classList.remove('open'); updateHUD(); resetRound();
  });

  window.addEventListener('resize', resize);
  window.addEventListener('load', () => { updateHUD(); resize(); });
})();
