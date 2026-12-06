/* Armazenamento local + utilitários compartilhados */
(function () {
  const KEY = 'lagofilmes.v1';

  const CATEGORIES = [
    { id: 'camera', label: 'Câmera' },
    { id: 'lente', label: 'Lente' },
    { id: 'gimbal', label: 'Gimbal / Estabilizador' },
    { id: 'grua', label: 'Grua / Jib' },
    { id: 'trilho', label: 'Trilho / Dolly' },
    { id: 'tripe', label: 'Tripé / Cabeça' },
    { id: 'foco', label: 'Follow Focus / Controle' },
    { id: 'monitor', label: 'Monitor / Vídeo' },
    { id: 'energia', label: 'Baterias / Energia' },
    { id: 'midia', label: 'Cartões / Mídia' },
    { id: 'filtro', label: 'Filtros / Matte Box' },
    { id: 'luz', label: 'Iluminação' },
    { id: 'audio', label: 'Áudio' },
    { id: 'maquinaria', label: 'Maquinaria' },
    { id: 'drone', label: 'Drone' },
    { id: 'acessorio', label: 'Acessório' },
  ];

  const STATUS = [
    { id: 'disponivel', label: 'Disponível' },
    { id: 'reservado', label: 'Reservado' },
    { id: 'em_uso', label: 'Em uso' },
    { id: 'manutencao', label: 'Manutenção' },
  ];

  const empty = () => ({ items: [], logs: [], productions: [], kits: [], maps: [] });

  let state;
  try {
    state = Object.assign(empty(), JSON.parse(localStorage.getItem(KEY) || 'null') || {});
  } catch (e) {
    console.warn('Falha ao carregar dados', e);
    state = empty();
  }

  const listeners = new Set();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.error(e); toast('Não foi possível salvar (armazenamento cheio?)'); }
    listeners.forEach((fn) => fn());
  }

  const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const catLabel = (id) => (CATEGORIES.find((c) => c.id === id) || { label: id || '—' }).label;
  const statusLabel = (id) => (STATUS.find((s) => s.id === id) || { label: id }).label;
  const fmtDate = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return dd ? `${dd}/${m}/${y}` : d; };
  const fmtDateTime = (ts) => new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const today = () => new Date().toISOString().slice(0, 10);

  /* Links de etiqueta: QR e tags NFC guardam uma URL ".../?tag=LAGO:<id>".
     Assim o iPhone (que não tem NFC no navegador) abre o item lendo a tag ou
     apontando a Câmera nativa para o QR. */
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const appBase = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const tagLink = (it) => `${appBase()}?tag=${encodeURIComponent('LAGO:' + it.id)}`;
  function normalizeCode(code) {
    const s = String(code ?? '').trim();
    const m = s.match(/[?&#]tag=([^&#]+)/);
    if (m) { try { return decodeURIComponent(m[1]).trim(); } catch (e) { return m[1]; } }
    return s;
  }

  const DB = {
    get state() { return state; },
    save,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /* Itens */
    item(id) { return state.items.find((i) => i.id === id); },
    itemByTag(tag) {
      if (!tag) return null;
      const t = normalizeCode(tag).toLowerCase();
      const m = t.match(/^lago:(.+)$/);
      if (m) { const byId = state.items.find((i) => i.id.toLowerCase() === m[1]); if (byId) return byId; }
      return state.items.find((i) =>
        (i.nfc && i.nfc.toLowerCase() === t) ||
        (i.qr && normalizeCode(i.qr).toLowerCase() === t) ||
        (i.patrimonio && i.patrimonio.toLowerCase() === t) ||
        (i.serial && i.serial.toLowerCase() === t)) || null;
    },
    upsertItem(data) {
      if (data.id) {
        const i = state.items.findIndex((x) => x.id === data.id);
        if (i >= 0) state.items[i] = { ...state.items[i], ...data, updatedAt: Date.now() };
      } else {
        data.id = uid('it_');
        data.createdAt = data.updatedAt = Date.now();
        data.status = data.status || 'disponivel';
        state.items.push(data);
        DB.log(data.id, 'cadastro', 'Item cadastrado');
      }
      save();
      return data.id;
    },
    deleteItem(id) {
      state.items = state.items.filter((i) => i.id !== id);
      state.kits.forEach((k) => { k.entries = k.entries.filter((e) => e.itemId !== id); });
      save();
    },
    setStatus(id, status, note = '', productionId = '') {
      const it = DB.item(id); if (!it) return;
      it.status = status;
      it.productionId = status === 'disponivel' || status === 'manutencao' ? '' : (productionId || it.productionId || '');
      it.updatedAt = Date.now();
      const prod = productionId ? DB.production(productionId) : null;
      DB.log(id, status, note || (statusLabel(status) + (prod ? ` · ${prod.name}` : '')));
      save();
    },
    log(itemId, action, note) {
      state.logs.unshift({ id: uid('lg_'), itemId, action, note, at: Date.now() });
      if (state.logs.length > 2000) state.logs.length = 2000;
    },
    logsFor(itemId) { return state.logs.filter((l) => l.itemId === itemId); },

    /* Produções */
    production(id) { return state.productions.find((p) => p.id === id); },
    upsertProduction(data) {
      if (data.id) {
        const i = state.productions.findIndex((x) => x.id === data.id);
        if (i >= 0) state.productions[i] = { ...state.productions[i], ...data };
      } else {
        data.id = uid('pr_'); data.createdAt = Date.now(); data.days = data.days || []; data.crew = data.crew || [];
        state.productions.push(data);
      }
      save();
      return data.id;
    },
    deleteProduction(id) {
      state.productions = state.productions.filter((p) => p.id !== id);
      state.kits = state.kits.filter((k) => k.productionId !== id);
      state.maps = state.maps.filter((m) => m.productionId !== id);
      save();
    },

    /* Kits do assistente */
    kit(id) { return state.kits.find((k) => k.id === id); },
    upsertKit(data) {
      if (data.id) {
        const i = state.kits.findIndex((x) => x.id === data.id);
        if (i >= 0) state.kits[i] = { ...state.kits[i], ...data };
      } else {
        data.id = uid('kt_'); data.createdAt = Date.now(); data.entries = data.entries || [];
        state.kits.push(data);
      }
      save();
      return data.id;
    },
    deleteKit(id) { state.kits = state.kits.filter((k) => k.id !== id); save(); },

    /* Mapas de câmera */
    map(id) { return state.maps.find((m) => m.id === id); },
    upsertMap(data) {
      if (data.id) {
        const i = state.maps.findIndex((x) => x.id === data.id);
        if (i >= 0) state.maps[i] = { ...state.maps[i], ...data, updatedAt: Date.now() };
      } else {
        data.id = uid('mp_'); data.createdAt = data.updatedAt = Date.now(); data.elements = data.elements || [];
        state.maps.push(data);
      }
      save();
      return data.id;
    },
    deleteMap(id) { state.maps = state.maps.filter((m) => m.id !== id); save(); },

    /* Backup */
    exportJSON() {
      const blob = new Blob([JSON.stringify({ app: 'lago-filmes', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `lago-filmes-backup-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    importJSON(text) {
      const parsed = JSON.parse(text);
      const data = parsed.data || parsed;
      if (!Array.isArray(data.items)) throw new Error('Arquivo inválido');
      state = Object.assign(empty(), data);
      save();
    },
    /** Mescla um backup sem apagar nada (usado com a nuvem ligada). */
    mergeJSON(text) {
      const parsed = JSON.parse(text);
      const data = parsed.data || parsed;
      if (!Array.isArray(data.items)) throw new Error('Arquivo inválido');
      for (const k of Object.keys(empty())) {
        for (const rec of data[k] || []) {
          const i = state[k].findIndex((x) => x.id === rec.id);
          if (i >= 0) state[k][i] = rec; else state[k].push(rec);
        }
      }
      save();
    },
    reset() { state = empty(); save(); },
  };

  /* Toast + modal simples */
  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  const modalCloseHandlers = [];
  function openModal(html, onMount) {
    const dlg = document.getElementById('modal');
    document.getElementById('modalBody').innerHTML = html;
    if (!dlg.open) dlg.showModal();
    dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
    if (onMount) onMount(document.getElementById('modalBody'));
  }
  function runCloseHandlers() {
    while (modalCloseHandlers.length) { try { modalCloseHandlers.shift()(); } catch (e) { console.error(e); } }
  }
  function closeModal() {
    const dlg = document.getElementById('modal');
    runCloseHandlers();
    if (dlg.open) dlg.close();
  }
  function onModalClose(fn) { modalCloseHandlers.push(fn); }
  document.addEventListener('DOMContentLoaded', () => {
    const dlg = document.getElementById('modal');
    dlg.addEventListener('close', () => { if (!dlg.open) runCloseHandlers(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeModal(); });
  });

  function confirmBox(msg) { return window.confirm(msg); }

  function formData(form) {
    const o = {};
    new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
    return o;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Falha ao carregar ' + src));
      document.head.appendChild(s);
    });
  }

  Object.assign(window, {
    DB, CATEGORIES, STATUS, uid, esc, isIOS, isStandalone, tagLink, normalizeCode, catLabel, statusLabel, fmtDate, fmtDateTime, today,
    toast, openModal, closeModal, onModalClose, confirmBox, formData, loadScript,
  });
})();
