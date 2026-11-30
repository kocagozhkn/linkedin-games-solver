// LinkedIn Zip & Patches otomatik çözücü
(() => {
  if (window.__liGameSolver) return;
  window.__liGameSolver = true;

  const STEP_DELAY = 35; // ms, hamleler arası bekleme
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cellEl = (i) => document.querySelector(`[data-cell-idx="${i}"]`);
  const allCells = () =>
    [...document.querySelectorAll('[data-cell-idx]')].sort(
      (a, b) => +a.dataset.cellIdx - +b.dataset.cellIdx
    );

  // ---------- küçük durum kutusu ----------
  let toastEl;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText =
        'position:fixed;bottom:16px;left:16px;z-index:99999;background:#0a66c2;color:#fff;' +
        'font:13px/1.4 system-ui,sans-serif;padding:8px 12px;border-radius:8px;' +
        'box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer;max-width:320px';
      toastEl.title = 'Tekrar çözmek için tıkla';
      toastEl.onclick = () => run(true);
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = '🧩 ' + msg;
  }

  function key(el, k) {
    const code = k === ' ' ? 'Space' : k;
    for (const type of ['keydown', 'keyup']) {
      el.dispatchEvent(
        new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true })
      );
    }
  }

  // =====================================================================
  // ZIP
  // =====================================================================
  function parseZip() {
    const cells = allCells();
    const n = cells.length;
    const S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return null;
    const num = new Array(n).fill(0);
    // walls[i] = [top, right, bottom, left]
    const walls = Array.from({ length: n }, () => [0, 0, 0, 0]);

    cells.forEach((c, i) => {
      const content = c.querySelector('[data-cell-content]');
      if (content) {
        const v = parseInt(content.getAttribute('aria-label') || content.textContent, 10);
        if (!isNaN(v)) num[i] = v;
      }
      for (const el of [c, ...c.querySelectorAll('*')]) {
        for (const pseudo of [null, '::before', '::after']) {
          const s = getComputedStyle(el, pseudo);
          if (pseudo && s.content === 'none') continue;
          const b = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(
            (x) => (parseFloat(x) > 2 ? 1 : 0)
          );
          if (b.every(Boolean)) continue; // çerçeve, duvar değil
          b.forEach((v, k) => v && (walls[i][k] = 1));
        }
      }
    });

    // duvarları simetrik yap
    const nb = (i) => {
      const r = Math.floor(i / S), c = i % S;
      return [
        r > 0 ? i - S : -1,
        c < S - 1 ? i + 1 : -1,
        r < S - 1 ? i + S : -1,
        c > 0 ? i - 1 : -1,
      ];
    };
    const opp = [2, 3, 0, 1];
    for (let i = 0; i < n; i++) {
      nb(i).forEach((j, d) => {
        if (j >= 0 && walls[i][d]) walls[j][opp[d]] = 1;
      });
    }
    const adj = Array.from({ length: n }, (_, i) =>
      nb(i)
        .map((j, d) => (j >= 0 && !walls[i][d] ? j : -1))
        .filter((j) => j >= 0)
    );
    return { n, S, num, adj, grid: cells[0].parentElement };
  }

  function solveZip({ n, num, adj }) {
    const maxNum = Math.max(...num);
    const start = num.indexOf(1);
    const end = num.indexOf(maxNum);
    if (start < 0) return null;
    const visited = new Uint8Array(n);
    const path = [start];
    visited[start] = 1;
    const deadline = Date.now() + 20000;
    let aborted = false;

    function prune(head) {
      // 1) ziyaret edilmemiş tüm hücreler kafadan erişilebilir olmalı
      const seen = new Uint8Array(n);
      const stack = [head];
      seen[head] = 1;
      let reach = 0;
      while (stack.length) {
        const u = stack.pop();
        for (const v of adj[u]) {
          if (!visited[v] && !seen[v]) {
            seen[v] = 1;
            reach++;
            stack.push(v);
          }
        }
      }
      if (reach !== n - path.length) return false;
      // 2) çıkmaz hücre kontrolü
      for (let u = 0; u < n; u++) {
        if (visited[u]) continue;
        let deg = 0;
        for (const v of adj[u]) if (!visited[v] || v === head) deg++;
        if (deg === 0) return false;
        if (deg === 1 && u !== end && n - path.length > 1) return false;
      }
      return true;
    }

    function dfs(head, nextNum) {
      if (path.length === n) return nextNum > maxNum;
      if (Date.now() > deadline) {
        aborted = true;
        return false;
      }
      const cand = [];
      for (const v of adj[head]) {
        if (visited[v]) continue;
        if (num[v] && num[v] !== nextNum) continue;
        if (v === end && path.length !== n - 1) continue;
        let free = 0;
        for (const w of adj[v]) if (!visited[w]) free++;
        cand.push([free, v]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      for (const [, v] of cand) {
        visited[v] = 1;
        path.push(v);
        if (prune(v) && dfs(v, num[v] ? nextNum + 1 : nextNum)) return true;
        path.pop();
        visited[v] = 0;
        if (aborted) return false;
      }
      return false;
    }

    return dfs(start, 2) ? path : null;
  }

  async function playZip() {
    const p = parseZip();
    if (!p) return toast('Zip tahtası bulunamadı.');
    toast('Zip çözülüyor…');
    await sleep(10);
    const path = solveZip(p);
    if (!path) return toast('Zip çözümü bulunamadı.');
    const g = p.grid;
    g.focus();
    for (let k = 1; k < path.length; k++) {
      const d = path[k] - path[k - 1];
      const arrow =
        d === 1 ? 'ArrowRight' : d === -1 ? 'ArrowLeft' : d === p.S ? 'ArrowDown' : 'ArrowUp';
      key(document.activeElement && g.contains(document.activeElement) ? document.activeElement : g, arrow);
      await sleep(STEP_DELAY);
    }
    toast('Zip tamamlandı ✔');
  }

  // =====================================================================
  // PATCHES
  // =====================================================================
  function parsePatches() {
    const cells = allCells();
    const n = cells.length;
    const S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return null;
    const clues = [];
    cells.forEach((c, i) => {
      const sh = c.querySelector('[data-shape]');
      if (!sh) return;
      const shape = sh.getAttribute('data-shape').replace('PatchesShapeConstraint_', '');
      const numEl = c.querySelector('[data-testid^="patches-clue-number"]');
      const size = numEl ? parseInt(numEl.textContent, 10) || 0 : 0;
      clues.push({ idx: i, r: Math.floor(i / S), c: i % S, shape, size });
    });
    return { n, S, clues };
  }

  function solvePatches({ n, S, clues }) {
    const clueAt = new Int16Array(n).fill(-1);
    clues.forEach((cl, k) => (clueAt[cl.idx] = k));

    const shapeOk = (shape, h, w) => {
      if (shape === 'SQUARE') return h === w;
      if (shape === 'VERTICAL_RECT') return h > w;
      if (shape === 'HORIZONTAL_RECT') return w > h;
      return true;
    };

    // her ipucu için aday dikdörtgenler
    const cands = clues.map((cl, k) => {
      const list = [];
      for (let h = 1; h <= S; h++) {
        for (let w = 1; w <= S; w++) {
          if (cl.size && h * w !== cl.size) continue;
          if (!shapeOk(cl.shape, h, w)) continue;
          for (let top = cl.r - h + 1; top <= cl.r; top++) {
            for (let left = cl.c - w + 1; left <= cl.c; left++) {
              if (top < 0 || left < 0 || top + h > S || left + w > S) continue;
              const cellsIn = [];
              let ok = true;
              for (let r = top; r < top + h && ok; r++)
                for (let c = left; c < left + w; c++) {
                  const i = r * S + c;
                  if (clueAt[i] >= 0 && clueAt[i] !== k) { ok = false; break; }
                  cellsIn.push(i);
                }
              if (ok) list.push({ k, top, left, h, w, cells: cellsIn });
            }
          }
        }
      }
      return list;
    });

    const byCell = Array.from({ length: n }, () => []);
    cands.forEach((list) => list.forEach((rc) => rc.cells.forEach((i) => byCell[i].push(rc))));

    const owner = new Int16Array(n).fill(-1);
    const used = new Uint8Array(clues.length);
    const chosen = [];
    const fits = (rc) => !used[rc.k] && rc.cells.every((i) => owner[i] < 0);

    function dfs() {
      // en az seçeneği olan boş hücre
      let best = -1, bestOpts = null;
      for (let i = 0; i < n; i++) {
        if (owner[i] >= 0) continue;
        const opts = byCell[i].filter(fits);
        if (!opts.length) return false;
        if (!bestOpts || opts.length < bestOpts.length) {
          best = i;
          bestOpts = opts;
          if (opts.length === 1) break;
        }
      }
      if (best < 0) return used.every(Boolean);
      for (const rc of bestOpts) {
        rc.cells.forEach((i) => (owner[i] = rc.k));
        used[rc.k] = 1;
        chosen.push(rc);
        if (dfs()) return true;
        chosen.pop();
        used[rc.k] = 0;
        rc.cells.forEach((i) => (owner[i] = -1));
      }
      return false;
    }
    return dfs() ? chosen : null;
  }

  async function moveFocusTo(target, S) {
    let cur = document.activeElement && document.activeElement.closest
      ? document.activeElement.closest('[data-cell-idx]')
      : null;
    if (!cur) {
      cellEl(0).focus();
      await sleep(STEP_DELAY);
      cur = cellEl(0);
    }
    let idx = +cur.dataset.cellIdx;
    let r = Math.floor(idx / S), c = idx % S;
    const tr = Math.floor(target / S), tc = target % S;
    while (r !== tr || c !== tc) {
      let k;
      if (r < tr) { k = 'ArrowDown'; r++; }
      else if (r > tr) { k = 'ArrowUp'; r--; }
      else if (c < tc) { k = 'ArrowRight'; c++; }
      else { k = 'ArrowLeft'; c--; }
      key(document.activeElement, k);
      await sleep(STEP_DELAY);
    }
    // hedefte değilsek doğrudan odakla
    const now = document.activeElement && document.activeElement.closest &&
      document.activeElement.closest('[data-cell-idx]');
    if (!now || +now.dataset.cellIdx !== target) {
      cellEl(target).focus();
      await sleep(STEP_DELAY);
    }
  }

  async function playPatches() {
    const p = parsePatches();
    if (!p || !p.clues.length) return toast('Patches tahtası bulunamadı.');
    toast('Patches çözülüyor…');
    await sleep(10);
    const sol = solvePatches(p);
    if (!sol) return toast('Patches çözümü bulunamadı.');
    // Birkaç tur dene: her turdan sonra tahtayı tekrar okuyup eksik kalanları çiz
    for (let attempt = 1; attempt <= 4; attempt++) {
      if (!cellEl(0)) return toast('Patches tamamlandı ✔'); // sonuç ekranına geçti
      const r = await patchesPass(p, sol);
      if (r === 'done') return toast('Patches tamamlandı ✔');
      if (r !== 'ok') return toast('Patches hatası: ' + r);
      await sleep(700);
    }
    toast('Patches: bazı alanlar çizilemedi, tekrar denemek için tıkla.');
  }

  async function patchesPass(p, sol) {
    const S = p.S;
    cellEl(0).parentElement.scrollIntoView({ block: 'center' });
    await sleep(300);
    const center = (i) => {
      const r = cellEl(i).getBoundingClientRect();
      return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
    };
    // Tahtada zaten çizilmiş alanları oku (aria-label üzerinden)
    const owner = new Int16Array(p.n).fill(-1);
    allCells().forEach((c, i) => {
      const lbl = c.getAttribute('aria-label') || '';
      if (/in drawn region/i.test(lbl)) owner[i] = i;
      const m = lbl.match(/in region with clue at row (\d+), column (\d+)/i);
      if (m) owner[i] = (+m[1] - 1) * S + (+m[2] - 1);
    });
    const drags = [];
    const toDraw = [];
    for (const rc of sol) {
      const clueIdx = p.clues[rc.k].idx;
      const want = new Set(rc.cells);
      const have = [];
      owner.forEach((o, i) => o === clueIdx && have.push(i));
      if (have.length === want.size && have.every((i) => want.has(i))) continue; // zaten doğru
      toDraw.push(rc);
    }
    // Çözümle çakışan yanlış alanları sil (alana tek tıklama siler)
    const wrongOwners = new Set();
    for (const rc of toDraw) for (const i of rc.cells) if (owner[i] >= 0) wrongOwners.add(owner[i]);
    for (const rc of toDraw) {
      const clueIdx = p.clues[rc.k].idx;
      if (owner.some((o) => o === clueIdx)) wrongOwners.add(clueIdx);
    }
    for (const o of wrongOwners) drags.push([center(o)]);
    // her dikdörtgen için: sol üst -> (aşağı) -> sağ alt hücre merkezleri
    for (const rc of toDraw) {
      const pts = [];
      for (let r = rc.top; r < rc.top + rc.h; r++) pts.push(center(r * S + rc.left));
      for (let c = rc.left + 1; c < rc.left + rc.w; c++)
        pts.push(center((rc.top + rc.h - 1) * S + c));
      // tek hücrelik alanlarda da gerçek bir sürükleme olsun diye hücre içinde küçük bir hareket
      if (pts.length === 1) pts.push([pts[0][0] + 4, pts[0][1] + 4]);
      drags.push(pts);
    }
    if (!drags.length) return 'done';
    const res = await chrome.runtime.sendMessage({ type: 'drags', drags, gap: 500 });
    return res && res.ok ? 'ok' : (res && res.error) || 'bilinmeyen hata';
  }

  // ---------- ortak yardımcılar ----------
  const centerOf = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
  };
  // Gerçek (trusted) tıklamalar: her tıklama tek noktalı bir "sürükleme"
  async function realClicks(points, gap = 0) {
    if (!points.length) return 'ok';
    const res = await chrome.runtime.sendMessage({ type: 'drags', drags: points.map((p) => [p]), gap });
    return res && res.ok ? 'ok' : (res && res.error) || 'bilinmeyen hata';
  }
  const gameEnded = () => !allCells().length || /\/results/.test(location.pathname);

  // =====================================================================
  // QUEENS
  // =====================================================================
  function parseQueens() {
    const cells = allCells();
    const n = cells.length, S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return null;
    const cmap = {};
    const color = [], state = [];
    for (const c of cells) {
      const lbl = c.getAttribute('aria-label') || '';
      const m = lbl.match(/color (.+?), row/i);
      if (!m) return null;
      if (!(m[1] in cmap)) cmap[m[1]] = Object.keys(cmap).length;
      color.push(cmap[m[1]]);
      state.push(/^queen/i.test(lbl) ? 'Q' : /^cross/i.test(lbl) ? 'X' : '.');
    }
    const locked = cells.map((c) => c.getAttribute('aria-disabled') === 'true');
    return { cells, S, color, state, locked };
  }

  function solveQueens({ S, color, state, locked }) {
    const colQ = new Array(S).fill(false), colorQ = new Array(S).fill(false), pos = new Array(S).fill(-1);
    const fixed = (r) => [...Array(S).keys()].filter((c) => state[r * S + c] === 'Q' && locked[r * S + c]);
    function dfs(r) {
      if (r === S) return true;
      const f = fixed(r);
      for (const c of f.length ? f : [...Array(S).keys()]) {
        if (colQ[c] || colorQ[color[r * S + c]]) continue;
        if (r > 0 && Math.abs(pos[r - 1] - c) <= 1) continue;
        pos[r] = c; colQ[c] = true; colorQ[color[r * S + c]] = true;
        if (dfs(r + 1)) return true;
        colQ[c] = false; colorQ[color[r * S + c]] = false; pos[r] = -1;
      }
      return false;
    }
    return dfs(0) ? pos : null;
  }

  async function playQueens() {
    let p = parseQueens();
    if (!p) return toast('Queens tahtası bulunamadı.');
    toast('Queens çözülüyor…');
    const pos = solveQueens(p);
    if (!pos) return toast('Queens çözümü bulunamadı.');
    const S = p.S;
    const want = new Set(pos.map((c, r) => r * S + c));
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (gameEnded()) return toast('Queens tamamlandı ✔');
      p = parseQueens();
      if (!p) return toast('Queens tamamlandı ✔');
      p.cells[0].parentElement.scrollIntoView({ block: 'center' });
      await sleep(300);
      const pts = [];
      p.state.forEach((st, i) => {
        if (p.locked[i]) return;
        const pt = centerOf(p.cells[i]);
        // döngü: boş -> çarpı -> kraliçe -> boş
        if (want.has(i)) {
          if (st === '.') pts.push(pt, pt);
          else if (st === 'X') pts.push(pt);
        } else if (st === 'Q') pts.push(pt); // yanlış kraliçeyi kaldır
      });
      if (!pts.length) return toast('Queens tamamlandı ✔');
      const r = await realClicks(pts, 600);
      if (r !== 'ok') return toast('Queens hatası: ' + r);
      await sleep(800);
    }
    toast(gameEnded() ? 'Queens tamamlandı ✔' : 'Queens: bazı hamleler kaçtı, tekrar denemek için tıkla.');
  }

  // =====================================================================
  // TANGO
  // =====================================================================
  function parseTango() {
    const cells = allCells();
    const n = cells.length, S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return null;
    const val = cells.map((c) => {
      const t = c.querySelector('[data-testid^="cell-"]')?.getAttribute('data-testid');
      return t === 'cell-zero' ? 0 : t === 'cell-one' ? 1 : -1;
    });
    const locked = cells.map((c) => c.getAttribute('aria-disabled') === 'true');
    const cons = [];
    cells.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      c.querySelectorAll('[data-testid^="edge-"]').forEach((s) => {
        const b = s.getBoundingClientRect();
        const fx = (b.x + b.width / 2 - r.x) / r.width, fy = (b.y + b.height / 2 - r.y) / r.height;
        const j = fx > 0.8 ? i + 1 : fy > 0.8 ? i + S : fx < 0.2 ? i - 1 : i - S;
        cons.push([i, j, s.getAttribute('data-testid') === 'edge-equal' ? 'eq' : 'x']);
      });
    });
    return { cells, S, n, val, locked, cons };
  }

  function solveTango({ S, n, val, locked, cons }) {
    const g = val.map((v, i) => (locked[i] ? v : -1));
    const half = S / 2;
    const rowsOf = (i) => {
      const r = Math.floor(i / S), c = i % S;
      return [[...Array(S).keys()].map((k) => r * S + k), [...Array(S).keys()].map((k) => k * S + c)];
    };
    function okAt(i) {
      for (const line of rowsOf(i)) {
        let z = 0, o = 0;
        for (const j of line) { if (g[j] === 0) z++; else if (g[j] === 1) o++; }
        if (z > half || o > half) return false;
        for (let k = 0; k + 2 < S; k++) {
          const a = g[line[k]];
          if (a >= 0 && a === g[line[k + 1]] && a === g[line[k + 2]]) return false;
        }
      }
      for (const [a, b, t] of cons) {
        if ((a !== i && b !== i) || g[a] < 0 || g[b] < 0) continue;
        if (t === 'eq' ? g[a] !== g[b] : g[a] === g[b]) return false;
      }
      return true;
    }
    function dfs(i) {
      if (i === n) return true;
      if (g[i] >= 0) return dfs(i + 1);
      for (const v of [0, 1]) { g[i] = v; if (okAt(i) && dfs(i + 1)) return true; }
      g[i] = -1;
      return false;
    }
    return dfs(0) ? g : null;
  }

  async function playTango() {
    let p = parseTango();
    if (!p) return toast('Tango tahtası bulunamadı.');
    toast('Tango çözülüyor…');
    const sol = solveTango(p);
    if (!sol) return toast('Tango çözümü bulunamadı.');
    // döngü: boş(-1) -> güneş(0) -> ay(1) -> boş
    const clicksNeeded = (cur, want) => ((want - cur + 3) % 3);
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (gameEnded()) return toast('Tango tamamlandı ✔');
      p = parseTango();
      if (!p) return toast('Tango tamamlandı ✔');
      p.cells[0].parentElement.scrollIntoView({ block: 'center' });
      await sleep(300);
      const pts = [];
      p.val.forEach((v, i) => {
        if (p.locked[i]) return;
        const k = clicksNeeded(v + 1, sol[i] + 1);
        for (let t = 0; t < k; t++) pts.push(centerOf(p.cells[i]));
      });
      if (!pts.length) return toast('Tango tamamlandı ✔');
      const r = await realClicks(pts, 300);
      if (r !== 'ok') return toast('Tango hatası: ' + r);
      await sleep(800);
    }
    toast(gameEnded() ? 'Tango tamamlandı ✔' : 'Tango: bazı hamleler kaçtı, tekrar denemek için tıkla.');
  }

  // =====================================================================
  // MINI SUDOKU
  // =====================================================================
  async function playSudoku() {
    const cells = allCells();
    const n = cells.length, S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return toast('Sudoku tahtası bulunamadı.');
    toast('Mini Sudoku çözülüyor…');
    const BR = S === 6 ? 2 : Math.round(Math.sqrt(S));
    const BC = S / BR;
    const pre = cells.map((c) => /prefilled/.test(c.className));
    const g = cells.map((c, i) => (pre[i] ? parseInt(c.innerText.trim(), 10) || 0 : 0));
    const can = (i, v) => {
      const r = Math.floor(i / S), c = i % S;
      for (let k = 0; k < S; k++) if (g[r * S + k] === v || g[k * S + c] === v) return false;
      const br = r - (r % BR), bc = c - (c % BC);
      for (let a = 0; a < BR; a++) for (let b = 0; b < BC; b++) if (g[(br + a) * S + bc + b] === v) return false;
      return true;
    };
    const dfs = (i) => {
      if (i === n) return true;
      if (g[i]) return dfs(i + 1);
      for (let v = 1; v <= S; v++) if (can(i, v)) { g[i] = v; if (dfs(i + 1)) return true; }
      g[i] = 0;
      return false;
    };
    if (!dfs(0)) return toast('Sudoku çözümü bulunamadı.');
    const click = (el) => {
      const [x, y] = centerOf(el);
      const o = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
      for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
        el.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, o) : new MouseEvent(t, o));
    };
    const typeDigit = (d) => {
      const el = document.activeElement || document.body;
      for (const t of ['keydown', 'keypress', 'keyup'])
        el.dispatchEvent(new KeyboardEvent(t, { key: d, code: 'Digit' + d, keyCode: 48 + +d, which: 48 + +d, bubbles: true, cancelable: true }));
    };
    for (let i = 0; i < n; i++) {
      if (pre[i]) continue;
      const cur = allCells()[i];
      if (!cur) break; // bitti / sonuç ekranı
      if (parseInt(cur.innerText.trim(), 10) === g[i]) continue;
      click(cur);
      await sleep(STEP_DELAY);
      typeDigit(String(g[i]));
      await sleep(STEP_DELAY);
    }
    toast('Mini Sudoku tamamlandı ✔');
  }

  // =====================================================================
  // SUMBREAK
  // =====================================================================
  function readSumbreak() {
    return [...document.querySelectorAll('main button[aria-label^="Number"]')].map((e) => {
      const m = e.getAttribute('aria-label').match(/Number (\d+), row (\d+), column (\d+)/i);
      return m ? { v: +m[1], r: +m[2] - 1, c: +m[3] - 1 } : null;
    }).filter(Boolean);
  }

  async function playSumbreak() {
    const tiles = readSumbreak();
    if (!tiles.length) return toast('Sumbreak tahtası bulunamadı.');
    toast('Sumbreak çözülüyor…');
    const R = Math.max(...tiles.map((t) => t.r)) + 1, C = Math.max(...tiles.map((t) => t.c)) + 1;
    const g = new Array(R * C).fill(0);
    tiles.forEach((t) => (g[t.r * C + t.c] = t.v));
    const seen = new Set(), moves = [];
    const deadline = Date.now() + 15000;
    const dfs = () => {
      if (g.filter(Boolean).length === 1) return true;
      if (Date.now() > deadline) return false;
      const key = g.join(',');
      if (seen.has(key)) return false;
      seen.add(key);
      for (let i = 0; i < g.length; i++) {
        if (!g[i]) continue;
        const r = Math.floor(i / C), c = i % C;
        for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= R || cc >= C) continue;
          const j = rr * C + cc;
          if (g[j] !== g[i]) continue;
          const v = g[i];
          g[i] = 0; g[j] = 2 * v; moves.push([i, j]);
          if (dfs()) return true;
          moves.pop(); g[i] = v; g[j] = v;
        }
      }
      return false;
    };
    if (!dfs()) return toast('Sumbreak çözümü bulunamadı.');
    const btn = (i) => document.querySelector(
      `main button[aria-label$="row ${Math.floor(i / C) + 1}, column ${(i % C) + 1}"]`
    );
    for (const [a, b] of moves) {
      const A = btn(a), B = btn(b);
      if (!A || !B) break;
      A.click(); await sleep(250);
      B.click(); await sleep(650);
    }
    toast('Sumbreak tamamlandı ✔');
  }

  // =====================================================================
  // WEND
  // =====================================================================
  let wendDict = null;
  function getWendDict() {
    if (wendDict) return wendDict;
    if (typeof WEND_WORDS === 'undefined') return null;
    const rank = new Map();
    WEND_WORDS.forEach((w, i) => { if (!rank.has(w)) rank.set(w, i); });
    const prefixes = new Set();
    for (const w of rank.keys()) for (let k = 1; k < w.length; k++) prefixes.add(w.slice(0, k));
    wendDict = { rank, prefixes };
    return wendDict;
  }

  async function playWend() {
    const dict = getWendDict();
    if (!dict) return toast('Wend kelime listesi yüklenmedi, sayfayı yenile.');
    const cells = allCells();
    const n = cells.length, S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return toast('Wend tahtası bulunamadı.');
    toast('Wend çözülüyor…');
    const letter = cells.map((c) => {
      const t = (c.innerText || '').trim().toUpperCase();
      return /^[A-Z]$/.test(t) ? t : '';
    });
    const tilesIdx = letter.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
    // kelime uzunlukları: "Find the 4 hidden words — 3, 4, 5, and 6 letters long."
    const howTo = [...document.querySelectorAll('main p, main li')].map((e) => e.innerText).find((t) => /hidden words/i.test(t)) || '';
    let lens = (howTo.split(/words/i)[1] || '').match(/\d+/g)?.map(Number) || [];
    if (lens.reduce((a, b) => a + b, 0) !== tilesIdx.length) lens = [];
    const okLen = (L) => (lens.length ? lens.includes(L) : L >= 3);

    const nb = (i) => {
      const r = Math.floor(i / S), c = i % S, out = [];
      if (r > 0) out.push(i - S);
      if (r < S - 1) out.push(i + S);
      if (c > 0) out.push(i - 1);
      if (c < S - 1) out.push(i + 1);
      return out.filter((j) => letter[j]);
    };
    // tüm geçerli kelime yollarını bul
    const paths = [];
    const maxLen = lens.length ? Math.max(...lens) : 8;
    const walk = (path, word) => {
      if (word.length >= 3 && okLen(word.length) && dict.rank.has(word))
        paths.push({ path: path.slice(), word, rank: dict.rank.get(word) });
      if (word.length >= maxLen || !dict.prefixes.has(word)) return;
      for (const j of nb(path[path.length - 1])) {
        if (path.includes(j)) continue;
        path.push(j);
        walk(path, word + letter[j]);
        path.pop();
      }
    };
    for (const i of tilesIdx) walk([i], letter[i]);
    if (!paths.length) return toast('Wend: kelime bulunamadı.');

    // kapsama: tüm harfleri tam bir kez kullanan, en yaygın kelimelerden oluşan set
    const byTile = new Map(tilesIdx.map((i) => [i, []]));
    paths.forEach((p) => p.path.forEach((i) => byTile.get(i).push(p)));
    const used = new Set();
    const remainingLens = lens.slice();
    let best = null, bestScore = Infinity;
    const chosen = [];
    const deadline = Date.now() + 8000;
    const dfs = (score) => {
      if (score >= bestScore || Date.now() > deadline) return;
      const free = tilesIdx.find((i) => !used.has(i));
      if (free === undefined) {
        if (!lens.length || remainingLens.length === 0) { best = chosen.slice(); bestScore = score; }
        return;
      }
      // en az seçenekli serbest hücre
      let pick = null, opts = null;
      for (const i of tilesIdx) {
        if (used.has(i)) continue;
        const o = byTile.get(i).filter((p) => p.path.every((t) => !used.has(t)) &&
          (!lens.length || remainingLens.includes(p.word.length)));
        if (!o.length) return;
        if (!opts || o.length < opts.length) { pick = i; opts = o; }
      }
      opts.sort((a, b) => a.rank - b.rank);
      for (const p of opts) {
        p.path.forEach((t) => used.add(t));
        const li = remainingLens.indexOf(p.word.length);
        if (lens.length) remainingLens.splice(li, 1);
        chosen.push(p);
        dfs(score + p.rank);
        chosen.pop();
        if (lens.length) remainingLens.splice(li, 0, p.word.length);
        p.path.forEach((t) => used.delete(t));
      }
    };
    dfs(0);
    if (!best) return toast('Wend çözümü bulunamadı.');

    // klavye ile oyna
    const focused = () => +(allCells().find((c) => c.dataset.cellFocused === 'true')?.dataset.cellIdx ?? 0);
    const press = async (k) => {
      const el = document.activeElement && document.activeElement.closest &&
        document.activeElement.closest('[data-cell-idx]') ? document.activeElement : allCells()[focused()];
      for (const t of ['keydown', 'keyup'])
        el.dispatchEvent(new KeyboardEvent(t, { key: k, code: k, bubbles: true, cancelable: true }));
      await sleep(110);
    };
    const dirKey = (a, b) => (b === a + 1 ? 'ArrowRight' : b === a - 1 ? 'ArrowLeft' : b > a ? 'ArrowDown' : 'ArrowUp');
    const route = (from, to) => { // harf hücreleri üzerinden BFS
      const prev = new Map([[from, -1]]), q = [from];
      while (q.length) {
        const u = q.shift();
        if (u === to) break;
        for (const v of nb(u)) if (!prev.has(v)) { prev.set(v, u); q.push(v); }
      }
      const out = [];
      for (let v = to; v !== from && prev.has(v); v = prev.get(v)) out.unshift(v);
      return out;
    };
    allCells()[focused()].focus();
    await sleep(100);
    await press('Backspace'); await press('Backspace'); // yarım kalmış yolu temizle
    for (const w of best) {
      if (gameEnded()) break;
      let cur = focused();
      for (const step of route(cur, w.path[0])) { await press(dirKey(cur, step)); cur = step; }
      await press('Enter');
      for (let k = 1; k < w.path.length; k++) await press(dirKey(w.path[k - 1], w.path[k]));
      await press('Enter');
      await sleep(600);
    }
    await sleep(1000);
    toast(gameEnded() ? 'Wend tamamlandı ✔' : 'Wend: kelimeler girildi (' + best.map((b) => b.word).join(', ') + ')');
  }

  // =====================================================================
  // LLM yardımcıları (Crossclimb, Pinpoint)
  // =====================================================================
  async function askLLM(system, user, opts = {}) {
    const res = await chrome.runtime.sendMessage({
      type: 'llm',
      opts,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    });
    if (!res || !res.ok) throw new Error('LLM: ' + ((res && res.error) || 'cevap yok'));
    console.log('[LI solver] LLM soru:', user, '\n[LI solver] LLM cevap:', res.text);
    return res.text;
  }
  const parseJSON = (t) => {
    const m = t.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
  };
  async function realSteps(steps) {
    const res = await chrome.runtime.sendMessage({ type: 'steps', steps });
    if (!res || !res.ok) throw new Error((res && res.error) || 'giriş hatası');
  }

  // =====================================================================
  // PINPOINT
  // =====================================================================
  async function playPinpoint() {
    const input = () => document.querySelector('main input[type="text"], main input:not([type])');
    const solved = () => /\/results/.test(location.pathname) || /Correct\./.test(document.querySelector('main')?.innerText || '') || !input();
    const wrong = [];
    for (let round = 1; round <= 5; round++) {
      if (solved()) return toast('Pinpoint tamamlandı ✔');
      const clues = [...document.querySelectorAll('.pinpoint__card--clue span')]
        .map((s) => s.innerText.trim()).filter(Boolean);
      if (!clues.length) return toast('Pinpoint ipuçları okunamadı.');
      toast(`Pinpoint: ${clues.length} ipucu, LLM düşünüyor…`);
      const answer = await askLLM(
        'You play LinkedIn Pinpoint. Given clue words that all belong to one common category, ' +
        'reply with ONLY the category name (1-4 words, English), nothing else.',
        `Clues: ${clues.join(', ')}` + (wrong.length ? `\nWrong guesses so far (do not repeat): ${wrong.join(', ')}` : '')
      );
      const guess = answer.split('\n')[0].replace(/["*.]/g, '').trim().slice(0, 60);
      if (!guess) return toast('Pinpoint: LLM cevap vermedi.');
      const box = input();
      box.scrollIntoView({ block: 'center' });
      await sleep(200);
      await realSteps([{ click: centerOf(box) }, { text: guess }, { key: 'Enter', wait: 1500 }]);
      if (solved()) return toast(`Pinpoint tamamlandı ✔ (${guess})`);
      wrong.push(guess);
    }
    toast('Pinpoint: 5 tahminde bulunamadı. Tahminler: ' + wrong.join(', '));
  }

  // =====================================================================
  // CROSSCLIMB
  // =====================================================================
  const ccRows = () => [...document.querySelectorAll('.crossclimb__guess')];
  const ccWord = (row) => [...row.querySelectorAll('input')].map((i) => (i.value || '').toUpperCase()).join('');
  const ccClue = () => {
    const m = (document.querySelector('main')?.innerText || '').match(/The clue for this row is\s*\n+([^\n]+)/);
    return m ? m[1].trim() : '';
  };
  const oneApart = (a, b) => a.length === b.length && [...a].filter((ch, i) => ch !== b[i]).length === 1;
  function ladderOrder(words) { // kelimeler bir merdiven oluşturabiliyor mu?
    const n = words.length, used = new Array(n).fill(false), order = [];
    const dfs = () => {
      if (order.length === n) return true;
      for (let i = 0; i < n; i++) {
        if (used[i]) continue;
        if (order.length && !oneApart(words[order[order.length - 1]], words[i])) continue;
        used[i] = true; order.push(i);
        if (dfs()) return true;
        used[i] = false; order.pop();
      }
      return false;
    };
    return dfs() ? order.map((i) => words[i]) : null;
  }
  async function ccClickRow(row) {
    const first = row.querySelector('input');
    first.scrollIntoView({ block: 'center' });
    await sleep(150);
    await realSteps([{ click: centerOf(first), wait: 400 }]);
  }

  async function playCrossclimb() {
    const rows = ccRows();
    if (!rows.length) return toast('Crossclimb tahtası bulunamadı.');
    const middle = rows.filter((r) => !/--lock/.test(r.className));
    if (!middle.length) return toast('Crossclimb: satırlar okunamadı.');
    const L = middle[0].querySelectorAll('input').length; // kilitli satırlarda kutu yok
    // 1) orta satırların ipuçlarını topla
    toast('Crossclimb: ipuçları okunuyor…');
    const clues = [];
    for (const r of middle) { await ccClickRow(r); clues.push(ccClue()); }
    if (clues.some((c) => !c)) return toast('Crossclimb: bazı ipuçları okunamadı.');
    // 2) LLM'den kelimeleri al, merdiven kontrolü yap
    let words = null, feedback = '';
    for (let t = 1; t <= 4 && !words; t++) {
      toast(`Crossclimb: LLM düşünüyor (deneme ${t})…`);
      const txt = await askLLM(
        'You solve LinkedIn Crossclimb word ladders. Reply with ONLY JSON: an array with one inner array of candidate words per clue.',
        `Each answer is a ${L}-letter English word. Clues (in this order):\n` +
        clues.map((c, i) => `${i + 1}. ${c}`).join('\n') +
        `\nAll ${clues.length} answers together can be arranged into a word ladder where neighbours differ by exactly one letter. ` +
        `For EACH clue give up to 5 candidate ${L}-letter answers, best first, e.g. [["WORD","WARD"],["COLD"],...]. ` +
        `Keep the SAME ORDER as the clues.` + feedback,
        { thinking: true }
      );
      const arr = parseJSON(txt);
      if (Array.isArray(arr) && arr.length === clues.length) {
        const cands = arr.map((c) => (Array.isArray(c) ? c : [c])
          .map((w) => String(w).toUpperCase().trim()).filter((w) => w.length === L && /^[A-Z]+$/.test(w)));
        // adaylardan merdiven oluşturan bir kombinasyon ara
        const pick = [];
        const search = (i) => {
          if (i === cands.length) return new Set(pick).size === pick.length && !!ladderOrder(pick);
          for (const w of cands[i]) { pick.push(w); if (search(i + 1)) return true; pick.pop(); }
          return false;
        };
        if (cands.every((c) => c.length) && search(0)) words = pick.slice();
      }
      if (!words) feedback = `\nYour previous answer ${txt.slice(0, 300)} did not contain a valid ladder of ${L}-letter words. Think again about each clue.`;
    }
    if (!words) return toast('Crossclimb: LLM geçerli bir merdiven bulamadı.');
    // 3) kelimeleri yaz
    for (let i = 0; i < middle.length; i++) {
      if (ccWord(middle[i]) === words[i]) continue;
      await ccClickRow(middle[i]);
      await realSteps([{ text: words[i], wait: 400 }]);
    }
    await sleep(2000); // otomatik sıralama ve uçların açılması
    // 4) üst ve alt satır
    const all = ccRows();
    const top = all[0], bottom = all[all.length - 1];
    if (/--lock/.test(top.className) && ccWord(top).length < L) {
      return toast('Crossclimb: orta satırlar kabul edilmedi, kelimeler: ' + words.join(', '));
    }
    const firstMid = ccWord(all[1]), lastMid = ccWord(all[all.length - 2]);
    await ccClickRow(top);
    const endClue = ccClue();
    let ends = null; feedback = '';
    for (let t = 1; t <= 4 && !ends; t++) {
      toast(`Crossclimb: uç satırlar için LLM düşünüyor (deneme ${t})…`);
      const txt = await askLLM(
        'You solve LinkedIn Crossclimb word ladders. Reply with ONLY JSON like {"top":"WORD","bottom":"WORD"}.',
        `Clue for the top and bottom rows together: "${endClue}".\n` +
        `TOP must be a ${L}-letter word differing by exactly one letter from ${firstMid}.\n` +
        `BOTTOM must be a ${L}-letter word differing by exactly one letter from ${lastMid}.` + feedback,
        { thinking: true }
      );
      const o = parseJSON(txt);
      const tw = o && String(o.top || '').toUpperCase(), bw = o && String(o.bottom || '').toUpperCase();
      if (tw && bw && oneApart(tw, firstMid) && oneApart(bw, lastMid)) ends = [tw, bw];
      else feedback = `\nYour previous answer ${txt.slice(0, 80)} did not satisfy the one-letter rule. Try again.`;
    }
    if (!ends) return toast('Crossclimb: uç satırlar bulunamadı.');
    await realSteps([{ text: ends[0], wait: 400 }]);
    await ccClickRow(ccRows().slice(-1)[0]);
    await realSteps([{ text: ends[1], wait: 1500 }]);
    toast('Crossclimb tamamlandı ✔');
  }

  // =====================================================================
  // ÇALIŞTIRICI
  // =====================================================================
  const GAMES = ['zip', 'patches', 'queens', 'tango', 'mini-sudoku', 'sumbreak', 'wend', 'crossclimb', 'pinpoint'];
  const gameType = () => {
    const m = location.pathname.match(/^\/games\/([a-z-]+)\/?$/);
    return m && GAMES.includes(m[1]) ? m[1] : null;
  };

  let running = false;
  let doneFor = '';

  const startBtn = () => [...document.querySelectorAll('main button, [role="dialog"] button')].find((b) =>
    /^(solve now|solve|start game|start|play|resume|continue|oyuna başla|başla|oyna|devam et|çöz)$/i.test((b.innerText || '').trim())
  );

  function boardReady(type) {
    if (startBtn()) return false;
    if (type === 'sumbreak') return readSumbreak().length > 0;
    if (type === 'crossclimb') return ccRows().length > 2;
    if (type === 'pinpoint') return !!document.querySelector('.pinpoint__card--clue') && !!document.querySelector('main input');
    const cells = allCells();
    if (cells.length < 9) return false;
    if (type === 'patches') return !!document.querySelector('[data-shape]');
    if (type === 'zip') return !!document.querySelector('[data-cell-content]');
    if (type === 'queens') return /color/i.test(cells[0].getAttribute('aria-label') || '');
    if (type === 'tango') return !!document.querySelector('[data-testid^="cell-"] [data-testid="cell-empty"], [data-cell-idx] [data-testid^="cell-"]');
    if (type === 'mini-sudoku') return !!document.querySelector('.sudoku-cell');
    if (type === 'wend') return cells.some((c) => /^[A-Za-z]$/.test((c.innerText || '').trim()));
    return true;
  }

  function prepareBoard() {
    // "How to play" penceresini kapat
    const dismiss = document.querySelector('[role="dialog"] button[aria-label="Dismiss"]');
    if (dismiss) dismiss.click();
    const btn = startBtn();
    if (btn) btn.click();
  }

  async function run(force = false) {
    const type = gameType();
    if (!type || running) return;
    const key_ = type + location.pathname;
    if (!force && doneFor === key_) return;
    prepareBoard();
    if (!boardReady(type)) return;
    running = true;
    doneFor = key_;
    try {
      await sleep(800); // tahtanın tam yüklenmesi için
      prepareBoard();
      const play = {
        zip: playZip, patches: playPatches, queens: playQueens, tango: playTango,
        'mini-sudoku': playSudoku, sumbreak: playSumbreak, wend: playWend,
        crossclimb: playCrossclimb, pinpoint: playPinpoint,
      }[type];
      await play();
    } catch (e) {
      toast('Hata: ' + e.message);
      console.error('[LI solver]', e);
    } finally {
      running = false;
    }
  }

  let lastPath = location.pathname;
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      doneFor = '';
    }
    run(false);
  }, 1000);
})();
