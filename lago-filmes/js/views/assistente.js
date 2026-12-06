/* Assistente de câmera: montagem de kits (câmera, lentes, gimbal…) com checklist */
(function () {
  const TEMPLATES = {
    principal: {
      name: 'Kit câmera principal',
      slots: ['camera', 'lente', 'foco', 'filtro', 'monitor', 'energia', 'midia', 'tripe'],
      extras: ['Pano e líquido de lente', 'Ar comprimido / soprador', 'Fita crepe e fita gaffer', 'Claquete + canetas', 'Chart de cor / cinza', 'Trena'],
    },
    gimbal: {
      name: 'Kit gimbal',
      slots: ['camera', 'lente', 'gimbal', 'foco', 'monitor', 'energia', 'midia'],
      extras: ['Balancear gimbal com lente escolhida', 'Placa de engate rápido', 'Calibrar motores', 'Cabos de controle de câmera', 'Baterias do gimbal carregadas'],
    },
    grua: {
      name: 'Kit grua / jib',
      slots: ['grua', 'camera', 'lente', 'foco', 'monitor', 'energia', 'midia', 'maquinaria'],
      extras: ['Contrapesos conferidos', 'Cabeça remota testada', 'Cabos SDI / vídeo sem fio', 'Área de giro livre (segurança)'],
    },
    trilho: {
      name: 'Kit dolly / trilho',
      slots: ['trilho', 'camera', 'lente', 'tripe', 'foco', 'monitor', 'energia', 'midia'],
      extras: ['Nivelar trilho (calços / cunhas)', 'Marcar início e fim do movimento', 'Rodas limpas'],
    },
    steadicam: {
      name: 'Kit steadicam',
      slots: ['camera', 'lente', 'gimbal', 'foco', 'monitor', 'energia', 'midia'],
      extras: ['Colete e braço ajustados', 'Balanceamento dinâmico', 'Docking stand'],
    },
    drone: {
      name: 'Kit drone',
      slots: ['drone', 'midia', 'energia', 'filtro'],
      extras: ['Autorização de voo (SARPAS/ANAC)', 'Hélices reserva', 'Firmware atualizado', 'Calibrar bússola'],
    },
    livre: { name: 'Kit livre', slots: [], extras: [] },
  };

  const STEPS = [['sep', 'S', 'Separado'], ['mont', 'M', 'Montado'], ['test', 'T', 'Testado']];

  /** Resumo do kit por categoria: [{ cat, label, names[] }], na ordem que importa no set. */
  const SUMMARY_ORDER = ['camera', 'lente', 'gimbal', 'grua', 'trilho', 'tripe', 'drone', 'foco', 'filtro', 'monitor', 'energia', 'midia', 'audio', 'luz', 'maquinaria', 'acessorio'];
  const SHORT = { camera: 'Câmera', lente: 'Lentes', gimbal: 'Gimbal', grua: 'Grua', trilho: 'Trilho', tripe: 'Tripé', drone: 'Drone', foco: 'Foco', filtro: 'Filtros', monitor: 'Monitor', energia: 'Energia', midia: 'Mídia', audio: 'Áudio', luz: 'Luz', maquinaria: 'Maquinaria', acessorio: 'Acessórios' };
  function kitSummary(k) {
    const by = {};
    (k.entries || []).forEach((e) => { const it = DB.item(e.itemId); if (it) (by[it.category] = by[it.category] || []).push(it.name); });
    return SUMMARY_ORDER.filter((c) => by[c]).map((c) => ({ cat: c, label: SHORT[c], names: by[c] }));
  }
  /** Linha curta para o mapa: "Câmera: X · Lentes: A, B · Gimbal: Y". Só o que define o plano. */
  function kitShort(k) {
    const main = ['camera', 'lente', 'gimbal', 'grua', 'trilho', 'tripe', 'drone'];
    const support = kitSummary(k).filter((g) => main.includes(g.cat));
    const noSupport = !support.some((g) => ['gimbal', 'grua', 'trilho', 'tripe', 'drone'].includes(g.cat));
    return support.map((g) => `${g.label}: ${g.names.join(', ')}`).join(' · ') + (noSupport && support.length ? ' · Sem gimbal' : '');
  }

  function progress(k) {
    const total = k.entries.length * 3 + (k.extras || []).length;
    if (!total) return 0;
    const done = k.entries.reduce((n, e) => n + (e.sep ? 1 : 0) + (e.mont ? 1 : 0) + (e.test ? 1 : 0), 0) + (k.extras || []).filter((x) => x.done).length;
    return Math.round((done / total) * 100);
  }

  function kitCard(k) {
    const p = k.productionId ? DB.production(k.productionId) : null;
    const day = p && k.dayId ? (p.days || []).find((d) => d.id === k.dayId) : null;
    const pct = progress(k);
    return `<div class="card link stack" data-go="#/assistente/${k.id}" style="gap:8px">
      <div class="row between"><b>${esc(k.name)}</b><span class="small ${pct === 100 ? '' : 'muted'}">${pct === 100 ? '✓ Pronto' : pct + '%'}</span></div>
      <div class="muted small">${esc(p ? p.name : 'Sem produção')}${day ? ' · ' + fmtDate(day.date) : ''} · ${k.entries.length} equipamento(s)</div>
      <div class="progress"><div style="width:${pct}%"></div></div></div>`;
  }

  function list(root) {
    const kits = [...DB.state.kits].sort((a, b) => b.createdAt - a.createdAt);
    root.innerHTML = `
      <div class="page-head"><h1>Assistente de câmera</h1><button class="btn primary" id="new">+ Montar kit</button></div>
      <p class="muted small">Monte o kit de cada câmera a partir do estoque (corpo, lentes, gimbal, follow focus, monitor, baterias, mídia…) e confira cada item: <b>S</b>eparado → <b>M</b>ontado → <b>T</b>estado.</p>
      <div class="group-title">Começar de um modelo</div>
      <div class="row" style="margin-bottom:16px">${Object.entries(TEMPLATES).map(([k, t]) => `<button class="btn sm" data-tpl="${k}">${t.name}</button>`).join('')}</div>
      <div class="group-title">Kits</div>
      <div class="grid">${kits.map(kitCard).join('') || '<div class="empty" style="grid-column:1/-1">Nenhum kit montado ainda.</div>'}</div>`;
    root.querySelector('#new').onclick = () => kitForm({});
    root.querySelectorAll('[data-tpl]').forEach((b) => b.onclick = () => kitForm({ template: b.dataset.tpl }));
  }

  function kitForm(k) {
    const isNew = !k.id;
    const prods = DB.state.productions;
    openModal(`
      <h2>${isNew ? 'Montar kit' : 'Editar kit'}</h2>
      <form id="f" class="form-grid">
        ${isNew ? `<label class="full">Modelo<select name="template">${Object.entries(TEMPLATES).map(([id, t]) => `<option value="${id}" ${k.template === id ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label>` : ''}
        <label class="full">Nome do kit *<input name="name" required value="${esc(k.name || '')}" placeholder="Ex.: CAM A – Alexa Mini + Gimbal"></label>
        <label>Produção<select name="productionId" id="prodSel"><option value="">—</option>${prods.map((p) => `<option value="${p.id}" ${p.id === k.productionId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label>Diária<select name="dayId" id="daySel"></select></label>
        <label>Responsável (AC)<input name="ac" value="${esc(k.ac || '')}"></label>
      </form>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="ok">${isNew ? 'Criar kit' : 'Salvar'}</button></div>`, (m) => {
      const f = m.querySelector('#f');
      const prodSel = m.querySelector('#prodSel'), daySel = m.querySelector('#daySel');
      const fillDays = () => {
        const p = DB.production(prodSel.value);
        daySel.innerHTML = '<option value="">Todas</option>' + ((p && p.days) || []).map((d) => `<option value="${d.id}" ${d.id === k.dayId ? 'selected' : ''}>${fmtDate(d.date)}${d.location ? ' · ' + esc(d.location) : ''}</option>`).join('');
      };
      prodSel.onchange = fillDays; fillDays();
      const nameInp = f.querySelector('[name=name]');
      const tplSel = f.querySelector('[name=template]');
      if (tplSel && !nameInp.value) {
        nameInp.value = TEMPLATES[tplSel.value].name;
        tplSel.onchange = () => { if (Object.values(TEMPLATES).some((t) => t.name === nameInp.value) || !nameInp.value) nameInp.value = TEMPLATES[tplSel.value].name; };
      }
      m.querySelector('#ok').onclick = () => {
        if (!f.reportValidity()) return;
        const d = formData(f);
        if (isNew) {
          const tpl = TEMPLATES[d.template] || TEMPLATES.livre;
          d.slots = [...tpl.slots];
          d.extras = tpl.extras.map((t) => ({ id: uid('ex_'), text: t, done: false }));
          d.entries = [];
        }
        const id = DB.upsertKit({ ...k, ...d });
        closeModal(); location.hash = '#/assistente/' + id; window.App.render();
      };
    });
  }

  function mountWarnings(k) {
    const items = k.entries.map((e) => DB.item(e.itemId)).filter(Boolean);
    const camMounts = items.filter((i) => i.category === 'camera' && i.mount).map((i) => i.mount);
    if (!camMounts.length) return [];
    return items.filter((i) => i.category === 'lente' && i.mount && !camMounts.includes(i.mount))
      .map((i) => `${i.name} (${i.mount}) não é compatível com a montagem da câmera (${camMounts.join('/')}) — verifique adaptador.`);
  }

  function pickItems(k, category) {
    const inKit = new Set(k.entries.map((e) => e.itemId));
    const usedElsewhere = new Set(DB.state.kits.filter((x) => x.id !== k.id).flatMap((x) => x.entries.map((e) => e.itemId)));
    const items = DB.state.items.filter((i) => (!category || i.category === category))
      .sort((a, b) => (a.category + a.name).localeCompare(b.category + b.name));
    openModal(`
      <h2>Adicionar ${category ? esc(catLabel(category)) : 'equipamentos'}</h2>
      <input id="q" placeholder="Buscar…" style="margin-bottom:8px">
      <div class="picker-list" id="pl">${items.map((i) => {
        const busy = i.status === 'manutencao' || (i.productionId && i.productionId !== k.productionId && i.status !== 'disponivel');
        return `<label data-n="${esc(i.name.toLowerCase())}"><input type="checkbox" value="${i.id}" ${inKit.has(i.id) ? 'checked' : ''} ${busy ? 'disabled' : ''}>
          <span>${esc(i.name)}<br><span class="muted small">${esc(catLabel(i.category))}${i.mount ? ' · ' + esc(i.mount) : ''} · ${statusLabel(i.status)}${usedElsewhere.has(i.id) ? ' · em outro kit' : ''}</span></span></label>`;
      }).join('') || `<p class="muted">Nenhum item desta categoria no estoque. <a href="#/estoque">Cadastre no estoque</a>.</p>`}</div>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="ok">Confirmar</button></div>`, (m) => {
      m.querySelector('#q').addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        m.querySelectorAll('#pl label').forEach((l) => { l.style.display = l.dataset.n.includes(q) ? '' : 'none'; });
      });
      m.querySelector('#ok').onclick = () => {
        const visibleIds = new Set([...m.querySelectorAll('#pl input')].map((c) => c.value));
        const checked = new Set([...m.querySelectorAll('#pl input:checked')].map((c) => c.value));
        let entries = k.entries.filter((e) => !visibleIds.has(e.itemId) || checked.has(e.itemId));
        checked.forEach((id) => { if (!entries.some((e) => e.itemId === id)) entries.push({ itemId: id, sep: false, mont: false, test: false }); });
        DB.upsertKit({ id: k.id, entries });
        closeModal(); window.App.render();
      };
    });
  }

  async function scanCheck(k, via) {
    let count = 0;
    for (;;) {
      const title = `Conferência · ${count} separado(s) — leia o próximo`;
      const code = via === 'nfc' ? Scanner.nfcCode(await Scanner.scanNFC(title)) : await Scanner.scanQR(title);
      if (!code) break;
      const it = DB.itemByTag(code);
      if (!it) { toast('Código não cadastrado'); continue; }
      let e = k.entries.find((x) => x.itemId === it.id);
      if (!e) {
        if (!confirmBox(`"${it.name}" não está no kit. Adicionar?`)) continue;
        e = { itemId: it.id, sep: false, mont: false, test: false };
        k.entries.push(e);
      }
      e.sep = true; count++;
      DB.upsertKit({ id: k.id, entries: k.entries });
      toast('✓ ' + it.name);
      if (navigator.vibrate) navigator.vibrate(80);
    }
    window.App.render();
  }

  function printKit(k) {
    const p = k.productionId ? DB.production(k.productionId) : null;
    const w = window.open('', '_blank');
    if (!w) { toast('Permita pop-ups para imprimir'); return; }
    const rows = k.entries.map((e) => { const i = DB.item(e.itemId) || {}; return `<tr><td>☐</td><td>☐</td><td>☐</td><td>${esc(i.name || '?')}</td><td>${esc(catLabel(i.category))}</td><td>${esc(i.patrimonio || i.serial || '')}</td></tr>`; }).join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(k.name)}</title><style>body{font-family:system-ui,sans-serif;margin:14mm}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px;text-align:left}</style></head><body>
      <h2>${esc(k.name)}</h2><p>LAGO FILMES${p ? ' · ' + esc(p.name) : ''}${k.ac ? ' · AC: ' + esc(k.ac) : ''}</p>
      <table><tr><th>S</th><th>M</th><th>T</th><th>Equipamento</th><th>Categoria</th><th>Patrimônio/Série</th></tr>${rows}</table>
      ${(k.extras || []).length ? `<h3>Checklist</h3><table>${k.extras.map((x) => `<tr><td style="width:30px">☐</td><td>${esc(x.text)}</td></tr>`).join('')}</table>` : ''}
      <script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }

  function detail(root, id) {
    const k = DB.kit(id);
    if (!k) { root.innerHTML = '<div class="empty">Kit não encontrado. <a href="#/assistente">Voltar</a></div>'; return; }
    k.extras = k.extras || []; k.slots = k.slots || [];
    const p = k.productionId ? DB.production(k.productionId) : null;
    const pct = progress(k);
    const warnings = mountWarnings(k);

    // agrupa por categoria, mantendo a ordem dos slots do modelo
    const byCat = {};
    k.entries.forEach((e) => { const it = DB.item(e.itemId); if (it) (byCat[it.category] = byCat[it.category] || []).push({ e, it }); });
    const cats = [...new Set([...k.slots, ...Object.keys(byCat)])];

    root.innerHTML = `
      <div class="page-head">
        <a class="btn ghost sm" href="${p ? '#/producoes/' + p.id : '#/assistente'}">← Voltar</a>
        <div class="row"><button class="btn sm" id="edit">Editar</button><button class="btn sm" id="print">Imprimir checklist</button><button class="btn sm danger" id="del">Excluir</button></div>
      </div>
      <div class="card stack" style="margin-bottom:12px">
        <div class="row between"><h1 style="margin:0">${esc(k.name)}</h1><b>${pct}%</b></div>
        <div class="muted small">${esc(p ? p.name : 'Sem produção')}${k.ac ? ' · AC: ' + esc(k.ac) : ''}</div>
        <div class="progress"><div style="width:${pct}%"></div></div>
        <div class="row">
          <button class="btn" id="chkQR">Conferir via QR</button>
          <button class="btn" id="chkNFC">Conferir via NFC</button>
          <button class="btn" id="addAny">+ Equipamento</button>
          <button class="btn primary" id="checkout" ${k.entries.length ? '' : 'disabled'}>Dar saída do kit</button>
          <button class="btn" id="checkin" ${k.entries.length ? '' : 'disabled'}>Devolver kit</button>
        </div>
        <div class="small muted">S = Separado · M = Montado · T = Testado</div>
        ${(() => {
          const uses = DB.state.maps.flatMap((m) => m.elements.filter((el) => el.kitId === k.id).map((el) => ({ m, el })));
          return uses.length ? `<div class="small">📍 No mapa: ${uses.map(({ m, el }) => `<a href="#/mapas/${m.id}">${esc(el.label || 'Câmera')}${el.operador ? ' · ' + esc(el.operador) : ''}</a> <span class="muted">(${esc(m.name)})</span>`).join(', ')}</div>` : '';
        })()}
      </div>
      ${warnings.map((w) => `<div class="card small" style="border-color:var(--warn);margin-bottom:8px">⚠️ ${esc(w)}</div>`).join('')}
      ${cats.map((c) => `
        <div class="row between"><div class="group-title">${esc(catLabel(c))}</div><button class="btn sm ghost" data-add="${c}">+ adicionar</button></div>
        <div class="list">${(byCat[c] || []).map(({ e, it }) => `
          <div class="check-row">
            <div><a href="#/estoque/${it.id}" style="color:var(--text);text-decoration:none"><b>${esc(it.name)}</b></a>
              <div class="muted small">${[it.mount, it.patrimonio && '#' + it.patrimonio, statusLabel(it.status)].filter(Boolean).map(esc).join(' · ')}</div></div>
            <div class="steps">${STEPS.map(([key, s, label]) => `<button class="step ${e[key] ? 'on' : ''}" title="${label}" data-item="${it.id}" data-step="${key}">${s}</button>`).join('')}
              <button class="step" title="Remover" data-rm="${it.id}">×</button></div>
          </div>`).join('') || '<div class="muted small" style="padding:4px 2px">Nenhum item.</div>'}</div>`).join('')}
      <div class="row between"><div class="group-title">Checklist do AC</div><button class="btn sm ghost" id="addExtra">+ item</button></div>
      <div class="list">${k.extras.map((x) => `
        <div class="check-row"><div>${esc(x.text)}</div><div class="steps"><button class="step ${x.done ? 'on' : ''}" data-extra="${x.id}">✓</button><button class="step" data-rmx="${x.id}">×</button></div></div>`).join('') || '<div class="muted small">Sem itens.</div>'}</div>`;

    const save = () => { DB.upsertKit({ id: k.id, entries: k.entries, extras: k.extras }); detail(root, id); };
    root.querySelectorAll('[data-step]').forEach((b) => b.onclick = () => {
      const e = k.entries.find((x) => x.itemId === b.dataset.item);
      e[b.dataset.step] = !e[b.dataset.step];
      // marcar etapa posterior implica as anteriores
      if (e[b.dataset.step]) { const idx = STEPS.findIndex((s) => s[0] === b.dataset.step); STEPS.slice(0, idx).forEach(([k2]) => { e[k2] = true; }); }
      save();
    });
    root.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { k.entries = k.entries.filter((x) => x.itemId !== b.dataset.rm); save(); });
    root.querySelectorAll('[data-extra]').forEach((b) => b.onclick = () => { const x = k.extras.find((y) => y.id === b.dataset.extra); x.done = !x.done; save(); });
    root.querySelectorAll('[data-rmx]').forEach((b) => b.onclick = () => { k.extras = k.extras.filter((y) => y.id !== b.dataset.rmx); save(); });
    root.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => pickItems(k, b.dataset.add));
    root.querySelector('#addAny').onclick = () => pickItems(k, '');
    root.querySelector('#addExtra').onclick = () => {
      const t = window.prompt('Novo item do checklist:'); if (!t) return;
      k.extras.push({ id: uid('ex_'), text: t.trim(), done: false }); save();
    };
    root.querySelector('#chkQR').onclick = () => scanCheck(k, 'qr');
    root.querySelector('#chkNFC').onclick = () => scanCheck(k, 'nfc');
    root.querySelector('#checkout').onclick = () => {
      const pending = k.entries.filter((e) => !e.test).length;
      if (pending && !confirmBox(`${pending} item(ns) ainda não testado(s). Dar saída mesmo assim?`)) return;
      k.entries.forEach((e) => DB.setStatus(e.itemId, 'em_uso', `Saída no kit "${k.name}"${p ? ' · ' + p.name : ''}`, k.productionId));
      toast('Saída do kit registrada'); detail(root, id);
    };
    root.querySelector('#checkin').onclick = () => {
      if (!confirmBox('Devolver todos os itens do kit ao estoque?')) return;
      k.entries.forEach((e) => DB.setStatus(e.itemId, 'disponivel', `Devolvido do kit "${k.name}"`));
      toast('Kit devolvido'); detail(root, id);
    };
    root.querySelector('#edit').onclick = () => kitForm({ ...k });
    root.querySelector('#print').onclick = () => printKit(k);
    root.querySelector('#del').onclick = () => { if (confirmBox('Excluir este kit?')) { DB.deleteKit(id); location.hash = p ? '#/producoes/' + p.id : '#/assistente'; } };
  }

  window.AssistenteView = { list, detail, kitForm, kitCard, kitSummary, kitShort };
})();
