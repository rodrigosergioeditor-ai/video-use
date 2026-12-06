/* Sincronização na nuvem (Supabase): login da equipe, envio/recebimento por registro,
   fila offline e atualização em tempo real. Cada equipamento, produção, kit, mapa e
   linha de histórico é um registro; em conflito vale a última gravação. */
(function () {
  const CFG_KEY = 'lagofilmes.cloud';
  const META_KEY = 'lagofilmes.sync';
  const KINDS = ['items', 'productions', 'kits', 'maps', 'logs'];
  const BATCH = 200;

  const freshMeta = () => ({ hashes: {}, pending: {}, lastPull: '', email: '' });
  let meta;
  try { meta = Object.assign(freshMeta(), JSON.parse(localStorage.getItem(META_KEY) || 'null') || {}); } catch (e) { meta = freshMeta(); }

  let client = null, session = null, channel = null;
  let status = 'off'; // off | login | syncing | online | offline | error
  let lastError = '';
  let applying = false, pushTimer = null, retryTimer = null, renderTimer = null, metaTimer = null, starting = false;

  /* ---------- configuração ---------- */
  function config() {
    let o = {};
    try { o = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { /* ignora */ }
    const base = window.LAGO_CONFIG || {};
    return { url: (o.url || base.supabaseUrl || '').trim(), key: (o.key || base.supabaseAnonKey || '').trim() };
  }
  const configured = () => { const c = config(); return !!(c.url && c.key); };
  function saveConfig(url, key) {
    localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim().replace(/\/+$/, ''), key: key.trim() }));
  }

  /* ---------- utilidades ---------- */
  function hash(str) { // FNV-1a 32 bits
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + ':' + str.length;
  }
  /** JSON com chaves em ordem fixa: o banco (jsonb) reordena as chaves, e sem isso
   *  cada alteração que volta da nuvem parecia "nova" e redesenhava a tela inteira. */
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function saveMeta() {
    clearTimeout(metaTimer);
    metaTimer = setTimeout(() => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { console.warn(e); } }, 300);
  }
  function setStatus(s, err) {
    status = s; if (err !== undefined) lastError = err;
    const dot = document.getElementById('cloudDot');
    if (dot) {
      const pend = Object.keys(meta.pending).length;
      dot.dataset.state = s;
      dot.title = { off: 'Nuvem desligada', login: 'Entrar na nuvem', syncing: 'Sincronizando…', online: 'Sincronizado', offline: `Offline · ${pend} alteração(ões) aguardando`, error: 'Erro de sincronização: ' + lastError }[s];
    }
    const panel = document.getElementById('cloudPanel');
    if (panel && !panel.contains(document.activeElement)) renderPanel(panel);
  }

  /* ---------- detectar alterações locais ---------- */
  function onLocalChange() {
    if (applying || !session) return;
    const seen = new Set();
    for (const tipo of KINDS) {
      for (const obj of DB.state[tipo] || []) {
        if (!obj || !obj.id) continue;
        seen.add(obj.id);
        const h = hash(stable(obj));
        const prev = meta.hashes[obj.id];
        if (!prev || prev[1] !== h) { meta.pending[obj.id] = { tipo, dados: obj }; meta.hashes[obj.id] = [tipo, h]; }
      }
    }
    for (const id of Object.keys(meta.hashes)) {
      if (!seen.has(id)) { meta.pending[id] = { tipo: meta.hashes[id][0], dados: null }; delete meta.hashes[id]; }
    }
    saveMeta();
    schedulePush();
  }

  function schedulePush(delay = 800) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, delay);
  }

  async function push() {
    if (!session || !client) return;
    const ids = Object.keys(meta.pending);
    if (!ids.length) { if (status !== 'offline' && status !== 'error') setStatus('online'); return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    setStatus('syncing');
    for (let i = 0; i < ids.length; i += BATCH) {
      const chunk = ids.slice(i, i + BATCH).map((id) => [id, meta.pending[id]]).filter(([, p]) => p);
      const rows = chunk.map(([id, p]) => ({ id, tipo: p.tipo, dados: p.dados, excluido: !p.dados }));
      const { error } = await client.from('registros').upsert(rows, { onConflict: 'id' });
      if (error) { failed(error); return; }
      // só remove da fila o que não mudou de novo enquanto enviava
      chunk.forEach(([id, p]) => { if (meta.pending[id] === p) delete meta.pending[id]; });
      saveMeta();
    }
    clearTimeout(retryTimer);
    setStatus(Object.keys(meta.pending).length ? 'syncing' : 'online', '');
    if (Object.keys(meta.pending).length) schedulePush(200);
  }

  function failed(error) {
    console.warn('Sync', error);
    const offline = !navigator.onLine || /fetch|network/i.test(error.message || '');
    setStatus(offline ? 'offline' : 'error', error.message || String(error));
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { pull().then(push); }, 15000);
  }

  /* ---------- aplicar registros vindos da nuvem ---------- */
  function apply(rows) {
    let changed = false;
    applying = true;
    try {
      for (const r of rows) {
        if (!r || !r.id || !KINDS.includes(r.tipo)) continue;
        if (r.atualizado_em && r.atualizado_em > meta.lastPull) meta.lastPull = r.atualizado_em;
        if (meta.pending[r.id]) continue; // alteração local ainda não enviada vence
        const list = DB.state[r.tipo];
        const idx = list.findIndex((x) => x.id === r.id);
        if (r.excluido || !r.dados) {
          if (idx >= 0) { list.splice(idx, 1); changed = true; }
          delete meta.hashes[r.id];
          continue;
        }
        const h = hash(stable(r.dados));
        if (meta.hashes[r.id] && meta.hashes[r.id][1] === h && idx >= 0) continue;
        if (idx >= 0) list[idx] = r.dados;
        else if (r.tipo === 'logs') list.unshift(r.dados);
        else list.push(r.dados);
        meta.hashes[r.id] = [r.tipo, h];
        changed = true;
      }
      if (changed) {
        DB.state.logs.sort((a, b) => b.at - a.at);
        DB.save();
      }
    } finally { applying = false; }
    saveMeta();
    if (changed) scheduleRender();
  }

  /** Re-renderiza a tela sem atrapalhar quem está digitando ou arrastando no mapa. */
  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      const busy = document.getElementById('modal').open || window.__mapDragging || document.body.classList.contains('map-fs') ||
        (document.activeElement && document.getElementById('view').contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
      if (busy) { scheduleRender(); return; }
      if (window.App) window.App.render();
    }, 400);
  }

  async function pull() {
    if (!session || !client) return;
    if (!navigator.onLine) { setStatus('offline'); return; }
    setStatus('syncing');
    for (let from = 0; ; from += 1000) {
      let q = client.from('registros').select('*').order('atualizado_em', { ascending: true }).range(from, from + 999);
      if (meta.lastPull) q = q.gte('atualizado_em', meta.lastPull);
      const { data, error } = await q;
      if (error) { failed(error); return; }
      apply(data);
      if (data.length < 1000) break;
    }
    if (!Object.keys(meta.pending).length) setStatus('online', '');
  }

  function subscribe() {
    if (channel) client.removeChannel(channel);
    channel = client.channel('registros-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, (payload) => apply([payload.new]))
      .subscribe((st) => { if (st === 'SUBSCRIBED') pull(); });
  }

  /* ---------- sessão ---------- */
  async function ensureClient() {
    if (client) return client;
    if (!configured()) return null;
    await loadScript('vendor/supabase.js');
    const c = config();
    client = window.supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
    client.auth.onAuthStateChange((evt, s) => {
      const had = !!session;
      session = s;
      if (s && !had) start();
      if (!s && had) stop();
    });
    return client;
  }

  async function init() {
    if (!configured()) { setStatus('off'); return; }
    try {
      await ensureClient();
      const { data } = await client.auth.getSession();
      if (data.session && !session) { session = data.session; start(); }
      else if (!data.session) setStatus('login');
    } catch (e) { setStatus('error', e.message); }
  }

  async function start() {
    if (starting) return; starting = true;
    try {
      const email = session.user.email;
      if (meta.email !== email) {
        // primeiro acesso deste aparelho (ou outra conta): decidir o que fazer com os dados locais
        meta = freshMeta(); meta.email = email; saveMeta();
        const localCount = KINDS.reduce((n, k) => n + (k === 'logs' ? 0 : (DB.state[k] || []).length), 0);
        if (localCount) {
          const upload = await askUpload(localCount);
          if (!upload) { applying = true; DB.reset(); applying = false; }
        }
      }
      setStatus('syncing');
      await pull();
      onLocalChange(); // envia o que é só deste aparelho
      subscribe();
      if (window.App) window.App.render();
    } finally { starting = false; }
  }

  function askUpload(n) {
    return new Promise((resolve) => {
      let answered = false;
      onModalClose(() => { if (!answered) resolve(true); });
      openModal(`
        <h2>Dados deste aparelho</h2>
        <p>Este aparelho tem <b>${n}</b> registro(s) salvos só nele (equipamentos, produções, kits, mapas).</p>
        <p class="small muted">Envie para a nuvem se forem dados reais da Lago Filmes. Se forem só os dados de exemplo ou uma cópia antiga, descarte e use apenas o que já está na nuvem.</p>
        <div class="modal-actions">
          <button class="btn danger" id="discard">Descartar e usar a nuvem</button>
          <button class="btn primary" id="upload">Enviar para a nuvem</button>
        </div>`, (m) => {
        m.querySelector('#upload').onclick = () => { answered = true; resolve(true); closeModal(); };
        m.querySelector('#discard').onclick = () => {
          if (!confirmBox('Apagar os dados locais deste aparelho e usar só os da nuvem?')) return;
          answered = true; resolve(false); closeModal();
        };
      });
    });
  }

  function stop() {
    if (channel && client) client.removeChannel(channel);
    channel = null; session = null;
    setStatus(configured() ? 'login' : 'off');
    if (window.App) window.App.render();
  }

  async function signIn(email, password) {
    await ensureClient();
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }
  async function magicLink(email) {
    await ensureClient();
    const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
    if (error) throw error;
  }
  async function signOut(clearLocal) {
    if (Object.keys(meta.pending).length && !confirmBox('Há alterações ainda não enviadas. Sair mesmo assim? Elas serão perdidas se você limpar os dados.')) return;
    if (client) await client.auth.signOut();
    if (clearLocal) { applying = true; DB.reset(); applying = false; meta = freshMeta(); localStorage.removeItem(META_KEY); }
    stop();
  }

  /* ---------- painel na tela inicial ---------- */
  function renderPanel(el) {
    const pend = Object.keys(meta.pending).length;
    const c = config();
    let body;
    if (!configured()) {
      body = `<p class="muted small">Conecte ao Supabase para a equipe toda ver o mesmo estoque, produções, mapas e kits em tempo real.</p>
        <div class="row"><button class="btn primary" id="cfgBtn">Configurar nuvem</button></div>`;
    } else if (!session) {
      body = `<p class="muted small">Entre com o e-mail cadastrado pela produção.</p>
        <form id="loginForm" class="form-grid">
          <label>E-mail<input name="email" type="email" autocomplete="username" required></label>
          <label>Senha<input name="password" type="password" autocomplete="current-password"></label>
        </form>
        <div class="row" style="margin-top:8px">
          <button class="btn primary" id="loginBtn">Entrar</button>
          <button class="btn" id="magicBtn">Receber link por e-mail</button>
          <button class="btn ghost sm" id="cfgBtn">Configurar</button>
        </div>
        ${lastError ? `<p class="small" style="color:var(--bad)">${esc(lastError)}</p>` : ''}`;
    } else {
      const label = { syncing: 'Sincronizando…', online: 'Sincronizado', offline: 'Sem internet — as alterações serão enviadas quando voltar', error: 'Erro: ' + esc(lastError) }[status] || status;
      body = `<p class="small"><span class="cloud-dot" data-state="${status}"></span> ${label}${pend ? ` · ${pend} alteração(ões) na fila` : ''}</p>
        <p class="muted small">Conectado como <b>${esc(session.user.email)}</b></p>
        <div class="row">
          <button class="btn" id="syncNow">Sincronizar agora</button>
          <button class="btn" id="logout">Sair</button>
          <button class="btn danger" id="logoutClear">Sair e limpar este aparelho</button>
        </div>`;
    }
    el.innerHTML = `<h2>☁️ Nuvem da equipe</h2>${body}<p class="muted small" style="margin-top:8px">${c.url ? 'Projeto: ' + esc(c.url.replace(/^https?:\/\//, '')) : ''}</p>`;

    const on = (sel, fn) => { const b = el.querySelector(sel); if (b) b.onclick = fn; };
    on('#cfgBtn', configDialog);
    on('#loginBtn', async () => {
      const f = el.querySelector('#loginForm'); if (!f.reportValidity()) return;
      const d = formData(f);
      if (!d.password) { toast('Digite a senha ou use “Receber link por e-mail”'); return; }
      try { setStatus('syncing', ''); await signIn(d.email, d.password); toast('Conectado'); }
      catch (e) { setStatus('login', (await bancoFaltando()) ? BANCO_MSG : traduz(e.message)); renderPanel(el); }
    });
    on('#magicBtn', async () => {
      const f = el.querySelector('#loginForm'); const email = f.querySelector('[name=email]').value.trim();
      if (!email) { toast('Digite seu e-mail'); return; }
      try { await magicLink(email); lastError = ''; toast('Link enviado — abra o e-mail neste aparelho'); }
      catch (e) { setStatus('login', traduz(e.message)); renderPanel(el); }
    });
    on('#syncNow', async () => { await pull(); await push(); toast(status === 'online' ? 'Tudo sincronizado' : 'Sincronização: ' + status); });
    on('#logout', () => signOut(false));
    on('#logoutClear', () => { if (confirmBox('Sair e apagar os dados guardados neste aparelho? (Os dados continuam na nuvem.)')) signOut(true); });
  }

  const BANCO_MSG = 'A nuvem ainda não foi configurada no Supabase: falta rodar o script setup-completo.sql (SQL Editor do projeto). Sem ele não existem as tabelas. Depois crie o login em Authentication → Users → Add user.';
  /** true quando o projeto Supabase ainda não tem a tabela do app (script não rodado). */
  async function bancoFaltando() {
    try {
      await ensureClient();
      const { error } = await client.from('registros').select('id').limit(1);
      return !!(error && (error.code === 'PGRST205' || error.code === '42P01'));
    } catch (e) { return false; }
  }

  function traduz(msg) {
    if (/invalid login/i.test(msg)) return 'E-mail ou senha incorretos.';
    if (/signups not allowed|not found|otp_disabled/i.test(msg)) return 'E-mail não cadastrado. Peça para a produção liberar seu acesso.';
    if (/rate limit/i.test(msg)) return 'Muitas tentativas. Aguarde alguns minutos.';
    return msg;
  }

  function configDialog() {
    const c = config();
    openModal(`
      <h2>Configurar nuvem (Supabase)</h2>
      <p class="small muted">No Supabase: <b>Project Settings → API</b>. Copie a <b>Project URL</b> e a chave <b>anon public</b>.</p>
      <form id="f" class="form-grid">
        <label class="full">Project URL<input name="url" placeholder="https://xxxx.supabase.co" value="${esc(c.url)}" required></label>
        <label class="full">Chave anon public<input name="key" placeholder="eyJhbGciOi…" value="${esc(c.key)}" required></label>
      </form>
      <div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="ok">Salvar</button></div>`, (m) => {
      m.querySelector('#ok').onclick = () => {
        const f = m.querySelector('#f'); if (!f.reportValidity()) return;
        const d = formData(f);
        if (!/^https:\/\/.+/.test(d.url)) { toast('A URL deve começar com https://'); return; }
        saveConfig(d.url, d.key);
        closeModal(); toast('Configuração salva'); location.reload();
      };
    });
  }

  /* ---------- eventos ---------- */
  DB.onChange(onLocalChange);
  window.addEventListener('online', () => { if (session) pull().then(push); });
  window.addEventListener('offline', () => { if (session) setStatus('offline'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && session) pull().then(push); });

  window.Sync = {
    init, renderPanel, configDialog,
    get active() { return !!session; },
    get status() { return status; },
    get pendingCount() { return Object.keys(meta.pending).length; },
    // para testes
    _setClient(c) { client = c; },
  };
})();
