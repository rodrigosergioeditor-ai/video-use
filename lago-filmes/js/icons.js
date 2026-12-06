/* Ícones de categorias (listas) e símbolos de planta baixa (mapa de câmeras) */
(function () {
  const s = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

  const CAT_ICONS = {
    camera: s('<rect x="2" y="7" width="13" height="11" rx="2"/><path d="M15 10l6-3v11l-6-3"/><circle cx="8.5" cy="12.5" r="2.5"/>'),
    lente: s('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'),
    gimbal: s('<path d="M12 21v-6M8 21h8"/><path d="M6 6a6 6 0 0 0 12 0"/><rect x="9" y="6" width="6" height="5" rx="1"/><path d="M6 6V3M18 6V3"/>'),
    grua: s('<path d="M4 21h6M7 21V11M3 9l18-5M7 11l-4-2"/><rect x="18" y="4" width="4" height="4"/>'),
    trilho: s('<path d="M2 9h20M2 15h20M5 7v10M10 7v10M15 7v10M20 7v10"/>'),
    tripe: s('<rect x="8" y="3" width="8" height="5" rx="1"/><path d="M12 8v3M12 11l-7 10M12 11l7 10M12 11v10"/>'),
    foco: s('<circle cx="12" cy="12" r="8"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3"/><circle cx="12" cy="12" r="2"/>'),
    monitor: s('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4"/>'),
    energia: s('<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M10 3h4M13 9l-3 4h4l-3 4"/>'),
    midia: s('<path d="M6 3h9l4 4v14H6z"/><path d="M9 3v4M12 3v4M15 3v4"/>'),
    filtro: s('<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 10h18"/><circle cx="12" cy="14" r="3"/>'),
    luz: s('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 1 4 10.5V16H8v-2.5A6 6 0 0 1 12 3z"/>'),
    audio: s('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    maquinaria: s('<path d="M14 7l3-3 3 3-3 3zM4 20l9-9M7 14l3 3"/>'),
    drone: s('<circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/><rect x="10" y="10" width="4" height="4"/>'),
    acessorio: s('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>'),
  };
  const catIcon = (id) => CAT_ICONS[id] || CAT_ICONS.acessorio;

  /* ---------- Símbolos do mapa (vista de cima, frente = +x) ---------- */
  const INK = '#1d2026';

  function fovCone(fov, dist, color, x0 = 0) {
    if (!fov) return '';
    const a = (fov / 2) * Math.PI / 180;
    const x = x0 + Math.cos(a) * dist, y = Math.sin(a) * dist;
    return `<path pointer-events="none" d="M${x0} 0 L${x.toFixed(1)} ${(-y).toFixed(1)} A${dist} ${dist} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Z" fill="${color}" fill-opacity=".16" stroke="${color}" stroke-opacity=".55" stroke-dasharray="4 4"/>`;
  }
  function camBody(color, x = 0, scale = 1) {
    return `<g transform="translate(${x} 0) scale(${scale})">
      <rect x="-16" y="-11" width="26" height="22" rx="3" fill="${color}" stroke="${INK}" stroke-width="2"/>
      <path d="M10 -6 L22 -9 L22 9 L10 6 Z" fill="${INK}"/>
      <rect x="-12" y="-15" width="10" height="4" rx="1" fill="${INK}"/></g>`;
  }

  const MAP_TYPES = {
    camera: {
      label: 'Câmera', color: '#d9452b', defaults: { fov: 50, len: 0 },
      draw: (e) => fovCone(e.fov, 140, e.color) + camBody(e.color),
    },
    gimbal: {
      label: 'Gimbal', color: '#2b7bd9', defaults: { fov: 60, len: 0 },
      draw: (e) => fovCone(e.fov, 130, e.color) +
        `<circle r="26" fill="none" stroke="${e.color}" stroke-width="3" stroke-dasharray="6 4"/>
         <path d="M-26 0 h-10 M0 -26 v-8 M0 26 v8" stroke="${e.color}" stroke-width="3"/>` + camBody(e.color, 0, .8),
    },
    grua: {
      label: 'Grua', color: '#8a3fd1', defaults: { fov: 50, len: 170 },
      draw: (e) => {
        const L = e.len || 170;
        const arc = (r, deg) => { const a = deg * Math.PI / 180; return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; };
        return `<path pointer-events="none" d="M${arc(L, -35)} A${L} ${L} 0 0 1 ${arc(L, 35)}" fill="none" stroke="${e.color}" stroke-width="2" stroke-dasharray="6 6" opacity=".7"/>
          ${fovCone(e.fov, 120, e.color, L)}
          <rect x="-60" y="-12" width="26" height="24" rx="2" fill="${INK}"/>
          <line x1="-40" y1="0" x2="${L}" y2="0" stroke="${e.color}" stroke-width="8" stroke-linecap="round"/>
          <line x1="-40" y1="0" x2="${L}" y2="0" stroke="${INK}" stroke-width="2" stroke-dasharray="10 6"/>
          <circle r="20" fill="#fff" stroke="${INK}" stroke-width="3"/><circle r="6" fill="${INK}"/>
          ${camBody(e.color, L, .8)}`;
      },
    },
    trilho: {
      label: 'Trilho', color: '#6b5a3a', defaults: { fov: 0, len: 240 },
      draw: (e) => {
        const L = e.len || 240, h = L / 2;
        let sleepers = '';
        for (let x = -h + 8; x <= h - 8; x += 22) sleepers += `<line x1="${x.toFixed(1)}" y1="-16" x2="${x.toFixed(1)}" y2="16" stroke="${e.color}" stroke-width="5"/>`;
        return `${sleepers}
          <line x1="${-h}" y1="-10" x2="${h}" y2="-10" stroke="${INK}" stroke-width="4"/>
          <line x1="${-h}" y1="10" x2="${h}" y2="10" stroke="${INK}" stroke-width="4"/>
          <path d="M${-h - 4} 0 l12 -8 v16 z M${h + 4} 0 l-12 -8 v16 z" fill="${INK}"/>`;
      },
    },
    dolly: {
      label: 'Dolly', color: '#c27a12', defaults: { fov: 50, len: 0 },
      draw: (e) => fovCone(e.fov, 130, e.color) +
        `<rect x="-28" y="-22" width="44" height="44" rx="6" fill="${e.color}" fill-opacity=".35" stroke="${INK}" stroke-width="2"/>
         <circle cx="-22" cy="-22" r="5" fill="${INK}"/><circle cx="10" cy="-22" r="5" fill="${INK}"/><circle cx="-22" cy="22" r="5" fill="${INK}"/><circle cx="10" cy="22" r="5" fill="${INK}"/>` + camBody(e.color, 0, .8),
    },
    tripe: {
      label: 'Tripé', color: '#3c8a4a', defaults: { fov: 50, len: 0 },
      draw: (e) => fovCone(e.fov, 130, e.color) +
        `<g stroke="${INK}" stroke-width="3" stroke-linecap="round"><line x1="0" y1="0" x2="-26" y2="0"/><line x1="0" y1="0" x2="13" y2="-23"/><line x1="0" y1="0" x2="13" y2="23"/></g>` + camBody(e.color, 0, .75),
    },
    steadicam: {
      label: 'Steadicam', color: '#1f9aa0', defaults: { fov: 60, len: 0 },
      draw: (e) => fovCone(e.fov, 130, e.color) +
        `<circle r="24" fill="${e.color}" fill-opacity=".2" stroke="${e.color}" stroke-width="2"/><circle cx="-30" cy="0" r="9" fill="${INK}"/>` + camBody(e.color, 0, .75),
    },
    drone: {
      label: 'Drone', color: '#444b57', defaults: { fov: 80, len: 0 },
      draw: (e) => fovCone(e.fov, 160, e.color) +
        `<g stroke="${INK}" stroke-width="4"><line x1="-20" y1="-20" x2="20" y2="20"/><line x1="-20" y1="20" x2="20" y2="-20"/></g>
         ${[[-20, -20], [20, -20], [-20, 20], [20, 20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#fff" fill-opacity=".7" stroke="${INK}" stroke-width="2"/>`).join('')}
         <rect x="-9" y="-9" width="18" height="18" rx="3" fill="${e.color}" stroke="${INK}" stroke-width="2"/>`,
    },
    ator: {
      label: 'Ator', color: '#e0a21b', defaults: { fov: 0, len: 0 },
      draw: (e) => `<path d="M14 -10 L30 0 L14 10 Z" fill="${INK}"/><circle r="17" fill="${e.color}" stroke="${INK}" stroke-width="3"/>`,
    },
    luz: {
      label: 'Luz', color: '#f2c230', defaults: { fov: 40, len: 0 },
      draw: (e) => {
        const a = ((e.fov || 40) / 2) * Math.PI / 180, d = 110;
        return `<path pointer-events="none" d="M12 -10 L${d} ${(-Math.tan(a) * d).toFixed(1)} L${d} ${(Math.tan(a) * d).toFixed(1)} L12 10 Z" fill="${e.color}" fill-opacity=".3"/>
          <rect x="-14" y="-14" width="26" height="28" rx="3" fill="${e.color}" stroke="${INK}" stroke-width="2"/>
          <path d="M12 -14 L20 -18 M12 14 L20 18" stroke="${INK}" stroke-width="3"/>`;
      },
    },
    monitor: {
      label: 'Video Village', color: '#5b6372', defaults: { fov: 0, len: 0 },
      draw: (e) => `<rect x="-30" y="-16" width="60" height="32" rx="4" fill="${e.color}" stroke="${INK}" stroke-width="2"/>
        <text x="0" y="5" text-anchor="middle" font-size="14" font-weight="700" fill="#fff" font-family="system-ui">VV</text>`,
    },
    marca: {
      label: 'Marca (T)', color: '#e0352b', defaults: { fov: 0, len: 0 },
      draw: (e) => `<path d="M-14 -4 h28 M0 -4 v18" stroke="${e.color}" stroke-width="6" stroke-linecap="square"/>`,
    },
    parede: {
      label: 'Parede', color: '#2e3138', defaults: { fov: 0, len: 200 },
      draw: (e) => { const h = (e.len || 200) / 2; return `<rect x="${-h}" y="-5" width="${h * 2}" height="10" fill="${e.color}"/>`; },
    },
    porta: {
      label: 'Porta', color: '#2e3138', defaults: { fov: 0, len: 60 },
      draw: (e) => { const L = e.len || 60; return `<line x1="0" y1="0" x2="${L}" y2="0" stroke="${e.color}" stroke-width="4"/><path d="M${L} 0 A${L} ${L} 0 0 1 0 ${L}" fill="none" stroke="${e.color}" stroke-width="1.5" stroke-dasharray="4 4"/>`; },
    },
    objeto: {
      label: 'Móvel/Objeto', color: '#9c8a6a', defaults: { fov: 0, len: 80 },
      draw: (e) => { const L = e.len || 80; return `<rect x="${-L / 2}" y="${-L / 3}" width="${L}" height="${(L * 2) / 3}" rx="4" fill="${e.color}" fill-opacity=".6" stroke="${INK}" stroke-width="2"/>`; },
    },
  };

  /** Desenha um elemento posicionado (com rótulo que não gira). */
  function drawMapElement(e, selected, hitR = 30) {
    const t = MAP_TYPES[e.type]; if (!t) return '';
    const txt = [e.label, e.operador].filter(Boolean).join(' · ');
    const label = txt ? `<g transform="translate(0 ${e.type === 'parede' ? 22 : 44})"><rect x="${-(txt.length * 4.2 + 8)}" y="-12" width="${txt.length * 8.4 + 16}" height="22" rx="11" fill="#fff" stroke="${INK}" stroke-width="1.5"/><text text-anchor="middle" y="4" font-size="13" font-weight="700" font-family="system-ui" fill="${INK}">${esc(txt)}</text></g>` : '';
    return `<g class="map-el${selected ? ' selected' : ''}" data-id="${e.id}" transform="translate(${e.x} ${e.y})">
      <g transform="rotate(${e.rot || 0})">${t.draw(e)}</g>
      <circle class="sel-ring" r="38" fill="none" stroke="#f2b33d" stroke-width="3" stroke-dasharray="6 4"/>
      ${label}
      <circle r="${Math.max(30, hitR)}" fill="transparent"/>
    </g>`;
  }

  /** Ícone para a paleta (sem cone de visão, enquadrado no símbolo). */
  function paletteIcon(type) {
    const t = MAP_TYPES[type];
    const e = { type, color: t.color, ...t.defaults, fov: type === 'luz' ? 40 : 0 };
    const len = { grua: 60, trilho: 76, parede: 76, porta: 36, objeto: 60 };
    if (len[type]) e.len = len[type];
    const vb = { grua: '-66 -36 140 72', luz: '-20 -36 72 72', ator: '-24 -32 64 64', porta: '-6 -6 48 48', drone: '-36 -36 72 72', steadicam: '-42 -36 72 72', gimbal: '-38 -38 76 76' }[type] || '-30 -30 60 60';
    return `<svg viewBox="${vb}">${t.draw(e)}</svg>`;
  }

  Object.assign(window, { catIcon, MAP_TYPES, drawMapElement, paletteIcon });
})();
