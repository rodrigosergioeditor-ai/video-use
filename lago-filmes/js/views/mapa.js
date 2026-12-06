/* Mapa de câmeras: planta baixa com câmeras, grua, trilho, gimbal, atores, luzes… */
(function () {
  const W = 1200, H = 900;
  const CAMERA_TYPES = ['camera', 'gimbal', 'grua', 'dolly', 'tripe', 'steadicam', 'drone'];
  const PALETTE = ['camera', 'gimbal', 'grua', 'trilho', 'dolly', 'tripe', 'steadicam', 'drone', 'ator', 'luz', 'monitor', 'marca', 'parede', 'porta', 'objeto'];

  function list(root) {
    const maps = [...DB.state.maps].sort((a, b) => b.updatedAt - a.updatedAt);
    root.innerHTML = `
      <div class="page-head"><h1>Mapas de câmera</h1><button class="btn primary" id="new">+ Novo mapa</button></div>
      <p class="muted small">Monte a planta baixa da cena: posicione câmeras, grua, trilho, gimbal, atores e luzes, gire e ajuste o campo de visão.</p>
      <div class="grid">${maps.map((m) => {
        const p = m.productionId ? DB.production(m.productionId) : null;
        return `<div class="card link stack" data-go="#/mapas/${m.id}" style="gap:6px">
          <div style="background:#e9e6df;border-radius:8px;overflow:hidden">${thumb(m)}</div>
          <b>${esc(m.name)}</b><div class="muted small">${esc(p ? p.name : 'Sem produção')}${m.scene ? ' · ' + esc(m.scene) : ''}</div></div>`;
      }).join('') || '<div class="empty" style="grid-column:1/-1">Nenhum mapa ainda.</div>'}</div>`;
    root.querySelector('#new').onclick = () => newMapDialog('');
  }

  function thumb(m) {
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;aspect-ratio:4/3">${m.bg ? `<image href="${m.bg}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" opacity=".55"/>` : ''}${m.elements.map((e) => drawMapElement(e)).join('')}</svg>`;
  }

  function newMapDialog(productionId) {
    const prods = DB.state.productions;
    openModal(`
      <h2>Novo mapa de câmeras</h2>
      <form id="f" class="form-grid">
        <label class="full">Nome *<input name="name" required placeholder="Ex.: Cena 4 – Sala de estar"></label>
        <label>Cena / Plano<input name="scene" placeholder="Ex.: 4A, 4B"></label>
        <label>Produção<select name="productionId"><option value="">—</option>${prods.map((p) => `<option value="${p.id}" ${p.id === productionId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      </form>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="ok">Criar</button></div>`, (m) => {
      m.querySelector('#ok').onclick = () => {
        const f = m.querySelector('#f');
        if (!f.reportValidity()) return;
        const id = DB.upsertMap({ ...formData(f), elements: [] });
        closeModal(); location.hash = '#/mapas/' + id;
      };
    });
  }

  function nextLabel(map, type) {
    if (CAMERA_TYPES.includes(type)) {
      const used = new Set(map.elements.filter((e) => CAMERA_TYPES.includes(e.type)).map((e) => e.label));
      for (let i = 1; i < 100; i++) { const l = 'CAM ' + i; if (!used.has(l)) return l; }
      return 'CAM';
    }
    if (type === 'ator') return 'A' + (map.elements.filter((e) => e.type === 'ator').length + 1);
    if (type === 'luz') return 'L' + (map.elements.filter((e) => e.type === 'luz').length + 1);
    return '';
  }

  function editor(root, id) {
    const map = DB.map(id);
    if (!map) { root.innerHTML = '<div class="empty">Mapa não encontrado. <a href="#/mapas">Voltar</a></div>'; return; }
    let selected = null;
    let view = { x: 0, y: 0, w: W, h: H };
    const prods = DB.state.productions;
    const cameraItems = DB.state.items.filter((i) => ['camera', 'gimbal', 'grua', 'trilho', 'drone', 'tripe', 'maquinaria'].includes(i.category));

    root.innerHTML = `
      <div class="page-head no-print">
        <a class="btn ghost sm" href="${map.productionId ? '#/producoes/' + map.productionId : '#/mapas'}">← Voltar</a>
        <div class="row">
          <button class="btn sm primary" id="share">Compartilhar</button>
          <button class="btn sm" id="png">Exportar PNG</button>
          <button class="btn sm" id="print">Imprimir</button>
          <label class="btn sm" style="flex-direction:row;color:var(--text)">Planta de fundo<input type="file" accept="image/*" id="bgFile" hidden></label>
          ${map.bg ? '<button class="btn sm" id="bgClear">Remover fundo</button>' : ''}
          <button class="btn sm" id="dup">Duplicar</button>
          <button class="btn sm danger" id="del">Excluir</button>
        </div>
      </div>
      <div class="form-grid no-print" style="margin-bottom:10px">
        <label>Nome<input id="mName" value="${esc(map.name)}"></label>
        <label>Cena / Plano<input id="mScene" value="${esc(map.scene)}"></label>
        <label>Produção<select id="mProd"><option value="">—</option>${prods.map((p) => `<option value="${p.id}" ${p.id === map.productionId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      </div>
      <div class="palette no-print">${PALETTE.map((t) => `<button data-add="${t}" title="Adicionar ${MAP_TYPES[t].label}">${paletteIcon(t)}<span>${MAP_TYPES[t].label}</span></button>`).join('')}</div>
      <div class="map-layout">
        <div>
          <div class="map-wrap">
            <svg class="map" id="svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <pattern id="g1" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#cfcac0" stroke-width="1"/></pattern>
                <pattern id="g2" width="150" height="150" patternUnits="userSpaceOnUse"><rect width="150" height="150" fill="url(#g1)"/><path d="M150 0H0V150" fill="none" stroke="#bdb7ab" stroke-width="2"/></pattern>
              </defs>
              <rect id="bgRect" x="-3000" y="-3000" width="${W + 6000}" height="${H + 6000}" fill="#e9e6df"/>
              <rect x="-3000" y="-3000" width="${W + 6000}" height="${H + 6000}" fill="url(#g2)" pointer-events="none"/>
              <g id="bgImg"></g>
              <g id="layer"></g>
              <g id="titleBlock" pointer-events="none"></g>
            </svg>
            <button class="map-fs-btn" id="fsBtn" title="Tela cheia" aria-label="Tela cheia">⛶</button>
            <div class="map-float" id="mapFloat" hidden>
              <div class="mf-head"><b id="mfName"></b><span id="mfDeg"></span></div>
              <input type="range" id="mfRot" min="0" max="359" step="1" aria-label="Girar">
              <div class="mf-btns">
                <button data-r="-15">⟲ 15°</button><button data-r="-1">−1°</button><button data-r="1">+1°</button><button data-r="15">⟳ 15°</button>
                <button data-f="dup" title="Duplicar">⧉</button><button data-f="del" class="danger" title="Excluir">🗑</button>
              </div>
            </div>
          </div>
          <div class="row no-print" style="margin-top:8px">
            <button class="btn sm" id="zin">Zoom +</button><button class="btn sm" id="zout">Zoom −</button><button class="btn sm" id="zfit">Ajustar</button><button class="btn sm" id="fsBtn2">⛶ Tela cheia</button>
            <span class="muted small">Pinça com dois dedos = zoom · arraste o fundo para mover · toque num ícone e gire pela alça ⟳ ou pela barra</span>
          </div>
        </div>
        <div class="inspector card no-print" id="insp"></div>
      </div>
      <h2 style="margin-top:16px">Lista de câmeras</h2>
      <div class="card" id="shotList"></div>`;

    const svg = root.querySelector('#svg');
    const layer = root.querySelector('#layer');
    const insp = root.querySelector('#insp');

    const persist = () => DB.upsertMap({ id: map.id, elements: map.elements, name: map.name, scene: map.scene, productionId: map.productionId, bg: map.bg });
    const sel = () => map.elements.find((e) => e.id === selected);

    /** Unidades do mapa por pixel de tela (para alças com tamanho fixo na tela). */
    const unitsPerPx = () => { const r = svg.getBoundingClientRect(); return r.width ? view.w / r.width : 1; };
    function setView() {
      const r = svg.getBoundingClientRect();
      if (r.width && r.height) view.h = view.w * r.height / r.width;
      svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    }

    function renderBg() {
      root.querySelector('#bgImg').innerHTML = map.bg ? `<image href="${map.bg}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" opacity=".55" pointer-events="none"/>` : '';
    }

    function renderTitle() {
      const p = map.productionId ? DB.production(map.productionId) : null;
      const t = [map.name, map.scene && 'Cena ' + map.scene, p && p.name].filter(Boolean).join('  ·  ');
      root.querySelector('#titleBlock').innerHTML = `<rect x="14" y="14" width="${Math.max(220, t.length * 8.5 + 30)}" height="36" rx="6" fill="#fff" fill-opacity=".9" stroke="#1d2026"/>
        <text x="28" y="38" font-size="16" font-weight="700" font-family="system-ui" fill="#1d2026">${esc(t)}</text>
        <text x="${W - 16}" y="${H - 14}" text-anchor="end" font-size="13" font-family="system-ui" fill="#6d6a63">LAGO FILMES · mapa de câmeras</text>`;
    }

    function renderLayer() {
      const k = unitsPerPx();
      const hitR = 24 * k; // ~48px de diâmetro na tela
      layer.innerHTML = map.elements.map((e) => {
        let g = drawMapElement(e, e.id === selected, hitR);
        if (e.id === selected) {
          // alça de rotação: sempre ~22px de raio e a ~80px do centro, qualquer que seja o zoom
          const d = Math.max(60, 80 * k), r = 22 * k, sw = 2.5 * k;
          g += `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot || 0})" class="rot-wrap">
            <line x1="0" y1="0" x2="0" y2="${-d}" stroke="#f2b33d" stroke-width="${sw}"/>
            <circle class="rot-handle" cx="0" cy="${-d}" r="${r * 1.8}" fill="transparent" style="cursor:alias"/>
            <circle class="rot-handle" cx="0" cy="${-d}" r="${r}" fill="#f2b33d" stroke="#1d2026" stroke-width="${sw}" style="cursor:alias"/>
            <path class="rot-handle" transform="translate(0 ${-d}) scale(${k})" d="M-9 3 A10 10 0 1 1 3 9 M3 9 l1 -7 M3 9 l-7 -1" fill="none" stroke="#1d2026" stroke-width="2.6" stroke-linecap="round"/>
          </g>`;
        }
        return g;
      }).join('');
    }

    function renderShotList() {
      const cams = map.elements.filter((e) => CAMERA_TYPES.includes(e.type) || e.type === 'trilho');
      root.querySelector('#shotList').innerHTML = cams.length ? `<div style="overflow-x:auto"><table><tr><th>Câmera</th><th>Cinegrafista</th><th>Suporte</th><th>Kit / equipamento</th><th>Notas</th></tr>${cams.map((e) => {
        const it = e.itemId ? DB.item(e.itemId) : null;
        const kit = e.kitId ? DB.kit(e.kitId) : null;
        const kitCell = kit ? `<a href="#/assistente/${kit.id}">${esc(kit.name)}</a><div class="small muted">${esc(AssistenteView.kitShort(kit))}</div>`
          : it ? `<a href="#/estoque/${it.id}">${esc(it.name)}</a>` : '<span class="muted">—</span>';
        return `<tr><td><b>${esc(e.label || '—')}</b></td><td>${esc(e.operador || '—')}</td><td>${MAP_TYPES[e.type].label}${e.len && e.type !== 'camera' ? ` (${e.len})` : ''}</td><td>${kitCell}</td><td>${esc(e.notes || '')}</td></tr>`;
      }).join('')}</table></div>` : '<p class="muted">Adicione câmeras ao mapa para gerar a lista.</p>';
    }

    const float = root.querySelector('#mapFloat');
    function syncFloat() {
      const e = sel();
      float.hidden = !e;
      if (!e) return;
      float.querySelector('#mfName').textContent = [e.label || MAP_TYPES[e.type].label, e.operador].filter(Boolean).join(' · ');
      float.querySelector('#mfDeg').textContent = Math.round(e.rot || 0) + '°';
      float.querySelector('#mfRot').value = Math.round(((e.rot || 0) % 360 + 360) % 360);
      const r = insp.querySelector('[data-k=rot]');
      if (r) { r.value = float.querySelector('#mfRot').value; insp.querySelector('#rotV').textContent = r.value + '°'; }
    }
    /** Gira o elemento. live=true atualiza só as transformações (sem redesenhar o que está sob o dedo). */
    function setRot(e, deg, live) {
      e.rot = ((Math.round(deg) % 360) + 360) % 360;
      if (live) {
        const g = layer.querySelector(`.map-el[data-id="${e.id}"] > g`);
        if (g) g.setAttribute('transform', `rotate(${e.rot})`);
        const w = layer.querySelector('.rot-wrap');
        if (w) w.setAttribute('transform', `translate(${e.x} ${e.y}) rotate(${e.rot})`);
      } else renderLayer();
      syncFloat();
    }
    float.querySelector('#mfRot').addEventListener('input', (ev) => { const e = sel(); if (e) setRot(e, Number(ev.target.value)); });
    float.querySelector('#mfRot').addEventListener('change', () => persist());
    /** Botão que responde ao levantar o dedo (confiável no toque) e também ao clique do mouse/teclado. */
    const onTap = (btn, fn) => {
      let lastUp = 0;
      btn.addEventListener('pointerup', (ev) => { ev.preventDefault(); lastUp = Date.now(); fn(); });
      btn.addEventListener('click', () => { if (Date.now() - lastUp > 600) fn(); });
    };
    float.querySelectorAll('[data-r]').forEach((b) => onTap(b, () => { const e = sel(); if (e) { setRot(e, (e.rot || 0) + Number(b.dataset.r)); persist(); } }));
    float.querySelectorAll('[data-f]').forEach((b) => onTap(b, () => { const btn = insp.querySelector(`[data-act="${b.dataset.f}"]`); if (btn) btn.click(); }));
    ['pointerdown', 'wheel'].forEach((t) => float.addEventListener(t, (ev) => ev.stopPropagation()));

    function crewNames() {
      const p = map.productionId ? DB.production(map.productionId) : null;
      const names = new Set(((p && p.crew) || []).map((c) => c.name).filter(Boolean));
      DB.state.maps.forEach((m) => m.elements.forEach((el) => { if (el.operador) names.add(el.operador); }));
      return [...names];
    }
    function kitFields(e) {
      const mine = DB.state.kits.filter((k) => map.productionId && k.productionId === map.productionId);
      const others = DB.state.kits.filter((k) => !mine.includes(k));
      const opt = (k) => `<option value="${k.id}" ${e.kitId === k.id ? 'selected' : ''}>${esc(k.name)}</option>`;
      const kit = e.kitId ? DB.kit(e.kitId) : null;
      const box = kit ? `<div class="kit-box">${AssistenteView.kitSummary(kit).map((g) => `<div><span class="muted">${g.label}:</span> ${g.names.map(esc).join(', ')}</div>`).join('') || '<span class="muted">Kit sem itens.</span>'}
          <a href="#/assistente/${kit.id}" class="small">Abrir kit →</a></div>` : '';
      return `<label>Kit de câmera<select data-k="kitId"><option value="">— Escolher kit montado —</option>
          ${mine.length ? `<optgroup label="Desta produção">${mine.map(opt).join('')}</optgroup>` : ''}
          ${others.length ? `<optgroup label="Outros kits">${others.map(opt).join('')}</optgroup>` : ''}</select></label>
        ${box}${DB.state.kits.length ? '' : '<p class="muted small" style="margin:0">Nenhum kit ainda. Monte em <a href="#/assistente">Assistente</a>.</p>'}`;
    }

    function renderInspector() {
      syncFloat();
      const e = sel();
      if (!e) {
        insp.innerHTML = `<h3>Elementos</h3><p class="muted small">Toque num ícone da paleta para adicionar. Selecione um elemento no mapa para editar rótulo, rotação, campo de visão, comprimento e equipamento.</p>
          <p class="small">${map.elements.length} elemento(s) no mapa.</p>`;
        return;
      }
      const t = MAP_TYPES[e.type];
      const hasFov = t.defaults.fov > 0;
      const hasLen = t.defaults.len > 0;
      insp.innerHTML = `<h3>${t.label}</h3>
        <div class="form-grid">
          <label>Rótulo<input data-k="label" value="${esc(e.label)}"></label>
          <label>Rotação: <b id="rotV">${Math.round(e.rot || 0)}°</b><input type="range" min="0" max="359" step="1" data-k="rot" value="${Math.round(((e.rot || 0) % 360 + 360) % 360)}"></label>
          ${hasFov ? `<label>${e.type === 'luz' ? 'Abertura do facho' : 'Campo de visão (FOV)'}: <b id="fovV">${e.fov}°</b><input type="range" min="0" max="120" data-k="fov" value="${e.fov}"></label>` : ''}
          ${hasLen ? `<label>${e.type === 'grua' ? 'Alcance do braço' : 'Comprimento'}: <b id="lenV">${e.len}</b><input type="range" min="30" max="${e.type === 'parede' ? 1200 : 600}" step="10" data-k="len" value="${e.len}"></label>` : ''}
          <label>Cor<input type="color" data-k="color" value="${e.color}"></label>
          ${CAMERA_TYPES.includes(e.type) ? kitFields(e) : ''}
          ${CAMERA_TYPES.includes(e.type) || e.type === 'trilho' ? `<label>Equipamento do estoque<select data-k="itemId"><option value="">—</option>${cameraItems.map((i) => `<option value="${i.id}" ${e.itemId === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
          <label>Lente / altura / notas<input data-k="notes" value="${esc(e.notes)}" placeholder="Ex.: 35mm · 1,60m · plano médio"></label>` : ''}
          ${CAMERA_TYPES.includes(e.type) ? `<label>Cinegrafista<input data-k="operador" value="${esc(e.operador)}" list="crewNames" placeholder="Nome de quem opera esta câmera"></label>
          <datalist id="crewNames">${crewNames().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}
        </div>
        <div class="row" style="margin-top:10px">
          <button class="btn sm" data-act="r-">⟲ 15°</button><button class="btn sm" data-act="r+">⟳ 15°</button>
          <button class="btn sm" data-act="dup">Duplicar</button><button class="btn sm" data-act="front">Frente</button>
          <button class="btn sm danger" data-act="del">Excluir</button>
        </div>`;
      insp.querySelectorAll('[data-k]').forEach((inp) => {
        const k = inp.dataset.k;
        const evt = inp.type === 'range' || inp.type === 'color' || inp.tagName === 'INPUT' ? 'input' : 'change';
        inp.addEventListener(evt, () => {
          e[k] = inp.type === 'range' ? Number(inp.value) : inp.value;
          if (k === 'rot') { insp.querySelector('#rotV').textContent = e.rot + '°'; syncFloat(); }
          if (k === 'fov') insp.querySelector('#fovV').textContent = e.fov + '°';
          if (k === 'len') insp.querySelector('#lenV').textContent = e.len;
          renderLayer();
          if (k === 'kitId') {
            const kit = DB.kit(e.kitId);
            const cam = kit && kit.entries.map((x) => DB.item(x.itemId)).find((it) => it && it.category === 'camera');
            if (cam) e.itemId = cam.id;
            renderInspector(); renderShotList(); persist(); return;
          }
          if (['itemId', 'notes', 'label', 'operador'].includes(k)) renderShotList();
          if (k === 'label' || k === 'operador') syncFloat();
        });
        inp.addEventListener('change', persist);
      });
      insp.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'r-' || a === 'r+') { e.rot = (((e.rot || 0) + (a === 'r+' ? 15 : -15)) % 360 + 360) % 360; }
        if (a === 'dup') { const c = { ...e, id: uid('el_'), x: e.x + 40, y: e.y + 40, label: nextLabel(map, e.type) || e.label }; map.elements.push(c); selected = c.id; }
        if (a === 'front') { map.elements = map.elements.filter((x) => x !== e).concat(e); }
        if (a === 'del') { map.elements = map.elements.filter((x) => x !== e); selected = null; }
        persist(); renderAll();
      });
    }

    function renderAll() { renderLayer(); renderInspector(); renderShotList(); renderTitle(); }

    function addElement(type) {
      const t = MAP_TYPES[type];
      const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
      const jitter = () => (Math.random() - 0.5) * 80;
      const e = { id: uid('el_'), type, x: Math.round(cx + jitter()), y: Math.round(cy + jitter()), rot: 0, label: nextLabel(map, type), color: t.color, ...t.defaults };
      if (type === 'ator') e.rot = 180;
      map.elements.push(e);
      selected = e.id;
      persist(); renderAll();
    }

    /* Interação por ponteiro (mouse + toque) */
    const pt = svg.createSVGPoint();
    const toSvg = (ev) => { pt.x = ev.clientX; pt.y = ev.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
    let drag = null;
    const pointers = new Map();
    let pinch = null;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    function startPinch() {
      const [a, b] = [...pointers.values()];
      pinch = { d0: Math.max(dist(a, b), 1), m0: mid(a, b), v0: { ...view }, rect: svg.getBoundingClientRect() };
    }
    function doPinch() {
      const [a, b] = [...pointers.values()];
      const { d0, m0, v0, rect } = pinch;
      const m = mid(a, b);
      const nw = Math.min(W * 3, Math.max(W / 8, v0.w * d0 / Math.max(dist(a, b), 1)));
      const k0 = v0.w / rect.width, k1 = nw / rect.width;
      const px = v0.x + (m0.x - rect.left) * k0, py = v0.y + (m0.y - rect.top) * k0; // ponto do mapa sob os dedos
      view = { x: px - (m.x - rect.left) * k1, y: py - (m.y - rect.top) * k1, w: nw, h: nw * v0.h / v0.w };
      setView();
    }

    svg.addEventListener('pointerdown', (ev) => {
      window.__mapDragging = true;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      svg.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      if (pointers.size === 2) { // segundo dedo: vira pinça
        if (drag && drag.mode !== 'pan' && drag.moved) persist();
        drag = null; startPinch(); return;
      }
      if (pointers.size > 2) return;
      const p = toSvg(ev);
      const handle = ev.target.closest('.rot-handle');
      const elG = ev.target.closest('.map-el');
      if (handle && sel()) {
        drag = { mode: 'rot', e: sel() };
      } else if (elG) {
        const e = map.elements.find((x) => x.id === elG.dataset.id);
        if (selected !== e.id) { selected = e.id; renderLayer(); renderInspector(); }
        drag = { mode: 'move', e, dx: p.x - e.x, dy: p.y - e.y, moved: false };
      } else {
        if (selected) { selected = null; renderLayer(); renderInspector(); }
        drag = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, scale: unitsPerPx() };
      }
    });
    svg.addEventListener('pointermove', (ev) => {
      if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinch) { if (pointers.size >= 2) doPinch(); return; }
      if (!drag) return;
      if (drag.mode === 'pan') {
        view.x = drag.vx - (ev.clientX - drag.sx) * drag.scale;
        view.y = drag.vy - (ev.clientY - drag.sy) * drag.scale;
        setView(); return;
      }
      const p = toSvg(ev);
      if (drag.mode === 'move') {
        drag.e.x = Math.round(p.x - drag.dx); drag.e.y = Math.round(p.y - drag.dy); drag.moved = true;
        const g = layer.querySelector(`.map-el[data-id="${drag.e.id}"]`);
        if (g) g.setAttribute('transform', `translate(${drag.e.x} ${drag.e.y})`);
        const w = layer.querySelector('.rot-wrap');
        if (w) w.setAttribute('transform', `translate(${drag.e.x} ${drag.e.y}) rotate(${drag.e.rot || 0})`);
      } else if (drag.mode === 'rot') {
        let deg = Math.atan2(p.y - drag.e.y, p.x - drag.e.x) * 180 / Math.PI + 90;
        const near45 = Math.round(deg / 45) * 45;
        if (Math.abs(deg - near45) < 4) deg = near45; // "ímã" leve nos ângulos de 45°
        setRot(drag.e, deg, true);
      }
    });
    const endDrag = (ev) => {
      pointers.delete(ev.pointerId);
      if (pinch) { if (pointers.size < 2) { pinch = null; drag = null; renderLayer(); } window.__mapDragging = pointers.size > 0; return; }
      if (drag && drag.mode !== 'pan' && drag.moved !== false) persist();
      drag = null; window.__mapDragging = pointers.size > 0;
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    const zoom = (f, cx, cy) => {
      const nw = Math.min(W * 3, Math.max(W / 8, view.w * f)), nh = nw * view.h / view.w;
      cx = cx ?? view.x + view.w / 2; cy = cy ?? view.y + view.h / 2;
      view = { x: cx - (cx - view.x) * (nw / view.w), y: cy - (cy - view.y) * (nh / view.h), w: nw, h: nh };
      setView(); if (selected) renderLayer();
    };
    svg.addEventListener('wheel', (ev) => { ev.preventDefault(); const p = toSvg(ev); zoom(ev.deltaY > 0 ? 1.12 : 1 / 1.12, p.x, p.y); }, { passive: false });
    root.querySelector('#zin').onclick = () => zoom(1 / 1.3);
    root.querySelector('#zout').onclick = () => zoom(1.3);
    root.querySelector('#zfit').onclick = () => { view = { x: 0, y: 0, w: W, h: H }; setView(); renderLayer(); };

    // Tela cheia (ótimo no celular)
    const wrap = root.querySelector('.map-wrap');
    const toggleFs = () => {
      const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
      wrap.classList.toggle('fs');
      document.body.classList.toggle('map-fs', wrap.classList.contains('fs'));
      root.querySelector('#fsBtn').textContent = wrap.classList.contains('fs') ? '✕' : '⛶';
      setView(); view.x = cx - view.w / 2; view.y = cy - view.h / 2; setView(); renderLayer();
    };
    // Responde ao levantar o dedo (mais confiável no toque); ignora o "click" que vem logo depois.
    const fsBtn = root.querySelector('#fsBtn');
    fsBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    onTap(fsBtn, toggleFs);
    root.querySelector('#fsBtn2').onclick = toggleFs;
    const onResize = () => { if (!document.body.contains(svg)) { window.removeEventListener('resize', onResize); document.body.classList.remove('map-fs'); return; } setView(); renderLayer(); };
    window.addEventListener('resize', onResize);

    // Atalhos de teclado (desktop)
    const onKey = (ev) => {
      if (!document.body.contains(svg)) { document.removeEventListener('keydown', onKey); return; }
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      const e = sel(); if (!e) return;
      if (ev.key === 'Delete' || ev.key === 'Backspace') { map.elements = map.elements.filter((x) => x !== e); selected = null; persist(); renderAll(); }
      if (ev.key === 'r') { e.rot = ((e.rot || 0) + 15) % 360; persist(); renderAll(); }
    };
    document.addEventListener('keydown', onKey);

    root.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => addElement(b.dataset.add));
    root.querySelector('#mName').addEventListener('change', (e) => { map.name = e.target.value || 'Mapa'; persist(); renderTitle(); });
    root.querySelector('#mScene').addEventListener('change', (e) => { map.scene = e.target.value; persist(); renderTitle(); });
    root.querySelector('#mProd').addEventListener('change', (e) => { map.productionId = e.target.value; persist(); renderTitle(); });
    root.querySelector('#del').onclick = () => {
      if (!confirmBox('Excluir este mapa?')) return;
      DB.deleteMap(map.id); location.hash = map.productionId ? '#/producoes/' + map.productionId : '#/mapas';
    };
    root.querySelector('#dup').onclick = () => {
      const nid = DB.upsertMap({ name: map.name + ' (cópia)', scene: map.scene, productionId: map.productionId, bg: map.bg, elements: map.elements.map((e) => ({ ...e, id: uid('el_') })) });
      location.hash = '#/mapas/' + nid; toast('Mapa duplicado');
    };
    root.querySelector('#bgFile').addEventListener('change', async (ev) => {
      const file = ev.target.files[0]; if (!file) return;
      try { map.bg = await shrinkImage(file, 1600); persist(); renderBg(); toast('Planta adicionada'); window.App.render(); }
      catch (e) { toast('Não foi possível carregar a imagem'); }
    });
    const bgClear = root.querySelector('#bgClear');
    if (bgClear) bgClear.onclick = () => { map.bg = ''; persist(); window.App.render(); };
    root.querySelector('#png').onclick = () => exportPNG(svg, map, false);
    root.querySelector('#share').onclick = () => exportPNG(svg, map, true);
    root.querySelector('#print').onclick = () => { selected = null; renderAll(); view = { x: 0, y: 0, w: W, h: H }; setView(); setTimeout(() => window.print(), 50); };

    document.body.classList.remove('map-fs');
    renderBg(); setView(); renderAll();
  }

  function shrinkImage(file, max) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  /** Linhas da legenda: uma por câmera, com cinegrafista e kit. */
  function legendRows(map) {
    return map.elements.filter((e) => CAMERA_TYPES.includes(e.type)).map((e) => {
      const kit = e.kitId ? DB.kit(e.kitId) : null;
      const it = e.itemId ? DB.item(e.itemId) : null;
      const head = [e.label || 'Câmera', e.operador || 'sem cinegrafista', MAP_TYPES[e.type].label].join('  ·  ');
      const detail = [kit ? `${kit.name} — ${AssistenteView.kitShort(kit)}` : it ? it.name : '', e.notes].filter(Boolean).join('  ·  ');
      return { head, detail, color: e.color };
    });
  }

  function wrapText(ctx, text, maxW) {
    const words = text.split(' '); const lines = []; let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    return lines;
  }

  /** Gera o PNG do mapa (2x) com legenda das câmeras; baixa ou abre o compartilhamento do celular. */
  function exportPNG(svg, map, share) {
    const clone = svg.cloneNode(true);
    clone.setAttribute('viewBox', `0 0 ${W} ${H}`);
    clone.setAttribute('width', W * 2); clone.setAttribute('height', H * 2);
    clone.querySelectorAll('.sel-ring').forEach((n) => n.remove());
    clone.querySelectorAll('.rot-wrap').forEach((n) => n.remove());
    const data = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.onload = async () => {
      const S = 2, pad = 24 * S, maxW = W * S - pad * 2 - 30 * S;
      const meas = document.createElement('canvas').getContext('2d');
      const rows = legendRows(map).map((r) => {
        meas.font = `600 ${15 * S}px system-ui, sans-serif`; const h = wrapText(meas, r.head, maxW);
        meas.font = `${13 * S}px system-ui, sans-serif`; const d = r.detail ? wrapText(meas, r.detail, maxW) : [];
        return { ...r, h, d, height: (h.length * 20 + d.length * 18 + 14) * S };
      });
      const legendH = rows.length ? pad + 26 * S + rows.reduce((n, r) => n + r.height, 0) + pad / 2 : 0;
      const c = document.createElement('canvas'); c.width = W * S; c.height = H * S + legendH;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e9e6df'; ctx.fillRect(0, 0, c.width, H * S);
      ctx.drawImage(img, 0, 0, W * S, H * S);
      if (rows.length) {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, H * S, c.width, legendH);
        ctx.fillStyle = '#1d2026'; ctx.fillRect(0, H * S, c.width, 2 * S);
        let y = H * S + pad;
        ctx.font = `700 ${17 * S}px system-ui, sans-serif`; ctx.textBaseline = 'top';
        ctx.fillText('CÂMERAS · CINEGRAFISTAS · KITS', pad, y); y += 26 * S;
        for (const r of rows) {
          ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(pad + 8 * S, y + 9 * S, 7 * S, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#1d2026'; ctx.font = `600 ${15 * S}px system-ui, sans-serif`;
          r.h.forEach((l, i) => ctx.fillText(l, pad + 24 * S, y + i * 20 * S)); let yy = y + r.h.length * 20 * S;
          ctx.fillStyle = '#555'; ctx.font = `${13 * S}px system-ui, sans-serif`;
          r.d.forEach((l, i) => ctx.fillText(l, pad + 24 * S, yy + i * 18 * S));
          y += r.height;
        }
      }
      const name = `mapa-${(map.name || 'cameras').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '')}.png`;
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if (share && blob) {
        const file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: map.name, text: `Mapa de câmeras · ${map.name}` }); return; }
          catch (e) { if (e.name === 'AbortError') return; }
        } else toast('Este navegador não compartilha arquivos — a imagem foi baixada');
      }
      const a = document.createElement('a');
      a.download = name; a.href = URL.createObjectURL(blob); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    img.onerror = () => toast('Falha ao exportar');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data);
  }

  window.MapaView = { list, editor, newMapDialog };
})();
