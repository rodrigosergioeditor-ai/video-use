/* Estoque: lista, cadastro (manual / QR / NFC), detalhe, saída e devolução */
(function () {
  const MOUNTS = ['', 'PL', 'LPL', 'EF', 'RF', 'E', 'L', 'MFT', 'B4', 'Outro'];
  let filter = { q: '', cat: '', status: '' };

  function itemRow(it) {
    const prod = it.productionId ? DB.production(it.productionId) : null;
    return `<div class="item-row" data-go="#/estoque/${it.id}">
      <div class="ico">${catIcon(it.category)}</div>
      <div><div class="title">${esc(it.name)}</div>
        <div class="meta">${esc(catLabel(it.category))}${it.patrimonio ? ' · #' + esc(it.patrimonio) : ''}${it.mount ? ' · ' + esc(it.mount) : ''}${prod ? ' · ' + esc(prod.name) : ''}</div></div>
      <span class="badge ${it.status}">${statusLabel(it.status)}</span>
    </div>`;
  }

  function list(root) {
    const items = DB.state.items;
    const counts = {};
    items.forEach((i) => { counts[i.category] = (counts[i.category] || 0) + 1; });
    const cats = CATEGORIES.filter((c) => counts[c.id]);

    root.innerHTML = `
      <div class="page-head">
        <h1>Estoque <span class="muted small">(${items.length})</span></h1>
        <div class="row">
          <button class="btn" id="addQR">Cadastrar via QR</button>
          <button class="btn" id="addNFC">Cadastrar via NFC</button>
          <button class="btn primary" id="addNew">+ Novo item</button>
        </div>
      </div>
      <div class="row" style="margin-bottom:10px">
        <input class="search" id="q" placeholder="Buscar por nome, série, patrimônio…" value="${esc(filter.q)}">
        <select id="st" style="width:auto"><option value="">Todos status</option>${STATUS.map((s) => `<option value="${s.id}" ${filter.status === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
      </div>
      <div class="chips"><button class="chip ${!filter.cat ? 'active' : ''}" data-cat="">Todos</button>${cats.map((c) => `<button class="chip ${filter.cat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label} (${counts[c.id]})</button>`).join('')}</div>
      <div class="list" id="list"></div>
      <div class="row" style="margin-top:14px"><button class="btn sm ghost" id="printAll">Imprimir etiquetas QR (filtro atual)</button></div>`;

    const renderList = () => {
      const q = filter.q.toLowerCase();
      const shown = items.filter((i) =>
        (!filter.cat || i.category === filter.cat) &&
        (!filter.status || i.status === filter.status) &&
        (!q || [i.name, i.brand, i.model, i.serial, i.patrimonio, i.location, i.nfc, i.qr].join(' ').toLowerCase().includes(q)))
        .sort((a, b) => a.name.localeCompare(b.name));
      root.querySelector('#list').innerHTML = shown.length ? shown.map(itemRow).join('') :
        `<div class="empty">${items.length ? 'Nenhum item encontrado.' : 'Nenhum equipamento cadastrado ainda.<br>Use <b>+ Novo item</b>, leia um <b>QR Code</b> ou aproxime uma <b>tag NFC</b>.'}</div>`;
      return shown;
    };
    let shown = renderList();

    root.querySelector('#q').addEventListener('input', (e) => { filter.q = e.target.value; shown = renderList(); });
    root.querySelector('#st').addEventListener('change', (e) => { filter.status = e.target.value; shown = renderList(); });
    root.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => { filter.cat = c.dataset.cat; list(root); }));
    root.querySelector('#addNew').onclick = () => itemForm({});
    root.querySelector('#addQR').onclick = async () => {
      const code = await Scanner.scanQR('Leia o QR do equipamento');
      if (code) handleCode(code, 'qr');
    };
    root.querySelector('#addNFC').onclick = async () => {
      const code = Scanner.nfcCode(await Scanner.scanNFC());
      if (code) handleCode(code, 'nfc');
    };
    root.querySelector('#printAll').onclick = () => shown.length ? Scanner.printLabels(shown) : toast('Nada para imprimir');
  }

  /** Código lido (QR/NFC): abre item existente ou inicia cadastro. */
  function handleCode(code, kind) {
    code = normalizeCode(code);
    const found = DB.itemByTag(code);
    if (found) { location.hash = '#/estoque/' + found.id; toast('Encontrado: ' + found.name); return; }
    openModal(`
      <h2>Código não cadastrado</h2>
      <p>Lido via ${kind === 'nfc' ? 'NFC' : 'QR Code'}: <code>${esc(code)}</code></p>
      <div class="modal-actions">
        <button class="btn" data-close>Cancelar</button>
        <button class="btn" id="linkExisting">Vincular a item existente</button>
        <button class="btn primary" id="newWith">Cadastrar novo item</button>
      </div>`, (m) => {
      m.querySelector('#newWith').onclick = () => itemForm({ [kind]: code });
      m.querySelector('#linkExisting').onclick = () => linkToExisting(code, kind);
    });
  }

  function linkToExisting(code, kind) {
    const items = [...DB.state.items].sort((a, b) => a.name.localeCompare(b.name));
    openModal(`
      <h2>Vincular ${kind === 'nfc' ? 'tag NFC' : 'QR Code'}</h2>
      <input id="lq" placeholder="Buscar item…" style="margin-bottom:8px">
      <div class="picker-list" id="pl"></div>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button></div>`, (m) => {
      const render = (q = '') => {
        m.querySelector('#pl').innerHTML = items.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()))
          .map((i) => `<button class="btn" style="justify-content:flex-start" data-id="${i.id}">${esc(i.name)} <span class="muted small">${esc(catLabel(i.category))}</span></button>`).join('') || '<p class="muted">Nenhum item.</p>';
        m.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => {
          DB.upsertItem({ id: b.dataset.id, [kind]: code });
          DB.log(b.dataset.id, 'tag', `${kind.toUpperCase()} vinculado: ${code}`); DB.save();
          closeModal(); toast('Código vinculado'); location.hash = '#/estoque/' + b.dataset.id;
        });
      };
      render();
      m.querySelector('#lq').addEventListener('input', (e) => render(e.target.value));
    });
  }

  function itemForm(it) {
    const isNew = !it.id;
    openModal(`
      <h2>${isNew ? 'Novo equipamento' : 'Editar equipamento'}</h2>
      <form id="f" class="form-grid">
        <label class="full">Nome *<input name="name" required value="${esc(it.name)}" placeholder="Ex.: ARRI Alexa Mini LF #1"></label>
        <label>Categoria<select name="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${it.category === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}</select></label>
        <label>Montagem (mount)<select name="mount">${MOUNTS.map((m) => `<option ${it.mount === m ? 'selected' : ''} value="${m}">${m || '—'}</option>`).join('')}</select></label>
        <label>Marca<input name="brand" value="${esc(it.brand)}"></label>
        <label>Modelo<input name="model" value="${esc(it.model)}"></label>
        <label>Nº de série<input name="serial" value="${esc(it.serial)}"></label>
        <label>Patrimônio<input name="patrimonio" value="${esc(it.patrimonio)}"></label>
        <label>Tag NFC
          <div class="row" style="flex-wrap:nowrap"><input name="nfc" value="${esc(it.nfc)}" placeholder="ID da tag"><button type="button" class="btn sm" id="readNfc">Ler</button></div></label>
        <label>QR Code
          <div class="row" style="flex-wrap:nowrap"><input name="qr" value="${esc(it.qr)}" placeholder="Conteúdo do QR"><button type="button" class="btn sm" id="readQr">Ler</button></div></label>
        <label>Local / Case<input name="location" value="${esc(it.location)}" placeholder="Ex.: Prateleira B2 · Case 04"></label>
        <label>Valor (R$)<input name="value" inputmode="decimal" value="${esc(it.value)}"></label>
        ${isNew ? `<label>Status<select name="status">${STATUS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select></label>` : ''}
        <label class="full">Observações<textarea name="notes" placeholder="Acessórios inclusos, avarias…">${esc(it.notes)}</textarea></label>
      </form>
      <div class="modal-actions">
        <button class="btn" data-close>Cancelar</button>
        <button class="btn primary" id="save">Salvar</button>
      </div>`, (m) => {
      const f = m.querySelector('#f');
      const draft = () => ({ ...it, ...formData(f) });
      m.querySelector('#readNfc').onclick = async () => {
        const d = draft();
        const code = Scanner.nfcCode(await Scanner.scanNFC());
        if (code) d.nfc = code;
        itemForm(d);
      };
      m.querySelector('#readQr').onclick = async () => {
        const d = draft();
        const code = await Scanner.scanQR();
        if (code) d.qr = code;
        itemForm(d);
      };
      m.querySelector('#save').onclick = () => {
        if (!f.reportValidity()) return;
        const d = draft();
        for (const k of ['nfc', 'qr']) {
          const other = d[k] && DB.itemByTag(d[k]);
          if (other && other.id !== d.id) { toast(`Este ${k.toUpperCase()} já pertence a "${other.name}"`); return; }
        }
        const id = DB.upsertItem(d);
        closeModal();
        toast(isNew ? 'Equipamento cadastrado' : 'Alterações salvas');
        location.hash = '#/estoque/' + id;
        if (!isNew) window.App.render();
      };
    });
  }

  function checkoutDialog(it) {
    const prods = DB.state.productions;
    openModal(`
      <h2>Saída · ${esc(it.name)}</h2>
      <form id="f" class="form-grid">
        <label class="full">Produção<select name="productionId"><option value="">— Sem produção —</option>${prods.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
        <label>Tipo<select name="status"><option value="em_uso">Saída (em uso)</option><option value="reservado">Reserva</option></select></label>
        <label>Responsável<input name="who" placeholder="Nome"></label>
        <label class="full">Observação<input name="note" placeholder="Ex.: saiu com 2 baterias"></label>
      </form>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="ok">Confirmar</button></div>`, (m) => {
      m.querySelector('#ok').onclick = () => {
        const d = formData(m.querySelector('#f'));
        const prod = d.productionId ? DB.production(d.productionId) : null;
        const note = [statusLabel(d.status), prod && prod.name, d.who && 'resp.: ' + d.who, d.note].filter(Boolean).join(' · ');
        DB.setStatus(it.id, d.status, note, d.productionId);
        closeModal(); toast('Saída registrada'); window.App.render();
      };
    });
  }

  async function detail(root, id) {
    const it = DB.item(id);
    if (!it) { root.innerHTML = '<div class="empty">Item não encontrado. <a href="#/estoque">Voltar</a></div>'; return; }
    const prod = it.productionId ? DB.production(it.productionId) : null;
    const logs = DB.logsFor(id).slice(0, 50);
    const qrText = it.qr || tagLink(it);
    const shortCode = it.qr ? normalizeCode(it.qr) : `LAGO:${it.id}`;
    root.innerHTML = `
      <div class="page-head">
        <div class="row"><a class="btn ghost sm" href="#/estoque">← Estoque</a></div>
        <div class="row">
          <button class="btn sm" id="edit">Editar</button>
          <button class="btn sm danger" id="del">Excluir</button>
        </div>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
        <div class="card stack">
          <div class="row"><div class="item-row" style="padding:0;border:0;background:none;grid-template-columns:44px 1fr;cursor:default"><div class="ico">${catIcon(it.category)}</div>
            <div><h1 style="margin:0">${esc(it.name)}</h1><div class="muted small">${esc(catLabel(it.category))}</div></div></div></div>
          <div class="row"><span class="badge ${it.status}">${statusLabel(it.status)}</span>${prod ? `<a href="#/producoes/${prod.id}" class="small">${esc(prod.name)}</a>` : ''}</div>
          <table>
            ${[['Marca', it.brand], ['Modelo', it.model], ['Montagem', it.mount], ['Nº de série', it.serial], ['Patrimônio', it.patrimonio], ['Local', it.location], ['Valor', it.value && 'R$ ' + it.value], ['Tag NFC', it.nfc], ['QR Code', it.qr]]
              .filter(([, v]) => v).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}
          </table>
          ${it.notes ? `<p class="small">${esc(it.notes)}</p>` : ''}
          <div class="row">
            ${it.status === 'disponivel' || it.status === 'reservado' ? '<button class="btn primary" id="out">Registrar saída</button>' : ''}
            ${it.status !== 'disponivel' ? '<button class="btn primary" id="back">Devolver / Disponível</button>' : ''}
            ${it.status !== 'manutencao' ? '<button class="btn" id="maint">Enviar p/ manutenção</button>' : ''}
          </div>
        </div>
        <div class="card stack" style="align-items:center;text-align:center">
          <h2>Etiqueta</h2>
          <div class="qr-box" id="qr"><span class="muted small">Gerando QR…</span></div>
          <code class="small">${esc(shortCode)}</code>
          <div class="row" style="justify-content:center">
            <button class="btn sm" id="print">Imprimir etiqueta</button>
            <button class="btn sm" id="writeNfc">Gravar em tag NFC</button>
            ${isIOS ? '' : '<button class="btn sm" id="linkNfc">Vincular tag NFC</button>'}
            <button class="btn sm" id="copyLink">Copiar link da tag</button>
          </div>
        </div>
      </div>
      <h2 style="margin-top:18px">Histórico</h2>
      <div class="card">${logs.length ? `<table>${logs.map((l) => `<tr><td class="small muted" style="white-space:nowrap">${fmtDateTime(l.at)}</td><td>${esc(l.note)}</td></tr>`).join('')}</table>` : '<p class="muted">Sem movimentações.</p>'}</div>`;

    Scanner.qrSVG(qrText).then((svg) => { const el = root.querySelector('#qr'); if (el) el.innerHTML = svg; })
      .catch(() => { const el = root.querySelector('#qr'); if (el) el.innerHTML = '<span class="muted small" style="color:#333">QR indisponível offline</span>'; });

    root.querySelector('#edit').onclick = () => itemForm({ ...it });
    root.querySelector('#del').onclick = () => {
      if (confirmBox(`Excluir "${it.name}"?`)) { DB.deleteItem(id); toast('Item excluído'); location.hash = '#/estoque'; }
    };
    const on = (sel, fn) => { const el = root.querySelector(sel); if (el) el.onclick = fn; };
    on('#out', () => checkoutDialog(it));
    on('#back', () => { DB.setStatus(id, 'disponivel', 'Devolvido ao estoque'); toast('Devolvido'); window.App.render(); });
    on('#maint', () => {
      const note = window.prompt('Motivo da manutenção:', '');
      if (note === null) return;
      DB.setStatus(id, 'manutencao', 'Manutenção' + (note ? ': ' + note : '')); window.App.render();
    });
    on('#print', () => Scanner.printLabels([it]));
    on('#copyLink', () => Scanner.copyText(tagLink(it)));
    on('#writeNfc', async () => {
      if (!Scanner.nfcSupported() && isIOS) { Scanner.iosNfcGuide(tagLink(it)); return; }
      const ok = await Scanner.writeNFC(tagLink(it));
      if (ok) { DB.upsertItem({ id: it.id, nfc: `LAGO:${it.id}` }); window.App.render(); }
    });
    on('#linkNfc', async () => {
      const code = Scanner.nfcCode(await Scanner.scanNFC('Aproxime a tag para vincular'));
      if (!code) return;
      const other = DB.itemByTag(code);
      if (other && other.id !== it.id) { toast(`Tag já pertence a "${other.name}"`); return; }
      DB.upsertItem({ id: it.id, nfc: code }); DB.log(it.id, 'tag', 'NFC vinculado: ' + code); DB.save();
      toast('Tag vinculada'); window.App.render();
    });
  }

  window.EstoqueView = { list, detail, handleCode, itemForm, itemRow };
})();
