/* Produções de set: dados, equipe, diárias (ordem do dia), equipamentos, mapas e kits */
(function () {
  const tabState = {};

  function list(root) {
    const prods = [...DB.state.productions].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    root.innerHTML = `
      <div class="page-head"><h1>Produções</h1><button class="btn primary" id="new">+ Nova produção</button></div>
      <div class="grid">${prods.map((p) => {
        const out = DB.state.items.filter((i) => i.productionId === p.id).length;
        return `<div class="card link stack" data-go="#/producoes/${p.id}" style="gap:6px">
          <h2 style="margin:0">${esc(p.name)}</h2>
          <div class="muted small">${esc(p.client || '')}${p.client && p.startDate ? ' · ' : ''}${fmtDate(p.startDate)}${p.endDate ? ' → ' + fmtDate(p.endDate) : ''}</div>
          <div class="row small"><span class="badge reservado">${(p.days || []).length} diária(s)</span><span class="badge em_uso">${out} equip.</span></div>
        </div>`;
      }).join('') || '<div class="empty" style="grid-column:1/-1">Nenhuma produção ainda. Crie a primeira!</div>'}</div>`;
    root.querySelector('#new').onclick = () => prodForm({});
  }

  function prodForm(p) {
    const isNew = !p.id;
    openModal(`
      <h2>${isNew ? 'Nova produção' : 'Editar produção'}</h2>
      <form id="f" class="form-grid">
        <label class="full">Nome do projeto *<input name="name" required value="${esc(p.name)}" placeholder="Ex.: Comercial Verão 2027"></label>
        <label>Cliente / Agência<input name="client" value="${esc(p.client)}"></label>
        <label>Tipo<select name="kind">${['Publicidade', 'Longa-metragem', 'Curta', 'Série', 'Videoclipe', 'Institucional', 'Documentário', 'Evento'].map((k) => `<option ${p.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        <label>Início<input type="date" name="startDate" value="${esc(p.startDate)}"></label>
        <label>Fim<input type="date" name="endDate" value="${esc(p.endDate)}"></label>
        <label>Diretor(a)<input name="director" value="${esc(p.director)}"></label>
        <label>Dir. de fotografia<input name="dop" value="${esc(p.dop)}"></label>
        <label>Produtor(a)<input name="producer" value="${esc(p.producer)}"></label>
        <label>1º assistente de câmera<input name="ac" value="${esc(p.ac)}"></label>
        <label class="full">Observações<textarea name="notes">${esc(p.notes)}</textarea></label>
      </form>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="save">Salvar</button></div>`, (m) => {
      m.querySelector('#save').onclick = () => {
        const f = m.querySelector('#f');
        if (!f.reportValidity()) return;
        const id = DB.upsertProduction({ ...p, ...formData(f) });
        closeModal(); toast('Produção salva');
        location.hash = '#/producoes/' + id; window.App.render();
      };
    });
  }

  function dayForm(p, day) {
    const isNew = !day.id;
    openModal(`
      <h2>${isNew ? 'Nova diária' : 'Editar diária'}</h2>
      <form id="f" class="form-grid">
        <label>Data<input type="date" name="date" value="${esc(day.date || today())}"></label>
        <label>Call (chegada)<input type="time" name="call" value="${esc(day.call || '07:00')}"></label>
        <label>Previsão de término<input type="time" name="wrap" value="${esc(day.wrap)}"></label>
        <label class="full">Locação / Endereço<input name="location" value="${esc(day.location)}"></label>
        <label class="full">Cenas / Planos<textarea name="scenes" placeholder="Cena 1 – INT. Sala – Dia&#10;Cena 4 – EXT. Lago – Pôr do sol">${esc(day.scenes)}</textarea></label>
        <label class="full">Observações (clima, alimentação, estacionamento…)<textarea name="notes">${esc(day.notes)}</textarea></label>
      </form>
      <div class="modal-actions">
        ${!isNew ? '<button class="btn danger" id="del">Excluir</button>' : ''}
        <button class="btn" data-close>Cancelar</button><button class="btn primary" id="save">Salvar</button></div>`, (m) => {
      m.querySelector('#save').onclick = () => {
        const d = formData(m.querySelector('#f'));
        const days = [...(p.days || [])];
        if (isNew) days.push({ id: uid('dy_'), ...d });
        else days[days.findIndex((x) => x.id === day.id)] = { ...day, ...d };
        days.sort((a, b) => (a.date + a.call).localeCompare(b.date + b.call));
        DB.upsertProduction({ id: p.id, days });
        closeModal(); window.App.render();
      };
      const del = m.querySelector('#del');
      if (del) del.onclick = () => {
        if (!confirmBox('Excluir esta diária?')) return;
        DB.upsertProduction({ id: p.id, days: p.days.filter((x) => x.id !== day.id) });
        closeModal(); window.App.render();
      };
    });
  }

  function printCallSheet(p, day) {
    const kits = DB.state.kits.filter((k) => k.productionId === p.id && (!k.dayId || k.dayId === day.id));
    const w = window.open('', '_blank');
    if (!w) { toast('Permita pop-ups para imprimir'); return; }
    const row = (k, v) => v ? `<tr><th>${k}</th><td>${esc(v)}</td></tr>` : '';
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Ordem do dia · ${esc(p.name)}</title>
      <style>body{font-family:system-ui,sans-serif;margin:14mm;color:#111}h1{margin:0}table{border-collapse:collapse;width:100%;margin:10px 0}
      th,td{border:1px solid #bbb;padding:6px;text-align:left;vertical-align:top}th{width:28%;background:#f3f3f3}pre{white-space:pre-wrap;font:inherit;margin:0}</style></head><body>
      <h1>ORDEM DO DIA</h1><p><b>LAGO FILMES</b> · ${esc(p.name)} ${p.client ? '· ' + esc(p.client) : ''}</p>
      <table>${row('Data', fmtDate(day.date))}${row('Call', day.call)}${row('Previsão de término', day.wrap)}${row('Locação', day.location)}
      ${row('Direção', p.director)}${row('Fotografia', p.dop)}${row('Produção', p.producer)}${row('1º AC', p.ac)}</table>
      <h3>Cenas / Planos</h3><table><tr><td><pre>${esc(day.scenes || '—')}</pre></td></tr></table>
      ${day.notes ? `<h3>Observações</h3><table><tr><td><pre>${esc(day.notes)}</pre></td></tr></table>` : ''}
      ${(p.crew || []).length ? `<h3>Equipe</h3><table>${p.crew.map((c) => `<tr><th>${esc(c.role)}</th><td>${esc(c.name)} ${c.phone ? '· ' + esc(c.phone) : ''}</td></tr>`).join('')}</table>` : ''}
      ${kits.length ? `<h3>Kits de câmera</h3>${kits.map((k) => `<p><b>${esc(k.name)}</b>: ${k.entries.map((e) => esc((DB.item(e.itemId) || {}).name || '?')).join(', ')}</p>`).join('')}` : ''}
      <script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }

  function crewForm(p) {
    const crew = p.crew || [];
    openModal(`
      <h2>Equipe</h2>
      <div class="stack" id="rows">${crew.map((c, i) => crewRow(c, i)).join('')}</div>
      <button class="btn sm" id="add" style="margin-top:8px">+ Adicionar pessoa</button>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="save">Salvar</button></div>`, (m) => {
      m.querySelector('#add').onclick = () => m.querySelector('#rows').insertAdjacentHTML('beforeend', crewRow({}, Date.now()));
      m.querySelector('#save').onclick = () => {
        const rows = [...m.querySelectorAll('.crew-row')].map((r) => ({
          role: r.querySelector('[name=role]').value.trim(), name: r.querySelector('[name=name]').value.trim(), phone: r.querySelector('[name=phone]').value.trim(),
        })).filter((c) => c.name || c.role);
        DB.upsertProduction({ id: p.id, crew: rows }); closeModal(); window.App.render();
      };
      m.addEventListener('click', (e) => { if (e.target.matches('.rm')) e.target.closest('.crew-row').remove(); });
    });
  }
  const crewRow = (c) => `<div class="crew-row row" style="flex-wrap:nowrap">
    <input name="role" placeholder="Função" value="${esc(c.role)}" list="roles"><input name="name" placeholder="Nome" value="${esc(c.name)}">
    <input name="phone" placeholder="Telefone" value="${esc(c.phone)}" inputmode="tel"><button type="button" class="btn sm danger rm">×</button></div>
    <datalist id="roles">${['Diretor(a)', 'Assistente de direção', 'Dir. de fotografia', '1º AC', '2º AC', 'Logger / DIT', 'Operador de câmera', 'Operador de gimbal', 'Operador de grua', 'Maquinista', 'Gaffer', 'Eletricista', 'Som direto', 'Produtor(a)', 'Platô', 'Arte', 'Figurino', 'Maquiagem'].map((r) => `<option>${r}</option>`).join('')}</datalist>`;

  /** Seleção de equipamentos disponíveis para reservar na produção. */
  function reserveDialog(p) {
    const avail = DB.state.items.filter((i) => i.status === 'disponivel').sort((a, b) => (a.category + a.name).localeCompare(b.category + b.name));
    openModal(`
      <h2>Reservar equipamentos</h2>
      <input id="q" placeholder="Buscar…" style="margin-bottom:8px">
      <div class="picker-list" id="pl">${avail.map((i) => `<label data-n="${esc((i.name + ' ' + catLabel(i.category)).toLowerCase())}"><input type="checkbox" value="${i.id}"> <span>${esc(i.name)}<br><span class="muted small">${esc(catLabel(i.category))}</span></span></label>`).join('') || '<p class="muted">Nenhum item disponível.</p>'}</div>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="ok">Reservar selecionados</button></div>`, (m) => {
      m.querySelector('#q').addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        m.querySelectorAll('#pl label').forEach((l) => { l.style.display = l.dataset.n.includes(q) ? '' : 'none'; });
      });
      m.querySelector('#ok').onclick = () => {
        const ids = [...m.querySelectorAll('input[type=checkbox]:checked')].map((c) => c.value);
        ids.forEach((id) => DB.setStatus(id, 'reservado', `Reservado · ${p.name}`, p.id));
        closeModal(); toast(`${ids.length} item(ns) reservado(s)`); window.App.render();
      };
    });
  }

  /** Leitura contínua (QR ou NFC) para saída/devolução em lote. */
  async function batchScan(p, mode, via) {
    let count = 0;
    for (;;) {
      const title = `${mode === 'out' ? 'Saída' : 'Devolução'} · ${count} lido(s) — leia o próximo`;
      const code = via === 'nfc' ? Scanner.nfcCode(await Scanner.scanNFC(title)) : await Scanner.scanQR(title);
      if (!code) break;
      const it = DB.itemByTag(code);
      if (!it) { toast('Código não cadastrado: ' + code); continue; }
      if (mode === 'out') DB.setStatus(it.id, 'em_uso', `Saída · ${p.name}`, p.id);
      else DB.setStatus(it.id, 'disponivel', `Devolvido · ${p.name}`);
      count++;
      toast(`✓ ${it.name}`);
      if (navigator.vibrate) navigator.vibrate(80);
    }
    if (count) toast(`${count} item(ns) processado(s)`);
    window.App.render();
  }

  function detail(root, id) {
    const p = DB.production(id);
    if (!p) { root.innerHTML = '<div class="empty">Produção não encontrada. <a href="#/producoes">Voltar</a></div>'; return; }
    const tab = tabState[id] || 'diarias';
    const items = DB.state.items.filter((i) => i.productionId === id);
    const maps = DB.state.maps.filter((m) => m.productionId === id);
    const kits = DB.state.kits.filter((k) => k.productionId === id);

    root.innerHTML = `
      <div class="page-head">
        <a class="btn ghost sm" href="#/producoes">← Produções</a>
        <div class="row"><button class="btn sm" id="edit">Editar</button><button class="btn sm danger" id="del">Excluir</button></div>
      </div>
      <div class="card" style="margin-bottom:14px">
        <h1>${esc(p.name)}</h1>
        <div class="muted small">${[p.kind, p.client, p.startDate && fmtDate(p.startDate) + (p.endDate ? ' → ' + fmtDate(p.endDate) : '')].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="row small" style="margin-top:8px;gap:14px">
          ${p.director ? `<span><span class="muted">Direção:</span> ${esc(p.director)}</span>` : ''}
          ${p.dop ? `<span><span class="muted">DoP:</span> ${esc(p.dop)}</span>` : ''}
          ${p.producer ? `<span><span class="muted">Produção:</span> ${esc(p.producer)}</span>` : ''}
          ${p.ac ? `<span><span class="muted">1º AC:</span> ${esc(p.ac)}</span>` : ''}
        </div>
        ${p.notes ? `<p class="small">${esc(p.notes)}</p>` : ''}
      </div>
      <div class="tabs">
        ${[['diarias', `Diárias (${(p.days || []).length})`], ['equip', `Equipamentos (${items.length})`], ['mapas', `Mapas de câmera (${maps.length})`], ['kits', `Kits AC (${kits.length})`], ['equipe', `Equipe (${(p.crew || []).length})`]]
          .map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <div id="tabBody"></div>`;

    const body = root.querySelector('#tabBody');
    if (tab === 'diarias') {
      body.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn primary" id="addDay">+ Diária</button></div>
        <div class="list">${(p.days || []).map((d) => `
          <div class="card">
            <div class="row between"><div><b>${fmtDate(d.date)}</b> <span class="muted">· Call ${esc(d.call || '')}${d.wrap ? ' – ' + esc(d.wrap) : ''}</span></div>
              <div class="row"><button class="btn sm" data-print="${d.id}">Ordem do dia</button><button class="btn sm" data-day="${d.id}">Editar</button></div></div>
            ${d.location ? `<div class="small">📍 ${esc(d.location)}</div>` : ''}
            ${d.scenes ? `<pre class="small" style="white-space:pre-wrap;margin:6px 0 0;font-family:inherit">${esc(d.scenes)}</pre>` : ''}
          </div>`).join('') || '<div class="empty">Nenhuma diária cadastrada.</div>'}</div>`;
      body.querySelector('#addDay').onclick = () => dayForm(p, {});
      body.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => dayForm(p, p.days.find((d) => d.id === b.dataset.day)));
      body.querySelectorAll('[data-print]').forEach((b) => b.onclick = () => printCallSheet(p, p.days.find((d) => d.id === b.dataset.print)));
    } else if (tab === 'equip') {
      body.innerHTML = `
        <div class="row" style="margin-bottom:10px">
          <button class="btn" id="reserve">+ Reservar do estoque</button>
          <button class="btn primary" id="outQR">Saída via QR</button>
          <button class="btn primary" id="outNFC">Saída via NFC</button>
          <button class="btn" id="inQR">Devolução via QR</button>
          <button class="btn" id="inNFC">Devolução via NFC</button>
          ${items.length ? '<button class="btn danger" id="returnAll">Devolver tudo</button>' : ''}
        </div>
        <div class="list">${items.map(EstoqueView.itemRow).join('') || '<div class="empty">Nenhum equipamento vinculado.</div>'}</div>`;
      body.querySelector('#reserve').onclick = () => reserveDialog(p);
      body.querySelector('#outQR').onclick = () => batchScan(p, 'out', 'qr');
      body.querySelector('#outNFC').onclick = () => batchScan(p, 'out', 'nfc');
      body.querySelector('#inQR').onclick = () => batchScan(p, 'in', 'qr');
      body.querySelector('#inNFC').onclick = () => batchScan(p, 'in', 'nfc');
      const ra = body.querySelector('#returnAll');
      if (ra) ra.onclick = () => {
        if (!confirmBox(`Devolver ${items.length} item(ns) ao estoque?`)) return;
        items.forEach((i) => DB.setStatus(i.id, 'disponivel', `Devolvido · ${p.name}`));
        toast('Tudo devolvido'); window.App.render();
      };
    } else if (tab === 'mapas') {
      body.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn primary" id="newMap">+ Novo mapa de câmeras</button></div>
        <div class="grid">${maps.map((m) => `<div class="card link" data-go="#/mapas/${m.id}"><b>${esc(m.name)}</b><div class="muted small">${esc(m.scene || '')} · ${m.elements.length} elemento(s)</div></div>`).join('') || '<div class="empty" style="grid-column:1/-1">Nenhum mapa para esta produção.</div>'}</div>`;
      body.querySelector('#newMap').onclick = () => MapaView.newMapDialog(p.id);
    } else if (tab === 'kits') {
      body.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn primary" id="newKit">+ Novo kit de câmera</button></div>
        <div class="list">${kits.map(AssistenteView.kitCard).join('') || '<div class="empty">Nenhum kit montado para esta produção.</div>'}</div>`;
      body.querySelector('#newKit').onclick = () => AssistenteView.kitForm({ productionId: p.id });
    } else if (tab === 'equipe') {
      body.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn primary" id="crew">Editar equipe</button></div>
        <div class="card">${(p.crew || []).length ? `<table>${p.crew.map((c) => `<tr><th>${esc(c.role)}</th><td>${esc(c.name)}</td><td>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Nenhuma pessoa cadastrada.</p>'}</div>`;
      body.querySelector('#crew').onclick = () => crewForm(p);
    }

    root.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { tabState[id] = b.dataset.tab; detail(root, id); });
    root.querySelector('#edit').onclick = () => prodForm({ ...p });
    root.querySelector('#del').onclick = () => {
      if (!confirmBox(`Excluir a produção "${p.name}"? Mapas e kits dela também serão removidos.`)) return;
      DB.state.items.filter((i) => i.productionId === id).forEach((i) => DB.setStatus(i.id, 'disponivel', 'Produção excluída'));
      DB.deleteProduction(id); location.hash = '#/producoes';
    };
  }

  window.ProducoesView = { list, detail, prodForm };
})();
