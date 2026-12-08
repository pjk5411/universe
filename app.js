/* ============================================================
   박재국 과학 유니버스 · app.js
   데이터 구동형: data/graph.json 만 고치면 지도가 다시 그려집니다.
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const isMobile = () => window.matchMedia('(max-width: 860px)').matches;
  const isStacked = () => window.matchMedia('(min-width: 861px) and (max-width: 1299px)').matches;

  /* ---------- constants ---------- */
  const COLS = { matter: 118, force: 306, em: 500, wave: 692, emergence: 880 };
  const ICON_PATHS = {
    matter: '<circle cx="6" cy="6" r="1.5" fill="currentColor" stroke="none"/><ellipse cx="6" cy="6" rx="5.2" ry="2.1"/><ellipse cx="6" cy="6" rx="5.2" ry="2.1" transform="rotate(60 6 6)"/>',
    force: '<path d="M2.2 9.8 9.4 2.6"/><path d="M9.4 2.6H6.6M9.4 2.6v2.8"/>',
    em: '<path d="M7.2 1.2 3.1 6.6h2.6L4.8 10.8 8.9 5.4H6.3z" fill="currentColor" stroke="none"/>',
    wave: '<path d="M1 6.2c1.4-3 2.9-3 4.3 0s2.9 3 4.3 0"/><path d="M1 9.2c1.4-3 2.9-3 4.3 0s2.9 3 4.3 0" opacity=".45"/>',
    emergence: '<path d="M6.2 1.2c2 2.7 3.1 4.1 3.1 6a3.1 3.1 0 0 1-6.2 0c0-1.1.5-2.1 1.4-3.1.3 1 .8 1.6 1.5 1.7-.3-1.7.1-3.2.2-4.6z"/>',
    meta: '<circle cx="6" cy="6" r="4.3"/><path d="m9.4 9.4 1.9 1.9" stroke-linecap="round"/>'
  };
  const NAV = {
    ko: ['지도', '5박자 탐구', '작업실'],
    en: ['Map', 'Five beats', 'Workroom']
  };
  const INQ_SUB = {
    ko: '관찰 → 질문 → 가설 → 실험 → 모델',
    en: 'observe → ask → hypothesise → test → model'
  };
  const META_PILLAR = { id: 'meta', icon: '🔍', ko: '탐구', en: 'Inquiry', color: '#ffc27a' };

  /* ---------- state ---------- */
  let D = null;
  const P = {};
  const N = {};
  const G = {};
  let EDGES = [];
  const S = { lang: 'ko', lens: 'all', grade: 'all', sel: null };
  let litSet = new Set();
  let sheetTimer = null;

  const t = (k) => D.ui[S.lang][k];
  const pick = (o, base) => (o[base + '_' + S.lang] != null ? o[base + '_' + S.lang] : o[base + '_ko']);
  const label = (n) => (S.lang === 'ko' ? (n.short_ko || n.ko) : (n.short_en || n.en));
  const nx = (n) => COLS[n.pillar] + (n.dx || 0);
  const ny = (n) => 505 - (n.depth || 0) * 420;

  function iconSvg(pillarId, size, color) {
    const path = ICON_PATHS[pillarId] || ICON_PATHS.meta;
    return `<svg width="${size}" height="${size}" viewBox="0 0 12 12" fill="none" stroke="${color}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" style="color:${color};vertical-align:-2px" aria-hidden="true">${path}</svg>`;
  }

  /* ---------- boot ---------- */
  const errBox = $('#loadError');
  fetch('data/graph.json', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((data) => { D = data; boot(); })
    .catch((e) => {
      errBox.textContent = (S.lang === 'ko')
        ? '데이터(data/graph.json)를 불러오지 못했습니다. 파일을 직접 열었다면 웹 서버로 열어 주세요 — 예: python3 -m http.server (' + e.message + ')'
        : 'Could not load data/graph.json. Open the folder through a web server, e.g. python3 -m http.server (' + e.message + ')';
      errBox.classList.add('show');
    });

  function boot() {
    D.nodes.forEach((n) => { N[n.id] = n; });
    D.pillars.forEach((p) => { P[p.id] = p; });
    D.grades.forEach((g) => { G[g.id] = g; });
    EDGES = D.edges.slice();
    S.lang = D.defaults.lang || 'ko';
    S.lens = D.defaults.lens || 'all';
    S.grade = D.defaults.grade || 'all';
    S.sel = N[D.defaults.selected] ? D.defaults.selected : D.nodes[0].id;

    // query overrides (?node=friction&lang=en)
    const q = new URLSearchParams(location.search);
    if (q.get('node') && N[q.get('node')]) S.sel = q.get('node');
    if (q.get('lang') === 'en' || q.get('lang') === 'ko') S.lang = q.get('lang');

    makeStars();
    renderChrome();
    renderControls();
    buildMap();
    renderDock();
    renderAll();
    selectNode(S.sel);
    bind();
  }

  /* ---------- stars ---------- */
  function makeStars() {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let html = '';
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 100, y = rnd() * 100, r = rnd() < 0.82 ? 1 : 1.6;
      html += `<span class="star" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;width:${r}px;height:${r}px;opacity:${(0.12 + rnd() * 0.5).toFixed(2)}"></span>`;
    }
    $('#stars').innerHTML = html;
  }

  /* ---------- static chrome (localised) ---------- */
  function renderChrome() {
    document.documentElement.lang = S.lang;
    document.title = S.lang === 'ko' ? '박재국 과학 유니버스 · Science Universe' : 'Science Universe · 박재국';
    $('#eyebrow').textContent = D.meta.eyebrow;
    $('#h1').firstChild.nodeValue = D.meta['h1_' + S.lang] || D.meta.h1_ko;
    $('#h1sub').textContent = D.meta['h1sub_' + S.lang] || '';
    $('#tagline').textContent = pick(D.meta, 'tagline');
    $('#lensLabel').innerHTML = `${esc(t('lensLabel'))} <b>${esc(t('lensLabelStrong'))}</b>`;
    $('#courseLabel').innerHTML = `${esc(t('courseLabel'))} <b>${esc(t('courseLabelStrong'))}</b>`;
    $('#coursehint').textContent = t('courseHint');
    $('#mapMicro').textContent = t('mapMicro');
    $('#litWord').textContent = t('lit');
    $('#legExplore').textContent = t('legExplore');
    $('#legReady').textContent = t('legReady');
    $('#railUp').textContent = t('railUp');
    $('#railUpSub').textContent = t('railUpSub');
    $('#railDown').textContent = t('railDown');
    $('#railDownSub').textContent = t('railDownSub');
    $('#dockHead').textContent = t('dockHead');
    $('#dockMeta').textContent = t('dockMeta');
    $('#footLeft').textContent = D.meta.footLeft;
    $('#footRight').textContent = pick(D.meta, 'footRight');
    $('#sheetHint').textContent = t('sheetHint');
    $('#sheetClose').setAttribute('aria-label', t('closeLbl'));
    $('#sheet').setAttribute('aria-label', t('sheetHint'));
    $('#emptyMsg').textContent = t('emptyMsg');
    $('#emptyBtn').textContent = t('emptyBtn');
    $('#lang').setAttribute('aria-label', t('langAria'));
    $('#map').setAttribute('aria-label', t('mapAria'));
    $$('#nav a').forEach((a, i) => { a.textContent = NAV[S.lang][i]; });
    $$('#lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === S.lang));
    $('#eyebrow').style.letterSpacing = '';
  }

  /* ---------- controls ---------- */
  function renderControls() {
    $('#lenses').innerHTML = D.lenses.map((l) =>
      `<button type="button" class="lens${l.id === S.lens ? ' on' : ''}" data-lens="${esc(l.id)}" aria-pressed="${l.id === S.lens}"><em>${l.icon}</em>${esc(l[S.lang])}</button>`
    ).join('');
    $('#grades').innerHTML = D.grades.map((g) =>
      `<button type="button" class="grade${g.id === S.grade ? ' on' : ''}" data-grade="${esc(g.id)}" aria-pressed="${g.id === S.grade}">${g.icon ? `<span>${g.icon}</span>` : ''}${esc(g[S.lang])}</button>`
    ).join('');
  }

  /* ---------- map ---------- */
  function nodeMarkup(n) {
    const x = nx(n), y = ny(n);
    const ly = y > 468 ? -15 : 20;
    const sim = n.status === 'ready';
    return `<g class="node ${sim ? 'hasSim' : ''}" data-id="${esc(n.id)}" transform="translate(${x},${y})" style="--nc:${P[n.pillar].color}" tabindex="0" role="button" aria-label="${esc(n.ko)}">
      <circle class="halo" r="22" cx="0" cy="0"/>
      <circle class="ring" r="11" cx="0" cy="0" stroke-dasharray="2 3"/>
      <circle class="core" r="4.6" cx="0" cy="0"/>
      ${sim ? '<text class="spark badgeStar" x="9" y="-7" text-anchor="middle">✨</text>' : ''}
      <g class="lab" transform="translate(0,${ly})">
        <rect class="labelbg" x="-40" y="-11" width="80" height="16" rx="8" opacity="0"/>
        <text class="nlabel" x="0" y="0" text-anchor="middle">${esc(label(n))}</text>
      </g>
    </g>`;
  }

  function edgePath(a, b) {
    const x1 = nx(a), y1 = ny(a), x2 = nx(b), y2 = ny(b);
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.1;
    const my = (y1 + y2) / 2 - (x2 - x1) * 0.1;
    return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  }

  function buildMap() {
    const svg = $('#map');
    let h = `<defs>
      <linearGradient id="litEdge" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#7db4ff"/><stop offset=".55" stop-color="#b99bff"/><stop offset="1" stop-color="#ffc27a"/>
      </linearGradient>
      <filter id="edgeGlow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>`;

    // pillars (columns + foot labels)
    D.pillars.forEach((p, i) => {
      const x = COLS[p.id];
      const count = D.nodes.filter((n) => n.pillar === p.id).length;
      h += `<g class="pillarRow" data-pillar="${esc(p.id)}">
        <line class="column" x1="${x}" y1="66" x2="${x}" y2="516"/>
        <text class="colnum" x="${x}" y="54" text-anchor="middle">0${i + 1}</text>
        <g class="picon" transform="translate(0,534)" fill="none" stroke="${p.color}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[p.id]}</g>
        <text class="pillarName" x="${x + 6}" y="545" text-anchor="middle">${esc(p.ko)}</text>
        <text class="pillarEn" x="${x}" y="557" text-anchor="middle">${esc(p.en)}</text>
      </g>`;
    });

    // edges (선행 → 후속)
    EDGES.forEach(([a, b, kind]) => {
      h += `<path class="edge${kind === 'dash' ? ' dash' : ''}" data-a="${esc(a)}" data-b="${esc(b)}" d="${edgePath(N[a], N[b])}"/>`;
    });

    // nodes
    D.nodes.filter((n) => n.pillar !== 'meta').forEach((n) => { h += nodeMarkup(n); });

    // inquiry hub
    h += `<g class="hub">
      <line x1="42" y1="505" x2="920" y2="505" stroke="rgba(255,194,122,.14)" stroke-width="1" stroke-dasharray="2 6"/>
      <g class="hubnode" data-id="inquiry" transform="translate(500,505)" tabindex="0" role="button" aria-label="${esc(t('sheetHint'))}">
        <g class="hwrap">
          <rect class="hrect" x="-186" y="-13" width="372" height="26" rx="13" fill="rgba(18,26,44,.95)" stroke="rgba(255,194,122,.26)"/>
          <g transform="translate(-168,-6)" fill="none" stroke="#ffc27a" stroke-width="1.1"><circle cx="6" cy="6" r="4.3"/><path d="m9.4 9.4 1.9 1.9" stroke-linecap="round"/></g>
          <text class="hubTitle" x="-148" y="4" font-size="10.2" fill="#dbe4f7">${esc(N.inquiry.ko)}</text>
          <text class="hubSub" x="-74" y="4" font-size="8.2" fill="#7d8aa5">${esc(INQ_SUB.ko)}</text>
          <text x="168" y="4.5" font-size="9.5" fill="#ffc27a" text-anchor="middle">✨</text>
        </g>
      </g>
    </g>`;

    svg.innerHTML = h;
    layoutLabels();
    placePillarIcons();
  }

  /* label placement: 아래 → 위 → 오른쪽 → 왼쪽 순으로 겹치지 않는 자리를 고른다 */
  function layoutLabels() {
    const nodes = $$('.node', $('#map'));
    const boxes = [];
    const cores = [];
    const hubBox = { x1: 306, y1: 488, x2: 694, y2: 522 };
    const items = nodes.map((g) => {
      const n = N[g.dataset.id];
      const txt = $('.nlabel', g);
      let w = 0;
      try { w = txt.getBBox().width; } catch (e) { w = 0; }
      if (!w) w = txt.textContent.length * 9;
      return { g, txt, n, w, x: nx(n), y: ny(n) };
    });
    items.forEach((it) => cores.push({ x: it.x, y: it.y }));

    const hits = (b, pad) => boxes.some((o) => b.x1 < o.x2 + pad && o.x1 < b.x2 + pad && b.y1 < o.y2 + pad && o.y1 < b.y2 + pad)
      || (b.x1 < hubBox.x2 && hubBox.x1 < b.x2 && b.y1 < hubBox.y2 && hubBox.y1 < b.y2);

    // 큰 라벨부터 자리 잡기 (빽빽한 곳에서 긴 이름이 먼저 자리 확보)
    const order = items.slice().sort((a, b) => b.w - a.w);
    const chosen = {};
    order.forEach((it) => {
      const cands = [
        { dx: 0, dy: 20, anchor: 'middle' },
        { dx: 0, dy: -15, anchor: 'middle' },
        { dx: 12, dy: 4, anchor: 'start' },
        { dx: -12, dy: 4, anchor: 'end' },
        { dx: 0, dy: 34, anchor: 'middle' },
        { dx: 0, dy: -29, anchor: 'middle' }
      ];
      let best = null;
      for (const c of cands) {
        const box = boxFor(it, c);
        if (!hits(box, 2) && !onCore(it, box, cores)) { best = { c, box }; break; }
      }
      if (!best) { best = { c: cands[0], box: boxFor(it, cands[0]) }; }
      chosen[it.n.id] = best.c;
      boxes.push(best.box);
    });

    items.forEach((it) => {
      const c = chosen[it.n.id] || { dx: 0, dy: 20, anchor: 'middle' };
      const lab = $('.lab', it.g);
      const rect = $('.labelbg', it.g);
      if (lab) lab.setAttribute('transform', `translate(${c.dx},${c.dy})`);
      if (it.txt) it.txt.setAttribute('text-anchor', c.anchor);
      if (rect) {
        const bw = it.w + (c.anchor === 'middle' ? 14 : 8);
        rect.setAttribute('width', bw.toFixed(1));
        rect.setAttribute('x', (c.anchor === 'middle' ? -bw / 2 : c.anchor === 'start' ? -4 : -bw + 4).toFixed(1));
      }
    });
  }

  function boxFor(it, c) {
    const h = 11;
    let x1, x2;
    if (c.anchor === 'middle') { x1 = it.x + c.dx - it.w / 2; x2 = it.x + c.dx + it.w / 2; }
    else if (c.anchor === 'start') { x1 = it.x + c.dx; x2 = x1 + it.w; }
    else { x2 = it.x + c.dx; x1 = x2 - it.w; }
    return { x1, y1: it.y + c.dy - 9, x2, y2: it.y + c.dy + 3 };
  }

  function onCore(it, box, cores) {
    return cores.some((p) => box.x1 - 7 < p.x && p.x < box.x2 + 7 && box.y1 - 7 < p.y && p.y < box.y2 + 7 && (Math.abs(p.x - it.x) + Math.abs(p.y - it.y)) > 1);
  }

  function placePillarIcons() {
    $$('.pillarRow', $('#map')).forEach((row) => {
      const name = $('.pillarName', row), ic = $('.picon', row);
      if (!name || !ic) return;
      let w = 0;
      try { w = name.getBBox().width; } catch (e) { w = 0; }
      const x = parseFloat(name.getAttribute('x'));
      ic.setAttribute('transform', `translate(${(x - w / 2 - 14).toFixed(1)},534)`);
    });
  }

  /* ---------- neighbours (선행 / 후속) ---------- */
  function neighbours(id) {
    const n = N[id];
    if (n.detail && (n.detail.prev || n.detail.next)) {
      return { prev: n.detail.prev || [], next: n.detail.next || [] };
    }
    const prev = EDGES.filter((e) => e[1] === id).map((e) => e[0]);
    const next = EDGES.filter((e) => e[0] === id).map((e) => e[1]);
    return { prev, next };
  }
  function walkOrder(id) {
    const { prev, next } = neighbours(id);
    return Array.from(new Set(prev.concat(next))).filter((x) => N[x]);
  }

  /* ---------- detail panel ---------- */
  function detailHtml(n) {
    const p = P[n.pillar] || META_PILLAR;
    const d = n.detail;
    const beats = t('beats');
    const { prev, next } = neighbours(n.id);
    const order = walkOrder(n.id);
    const idx = D.nodes.findIndex((x) => x.id === n.id) + 1;
    const gradeLabel = G[n.grade] ? G[n.grade][S.lang] : n.grade;
    const lensTags = (n.lens || []).map((lid) => {
      const l = D.lenses.find((x) => x.id === lid);
      return l ? `<span>${l.icon} ${esc(l[S.lang])}</span>` : '';
    }).join('<span class="sep"></span>');

    const chip = (id) => {
      const c = N[id];
      const cp = P[c.pillar] || META_PILLAR;
      return `<button type="button" class="chip" data-goto="${esc(id)}"><i style="background:${cp.color}"></i>${esc(label(c))}</button>`;
    };
    const groups = [];
    if (prev.length) groups.push(`<div class="chipgroup"><span class="cglabel">${esc(t('prevLbl'))}</span><div class="chips">${prev.map(chip).join('')}</div></div>`);
    if (next.length) {
      const lbl = n.id === 'inquiry' ? t('doorLbl') : t('nextLbl');
      groups.push(`<div class="chipgroup"><span class="cglabel">${esc(lbl)}</span><div class="chips">${next.map(chip).join('')}</div></div>`);
    }
    const linkHtml = n.link
      ? `<a class="beatlink${n.link_kind === 'ghost' ? ' ghost' : ''}" href="${esc(n.link)}" target="_blank" rel="noopener">${n.link_kind === 'ghost' ? '' : '▶ '}${esc(pick(n, 'link'))} ↗</a>`
      : '';

    return `
      <div class="insTop">
        <span class="micro">${esc(t('selHdr'))}</span>
        <span class="pill">${iconSvg(p.id, 11, p.color)} ${esc(p[S.lang])}</span>
      </div>
      <h2 class="insTitle">${esc(n[S.lang])}</h2>
      <div class="insEn">${esc(S.lang === 'ko' ? n.en : n.ko)}</div>
      <div class="insMeta">
        <span>${esc(gradeLabel)}</span><span class="sep"></span>
        <span class="warn ${n.status === 'ready' ? 'ready' : ''}">${esc(t(n.status))}</span>
        ${lensTags ? '<span class="sep"></span>' + lensTags : ''}
      </div>
      <ol class="beats">
        <li class="beat"><span class="no">①</span><div><b>${esc(beats[0])}</b><p>${esc(pick(d, 'b1'))}</p></div></li>
        <li class="beat"><span class="no">②</span><div><b>${esc(beats[1])}</b><p>${esc(pick(d, 'b2'))}</p></div></li>
        <li class="beat"><span class="no">③</span><div><b>${esc(beats[2])}</b><p>${esc(pick(d, 'b3'))}</p>${linkHtml}</div></li>
        <li class="beat"><span class="no">④</span><div><b>${esc(beats[3])}</b>
          <div class="sight"><span>${esc(t('sightIn'))}</span><p>${esc(pick(d, 'b4in'))}</p></div>
          <div class="sight up"><span>${esc(t('sightOut'))}</span><p>${esc(pick(d, 'b4out'))}</p></div>
        </div></li>
      </ol>
      <div class="nextbeat">
        <div class="nbhead"><span class="no">⑤</span><b>${esc(beats[4])}</b></div>
        <div class="chipgroups">${groups.join('') || `<p>${esc(t('tapHint'))}</p>`}</div>
      </div>
      <div class="insFoot">
        <span>${esc(t('navHint'))}</span>
        <span>${t('nodeWord')} ${String(idx).padStart(2, '0')} / ${String(D.nodes.length).padStart(2, '0')}</span>
        <span class="navbtns">
          <button type="button" class="navbtn" data-walk="-1" aria-label="prev" ${order.length ? '' : 'disabled'}>←</button>
          <button type="button" class="navbtn" data-walk="1" aria-label="next" ${order.length ? '' : 'disabled'}>→</button>
        </span>
      </div>`;
  }

  function renderPanel(scroll) {
    const html = detailHtml(N[S.sel]);
    const ins = $('#inspector');
    ins.innerHTML = html;
    $('#sheetBody').innerHTML = html;
    if (scroll && !isMobile()) ins.scrollTop = 0;
    const b = $('.beats', ins);
    if (b) b.classList.toggle('scrollable', b.scrollHeight > b.clientHeight + 2);
  }

  /* ---------- journey (mobile) ---------- */
  function renderJourney() {
    const lens = D.lenses.find((l) => l.id === S.lens);
    const rows = D.nodes.filter((n) => n.pillar !== 'meta')
      .slice().sort((a, b) => (a.depth || 0) - (b.depth || 0));
    const meta = D.nodes.filter((n) => n.pillar === 'meta');
    const order = rows.concat(meta);

    const pillars = D.pillars.map((p) =>
      `<span class="jpillar"><i style="background:${p.color}"></i>${esc(p[S.lang])} <b>${D.nodes.filter((n) => n.pillar === p.id).length}</b></span>`
    ).join('');

    const items = order.map((n) => {
      const p = P[n.pillar] || META_PILLAR;
      const lit = litSet.has(n.id);
      const sel = n.id === S.sel;
      return `<button type="button" class="jitem${lit ? ' lit' : ' dim'}${sel ? ' sel' : ''}" data-id="${esc(n.id)}" style="--nc:${p.color}">
        <span class="jdot"></span>
        <span><b>${esc(n[S.lang])}</b><small>${esc(p[S.lang])} · ${esc(pick(n, 'hook'))}</small></span>
        <span class="jid">${String(D.nodes.findIndex((x) => x.id === n.id) + 1).padStart(2, '0')}</span>
      </button>`;
    }).join('');

    const chain = (lens.ids || []).map((id) => N[id] ? label(N[id]) : '').filter(Boolean).join(' → ');
    const coda = chain ? `<div class="jcoda">${esc(chain)}</div>` : `<div class="jcoda">${esc(t('tapHint'))}</div>`;

    $('#journey').innerHTML = `
      <div class="jhead"><span>${esc(t('journeyHead'))} · ${esc(lens[S.lang])}</span><b>${litSet.size} / ${D.nodes.length}</b></div>
      <div class="jaxis">${esc(t('journeyAxis'))}</div>
      <div class="jpillars">${pillars}</div>
      <div class="jlist">${items}</div>
      ${coda}`;
  }

  /* ---------- dock ---------- */
  function renderDock() {
    $('#dock').innerHTML = D.dock.map((d) => `
      <a class="dcard" href="${esc(d.url)}" target="_blank" rel="noopener">
        <div class="dtop"><span class="dicon">${d.icon}</span><span class="dtag">${esc(d.tag)}</span></div>
        <h3>${esc(d[S.lang] || d.ko)}</h3>
        <p>${esc(pick(d, 'desc'))}</p>
        <div class="dfoot"><span>${esc(S.lang === 'ko' ? d.en : d.ko)}</span><span class="arr">↗</span></div>
      </a>`).join('');
  }

  /* ---------- filtering ---------- */
  function computeLit() {
    const lens = D.lenses.find((l) => l.id === S.lens);
    const lensAll = !lens || S.lens === 'all' || !lens.ids.length;
    const set = new Set();
    D.nodes.forEach((n) => {
      const lensOk = lensAll || lens.ids.indexOf(n.id) >= 0;
      const gradeOk = S.grade === 'all' || n.grade === S.grade || n.grade === 'all';
      if (lensOk && gradeOk) set.add(n.id);
    });
    return set;
  }

  function renderAll() {
    litSet = computeLit();
    const lens = D.lenses.find((l) => l.id === S.lens) || D.lenses[0];
    const lensIdx = D.lenses.findIndex((l) => l.id === lens.id) + 1;
    const grade = G[S.grade];
    const gradeSuffix = S.grade === 'all' ? '' : ' · ' + grade[S.lang];

    // nodes
    $$('.node', $('#map')).forEach((g) => {
      const id = g.dataset.id;
      g.classList.toggle('lit', litSet.has(id));
      g.classList.toggle('dim', !litSet.has(id));
      g.classList.toggle('sel', id === S.sel);
    });
    const hub = $('.hubnode', $('#map'));
    if (hub) {
      hub.classList.toggle('lit', litSet.has('inquiry'));
      hub.classList.toggle('dim', !litSet.has('inquiry'));
      hub.classList.toggle('sel', S.sel === 'inquiry');
    }

    // edges
    const soft = litSet.size >= 10;
    $$('.edge', $('#map')).forEach((p) => {
      const on = litSet.size > 0 && litSet.has(p.dataset.a) && litSet.has(p.dataset.b);
      p.classList.toggle('lit', on);
      p.classList.toggle('soft', on && soft);
      p.classList.toggle('faded', !on);
    });

    // counts
    $('#litcount').textContent = String(litSet.size);
    const note = `${litSet.size} ${t('lit')}${gradeSuffix}`;
    $('#lensnote').textContent = note;
    $('#lensnote').style.color = litSet.size ? '' : 'var(--amber)';

    // map header
    $('#maptitleIcon').textContent = lens.icon;
    $('#maptitle').textContent = pick(lens, 'maptitle') + gradeSuffix;

    // lens note
    $('#lensNoteKey').textContent = `${t('lensNote')} · 0${lensIdx} / 0${D.lenses.length}`;
    $('#lensNoteTitle').textContent = pick(lens, 'title');
    const cntTpl = litSet.size === 1 ? t('lensCountOne') : t('lensCount');
    $('#lensNoteSub').textContent = litSet.size
      ? cntTpl.replace('{n}', litSet.size) + gradeSuffix
      : t('emptyMsg');

    // empty state
    $('#emptyState').hidden = litSet.size !== 0;

    renderJourney();
  }

  /* ---------- selection ---------- */
  function selectNode(id, opts) {
    if (!N[id]) return;
    S.sel = id;
    $$('.node', $('#map')).forEach((g) => g.classList.toggle('sel', g.dataset.id === id));
    const hub = $('.hubnode', $('#map'));
    if (hub) hub.classList.toggle('sel', id === 'inquiry');
    $$('.jitem').forEach((b) => b.classList.toggle('sel', b.dataset.id === id));
    renderPanel(true);
    if (opts && opts.openSheet) {
      if (isMobile()) openSheet();
      else if (isStacked()) $('#inspector').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* 필터 결과에 선택 노드가 없으면 그 필터의 첫 노드로 옮겨 간다 */
  function ensureSel() {
    if (!litSet.size || litSet.has(S.sel)) return;
    const l = D.lenses.find((x) => x.id === S.lens);
    const first = (l && l.ids.find((id) => litSet.has(id))) || Array.from(litSet)[0];
    if (first) selectNode(first);
  }

  /* 모바일: 필터를 바꾼 뒤 고른 노드가 화면 밖이면 그 자리로 데려간다 */
  function revealSel() {
    if (!isMobile()) return;
    const el = $('.jitem.sel');
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function step(dir) {
    const order = walkOrder(S.sel);
    if (!order.length) return;
    const { next } = neighbours(S.sel);
    const list = next.length ? next.concat(order.filter((x) => next.indexOf(x) < 0)) : order;
    const cur = list.indexOf(S.sel);
    const target = cur < 0
      ? (dir > 0 ? list[0] : list[list.length - 1])
      : list[(cur + dir + list.length) % list.length];
    selectNode(target, { openSheet: true });
  }

  /* ---------- sheet ---------- */
  function openSheet() {
    const sh = $('#sheet'), bd = $('#sheetBackdrop');
    sh.hidden = false; bd.hidden = false;
    clearTimeout(sheetTimer);
    requestAnimationFrame(() => sh.classList.add('open'));
    $('.sheetBody', sh).scrollTop = 0;
    document.body.dataset.locked = '1';
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    const sh = $('#sheet'), bd = $('#sheetBackdrop');
    sh.classList.remove('open');
    sheetTimer = setTimeout(() => {
      sh.hidden = true; bd.hidden = true;
      document.body.style.overflow = '';
      delete document.body.dataset.locked;
    }, 280);
  }

  /* ---------- events ---------- */
  function bind() {
    $('#lenses').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lens]');
      if (!b) return;
      S.lens = b.dataset.lens;
      renderControls();
      renderAll();
      ensureSel();
      revealSel();
    });

    $('#grades').addEventListener('click', (e) => {
      const b = e.target.closest('[data-grade]');
      if (!b) return;
      S.grade = b.dataset.grade;
      renderControls();
      renderAll();
      ensureSel();
      revealSel();
    });

    $('#lang').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lang]');
      if (!b || b.dataset.lang === S.lang) return;
      S.lang = b.dataset.lang;
      renderChrome();
      renderControls();
      renderDock();
      // update map texts (labels, pillar names, hub)
      $$('.node', $('#map')).forEach((g) => {
        const n = N[g.dataset.id];
        const txt = $('.nlabel', g);
        if (n && txt) txt.textContent = label(n);
      });
      $$('.pillarRow', $('#map')).forEach((row) => {
        const p = P[row.dataset.pillar];
        if (!p) return;
        $('.pillarName', row).textContent = p[S.lang];
        $('.pillarEn', row).textContent = (S.lang === 'ko' ? p.en : p.ko).toUpperCase();
      });
      const hub = $('.hubnode', $('#map'));
      if (hub) {
        $('.hubTitle', hub).textContent = N.inquiry[S.lang];
        $('.hubSub', hub).textContent = INQ_SUB[S.lang];
        hub.setAttribute('aria-label', N.inquiry[S.lang]);
      }
      layoutLabels();
      placePillarIcons();
      renderPanel(true);
      renderAll();
    });

    const mapClick = (e) => {
      const g = e.target.closest('.node, .hubnode');
      if (!g) return;
      selectNode(g.dataset.id, { openSheet: true });
    };
    $('#map').addEventListener('click', mapClick);
    $('#map').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const g = e.target.closest('.node, .hubnode');
      if (!g) return;
      e.preventDefault();
      selectNode(g.dataset.id, { openSheet: true });
    });

    const panelClick = (e) => {
      const go = e.target.closest('[data-goto]');
      if (go) {
        e.preventDefault();
        selectNode(go.dataset.goto, { openSheet: true });
        return;
      }
      const walk = e.target.closest('[data-walk]');
      if (walk) {
        e.preventDefault();
        step(parseInt(walk.dataset.walk, 10));
      }
    };
    $('#inspector').addEventListener('click', panelClick);
    $('#sheetBody').addEventListener('click', panelClick);

    $('#journey').addEventListener('click', (e) => {
      const b = e.target.closest('.jitem');
      if (!b) return;
      selectNode(b.dataset.id, { openSheet: true });
    });

    $('#sheetClose').addEventListener('click', closeSheet);
    $('#sheetBackdrop').addEventListener('click', closeSheet);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (!$('#sheet').hidden) return;
      if (e.key === 'ArrowRight') { step(1); }
      if (e.key === 'ArrowLeft') { step(-1); }
    });

    $('#emptyBtn').addEventListener('click', () => {
      S.grade = 'all';
      renderControls();
      renderAll();
      ensureSel();
    });

    $$('#nav a').forEach((a) => a.addEventListener('click', (e) => {
      const what = a.dataset.nav;
      $$('#nav a').forEach((x) => x.classList.toggle('on', x === a));
      if (what === 'beats') {
        e.preventDefault();
        if (isMobile()) openSheet();
        else if (isStacked()) {
          $('#inspector').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          const ins = $('#inspector');
          ins.classList.add('flash');
          setTimeout(() => ins.classList.remove('flash'), 900);
          ins.scrollTop = 0;
        }
      }
    }));

    let rz = null;
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        layoutLabels();
        placePillarIcons();
        renderAll();
        if (!isMobile() && !$('#sheet').hidden) closeSheet();
      }, 180);
    });
  }
})();
