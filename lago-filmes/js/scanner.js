/* Leitura de QR Code (câmera), leitura/gravação NFC e geração de etiquetas QR */
(function () {
  const JSQR_URL = 'vendor/jsQR.js';
  const QRGEN_URL = 'vendor/qrcode.js';

  const NFC_ICON = '<svg viewBox="0 0 24 24"><path d="M6 8.5a6 6 0 0 1 0 7M9.5 6a10 10 0 0 1 0 12M13 3.5a14 14 0 0 1 0 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="3" cy="12" r="1.5" fill="currentColor"/></svg>';

  /** Abre a câmera e resolve com o texto do QR lido (ou null se cancelado). */
  function scanQR(title = 'Aponte para o QR Code') {
    return new Promise((resolve) => {
      let stream, raf, done = false, detector = null;
      const finish = (value) => {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        closeModal();
        resolve(value);
      };
      onModalClose(() => finish(null));

      openModal(`
        <h2>${esc(title)}</h2>
        <div class="scanner"><video playsinline muted></video><div class="frame"></div></div>
        <p class="muted small" id="scanMsg">Iniciando câmera…</p>
        <label>Ou digite o código manualmente
          <div class="row"><input id="manualCode" placeholder="Código / nº de série"><button class="btn" id="manualOk">OK</button></div>
        </label>
        <div class="modal-actions"><button class="btn" data-close>Cancelar</button></div>
      `, async (root) => {
        const video = root.querySelector('video');
        const msg = root.querySelector('#scanMsg');
        root.querySelector('#manualOk').onclick = () => {
          const v = root.querySelector('#manualCode').value.trim();
          if (v) finish(v);
        };
        root.querySelector('#manualCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') root.querySelector('#manualOk').click(); });

        if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'Câmera indisponível neste navegador. Digite o código.'; return; }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        } catch (e) {
          msg.textContent = 'Sem acesso à câmera (' + e.name + '). Digite o código manualmente.';
          return;
        }
        if (done) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.srcObject = stream;
        await video.play().catch(() => {});

        if ('BarcodeDetector' in window) {
          try { detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'code_39', 'data_matrix'] }); } catch (e) { detector = null; }
        }
        if (!detector) {
          try { await loadScript(JSQR_URL); } catch (e) { msg.textContent = 'Leitor indisponível offline. Digite o código.'; return; }
        }
        msg.textContent = 'Procurando código…';
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const tick = async () => {
          if (done) return;
          if (video.readyState >= 2) {
            try {
              if (detector) {
                const codes = await detector.detect(video);
                if (codes.length) return finish(codes[0].rawValue);
              } else if (window.jsQR) {
                const w = video.videoWidth, h = video.videoHeight;
                const scale = Math.min(1, 640 / w);
                canvas.width = w * scale; canvas.height = h * scale;
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
                if (code && code.data) return finish(code.data);
              }
            } catch (e) { /* frame ruim, ignora */ }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      });
    });
  }

  const nfcSupported = () => 'NDEFReader' in window;

  /** Guia de NFC no iPhone: leitura nativa do sistema + gravação com app de terceiros. */
  function iosNfcGuide(link) {
    openModal(`
      <h2>NFC no iPhone</h2>
      <p class="small">O Safari não deixa sites lerem NFC, mas o <b>próprio iPhone</b> lê as tags da Lago Filmes, porque elas guardam um link para o item.</p>
      <ol class="small" style="padding-left:18px;line-height:1.5">
        <li><b>Ler:</b> com a tela desbloqueada, encoste a tag no <b>topo traseiro</b> do iPhone. Aparece uma notificação — toque nela e o item abre no app. <span class="muted">(iPhone 7 a X: ative “Leitor de Tags NFC” na Central de Controle.)</span></li>
        <li><b>Gravar tag nova:</b> no item, toque em <b>“Copiar link da tag”</b>. Abra o app gratuito <b>NFC Tools</b> → Gravar → Adicionar registro → URL → cole o link → Gravar e encoste a tag.</li>
        <li><b>QR Code:</b> use o botão de QR aqui no app ou aponte a <b>Câmera</b> do iPhone para a etiqueta.</li>
      </ol>
      <p class="small muted">Dica: no iPhone, os links das tags abrem no <b>Safari</b>. ${window.Sync && Sync.active ? 'Com a nuvem ligada, basta estar logado no Safari também — os dados são os mesmos.' : `${isStandalone ? '<b style="color:var(--warn)">Você está usando o app pela tela de início, que no iPhone guarda os dados separados do Safari.</b> ' : ''}Ligue a <b>nuvem da equipe</b> (Início) ou use o app pelo Safari para tags, QR e dados ficarem no mesmo lugar.`}</p>
      ${link ? `<label>Link desta tag<input readonly value="${esc(link)}" onclick="this.select()"></label>` : ''}
      <div class="modal-actions">
        ${link ? '<button class="btn" id="copyLink">Copiar link da tag</button>' : ''}
        <button class="btn" id="goQR">Ler QR Code</button>
        <button class="btn primary" data-close>Entendi</button>
      </div>`, (m) => {
      const c = m.querySelector('#copyLink');
      if (c) c.onclick = () => copyText(link);
      m.querySelector('#goQR').onclick = async () => {
        const code = await scanQR();
        if (code && window.EstoqueView) window.EstoqueView.handleCode(code, 'qr');
      };
    });
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Link copiado'); }
    catch (e) { window.prompt('Copie o link:', text); }
  }

  function nfcUnsupportedMsg() {
    if (isIOS) { iosNfcGuide(); return; }
    openModal(`
      <h2>NFC indisponível</h2>
      <p>A leitura de tags NFC pelo navegador funciona no <b>Chrome para Android</b> com o NFC do aparelho ligado e o app aberto via <b>HTTPS</b>.</p>
      <p class="muted small">No iPhone o Safari não permite NFC em páginas web. Use o QR Code (ou digite o código da tag).</p>
      <div class="modal-actions"><button class="btn primary" data-close>Entendi</button></div>`);
  }

  /** Lê uma tag NFC. Resolve com { serial, text } ou null. */
  function scanNFC(title = 'Aproxime a tag NFC') {
    if (!nfcSupported()) { nfcUnsupportedMsg(); return Promise.resolve(null); }
    return new Promise((resolve) => {
      const ctrl = new AbortController();
      let done = false;
      const finish = (v) => { if (done) return; done = true; ctrl.abort(); closeModal(); resolve(v); };
      onModalClose(() => finish(null));
      openModal(`
        <h2>${esc(title)}</h2>
        <div class="nfc-pulse">${NFC_ICON}</div>
        <p class="muted small" id="nfcMsg" style="text-align:center">Encoste a tag na parte de trás do celular.</p>
        <div class="modal-actions"><button class="btn" data-close>Cancelar</button></div>`, async (root) => {
        const msg = root.querySelector('#nfcMsg');
        try {
          const reader = new window.NDEFReader();
          await reader.scan({ signal: ctrl.signal });
          reader.onreadingerror = () => { msg.textContent = 'Não consegui ler. Tente novamente.'; };
          reader.onreading = (ev) => {
            let text = '';
            for (const rec of ev.message.records) {
              if (rec.recordType === 'text' || rec.recordType === 'url') {
                try { text = new TextDecoder(rec.encoding || 'utf-8').decode(rec.data); break; } catch (e) { /* ignora */ }
              }
            }
            finish({ serial: ev.serialNumber || '', text });
          };
        } catch (e) {
          msg.textContent = 'Erro ao iniciar NFC: ' + (e.message || e.name);
        }
      });
    });
  }

  /** Grava o link do item (registro URL) numa tag NFC — legível por Android e iPhone. */
  async function writeNFC(payload) {
    if (!nfcSupported()) { nfcUnsupportedMsg(); return false; }
    return new Promise((resolve) => {
      const ctrl = new AbortController();
      let done = false;
      const finish = (ok) => { if (done) return; done = true; ctrl.abort(); closeModal(); resolve(ok); };
      onModalClose(() => finish(false));
      openModal(`
        <h2>Gravar tag NFC</h2>
        <div class="nfc-pulse">${NFC_ICON}</div>
        <p class="muted small" style="text-align:center" id="nfcMsg">Encoste uma tag NFC regravável (NTAG213/215/216) para gravar o link do item.</p>
        <div class="modal-actions"><button class="btn" data-close>Cancelar</button></div>`, async (root) => {
        try {
          const w = new window.NDEFReader();
          await w.write({ records: [{ recordType: /^https?:/.test(payload) ? 'url' : 'text', data: payload }] }, { signal: ctrl.signal });
          toast('Tag NFC gravada');
          finish(true);
        } catch (e) {
          if (!done) root.querySelector('#nfcMsg').textContent = 'Falha ao gravar: ' + (e.message || e.name);
        }
      });
    });
  }

  /** Normaliza leitura NFC em um código único. */
  function nfcCode(r) { return r ? normalizeCode(r.text || r.serial || '') : ''; }

  async function qrSVG(text) {
    await loadScript(QRGEN_URL);
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }

  /** Página de impressão de etiquetas QR para uma lista de itens. */
  async function printLabels(items) {
    try { await loadScript(QRGEN_URL); } catch (e) { toast('Gerador de QR indisponível offline'); return; }
    const cells = await Promise.all(items.map(async (it) => {
      const code = it.qr || tagLink(it);
      return `<div class="lbl">${await qrSVG(code)}<div><b>${esc(it.name)}</b><br><small>${esc(it.patrimonio || it.serial || '')}</small><br><small>LAGO FILMES</small></div></div>`;
    }));
    const w = window.open('', '_blank');
    if (!w) { toast('Permita pop-ups para imprimir'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Etiquetas Lago Filmes</title>
      <style>body{font-family:system-ui,sans-serif;margin:10mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}
      .lbl{display:flex;gap:3mm;align-items:center;border:1px dashed #999;padding:3mm;break-inside:avoid;font-size:10pt}
      .lbl svg{width:26mm;height:26mm;flex:none}</style></head>
      <body><div class="g">${cells.join('')}</div><script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }

  window.Scanner = { scanQR, scanNFC, writeNFC, nfcCode, nfcSupported, qrSVG, printLabels, iosNfcGuide, copyText };
})();
