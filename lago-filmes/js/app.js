/* Roteador, painel inicial, leitura global de QR/NFC, backup e dados de exemplo */
(function () {
  const view = () => document.getElementById('view');

  function home(root) {
    const s = DB.state;
    const count = (st) => s.items.filter((i) => i.status === st).length;
    const upcoming = s.productions.flatMap((p) => (p.days || []).map((d) => ({ p, d })))
      .filter(({ d }) => d.date >= today()).sort((a, b) => (a.d.date + a.d.call).localeCompare(b.d.date + b.d.call)).slice(0, 5);
    const recent = s.logs.slice(0, 8);
    const pendingKits = s.kits.filter((k) => k.entries.some((e) => !e.test));

    root.innerHTML = `
      <h1>Olá, equipe Lago Filmes 🎬</h1>
      <p class="muted small" style="margin-top:0">Estoque, set e câmera num só lugar.</p>
      <div class="grid stats" style="margin-bottom:14px">
        <a class="card stat" href="#/estoque" style="text-decoration:none;color:inherit"><b>${s.items.length}</b><span>Equipamentos</span></a>
        <div class="card stat"><b style="color:var(--ok)">${count('disponivel')}</b><span>Disponíveis</span></div>
        <div class="card stat"><b style="color:var(--info)">${count('em_uso')}</b><span>Em uso</span></div>
        <div class="card stat"><b style="color:var(--warn)">${count('reservado')}</b><span>Reservados</span></div>
        <div class="card stat"><b style="color:var(--bad)">${count('manutencao')}</b><span>Manutenção</span></div>
        <a class="card stat" href="#/producoes" style="text-decoration:none;color:inherit"><b>${s.productions.length}</b><span>Produções</span></a>
      </div>
      <div class="group-title">Ações rápidas</div>
      <div class="row" style="margin-bottom:16px">
        <button class="btn primary" id="hQR">Ler QR Code</button>
        <button class="btn primary" id="hNFC">Ler tag NFC</button>
        <button class="btn" id="hItem">+ Equipamento</button>
        <button class="btn" id="hProd">+ Produção</button>
        <button class="btn" id="hMap">+ Mapa de câmeras</button>
        <button class="btn" id="hKit">+ Kit de câmera</button>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div class="card">
          <h2>Próximas diárias</h2>
          ${upcoming.length ? `<table>${upcoming.map(({ p, d }) => `<tr data-go="#/producoes/${p.id}" style="cursor:pointer"><td style="white-space:nowrap"><b>${fmtDate(d.date)}</b><br><span class="muted small">${esc(d.call || '')}</span></td><td>${esc(p.name)}<br><span class="muted small">${esc(d.location || '')}</span></td></tr>`).join('')}</table>` : '<p class="muted small">Nenhuma diária agendada.</p>'}
        </div>
        <div class="card">
          <h2>Kits pendentes</h2>
          ${pendingKits.length ? `<div class="list">${pendingKits.slice(0, 5).map(AssistenteView.kitCard).join('')}</div>` : '<p class="muted small">Nenhum kit com pendências.</p>'}
        </div>
        <div class="card">
          <h2>Movimentações recentes</h2>
          ${recent.length ? `<table>${recent.map((l) => { const it = DB.item(l.itemId); return `<tr><td class="muted small" style="white-space:nowrap">${fmtDateTime(l.at)}</td><td>${it ? `<a href="#/estoque/${it.id}">${esc(it.name)}</a>` : '<span class="muted">(removido)</span>'}<br><span class="small muted">${esc(l.note)}</span></td></tr>`; }).join('')}</table>` : '<p class="muted small">Sem movimentações.</p>'}
        </div>
      </div>
      <div class="card" style="margin-top:14px" id="cloudPanel"></div>
      <div class="card" style="margin-top:14px">
        <h2>Dados e backup</h2>
        <p class="muted small">${Sync.active ? 'Os dados estão sincronizados com a nuvem e também ficam guardados neste aparelho para uso offline. Importar um backup <b>soma</b> os registros aos da nuvem.' : 'Sem a nuvem, os dados ficam só neste aparelho. Exporte um backup regularmente.'}</p>
        <div class="row">
          <button class="btn" id="exp">Exportar backup (.json)</button>
          <label class="btn" style="flex-direction:row;color:var(--text)">Importar backup<input type="file" accept="application/json,.json" id="imp" hidden></label>
          ${s.items.length ? '' : '<button class="btn" id="demo">Carregar dados de exemplo</button>'}
          ${Sync.active ? '' : '<button class="btn danger" id="reset">Apagar tudo</button>'}
        </div>
        <p class="muted small" style="margin-top:10px">NFC: ${Scanner.nfcSupported() ? '<span style="color:var(--ok)">disponível neste aparelho</span>' : isIOS ? '<a href="#" id="iosNfc">iPhone — leitura pelo sistema (ver como)</a>' : 'indisponível neste navegador (use Chrome no Android)'} · Câmera/QR: ${navigator.mediaDevices ? 'disponível' : 'indisponível'}</p>
      </div>`;

    root.querySelector('#hQR').onclick = globalQR;
    root.querySelector('#hNFC').onclick = globalNFC;
    root.querySelector('#hItem').onclick = () => EstoqueView.itemForm({});
    root.querySelector('#hProd').onclick = () => ProducoesView.prodForm({});
    root.querySelector('#hMap').onclick = () => MapaView.newMapDialog('');
    root.querySelector('#hKit').onclick = () => AssistenteView.kitForm({});
    root.querySelector('#exp').onclick = () => DB.exportJSON();
    root.querySelector('#imp').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (!confirmBox(Sync.active ? 'Importar vai somar os registros do backup aos da nuvem (itens com o mesmo código são substituídos). Continuar?' : 'Importar vai substituir os dados atuais deste aparelho. Continuar?')) return;
      try { const t = await f.text(); if (Sync.active) DB.mergeJSON(t); else DB.importJSON(t); toast('Backup importado'); render(); } catch (err) { toast('Arquivo inválido'); }
    };
    const iosNfc = root.querySelector('#iosNfc');
    if (iosNfc) iosNfc.onclick = (e) => { e.preventDefault(); Scanner.iosNfcGuide(); };
    const demo = root.querySelector('#demo');
    if (demo) demo.onclick = () => { loadDemo(); toast('Dados de exemplo carregados'); render(); };
    Sync.renderPanel(root.querySelector('#cloudPanel'));
    const reset = root.querySelector('#reset');
    if (reset) reset.onclick = () => {
      if (confirmBox('Apagar TODOS os dados deste aparelho? Faça um backup antes.') && confirmBox('Tem certeza? Não dá para desfazer.')) { DB.reset(); render(); }
    };
  }

  async function globalQR() {
    const code = await Scanner.scanQR();
    if (code) EstoqueView.handleCode(code, 'qr');
  }
  async function globalNFC() {
    const code = Scanner.nfcCode(await Scanner.scanNFC());
    if (code) EstoqueView.handleCode(code, 'nfc');
  }

  function loadDemo() {
    const add = (o) => DB.upsertItem(o);
    const ids = {
      alexa: add({ name: 'ARRI Alexa Mini LF #1', category: 'camera', brand: 'ARRI', model: 'Alexa Mini LF', mount: 'LPL', patrimonio: 'LF001', serial: 'AMLF-20931', location: 'Case Câmera 01' }),
      fx6: add({ name: 'Sony FX6', category: 'camera', brand: 'Sony', model: 'ILME-FX6', mount: 'E', patrimonio: 'FX601', location: 'Case Câmera 02' }),
      komodo: add({ name: 'RED Komodo 6K', category: 'camera', brand: 'RED', model: 'Komodo', mount: 'RF', patrimonio: 'KM001', location: 'Case Câmera 03' }),
      s25: add({ name: 'Signature Prime 25mm', category: 'lente', brand: 'ARRI', mount: 'LPL', patrimonio: 'LN025', location: 'Case Lentes A' }),
      s35: add({ name: 'Signature Prime 35mm', category: 'lente', brand: 'ARRI', mount: 'LPL', patrimonio: 'LN035', location: 'Case Lentes A' }),
      s50: add({ name: 'Signature Prime 50mm', category: 'lente', brand: 'ARRI', mount: 'LPL', patrimonio: 'LN050', location: 'Case Lentes A' }),
      s85: add({ name: 'Signature Prime 85mm', category: 'lente', brand: 'ARRI', mount: 'LPL', patrimonio: 'LN085', location: 'Case Lentes A' }),
      sigma: add({ name: 'Sigma Cine 18-35 T2', category: 'lente', brand: 'Sigma', mount: 'E', patrimonio: 'LN1835', location: 'Case Lentes B' }),
      cp3: add({ name: 'Zeiss CP.3 50mm', category: 'lente', brand: 'Zeiss', mount: 'PL', patrimonio: 'CP350', location: 'Case Lentes B' }),
      ronin2: add({ name: 'DJI Ronin 2', category: 'gimbal', brand: 'DJI', patrimonio: 'GB001', location: 'Case Gimbal 01' }),
      rs3: add({ name: 'DJI RS 3 Pro', category: 'gimbal', brand: 'DJI', patrimonio: 'GB002', location: 'Case Gimbal 02' }),
      jib: add({ name: 'Grua Jimmy Jib Triangle 9m', category: 'grua', patrimonio: 'GR001', location: 'Depósito' }),
      track: add({ name: 'Trilho reto 4m + Dolly', category: 'trilho', patrimonio: 'TR001', location: 'Depósito' }),
      sachtler: add({ name: 'Tripé Sachtler Video 18', category: 'tripe', patrimonio: 'TP001', location: 'Prateleira C1' }),
      nucleus: add({ name: 'Tilta Nucleus-M (follow focus sem fio)', category: 'foco', patrimonio: 'FF001', location: 'Case Câmera 01' }),
      smallhd: add({ name: 'Monitor SmallHD Cine 7', category: 'monitor', patrimonio: 'MN001', location: 'Case Vídeo' }),
      teradek: add({ name: 'Teradek Bolt 6 XT (TX/RX)', category: 'monitor', patrimonio: 'TX001', location: 'Case Vídeo' }),
      vmount: add({ name: 'Kit 4 baterias V-Mount 150Wh', category: 'energia', patrimonio: 'BT001', location: 'Carregadores' }),
      cfast: add({ name: 'Codex Compact Drive 1TB (x2)', category: 'midia', patrimonio: 'MD001', location: 'Case DIT' }),
      matte: add({ name: 'Matte box ARRI LMB 4x5.65 + filtros ND', category: 'filtro', patrimonio: 'MB001', location: 'Case Câmera 01' }),
      sky: add({ name: 'ARRI SkyPanel S60-C', category: 'luz', patrimonio: 'LZ001', location: 'Depósito Luz' }),
    };
    DB.setStatus(ids.cp3, 'manutencao', 'Manutenção: ajuste de foco infinito');

    const pid = DB.upsertProduction({
      name: 'Comercial "Águas do Lago"', client: 'Agência Exemplo', kind: 'Publicidade',
      startDate: today(), endDate: today(), director: 'Direção', dop: 'Fotografia', ac: '1º AC',
      crew: [{ role: 'Dir. de fotografia', name: 'Fotografia', phone: '' }, { role: '1º AC', name: '1º AC', phone: '' }, { role: 'Operador de gimbal', name: 'Gimbal', phone: '' }],
    });
    const p = DB.production(pid);
    p.days = [{ id: uid('dy_'), date: today(), call: '06:30', wrap: '18:00', location: 'Píer do lago', scenes: 'Cena 1 – EXT. Píer – Amanhecer\nCena 2 – EXT. Barco – Dia' }];
    DB.save();

    const kitA = DB.upsertKit({
      name: 'CAM 1 – Alexa Mini LF + Ronin 2', productionId: pid, dayId: p.days[0].id, ac: '1º AC',
      slots: ['camera', 'lente', 'gimbal', 'foco', 'monitor', 'energia', 'midia'],
      entries: [ids.alexa, ids.s35, ids.s50, ids.ronin2, ids.nucleus, ids.smallhd, ids.teradek, ids.vmount, ids.cfast].map((id, i) => ({ itemId: id, sep: i < 5, mont: i < 3, test: i < 1 })),
      extras: ['Balancear gimbal com lente escolhida', 'Calibrar motores', 'Pano e líquido de lente'].map((t) => ({ id: uid('ex_'), text: t, done: false })),
    });

    const el = (type, x, y, rot, label, extra = {}) => ({ id: uid('el_'), type, x, y, rot, label, color: MAP_TYPES[type].color, ...MAP_TYPES[type].defaults, ...extra });
    DB.upsertMap({
      name: 'Cena 1 – Píer', scene: '1', productionId: pid,
      elements: [
        el('parede', 600, 120, 0, '', { len: 900, color: '#3d6f8e' }),
        el('ator', 640, 380, 180, 'A1'),
        el('ator', 700, 430, 200, 'A2'),
        el('marca', 640, 420, 0, ''),
        el('trilho', 420, 640, 0, '', { len: 360 }),
        el('dolly', 420, 640, -60, 'CAM 1', { itemId: ids.alexa, kitId: kitA, operador: 'João', notes: '35mm · travelling lateral' }),
        el('grua', 960, 700, -140, 'CAM 2', { len: 220, operador: 'Marina', notes: 'Plano aberto do píer' }),
        el('gimbal', 330, 330, 10, 'CAM 3', { itemId: ids.rs3, operador: 'Pedro', notes: '24mm · segue A1' }),
        el('luz', 840, 280, 150, 'L1', { fov: 50 }),
        el('monitor', 160, 780, 0, ''),
      ],
    });
  }

  const routes = [
    [/^#?\/?$/, (r) => home(r), 'home'],
    [/^#\/estoque$/, (r) => EstoqueView.list(r), 'estoque'],
    [/^#\/estoque\/(.+)$/, (r, m) => EstoqueView.detail(r, m[1]), 'estoque'],
    [/^#\/producoes$/, (r) => ProducoesView.list(r), 'producoes'],
    [/^#\/producoes\/(.+)$/, (r, m) => ProducoesView.detail(r, m[1]), 'producoes'],
    [/^#\/mapas$/, (r) => MapaView.list(r), 'mapas'],
    [/^#\/mapas\/(.+)$/, (r, m) => MapaView.editor(r, m[1]), 'mapas'],
    [/^#\/assistente$/, (r) => AssistenteView.list(r), 'assistente'],
    [/^#\/assistente\/(.+)$/, (r, m) => AssistenteView.detail(r, m[1]), 'assistente'],
  ];

  let lastHash = null;
  function render() {
    const hash = location.hash || '#/';
    const root = view();
    document.body.classList.remove('map-fs');
    for (const [re, fn, tab] of routes) {
      const m = hash.match(re);
      if (m) {
        document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
        fn(root, m);
        if (hash !== lastHash) { window.scrollTo(0, 0); lastHash = hash; }
        return;
      }
    }
    location.hash = '#/';
  }

  // Navegação por cartões/linhas clicáveis
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-go]');
    if (el && !e.target.closest('a, button, input, select, label')) location.hash = el.dataset.go;
  });

  window.addEventListener('hashchange', () => { closeModal(); render(); });
  document.getElementById('btnScanQR').onclick = globalQR;
  document.getElementById('btnScanNFC').onclick = globalNFC;

  // Abrir item direto por link (ex.: QR com URL ...#/estoque/<id> ou ?tag=CODIGO)
  const tag = new URLSearchParams(location.search).get('tag');
  if (tag) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => EstoqueView.handleCode(tag, 'qr'), 0); }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  }

  window.App = { render, loadDemo };
  render();
  Sync.init();
})();
