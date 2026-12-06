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
      for (let i = 0; i < 26; i++) { const l = 'CAM ' + String.fromCharCode(65 + i); if (!used.has(l)) return l; }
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
          </div>
          <div class="row no-print" style="margin-top:8px">
            <button class="btn sm" id="zin">Zoom +</button><button class="btn sm" id="zout">Zoom −</button><button class="btn sm" id="zfit">Ajustar</button>
            <span class="muted small">Arraste os ícones · arraste o fundo para mover · use a alça ● para girar</span>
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

    function setView() { svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`); }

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
      layer.innerHTML = map.elements.map((e) => {
        let g = drawMapElement(e, e.id === selected);
        if (e.id === selected) {
          // alça de rotação
          const handle = `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot || 0})"><line x1="0" y1="0" x2="0" y2="-62" stroke="#f2b33d" stroke-width="2"/><circle class="rot-handle" cx="0" cy="-66" r="11" fill="#f2b33d" stroke="#1d2026" stroke-width="2" style="cursor:alias"/></g>`;
          g += handle;
        }
        return g;
      }).join('');
    }

    function renderShotList() {
      const cams = map.elements.filter((e) => CAMERA_TYPES.includes(e.type) || e.type === 'trilho');
      root.querySelector('#shotList').innerHTML = cams.length ? `<table><tr><th>Câmera</th><th>Suporte</th><th>Equipamento</th><th>Lente / Notas</th></tr>${cams.map((e) => {
        const it = e.itemId ? DB.item(e.itemId) : null;
        return `<tr><td><b>${esc(e.label || '—')}</b></td><td>${MAP_TYPES[e.type].label}${e.len && e.type !== 'camera' ? ` (${e.len})` : ''}</td><td>${it ? `<a href="#/estoque/${it.id}">${esc(it.name)}</a>` : '<span class="muted">—</span>'}</td><td>${esc(e.notes || '')}</td></tr>`;
      }).join('')}</table>` : '<p class="muted">Adicione câmeras ao mapa para gerar a lista.</p>';
    }

    function renderInspector() {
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
          ${CAMERA_TYPES.includes(e.type) || e.type === 'trilho' ? `<label>Equipamento do estoque<select data-k="itemId"><option value="">—</option>${cameraItems.map((i) => `<option value="${i.id}" ${e.itemId === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
          <label>Lente / altura / notas<input data-k="notes" value="${esc(e.notes)}" placeholder="Ex.: 35mm · 1,60m · plano médio"></label>` : ''}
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
          if (k === 'rot') insp.querySelector('#rotV').textContent = e.rot + '°';
          if (k === 'fov') insp.querySelector('#fovV').textContent = e.fov + '°';
          if (k === 'len') insp.querySelector('#lenV').textContent = e.len;
          renderLayer();
          if (k === 'itemId' || k === 'notes' || k === 'label') renderShotList();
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

    svg.addEventListener('pointerdown', (ev) => {
      window.__mapDragging = true;
      const p = toSvg(ev);
      const handle = ev.target.closest('.rot-handle');
      const elG = ev.target.closest('.map-el');
      svg.setPointerCapture(ev.pointerId);
      if (handle && sel()) {
        drag = { mode: 'rot', e: sel() };
      } else if (elG) {
        const e = map.elements.find((x) => x.id === elG.dataset.id);
        if (selected !== e.id) { selected = e.id; renderLayer(); renderInspector(); }
        drag = { mode: 'move', e, dx: p.x - e.x, dy: p.y - e.y, moved: false };
      } else {
        if (selected) { selected = null; renderLayer(); renderInspector(); }
        drag = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, scale: view.w / svg.getBoundingClientRect().width };
      }
      ev.preventDefault();
    });
    svg.addEventListener('pointermove', (ev) => {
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
        const h = layer.querySelector('.rot-handle');
        if (h) h.parentNode.setAttribute('transform', `translate(${drag.e.x} ${drag.e.y}) rotate(${drag.e.rot || 0})`);
      } else if (drag.mode === 'rot') {
        let deg = Math.atan2(p.y - drag.e.y, p.x - drag.e.x) * 180 / Math.PI + 90;
        deg = ((Math.round(deg / 5) * 5) % 360 + 360) % 360;
        drag.e.rot = deg;
        renderLayer();
        const r = insp.querySelector('[data-k=rot]'); if (r) { r.value = deg; insp.querySelector('#rotV').textContent = deg + '°'; }
      }
    });
    const endDrag = () => { if (drag && drag.mode !== 'pan') persist(); drag = null; window.__mapDragging = false; };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    const zoom = (f, cx, cy) => {
      const nw = Math.min(W * 3, Math.max(W / 5, view.w * f)), nh = nw * H / W;
      cx = cx ?? view.x + view.w / 2; cy = cy ?? view.y + view.h / 2;
      view = { x: cx - (cx - view.x) * (nw / view.w), y: cy - (cy - view.y) * (nh / view.h), w: nw, h: nh };
      setView();
    };
    svg.addEventListener('wheel', (ev) => { ev.preventDefault(); const p = toSvg(ev); zoom(ev.deltaY > 0 ? 1.12 : 1 / 1.12, p.x, p.y); }, { passive: false });
    root.querySelector('#zin').onclick = () => zoom(1 / 1.3);
    root.querySelector('#zout').onclick = () => zoom(1.3);
    root.querySelector('#zfit').onclick = () => { view = { x: 0, y: 0, w: W, h: H }; setView(); };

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
    root.querySelector('#png').onclick = () => exportPNG(svg, map);
    root.querySelector('#print').onclick = () => { selected = null; renderAll(); view = { x: 0, y: 0, w: W, h: H }; setView(); setTimeout(() => window.print(), 50); };

    renderBg(); renderAll(); setView();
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

  function exportPNG(svg, map) {
    const clone = svg.cloneNode(true);
    clone.setAttribute('viewBox', `0 0 ${W} ${H}`);
    clone.setAttribute('width', W * 2); clone.setAttribute('height', H * 2);
    clone.querySelectorAll('.sel-ring').forEach((n) => n.remove());
    clone.querySelectorAll('.rot-handle').forEach((n) => n.parentNode.remove());
    const data = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#e9e6df'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const a = document.createElement('a');
      a.download = `mapa-${(map.name || 'cameras').replace(/[^\w\-]+/g, '_')}.png`;
      a.href = c.toDataURL('image/png'); a.click();
    };
    img.onerror = () => toast('Falha ao exportar');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data);
  }

  window.MapaView = { list, editor, newMapDialog };
})();
