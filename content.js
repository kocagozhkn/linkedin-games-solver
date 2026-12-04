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
      toastEl.onclick = () => { if (running) skipWait = true; else run(true); };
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
        num[i] = isNaN(v) ? -1 : v; // -1: gizli sayı ("?")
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
    // gizli sayılar (-1): görünmeyen numaralardan biri; hangisi olduğu yol sırasından anlaşılır
    const maxNum = num.filter((x) => x !== 0).length;
    const hidden = new Set();
    for (let k = 1; k <= maxNum; k++) if (!num.includes(k)) hidden.add(k);
    const start = num.indexOf(1);
    const end = num.indexOf(maxNum); // son sayı gizliyse -1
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
        if (deg === 1 && end >= 0 && u !== end && n - path.length > 1) return false;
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
        if (num[v] > 0 && num[v] !== nextNum) continue;
        if (num[v] === -1 && !hidden.has(nextNum)) continue;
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
      const r = await patchesPass(p, sol, attempt);
      if (r === 'done') return toast('Patches tamamlandı ✔');
      if (r !== 'ok') return toast('Patches hatası: ' + r);
      await sleep(700);
    }
    toast('Patches: bazı alanlar çizilemedi, tekrar denemek için tıkla.');
  }

  async function patchesPass(p, sol, attempt = 1) {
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
      // ilk tur: köşeden köşeye hücre hücre; sonraki turlar: düz iki noktalı sürükleme
      drags.push(attempt === 1 ? pts : [pts[0], pts[pts.length - 1]]);
    }
    if (!drags.length) return 'done';
    const log = (...a) => console.log('[LI solver][Patches]', ...a);
    const env = () => ({
      scrollY: Math.round(scrollY), innerW: innerWidth, innerH: innerHeight, dpr: devicePixelRatio,
      vv: visualViewport ? [Math.round(visualViewport.offsetTop), Math.round(visualViewport.height), visualViewport.scale] : null,
      board: (() => { const r = cellEl(0).parentElement.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width)]; })(),
    });
    log('tur', attempt, 'silinecek', drags.length - toDraw.length, 'çizilecek', toDraw.length, env());
    // önce yanlış alanları sil
    for (const d of drags.slice(0, drags.length - toDraw.length)) {
      await chrome.runtime.sendMessage({ type: 'drags', drags: [d] });
      await sleep(300);
    }
    // sonra her alanı ayrı çiz ve doğrula
    const ownerOf = (i) => {
      const lbl = cellEl(i)?.getAttribute('aria-label') || '';
      if (/in drawn region/i.test(lbl)) return i;
      const m = lbl.match(/in region with clue at row (\d+), column (\d+)/i);
      return m ? (+m[1] - 1) * S + (+m[2] - 1) : -1;
    };
    for (const rc of toDraw) {
      if (!cellEl(0)) return 'done';
      const clueIdx = p.clues[rc.k].idx;
      const startI = rc.top * S + rc.left, endI = (rc.top + rc.h - 1) * S + rc.left + rc.w - 1;
      // koordinatları çizimden hemen önce yeniden hesapla
      const a = center(startI), b = center(endI);
      const before = env();
      const r1 = await chrome.runtime.sendMessage({ type: 'drags', drags: [[a, b]] });
      await sleep(500);
      const ok = rc.cells.every((i) => ownerOf(i) === clueIdx);
      log(ok ? 'OK' : 'BAŞARISIZ', { rect: [rc.top, rc.left, rc.h, rc.w], clue: clueIdx, from: a, to: b,
        env: before, cdp: r1, owners: rc.cells.map(ownerOf), elAtStart: (() => {
          const e = document.elementFromPoint(a[0], a[1]); const c = e && e.closest('[data-cell-idx]');
          return c ? +c.dataset.cellIdx : (e ? e.tagName + '.' + String(e.className).slice(0, 30) : null);
        })(), expectStart: startI });
      if (!ok) {
        // ikinci deneme: hücre hücre yol
        const pts = [];
        for (let r = rc.top; r < rc.top + rc.h; r++) pts.push(center(r * S + rc.left));
        for (let c = rc.left + 1; c < rc.left + rc.w; c++) pts.push(center((rc.top + rc.h - 1) * S + c));
        if (pts.length === 1) pts.push([pts[0][0] + 4, pts[0][1] + 4]);
        await chrome.runtime.sendMessage({ type: 'drags', drags: [pts] });
        await sleep(500);
        log('yol ile tekrar:', rc.cells.every((i) => ownerOf(i) === clueIdx) ? 'OK' : 'BAŞARISIZ', rc.cells.map(ownerOf));
      }
      await sleep(250 + Math.random() * 250);
    }
    return 'ok';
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
  // Kareler: sayı {v} ya da joker {op, n} ("Multiply by 2", "Add 2", ...)
  const SB_OPS = {
    multiply: (v, n) => v * n, add: (v, n) => v + n,
    subtract: (v, n) => v - n, divide: (v, n) => (v % n === 0 ? v / n : null),
  };
  function readSumbreak() {
    return [...document.querySelectorAll('main [aria-label]')].map((e) => {
      const l = e.getAttribute('aria-label');
      let m = l.match(/^Number (\d+), row (\d+), column (\d+)$/i);
      if (m) return { t: { v: +m[1] }, r: +m[2] - 1, c: +m[3] - 1 };
      m = l.match(/^(Multiply|Add|Subtract|Divide)(?: by)? (\d+), row (\d+), column (\d+)$/i);
      if (m) return { t: { op: m[1].toLowerCase(), n: +m[2] }, r: +m[3] - 1, c: +m[4] - 1 };
      return null;
    }).filter(Boolean);
  }
  function sbMerge(a, b) {
    if (a.v != null && b.v != null) return a.v === b.v ? { v: 2 * a.v } : null;
    const [w, x] = a.op ? [a, b] : [b, a];
    if (!w.op || x.v == null) return null;
    const r = SB_OPS[w.op] ? SB_OPS[w.op](x.v, w.n) : null;
    return r == null ? null : { v: r };
  }

  async function playSumbreak() {
    const tiles = readSumbreak();
    if (!tiles.length) return toast('Sumbreak tahtası bulunamadı.');
    toast('Sumbreak çözülüyor…');
    const R = Math.max(...tiles.map((t) => t.r)) + 1, C = Math.max(...tiles.map((t) => t.c)) + 1;
    const g = new Array(R * C).fill(null);
    tiles.forEach((t) => (g[t.r * C + t.c] = t.t));
    const keyOf = () => g.map((x) => (!x ? '.' : x.op ? x.op[0] + x.n : x.v)).join(',');
    const seen = new Set(), moves = [];
    const deadline = Date.now() + 15000;
    const dfs = () => {
      const live = g.filter(Boolean);
      if (live.length === 1) return live[0].v != null;
      if (Date.now() > deadline) return false;
      const key = keyOf();
      if (seen.has(key)) return false;
      seen.add(key);
      for (let i = 0; i < g.length; i++) {
        if (!g[i]) continue;
        const r = Math.floor(i / C), c = i % C;
        for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= R || cc >= C) continue;
          const j = rr * C + cc;
          const a = g[i], b = g[j];
          if (!b) continue;
          const res = sbMerge(a, b);
          if (!res) continue;
          g[i] = null; g[j] = res; moves.push([i, j]);
          if (dfs()) return true;
          moves.pop(); g[i] = a; g[j] = b;
        }
      }
      return false;
    };
    if (!dfs()) return toast('Sumbreak çözümü bulunamadı.');
    const btn = (i) => [...document.querySelectorAll('main [aria-label]')].find((e) =>
      new RegExp(`^(Number|Multiply|Add|Subtract|Divide).*row ${Math.floor(i / C) + 1}, column ${(i % C) + 1}$`, 'i')
        .test(e.getAttribute('aria-label')));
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
  // Sadece gereken uzunluklardaki kelimelerle sözlük + önek kümesi kur
  function getWendDict(lens) {
    if (typeof WEND_WORDS === 'undefined') return null;
    const want = lens && lens.length ? new Set(lens) : null;
    const rank = new Map();
    WEND_WORDS.forEach((w, i) => {
      if ((!want || want.has(w.length)) && !rank.has(w)) rank.set(w, i);
    });
    const prefixes = new Set();
    for (const w of rank.keys()) for (let k = 1; k < w.length; k++) prefixes.add(w.slice(0, k));
    return { rank, prefixes };
  }

  async function playWend() {
    const cells = allCells();
    const n = cells.length, S = Math.round(Math.sqrt(n));
    if (!n || S * S !== n) return toast('Wend tahtası bulunamadı.');
    toast('Wend çözülüyor…');
    const letter = cells.map((c) => {
      const t = (c.innerText || '').trim().toUpperCase();
      return /^[A-Z]$/.test(t) ? t : '';
    });
    const tilesIdx = letter.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
    // kelime uzunlukları: önce tahtanın altındaki boş kelime kutularından, olmazsa "How to play" metninden
    let lens = [...document.querySelectorAll('[data-testid^="wend-word-list-slots-"]')]
      .map((e) => e.querySelectorAll('[data-testid^="wend-word-list-slot-"]').length).filter(Boolean);
    if (lens.reduce((a, b) => a + b, 0) !== tilesIdx.length) {
      const howTo = [...document.querySelectorAll('main p, main li')].map((e) => e.innerText).find((t) => /hidden words/i.test(t)) || '';
      lens = (howTo.split(/words/i)[1] || '').match(/\d+/g)?.map(Number) || [];
    }
    if (lens.reduce((a, b) => a + b, 0) !== tilesIdx.length) lens = [];
    const dict = getWendDict(lens);
    if (!dict) return toast('Wend kelime listesi yüklenmedi, sayfayı yenile.');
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
    const maxLen = lens.length ? Math.max(...lens) : 12;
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
      const guess = answer.split('\n')[0].replace(/["*.]/g, '').trim().slice(0, 80);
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
  // Satırlar ekrandaki (görsel) sıraya göre; oyun sürüklenen satırları DOM'da yerinden oynatmıyor
  const ccRows = () => [...document.querySelectorAll('.crossclimb__guess')]
    .sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y);
  const ccWord = (row) => [...row.querySelectorAll('input')]
    .map((i) => (i.value || '').toUpperCase().replace(/[^A-Z]/g, '')).join('');
  // Uç satırlar açıldıysa içlerinde kutu olur (kilit sınıfı kalsa bile)
  const ccEndsOpen = () => { const r = ccRows(); return !!r.length && r[0].querySelectorAll('input').length > 0; };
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
  // Orta satırları merdiven sırasına getir: satırları tutamacından birer basamak yukarı sürükle
  async function ccReorder(target) {
    if (!target) return;
    toast('Crossclimb: satırlar sıralanıyor…');
    const mids = () => ccRows().slice(1, -1);
    const words = () => mids().map(ccWord);
    for (let tries = 0; tries < 30; tries++) {
      if (ccEndsOpen()) return; // oyun sırayı kabul etti
      const cur = words();
      if (cur.join() === target.join() || cur.join() === target.slice().reverse().join()) return;
      const p = cur.findIndex((w, k) => w !== target[k]);
      const i = cur.indexOf(target[p], p + 1);
      if (p < 0 || i < 0) return;
      const rows = mids();
      const handle = (r) => r.querySelector('.crossclimb__guess-dragger') || r;
      const [hx, hy] = centerOf(handle(rows[i]));
      const prevY = centerOf(rows[i - 1])[1];
      const pitch = hy - prevY;
      const offs = [1.0, 1.3, 0.8, 1.6]; // bir üst satırın ~1 satır yukarısına bırak (denemeyle bulundu)
      const toY = Math.round(prevY - offs[tries % offs.length] * pitch);
      const pts = [];
      for (let k = 0; k <= 8; k++) pts.push([hx, Math.round(hy + ((toY - hy) * k) / 8)]);
      await chrome.runtime.sendMessage({ type: 'drags', drags: [pts] });
      await sleep(800);
    }
  }

  // Onarım için yaygın kelime sözlüğü (sıklık sırasına göre, ilk 60.000)
  const ccDict = (L) => (typeof WEND_WORDS === 'undefined' ? null
    : [...new Set(WEND_WORDS.slice(0, 60000).filter((w) => w.length === L))]);
  // Modele listeden seçtir; "NONE" derse ve liste kısaysa her adayı tek tek doğrulat
  async function ccPick(clue, options, L) {
    if (!options.length) return null;
    // kısa listelerde düşünme modu (daha isabetli, daha yavaş)
    const think = { thinking: options.length <= 12 };
    const txt = await askLLM(
      'You pick the word that best fits a crossword clue. Crossword clues often use double meanings and common phrases. Reply with ONLY that word, or NONE if no word in the list is a good answer.',
      `Clue: "${clue}"\nChoose the best ${L}-letter answer from this list: ${options.join(', ')}`, think);
    const w = (txt.match(/[A-Za-z]+/g) || []).map((x) => x.toUpperCase()).find((x) => options.includes(x));
    if (w) return w;
    if (options.length > 8) return null;
    for (const o of options) {
      const v = await askLLM(
        'You check crossword answers. Consider every meaning of the word, including uses in common phrases (e.g. phrasal verbs). Reply with ONLY YES or NO.',
        `Clue: "${clue}"\nCan "${o}" be the answer to this clue?`, { thinking: true });
      console.log('[LI solver][Crossclimb] doğrulama', clue, o, v);
      if (/^\s*yes/i.test(v)) return o;
    }
    return null;
  }

  // Bir satırın cevabı adaylarda yoksa: diğer satırlar için adaylardan, eksik satır için
  // sözlükten merdivene uyan kelimeleri bul ve modele "bu ipucuna hangisi uyar?" diye sor
  async function ccRepairOne(clues, cands, L) {
    if (typeof WEND_WORDS === 'undefined') return null;
    const dict = ccDict(L);
    const dictSet = new Set(WEND_WORDS.filter((w) => w.length === L));
    const pools = cands.map((c) => c.filter((w) => dictSet.has(w)).slice(0, 10));
    for (let bad = 0; bad < clues.length; bad++) {
      const others = pools.filter((_, k) => k !== bad);
      if (others.some((p) => !p.length)) continue;
      // diğer satırlar için aday kombinasyonları (en fazla birkaç yüz)
      const combos = [];
      const pick = [];
      const gen = (k) => {
        if (combos.length > 400) return;
        if (k === others.length) { if (new Set(pick).size === pick.length) combos.push(pick.slice()); return; }
        for (const w of others[k]) { pick.push(w); gen(k + 1); pick.pop(); }
      };
      gen(0);
      const options = new Map(); // kelime -> kombinasyon
      for (const combo of combos) {
        for (const w of dict) {
          if (options.has(w) || combo.includes(w)) continue;
          // w, kombinasyondaki en az bir kelimeye bir harf uzak olmalı (hızlı ön eleme)
          if (!combo.some((c) => oneApart(c, w))) continue;
          if (ladderOrder([...combo, w])) options.set(w, combo);
          if (options.size >= 40) break;
        }
        if (options.size >= 40) break;
      }
      if (!options.size) continue;
      const list = [...options.keys()];
      toast(`Crossclimb: "${clues[bad]}" için ${list.length} aday soruluyor…`);
      const w = await ccPick(clues[bad], list, L);
      if (w) {
        const combo = options.get(w);
        const out = [];
        let k = 0;
        for (let c = 0; c < clues.length; c++) out.push(c === bad ? w : combo[k++]);
        return out;
      }
    }
    return null;
  }

  // İki satır eksikse: diğerleri adaylardan, eksik iki satır sözlükten (merdivene bağlanan kelimeler);
  // sonra modele her eksik ipucu için listeden seçtir
  async function ccRepairTwo(clues, cands, L) {
    if (typeof WEND_WORDS === 'undefined') return null;
    const dict = ccDict(L);
    const dictSet = new Set(WEND_WORDS.filter((w) => w.length === L));
    const pools = cands.map((c) => c.filter((w) => dictSet.has(w)).slice(0, 3));
    // hızlı komşu bulma: "C_PE" gibi joker kalıplarla indeks
    const pat = new Map();
    for (const w of dict) for (let i = 0; i < L; i++) {
      const k = w.slice(0, i) + '_' + w.slice(i + 1);
      if (!pat.has(k)) pat.set(k, []);
      pat.get(k).push(w);
    }
    const nbrs = (w) => { const o = new Set(); for (let i = 0; i < L; i++) for (const x of pat.get(w.slice(0, i) + '_' + w.slice(i + 1)) || []) if (x !== w) o.add(x); return o; };
    const near = (set) => { const o = new Set(); for (const x of set) for (const y of nbrs(x)) if (!set.includes(y)) o.add(y); return [...o]; };
    // önce adayı hiç olmayan / zayıf satırları içeren çiftleri dene
    const weak = (k) => (cands[k].length ? 0 : 2) + (pools[k].length < 2 ? 1 : 0);
    const pairList = [];
    for (let a = 0; a < clues.length; a++) for (let b = a + 1; b < clues.length; b++) pairList.push([a, b]);
    pairList.sort((x, y) => (weak(y[0]) + weak(y[1])) - (weak(x[0]) + weak(x[1])));
    for (const [a, b] of pairList) {
      {
        const idx = clues.map((_, k) => k).filter((k) => k !== a && k !== b);
        if (idx.some((k) => !pools[k].length)) continue;
        const combos = [];
        const pick = [];
        const gen = (t) => {
          if (combos.length > 60) return;
          if (t === idx.length) { if (new Set(pick).size === pick.length) combos.push(pick.slice()); return; }
          for (const w of pools[idx[t]]) { pick.push(w); gen(t + 1); pick.pop(); }
        };
        gen(0);
        const pairs = []; // [wa, wb, combo]
        for (const combo of combos) {
          for (const w1 of near(combo)) {
            for (const w2 of near([...combo, w1])) {
              if (ladderOrder([...combo, w1, w2])) { pairs.push([w1, w2, combo], [w2, w1, combo]); }
              if (pairs.length > 3000) break;
            }
            if (pairs.length > 3000) break;
          }
          if (pairs.length > 3000) break;
        }
        if (!pairs.length) continue;
        const rk = new Map(dict.map((w, i) => [w, i]));
        const byFreq = (arr) => arr.sort((x, y) => (rk.get(x) ?? 1e9) - (rk.get(y) ?? 1e9));
        const optsA = byFreq([...new Set(pairs.map((p) => p[0]))]).slice(0, 80);
        toast(`Crossclimb: "${clues[a]}" için ${optsA.length} aday soruluyor…`);
        const wa = await ccPick(clues[a], optsA, L);
        if (!wa) continue;
        const rest = pairs.filter((p) => p[0] === wa);
        const optsB = byFreq([...new Set(rest.map((p) => p[1]))]).slice(0, 80);
        const wb = await ccPick(clues[b], optsB, L);
        if (!wb) continue;
        const combo = rest.find((p) => p[1] === wb)[2];
        const out = [];
        let t = 0;
        for (let k = 0; k < clues.length; k++) out.push(k === a ? wa : k === b ? wb : combo[t++]);
        console.log('[LI solver][Crossclimb] iki satır onarıldı', a, b, out);
        return out;
      }
    }
    return null;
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
    // 2) Her ipucu için modelden ayrı ayrı aday listesi al (tek ipucuna odaklanınca daha isabetli)
    const dictL = typeof WEND_WORDS !== 'undefined' ? new Set(WEND_WORDS.filter((w) => w.length === L)) : null;
    const clean = (arr) => [...new Set((Array.isArray(arr) ? arr : [])
      .map((w) => String(w).toUpperCase().replace(/[^A-Z]/g, ''))
      .filter((w) => w.length === L && (!dictL || dictL.has(w))))];
    const cands = [];
    for (let k = 0; k < clues.length; k++) {
      toast(`Crossclimb: ${k + 1}/${clues.length}. ipucu için adaylar soruluyor…`);
      const txt = await askLLM(
        `You solve crossword clues. Every answer has EXACTLY ${L} letters. Reply with ONLY a JSON array of uppercase words.`,
        `Clue: "${clues[k]}"\nGive up to 10 different English words of EXACTLY ${L} letters that could answer this clue, best first.`
      );
      let list = clean(parseJSON(txt) || txt.match(/[A-Za-z]+/g));
      if (list.length < 3) { // çok az geçerli aday: bir kez daha, daha serbest iste
        const txt2 = await askLLM(
          `Reply with ONLY a JSON array of uppercase ${L}-letter English words.`,
          `List 15 common ${L}-letter English words related to: "${clues[k]}". Count the letters carefully: exactly ${L}.`
        );
        list = [...new Set([...list, ...clean(parseJSON(txt2) || txt2.match(/[A-Za-z]+/g))])];
      }
      cands.push(list);
    }
    console.log('[LI solver][Crossclimb] adaylar', JSON.stringify(cands));
    // adaylardan merdiven kuran bir kombinasyon ara (her ipucunda listedeki sıraya öncelik ver)
    let words = null;
    {
      const pick = [];
      const search = (i) => {
        if (i === cands.length) return new Set(pick).size === pick.length && !!ladderOrder(pick);
        for (const w of cands[i]) { pick.push(w); if (search(i + 1)) return true; pick.pop(); }
        return false;
      };
      if (cands.every((c) => c.length) && search(0)) words = pick.slice();
    }
    // tutmazsa: bir satırı sözlükten onar
    if (!words) words = await ccRepairOne(clues, cands, L);
    if (!words) words = await ccRepairTwo(clues, cands, L);
    console.log('[LI solver][Crossclimb] sonuç', JSON.stringify(words));
    if (!words) return toast('Crossclimb: LLM geçerli bir merdiven bulamadı.');
    // 3) kelimeleri yaz
    for (let i = 0; i < middle.length; i++) {
      if (ccWord(middle[i]) === words[i]) continue;
      await ccClickRow(middle[i]);
      await realSteps([{ text: words[i], wait: 400 }]);
    }
    await sleep(2000); // otomatik sıralama ve uçların açılması
    if (!ccEndsOpen()) await ccReorder(ladderOrder(words));
    await sleep(1000);
    // 4) üst ve alt satır
    const all = ccRows();
    const top = all[0], bottom = all[all.length - 1];
    if (!ccEndsOpen()) {
      return toast('Crossclimb: orta satırlar kabul edilmedi, kelimeler: ' + words.join(', '));
    }
    const firstMid = ccWord(all[1]), lastMid = ccWord(all[all.length - 2]);
    await ccClickRow(top);
    const endClue = ccClue();
    let ends = null, feedback = '';
    for (let t = 1; t <= 4 && !ends; t++) {
      toast(`Crossclimb: uç satırlar için LLM düşünüyor (deneme ${t})…`);
      const txt = await askLLM(
        'You solve LinkedIn Crossclimb word ladders. Reply with ONLY JSON like {"top":"WORD","bottom":"WORD"}.',
        `Clue for the top and bottom rows together: "${endClue}".\n` +
        `TOP must be a ${L}-letter word differing by exactly one letter from ${firstMid}.\n` +
        `BOTTOM must be a ${L}-letter word differing by exactly one letter from ${lastMid}.` + feedback,
        { thinking: false }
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
  let skipWait = false;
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
    if (!force && /[?&]solver=off/.test(location.search)) {
      if (doneFor !== key_) toast('Otomatik çözüm kapalı (solver=off). Başlatmak için tıkla.');
      doneFor = key_;
      return;
    }
    prepareBoard();
    if (!boardReady(type)) return;
    running = true;
    doneFor = key_;
    try {
      await sleep(800); // tahtanın tam yüklenmesi için
      // Ayarlardaki bekleme süresi (varsayılan 60 sn, ±%15 rastgele). Kutuya tıklamak beklemeyi atlar.
      if (!force) {
        let delay = 60;
        try { delay = (await chrome.storage.local.get({ startDelay: 60 })).startDelay; } catch {}
        delay = Math.round(delay * (0.85 + Math.random() * 0.3));
        skipWait = false;
        for (let t = delay; t > 0 && !skipWait; t--) {
          if (gameType() !== type) return; // sayfadan çıkıldı
          toast(`${t} sn sonra çözülecek (hemen başlatmak için tıkla)`);
          await sleep(1000);
        }
      }
      prepareBoard();
      const play = {
        zip: playZip, patches: playPatches, queens: playQueens, tango: playTango,
        'mini-sudoku': playSudoku, sumbreak: playSumbreak, wend: playWend,
        crossclimb: playCrossclimb, pinpoint: playPinpoint,
      }[type];
      // Gerçek fare/klavye gereken oyunlarda debugger'ı baştan aç, oyun bitene kadar açık tut
      const needsCDP = ['patches', 'queens', 'tango', 'crossclimb', 'pinpoint'].includes(type);
      if (needsCDP) await chrome.runtime.sendMessage({ type: 'attach' });
      try {
        await play();
      } finally {
        if (needsCDP) await chrome.runtime.sendMessage({ type: 'detach' });
      }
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
