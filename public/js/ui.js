// Panels, lenses, legend, Almanac and "How this was made". Everything shown cites its dataset.
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (v, d = 0) => (v == null ? '—' : Number(v).toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (v, d = 1) => (v == null ? '—' : `${fmt(v, d)}%`);
const big = (v) => (v == null ? '—' : v >= 1e6 ? `${fmt(v / 1e6, 1)}M` : v >= 1e4 ? `${fmt(v / 1e3, 0)}k` : fmt(v));

export const PORTAL = 'https://explore.developing-country.org/developers';
export const API = 'https://api.developing-country.org/v1';

// Yield glyphs (inline SVG, original).
export const ICON = {
  pop: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><circle cx="16.5" cy="9" r="2.6"/><path d="M3.5 19c.6-3.6 2.8-5.6 5.5-5.6s4.9 2 5.5 5.6z"/><path d="M14.6 13.9c2.6-.4 4.9 1.2 5.6 4.6h-4.6c-.2-1.8-.5-3.2-1-4.6z"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M12 21V9" stroke-width="1.8" fill="none" stroke="currentColor"/><ellipse cx="12" cy="6" rx="1.6" ry="2.6"/><ellipse cx="8.6" cy="9.6" rx="1.4" ry="2.4" transform="rotate(-35 8.6 9.6)"/><ellipse cx="15.4" cy="9.6" rx="1.4" ry="2.4" transform="rotate(35 15.4 9.6)"/><ellipse cx="8.4" cy="14" rx="1.4" ry="2.4" transform="rotate(-40 8.4 14)"/><ellipse cx="15.6" cy="14" rx="1.4" ry="2.4" transform="rotate(40 15.6 14)"/></svg>',
  production: '<svg viewBox="0 0 24 24"><path d="M3 20V11l5 3V11l5 3V5h3v9h5v6z"/></svg>',
  gold: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v4c0 1.7 3.1 3 7 3s7-1.3 7-3V7c0 1.7-3.1 3-7 3S5 8.7 5 7z" opacity=".85"/><path d="M5 12v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4c0 1.7-3.1 3-7 3s-7-1.3-7-3z" opacity=".7"/></svg>',
  science: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="12" rx="1.5"/><rect x="5.2" y="6.6" width="13.6" height="7.8" fill="#10202a"/><path d="M8 19.5h8l-1-3H9z"/></svg>',
  culture: '<svg viewBox="0 0 24 24"><path d="M4 20h16v-1.6H4z"/><path d="M6 18.4h12l-.8-2H6.8z"/><path d="M7 16.4a5 5 0 0 1 10 0z"/><path d="M11 10.6h2l-.3-1.4h-1.4z"/><path d="M11.3 9.2 12 3l.7 6.2z"/></svg>',
  commerce: '<svg viewBox="0 0 24 24"><path d="M3 21V9h5v12zM9.5 21V3h5v18zM16 21v-9h5v9z"/></svg>',
  wonder: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.4 6.2 6.6.4-5.1 4.2 1.7 6.4L12 16.2l-5.6 3.5 1.7-6.4L3 9.1l6.6-.4z"/></svg>',
};

export function initUI(ctx) {
  const { world, lenses, state } = ctx;
  const srcById = new Map(world.sources.map((s) => [s.id, s]));
  const cite = (id, extra = '') => {
    const s = srcById.get(id);
    if (!s) return '';
    return `<a class="cite" href="${esc(s.web)}" target="_blank" rel="noopener">${esc(s.publisher || '')} · ${esc(s.title)}${extra ? ` · ${esc(extra)}` : ''}</a>`;
  };
  const D = world.districts;
  const sum = (k) => D.reduce((a, d) => a + (d[k] || 0), 0);
  const totals = {
    pop: world.hexes.pop.reduce((a, b) => a + b, 0),
    food: sum('food'), production: sum('production'), gold: sum('gold'), science: world.national.science, culture: sum('culture'), wonders: world.wonders.length,
  };
  const YIELDS = [
    { key: 'pop', label: 'Population', value: big(totals.pop), title: `Residents, Census ${world.years.census}`, dataset: 'demographics', col: 'pop2024', unit: 'people' },
    { key: 'food', label: 'Food', value: `${fmt(totals.food / 1000, 2)}Mt`, title: `Paddy harvested, ${world.years.paddy} (Maha + Yala), thousand tonnes`, dataset: 'paddy-production-history', col: 'food', unit: 'thousand t of paddy', d: 1 },
    { key: 'production', label: 'Production', value: big(totals.production), title: 'New buildings completed, 2024', dataset: 'building-construction-district', col: 'production', unit: 'buildings' },
    { key: 'gold', label: 'Gold', value: fmt(totals.gold), title: `Bank branches, ${world.years.banks}`, dataset: 'bank-branches-density', col: 'gold', unit: 'branches' },
    { key: 'science', label: 'Science', value: pct(totals.science), title: 'Computer literacy, Census 2024 (% of people aged 5+)', dataset: 'computer-digital-literacy', col: 'science', unit: '% computer literate', d: 1 },
    { key: 'culture', label: 'Culture', value: fmt(totals.culture), title: 'Historic sites and museums mapped in OpenStreetMap', dataset: 'attractions', col: 'culture', unit: 'sites' },
  ];

  // ----- Top bar yields
  $('#yields').innerHTML = YIELDS.map((y) => `<button class="yield y-${y.key}" data-y="${y.key}" title="${esc(y.title)}"><span class="ico">${ICON[y.key]}</span><span class="v">${y.value}</span><span class="l">${y.label}</span></button>`).join('')
    + `<button class="yield y-commerce" data-y="commerce" title="Company headquarters placed on the map (lk-companies)"><span class="ico">${ICON.commerce}</span><span class="v">${fmt(world.companies?.placed ?? 0)}</span><span class="l">HQs</span></button>`
    + `<button class="yield y-wonder" data-y="wonders" title="Wonders: national parks and Wikipedia-listed historic sites"><span class="ico">${ICON.wonder}</span><span class="v">${totals.wonders}</span><span class="l">Wonders</span></button>`;
  $('#yields').addEventListener('click', (e) => {
    const b = e.target.closest('.yield');
    if (!b) return;
    if (b.dataset.y === 'wonders') return showWonderList();
    if (b.dataset.y === 'commerce') return showHQList();
    showLeaderboard(YIELDS.find((y) => y.key === b.dataset.y));
  });

  // ----- Lens picker and layers
  const groups = [...new Set(lenses.map((l) => l.group))];
  $('#lens-list').innerHTML = groups.map((g) => `<div class="lens-group"><div class="lens-group-h">${esc(g)}</div>${lenses.filter((l) => l.group === g).map((l) => `<button class="lens" data-lens="${l.id}">${esc(l.label)}</button>`).join('')}</div>`).join('');
  const LAYERS = [['cities', 'Cities'], ['wonders', 'Wonders'], ['resources', 'Resources'], ['works', 'Great works'], ['hqs', 'Company HQs'], ['roads', 'Expressways'], ['sea', 'Ports & sea routes'], ['names', 'Region names'], ['grid', 'Hex grid']];
  $('#layer-list').innerHTML = LAYERS.map(([k, label]) => `<label class="layer"><input type="checkbox" data-layer="${k}" ${state.layers[k] ? 'checked' : ''}> ${label}</label>`).join('');
  $('#lens-list').addEventListener('click', (e) => { const b = e.target.closest('.lens'); if (b) setLens(b.dataset.lens); });
  $('#layer-list').addEventListener('change', (e) => { const k = e.target.dataset.layer; if (k) ctx.setLayer(k, e.target.checked); writeHash(); });
  $('#lens-toggle').addEventListener('click', () => document.body.classList.toggle('lens-open'));
  $('#lens-close').addEventListener('click', () => document.body.classList.remove('lens-open'));

  function setLens(id) {
    state.lens = id;
    ctx.setLens(id);
    document.querySelectorAll('.lens').forEach((b) => b.classList.toggle('on', b.dataset.lens === id));
    const l = lenses.find((x) => x.id === id);
    $('#lens-current').textContent = l.label;
    renderLegend(l);
    if (window.innerWidth < 760) document.body.classList.remove('lens-open');
    writeHash();
  }

  function renderLegend(l) {
    const el = $('#legend');
    el.classList.toggle('terrain', l.id === 'terrain');
    if (l.id === 'terrain') {
      const items = ['forest', 'farmland', 'grassland', 'scrub', 'urban', 'mangrove', 'marsh', 'lake', 'bare'];
      el.innerHTML = `<div class="legend-h">Terrain <span class="lvl">hex</span></div>
        <div class="swatches">${items.map((t) => `<span class="sw"><i style="background:rgb(${ctx.TERRAIN[t].color.join(',')})"></i>${esc(ctx.TERRAIN[t].label)}</span>`).join('')}
        <span class="sw"><i class="hill"></i>Hills (≥500 m)</span><span class="sw"><i class="mtn"></i>Mountains (≥1,500 m)</span></div>
        <div class="legend-src">${cite('land-cover-grid', 'ESA WorldCover 2021')} · ${cite('hillshade', 'SRTM')}</div>`;
      el.hidden = false;
      return;
    }
    let body;
    if (l.categories) body = `<div class="swatches">${l.categories.map((c) => `<span class="sw"><i style="background:${c.color}"></i>${esc(c.label)}</span>`).join('')}</div>`;
    else {
      const stops = Array.from({ length: 12 }, (_, k) => `rgb(${ctx.ramp(l.stops, k / 11).map((v) => v | 0).join(',')})`).join(',');
      const ticks = l.ticks.map((t) => `<span style="left:${Math.min(100, Math.max(0, l.t(t) * 100))}%">${esc(l.format(t)).replace(/ \/km²$/, '')}</span>`).join('');
      body = `<div class="ramp" style="background:linear-gradient(90deg,${stops})"></div><div class="ticks">${ticks}</div>`;
    }
    el.innerHTML = `<div class="legend-h">${esc(l.label)} <span class="lvl">by ${esc(l.level)}</span></div>${body}
      <p class="legend-blurb">${esc(l.blurb)}</p><div class="legend-src">${cite(l.dataset, String(l.year))}</div>`;
    el.hidden = false;
  }

  // ----- Panel
  const panel = $('#panel');
  const openPanel = (html) => { $('#panel-body').innerHTML = html; panel.hidden = false; document.body.classList.add('panel-open'); $('#panel-body').scrollTop = 0; };
  const closePanel = () => { panel.hidden = true; document.body.classList.remove('panel-open'); };
  $('#panel-close').addEventListener('click', () => { closePanel(); ctx.select(null); });

  const bar = (label, v, color, note = '') => `<div class="bar"><div class="bar-l">${esc(label)}</div><div class="bar-t"><i style="width:${Math.max(0, Math.min(100, v ?? 0))}%;background:${color}"></i></div><div class="bar-v">${pct(v)}</div>${note}</div>`;
  const stat = (label, v, sub = '') => `<div class="stat"><div class="stat-v">${v}</div><div class="stat-l">${esc(label)}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}</div>`;
  const yieldRow = (d) => `<div class="yrow">${YIELDS.slice(1).map((y) => `<div class="ychip y-${y.key}" title="${esc(y.title)}"><span class="ico">${ICON[y.key]}</span><b>${y.key === 'science' ? pct(d[y.col]) : fmt(d[y.col], y.d || 0)}</b><small>${esc(y.label)}</small></div>`).join('')}</div>`;
  const distByName = (n) => D.find((d) => d.name === n);
  const provDot = (p) => `<i class="pdot" style="background:${ctx.PROVINCE_COLORS[p]}"></i>`;

  function cityHTML(c) {
    const d = distByName(c.district);
    const peers = world.cities.filter((k) => k.district === c.district && k !== c).slice(0, 6);
    return `<div class="kicker">${provDot(c.province)}${esc(c.province)} Province · ${esc(c.district)} District</div>
      <h2>${esc(c.name)}</h2>
      ${c.name !== c.dsd ? `<div class="sub">${esc(c.dsd)} Divisional Secretariat</div>` : '<div class="sub">Divisional Secretariat Division</div>'}
      <div class="stats">
        ${stat('People, 2024', fmt(c.pop))}
        ${stat('Since 2012', c.growth == null ? '—' : `${c.growth > 0 ? '+' : ''}${fmt(c.growth, 1)}%`)}
        ${stat('per km²', fmt(c.density))}
        ${stat('Households', fmt(c.households), `${fmt(c.hhSize, 2)} people each`)}
      </div>
      <div class="src">${cite('census-age-sex-dsd', 'Census 2024')}</div>
      <h3>Homes</h3>
      ${bar('Piped water', c.piped, '#5aa6c8')}${bar('Grid electricity', c.grid, '#e9c25a')}${bar('Gas cooking', c.gas, '#d98b4e')}${bar('Firewood cooking', c.firewood, '#8a6a44')}${bar('Own toilet in unit', c.toilet, '#7fb07a')}
      <div class="src">${cite('census-households-dsd', 'Census 2024')}</div>
      <h3>Ages</h3>
      <div class="ages"><i style="flex:${c.child};background:#9fd0a8" title="0–14"></i><i style="flex:${c.working};background:#e5c07b" title="15–59"></i><i style="flex:${c.older};background:#7fa6d6" title="60+"></i></div>
      <div class="ages-l"><span><b style="background:#9fd0a8"></b>0–14 ${pct(c.child)}</span><span><b style="background:#e5c07b"></b>15–59 ${pct(c.working)}</span><span><b style="background:#7fa6d6"></b>60+ ${pct(c.older)}</span></div>
      <h3>Services mapped nearby</h3>
      <div class="stats two">${stat('Hospitals', fmt(c.hospitals))}${stat('Schools', fmt(c.schools))}</div>
      <div class="src">${cite('hospitals', 'OpenStreetMap')} · ${cite('schools', 'OpenStreetMap')} · counted by nearest GN division</div>
      ${(() => { const q = world.hqs.find((h) => h.hex === c.hex); return q ? `<h3>Company headquarters here</h3>${hqBody(q)}` : ''; })()}
      <h3>${esc(c.district)} District yields</h3>
      ${yieldRow(d)}<button class="chip more" data-district="${esc(d.name)}">Open ${esc(d.name)} District, with paddy since 1979 →</button>
      <div class="src">${YIELDS.slice(1).map((y) => cite(y.dataset)).join(' · ')}</div>
      ${peers.length ? `<h3>Other cities in ${esc(c.district)}</h3><div class="chips">${peers.map((p) => `<button class="chip" data-city="${esc(p.id)}">${esc(p.name)} <small>${big(p.pop)}</small></button>`).join('')}</div>` : ''}
      <p class="rule"><b>Why it is a city:</b> ${esc(world.rules.cities)}</p>`;
  }

  function hexHTML(i) {
    const h = world.hexes;
    const t = world.terrainNames[h.terrain[i]];
    const port = world.ports.find((p) => p.hex === i);
    if (h.district[i] < 0 && port) return portHTML(port);
    const d = D[h.district[i]];
    const dsd = h.dsd[i] >= 0 ? world.dsds[h.dsd[i]] : null;
    const dens = h.pop[i] && h.gnArea[i] ? h.pop[i] / h.gnArea[i] : null;
    const growth = h.pop2012[i] > 200 ? (h.pop[i] / h.pop2012[i] - 1) * 100 : null;
    const relief = ['Flat', 'Hills', 'Mountains'][h.relief[i]];
    const lens = lenses.find((l) => l.id === state.lens);
    const lensLine = lens.value ? `<div class="lensval"><span>${esc(lens.label)}</span><b>${esc(lens.value(i) == null ? 'no data' : lens.format(lens.value(i)))}</b><small>by ${esc(lens.level)} · ${cite(lens.dataset, String(lens.year))}</small></div>` : '';
    const here = [
      ...world.wonders.filter((w) => w.hex === i).map((w) => `<button class="chip" data-wonder="${esc(w.name)}">★ ${esc(w.name)}</button>`),
      ...world.resources.filter((r) => r.hex === i).map((r) => `<span class="chip">${r.kind === 'rice' ? 'Rice' : r.kind === 'falls' ? `Waterfall: ${esc(r.name)}` : `Industry: ${esc(r.name)}`}</span>`),
      ...(port ? [`<button class="chip" data-port="${esc(port.name)}">⚓ Port of ${esc(port.name)}</button>`] : []),
    ];
    return `<div class="kicker">${provDot(d.province)}${esc(d.province)} Province · <a href="#" data-district="${esc(d.name)}">${esc(d.name)} District</a></div>
      <h2>${esc(world.landcoverLabels[h.landcover[i]] || 'Land')}${h.relief[i] ? ` <span class="muted">· ${relief}</span>` : ''}</h2>
      <div class="sub">${dsd ? `${esc(dsd.name)} DSD · ` : ''}one hex ≈ ${fmt(world.grid.hexAreaKm2)} km²${h.protected[i] ? ' · protected area' : ''}</div>
      ${lensLine}
      <div class="stats">
        ${stat('Elevation', `${fmt(Math.max(0, h.elev[i]))} m`)}
        ${stat('People', fmt(h.pop[i]))}
        ${stat('per km²', dens == null ? '—' : fmt(dens))}
        ${stat('Since 2012', growth == null ? '—' : `${growth > 0 ? '+' : ''}${fmt(growth, 1)}%`)}
      </div>
      ${here.length ? `<div class="chips">${here.join('')}</div>` : ''}
      <div class="src">${cite('land-cover-grid', 'ESA WorldCover 2021')} · ${cite('hillshade', 'SRTM')} · ${cite('demographics', 'GN divisions, Census 2024')}</div>
      <h3>${esc(d.name)} District yields</h3>${yieldRow(d)}<button class="chip more" data-district="${esc(d.name)}">Open ${esc(d.name)} District, with paddy since 1979 →</button>
      <p class="rule"><b>How the hex is drawn:</b> ${esc(world.rules.terrain)} ${esc(world.rules.population)}</p>`;
  }

  function spark(series, color = '#9fcf5e') {
    if (!series?.length) return '';
    const W = 320, Hh = 74, xs = series.map((p) => p[0]), ys = series.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * 1.08;
    const X = (x) => 4 + ((x - x0) / (x1 - x0 || 1)) * (W - 8), Y = (y) => Hh - 16 - (y / y1) * (Hh - 24);
    const pts = series.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
    const last = series[series.length - 1], peak = series.reduce((a, b) => (b[1] > a[1] ? b : a));
    return `<svg class="spark" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Paddy production ${x0} to ${x1}">
      <polygon points="${X(x0)},${Hh - 16} ${pts} ${X(x1)},${Hh - 16}" fill="${color}" opacity=".16"/>
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="${X(last[0])}" cy="${Y(last[1])}" r="3" fill="${color}"/>
      <text x="4" y="${Hh - 2}" class="sx">${x0}</text><text x="${W - 4}" y="${Hh - 2}" text-anchor="end" class="sx">${x1}</text>
      <text x="${Math.min(W - 4, Math.max(4, X(peak[0])))}" y="${Math.max(10, Y(peak[1]) - 5)}" text-anchor="${X(peak[0]) < W * 0.3 ? 'start' : X(peak[0]) > W * 0.7 ? 'end' : 'middle'}" class="sp">peak ${fmt(peak[1])} kt (${peak[0]})</text>
    </svg>`;
  }

  function districtHTML(d) {
    const cities = world.cities.filter((c) => c.district === d.name);
    return `<div class="kicker">${provDot(d.province)}${esc(d.province)} Province</div><h2>${esc(d.name)} District</h2>
      <div class="stats">${stat('People, 2024', fmt(d.pop2024))}${stat('Since 2012', `${d.pop2024 > d.pop2012 ? '+' : ''}${fmt((d.pop2024 / d.pop2012 - 1) * 100, 1)}%`)}${stat('Area', `${fmt(d.area)} km²`)}${stat('Poverty 2019', pct(d.poverty))}</div>
      <div class="src">${cite('demographics')} · ${cite('poverty-headcount-district')}</div>
      <h3>Yields</h3>${yieldRow(d)}
      <h3>Paddy since ${d.paddySeries?.[0]?.[0] ?? ''}</h3>${spark(d.paddySeries)}
      <div class="kv"><span>Paddy, Maha / Yala ${world.years.paddy}</span><b>${fmt(d.food_maha, 1)} / ${fmt(d.food_yala, 1)} kt</b></div>
      <div class="kv"><span>Digital literacy 2024</span><b>${pct(d.digital)}</b></div>
      <div class="kv"><span>Bank branches per 100,000</span><b>${fmt(d.bankDensity, 1)}</b></div>
      <div class="kv"><span>Informal share of non-farm jobs 2025</span><b>${pct(d.informal)}</b></div>
      <div class="kv"><span>Unemployment ${world.years.unemployment} (province)</span><b>${pct(d.unemployment)}</b></div>
      <div class="src">${YIELDS.slice(1).map((y) => cite(y.dataset)).join(' · ')} · ${cite('informal-sector-employment-district')} · ${cite('unemployment-by-province')}</div>
      ${cities.length ? `<h3>Cities</h3><div class="chips">${cities.map((p) => `<button class="chip" data-city="${esc(p.id)}">${esc(p.name)} <small>${big(p.pop)}</small></button>`).join('')}</div>` : ''}`;
  }

  function wonderHTML(w) {
    const wiki = w.wikipedia ? `https://${w.wikipedia.split(':')[0]}.wikipedia.org/wiki/${encodeURIComponent(w.wikipedia.split(':').slice(1).join(':').replace(/ /g, '_'))}` : null;
    const d = w.hex >= 0 && world.hexes.district[w.hex] >= 0 ? D[world.hexes.district[w.hex]] : null;
    return `<div class="kicker">★ Wonder · ${w.kind === 'park' ? 'National park' : esc((w.historic || 'historic site').replace(/_/g, ' '))}</div>
      <h2>${esc(w.name)}</h2>${w.localName ? `<div class="sub" lang="si">${esc(w.localName)}</div>` : ''}
      <div class="stats two">${w.areaKm2 ? stat('Mapped area', `${fmt(w.areaKm2)} km²`) : ''}${d ? stat('District', esc(d.name)) : ''}</div>
      ${wiki ? `<p><a href="${esc(wiki)}" target="_blank" rel="noopener">Read about it on Wikipedia ↗</a></p>` : ''}
      <div class="src">${cite(w.dataset, 'OpenStreetMap')}</div>
      <p class="rule"><b>Why it is a wonder:</b> ${esc(world.rules.wonders)}</p>`;
  }

  function portHTML(p) {
    return `<div class="kicker">⚓ Port</div><h2>Port of ${esc(p.name)}</h2>
      <div class="stats two">${stat(`Cargo handled, ${p.cargoYear ?? '—'}`, p.cargoKt == null ? '—' : `${fmt(p.cargoKt)} kt`)}${stat(`Ship arrivals, ${p.shipsYear ?? '—'}`, fmt(p.ships))}</div>
      <div class="src">${cite('port-traffic-cargo')}</div>
      <p class="rule"><b>Where it sits:</b> ${esc(p.how)}. ${esc(world.rules.ports)}</p>`;
  }

  function resourceHTML(r) {
    if (r.kind === 'falls') return `<div class="kicker">Resource · Waterfall</div><h2>${esc(r.name)}</h2>${r.height ? `<div class="stats two">${stat('Height', `${fmt(r.height)} m`)}</div>` : ''}<div class="src">${cite('waterfalls', 'OpenStreetMap')}</div>`;
    if (r.kind === 'industry') return `<div class="kicker">Resource · ${esc(r.zoneKind || 'Economic zone')}</div><h2>${esc(r.name)}</h2><div class="stats two">${stat('Established', esc(r.established || '—'))}${stat('Extent', r.extentHa ? `${fmt(r.extentHa)} ha` : '—')}</div><div class="src">${cite('boi-zones')}</div>`;
    return '';
  }

  function workHTML(w) {
    const stages = w.stages ? Object.entries(w.stages).map(([k, v]) => `<div class="kv"><span>${esc(k[0].toUpperCase() + k.slice(1))}</span><b>${esc(v)}</b></div>`).join('') : '';
    return `<div class="kicker">⚒ Great work · ${esc((w.type || 'development').replace(/-/g, ' '))}</div><h2>${esc(w.name)}</h2>
      <div class="sub">${esc((w.status || '').replace(/-/g, ' '))}${w.cost ? ` · ${esc(w.cost)}` : ''}</div>
      ${w.note ? `<p>${esc(w.note)}</p>` : ''}${stages}
      <div class="src">${cite('developments')}${w.source ? ` · original: ${w.sourceUrl ? `<a class="cite" href="${esc(w.sourceUrl)}" target="_blank" rel="noopener">${esc(w.source)}</a>` : esc(w.source)}` : ''}</div>
      <p class="rule">Planned and ongoing projects compiled in the API’s <code>developments</code> dataset from government and project sources. Dates and costs are as announced.</p>`;
  }

  const lkr = (v) => (v == null ? '—' : v >= 1e12 ? `Rs ${fmt(v / 1e12, 2)} tn` : v >= 1e9 ? `Rs ${fmt(v / 1e9, 1)} bn` : v >= 1e6 ? `Rs ${fmt(v / 1e6, 0)} m` : `Rs ${fmt(v)}`);
  const SECTOR_COLORS = ['#e0a43a', '#5aa6c8', '#c88ad8', '#7fb07a', '#d9794a', '#e9c25a', '#6fb7e6', '#b45f8f', '#9fcf5e', '#c0564b', '#8a9aa8'];
  function hqBody(q) {
    const total = q.sectors.reduce((a, [, n]) => a + n, 0);
    const sectorBar = `<div class="ages">${q.sectors.map(([f, n], k) => `<i style="flex:${n};background:${SECTOR_COLORS[k % SECTOR_COLORS.length]}" title="${esc(f)} ${n}"></i>`).join('')}</div>
      <div class="ages-l wrap">${q.sectors.slice(0, 8).map(([f, n], k) => `<span><b style="background:${SECTOR_COLORS[k % SECTOR_COLORS.length]}"></b>${esc(f.replace(/-/g, ' '))} ${n}</span>`).join('')}</div>`;
    const tops = q.top.map((c) => `<div class="co"><div class="co-n">${esc(c.name)}${c.listed ? ` <span class="tag">CSE${c.cse ? ` ${esc(c.cse)}` : ''}</span>` : ''}</div>
      <div class="co-m">${esc((c.sector || '').replace(/-/g, ' '))}${c.group ? ` · ${esc(c.group)}` : ''}</div>
      <div class="co-v">${c.revenueLkr != null ? `${lkr(c.revenueLkr)}${c.revenueYear ? ` <small>(${c.revenueYear}${c.overseas ? ', may include overseas' : ''})</small>` : ''}` : '<small>revenue not reported</small>'}${c.employees ? ` · ${fmt(c.employees)} staff` : ''}</div></div>`).join('');
    return `<div class="stats">${stat('Headquarters', fmt(q.count))}${stat('Listed on CSE', fmt(q.listed))}${stat('Revenue reported', lkr(q.revenueLkr), `${fmt(q.revenueN)} of ${fmt(q.count)} companies`)}${stat('Staff reported', fmt(q.employees))}</div>
      <h3>Sector mix</h3>${sectorBar}
      <h3>Largest by reported revenue</h3><div class="cos">${tops}</div>
      <div class="src">${cite('lk-companies', 'CC BY 4.0')} · HQ ${q.hqNames.length > 1 ? 'cities' : 'city'} as recorded: ${q.hqNames.map(esc).join(', ')}</div>
      <p class="rule"><b>Caveat:</b> ${esc(world.rules.companies)} ${fmt(world.companies.withHq)} of ${fmt(world.companies.total)} Sri Lankan companies in the dataset have an HQ city; ${fmt(world.companies.placed)} are placed and ${fmt(world.companies.unplaced)} did not match a place name.</p>`;
  }
  function hqHTML(q) {
    return `<div class="kicker"><span class="ico inline y-commerce">${ICON.commerce}</span>Company headquarters</div><h2>${esc(q.place)}</h2>${hqBody(q)}`;
  }
  function showHQList() {
    const list = world.hqs.slice(0, 30);
    const max = list[0]?.count || 1;
    openPanel(`<div class="kicker"><span class="ico inline y-commerce">${ICON.commerce}</span>Commerce</div><h2>Where companies are headquartered</h2>
      <div class="board">${list.map((q, k) => `<button class="brow" data-hq="${q.hex}"><span class="rank">${k + 1}</span><span class="bn">${esc(q.place)}</span><span class="bt"><i style="width:${(q.count / max) * 100}%"></i></span><span class="bv">${fmt(q.count)}</span></button>`).join('')}</div>
      <div class="src">${cite('lk-companies', 'CC BY 4.0')}</div><p class="rule">${esc(world.rules.companies)}</p>`);
  }

  function showLeaderboard(y) {
    const rows = [...D].filter((d) => d[y.col] != null).sort((a, b) => b[y.col] - a[y.col]);
    const max = Math.max(...rows.map((d) => d[y.col]));
    openPanel(`<div class="kicker"><span class="ico inline y-${y.key}">${ICON[y.key]}</span>${esc(y.label)}</div><h2>${esc(y.title)}</h2>
      <div class="board">${rows.map((d, k) => `<button class="brow" data-district="${esc(d.name)}"><span class="rank">${k + 1}</span><span class="bn">${provDot(d.province)}${esc(d.name)}</span><span class="bt"><i style="width:${(d[y.col] / max) * 100}%"></i></span><span class="bv">${y.key === 'science' ? pct(d[y.col]) : fmt(d[y.col], y.d || 0)}</span></button>`).join('')}</div>
      <div class="src">${cite(y.dataset)}</div><p class="rule">${esc(world.rules.yields)}</p>`);
  }
  function showWonderList() {
    const list = [...world.wonders].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
    openPanel(`<div class="kicker">★ Wonders</div><h2>${list.length} wonders</h2><p class="rule">${esc(world.rules.wonders)}</p>
      <div class="chips">${list.map((w) => `<button class="chip" data-wonder="${esc(w.name)}">${w.kind === 'park' ? '🌳' : '🏛'} ${esc(w.name)}</button>`).join('')}</div>
      <div class="src">${cite('parks')} · ${cite('attractions')}</div>`);
  }

  $('#panel-body').addEventListener('click', (e) => {
    const t = e.target.closest('[data-city],[data-district],[data-wonder],[data-port],[data-hq]');
    if (!t) return;
    e.preventDefault();
    if (t.dataset.city) { const c = world.cities.find((k) => k.id === t.dataset.city); ctx.select({ type: 'city', city: c, hex: c.hex }); ctx.flyToHex(c.hex); }
    else if (t.dataset.district) { const d = distByName(t.dataset.district); openPanel(districtHTML(d)); }
    else if (t.dataset.wonder) { const w = world.wonders.find((k) => k.name === t.dataset.wonder); ctx.select({ type: 'wonder', wonder: w, hex: w.hex }); ctx.flyToHex(w.hex, 12); }
    else if (t.dataset.hq) { const q = world.hqs.find((k) => String(k.hex) === t.dataset.hq); ctx.select({ type: 'hq', hq: q, hex: q.hex }); ctx.flyToHex(q.hex, 18); }
    else if (t.dataset.port) { const p = world.ports.find((k) => k.name === t.dataset.port); openPanel(portHTML(p)); }
  });

  function showSelection(sel) {
    if (!sel) return closePanel();
    if (sel.type === 'city') openPanel(cityHTML(sel.city));
    else if (sel.type === 'wonder') openPanel(wonderHTML(sel.wonder));
    else if (sel.type === 'resource') openPanel(resourceHTML(sel.resource));
    else if (sel.type === 'work') openPanel(workHTML(sel.work));
    else if (sel.type === 'hq') { const c = world.cities.find((k) => k.hex === sel.hq.hex); openPanel(c ? cityHTML(c) : hqHTML(sel.hq)); }
    else openPanel(hexHTML(sel.hex));
    writeHash();
  }

  // ----- Tooltip (mouse only)
  const tip = $('#tip');
  function hover(i, x, y) {
    if (i == null || i < 0 || world.hexes.district[i] < 0) { tip.hidden = true; return; }
    const h = world.hexes, d = D[h.district[i]];
    const c = world.cities.find((k) => k.hex === i);
    const lens = lenses.find((l) => l.id === state.lens);
    const lensTxt = lens.value ? `<div><b>${esc(lens.format(lens.value(i)) ?? '—')}</b> <span class="muted">${esc(lens.label)}</span></div>` : '';
    tip.innerHTML = `<div class="tip-h">${c ? esc(c.name) : esc(world.landcoverLabels[h.landcover[i]] || '')}</div>
      <div class="muted">${esc(d.name)} · ${fmt(Math.max(0, h.elev[i]))} m · ${fmt(h.pop[i])} people</div>${lensTxt}`;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(window.innerWidth - r.width - 8, x + 16)}px`;
    tip.style.top = `${Math.min(window.innerHeight - r.height - 8, y + 16)}px`;
  }

  // ----- Modals
  const modal = $('#modal');
  const openModal = (html) => { $('#modal-body').innerHTML = html; modal.hidden = false; $('#modal-body').scrollTop = 0; };
  $('#modal-close').addEventListener('click', () => { modal.hidden = true; });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { modal.hidden = true; } });

  const offV1 = world.calls.filter((c) => !c.route.includes('/v1/'));
  const routeNote = world.route === 'v1'
    ? `This copy was built on ${esc(world.generated)} with ${world.calls.length - offV1.length} calls to the keyed <code>/v1</code> API${offV1.length ? `, plus ${offV1.map((c) => `<code>${esc(c.route.replace('GET ', ''))}</code>`).join(', ')} (${esc(offV1[0].note || 'not in /v1')})` : ''}.`
    : `This copy was built on ${esc(world.generated)} through the platform’s keyless table export (<code>/api/tables</code>) and the public files that <code>/v1</code> lists for its spatial datasets: the same rows the keyed API serves. With a key in <code>DC_API_KEY</code> the build script calls <code>/v1</code> instead.`;

  function almanacHTML() {
    return `<h2>Almanac: every dataset on this map</h2>
      <p>${world.sources.length} datasets, all read from the <a href="${PORTAL}" target="_blank" rel="noopener">developing-country.org API</a>. ${routeNote}</p>
      <div class="almanac">${world.sources.map((s) => `<article>
        <h3><a href="${esc(s.web)}" target="_blank" rel="noopener">${esc(s.title)}</a> <code>${esc(s.id)}</code></h3>
        <div class="meta">${esc(s.publisher || '')}${s.vintage ? ` · ${esc(s.vintage)}` : ''}${s.licence ? ` · <span class="lic">${esc(s.licence)}</span>` : ''}</div>
        <div class="used"><b>On the map:</b> ${esc(s.usedFor)}</div>
        ${(s.sources || []).length ? `<div class="orig">Original: ${s.sources.map((o) => o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.name)}</a>` : esc(o.name)).join(' · ')}</div>` : ''}
        <div class="calls">${(s.calls || []).map((c) => `<code>${esc(c)}</code>`).join('')}</div>
      </article>`).join('')}</div>
      <p class="rule">Many Sri Lankan government publishers state no open licence. The map shows figures with a citation to each publisher; it does not republish their tables. Credit as each dataset page asks.</p>`;
  }

  function aboutHTML() {
    const ex = [
      ['Cities: population and age by Divisional Secretariat (Census 2024)', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/census-age-sex-dsd/rows?limit=50000"`],
      ['Food: paddy production by district and season', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/paddy-production-history/rows?geography_type=district&year=${world.years.paddy}"`],
      ['Gold: bank branches by district', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/bank-branches-density/rows?geography_type=district&year=${world.years.banks}&metric=Bank%20branches"`],
      ['Great works: planned and ongoing developments', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/developments/features"`],
      ['Commerce: companies with their HQ city, sector and revenue', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/lk-companies/rows?country=Sri%20Lanka&fields=name,hq_city,sector_family,revenue_lkr,employees"`],
      ['Ledger: who the government owes, by creditor', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/treasury-external-creditors/rows?metric=Outstanding%20debt&sort=-period"`],
      ['Wonders: national parks', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/parks/features?category=national_park"`],
      ['Terrain: land-cover cells around Kandy', `curl -H "Authorization: Bearer $DC_API_KEY" \\\n  "${API}/datasets/land-cover-grid/features?bbox=80.5,7.2,80.8,7.4"`],
    ];
    return `<h2>How this was made</h2>
      <p class="lede">Sri Lanka Civ draws the real country as a strategy-game map, from one free API. Terrain, cities, yields, wonders, resources, ports and every lens come from <a href="${PORTAL}" target="_blank" rel="noopener">the developing-country.org data API</a>: ${world.sources.length} datasets, ${world.calls.length} calls, one build script.</p>
      <h3>The calls</h3>
      ${ex.map(([t, c]) => `<div class="code"><div class="code-h">${esc(t)}</div><pre>${esc(c)}</pre></div>`).join('')}
      <p>Keys are free at <a href="${PORTAL}" target="_blank" rel="noopener">explore.developing-country.org/developers</a>. The full reference is at <a href="https://explore.developing-country.org/developers/reference" target="_blank" rel="noopener">/developers/reference</a> and <a href="${API}/llms.txt" target="_blank" rel="noopener">/v1/llms.txt</a>.</p>
      <h3>Baked, not live</h3>
      <p>The API needs a key on every data route, and a key must never ship in a web page. So the map is baked: a build script (<code>scripts/build-data.mjs</code>) calls the API with the key from an environment variable, turns the answers into one 400 KB file, and the page loads that file. The page itself makes no API calls and holds no secret. ${routeNote}</p>
      <h3>The rules</h3>
      <dl class="rules">${Object.entries(world.rules).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <h3>What the API does not have yet</h3>
      <ul class="gaps">
        <li><b>Tea, rubber, coconut, fisheries and minerals by district.</b> The crop, fisheries and livestock tables are national totals. They are in the Ledger’s Stockpile, but there are no plantation, fishing or gem resources on the map.</li>
        <li><b>Output or income by district or province.</b> GDP is national only, so Gold is bank branches, not money.</li>
        <li><b>Airports, railways, power stations and named reservoirs.</b> None is a dataset yet, so they are not drawn.</li>
        <li><b>Elevation values.</b> The <code>hillshade</code> dataset points at public SRTM terrain tiles; the build reads those tiles directly.</li>
        <li><b>Company locations.</b> <code>lk-companies</code> records an HQ city for 648 of 2,536 Sri Lankan companies, as free text and mostly in greater Colombo. Business registrations or enterprise counts by district (or HQ coordinates) would allow an honest business lens.</li>
        <li><b>GN divisions.</b> <code>/v1</code>’s <code>demographics</code> dataset serves districts only; the 14,021 GN divisions (Census 2024 counts and centres) come from the public file the explorer itself loads.</li>
        <li><b>Tourist arrivals by district</b>, and a recent district poverty series (the latest is 2019).</li>
      </ul>
      <h3>Credit</h3>
      <p>Inspired by Andrej Karpathy’s <a href="https://karpathy.ai/usaciv" target="_blank" rel="noopener">The United States as a strategy-game map</a> (usaciv, MIT licence). The hex grid and camera modules are adapted from its source with its licence notice; everything else, including all the art, is new. The strategy-game look is a genre convention; this project is not affiliated with or endorsed by any game publisher.</p>
      <p>Map data from OpenStreetMap is © OpenStreetMap contributors (ODbL). Land cover © ESA WorldCover project 2021 / contains modified Copernicus Sentinel data (CC BY 4.0). Elevation: NASA SRTM via AWS Terrain Tiles. Official statistics belong to their publishers, credited in the Almanac.</p>
      <p>Source code: <a href="https://github.com/uplinking/sri-lanka-civ" target="_blank" rel="noopener">github.com/uplinking/sri-lanka-civ</a>.</p>`;
  }

  // ----- Ledger: the national figures a save file would hold
  const unitFmt = (v, unit) => {
    if (v == null) return '—';
    if (unit === 'LKR million') return v >= 1e6 ? `Rs ${fmt(v / 1e6, 2)} tn` : v >= 1e3 ? `Rs ${fmt(v / 1e3, 0)} bn` : `Rs ${fmt(v)} m`;
    if (unit === 'USD million') return v >= 1e3 ? `$${fmt(v / 1e3, 2)} bn` : `$${fmt(v, 0)} m`;
    if (unit === '%' || unit === '% of GDP') return `${fmt(v, 1)}%`;
    if (unit === 'LKR') return `Rs ${fmt(v, 2)}`;
    if (v >= 1e6) return `${fmt(v / 1e6, 2)} M`;
    return fmt(v, v < 100 && v % 1 ? 1 : 0);
  };
  const unitNote = (unit) => (['LKR million', 'USD million', '%', 'LKR'].includes(unit) ? '' : unit);
  function line(series, { forecastFrom } = {}) {
    if (!series || series.length < 2) return '';
    const W = 260, Hh = 54, xs = series.map((p) => p[0]), ys = series.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), mn = Math.min(...ys), mx = Math.max(...ys), pad = (mx - mn) * 0.12 || Math.abs(mx) * 0.1 || 1, lo = mn - pad, hi = mx + pad;
    const X = (x) => 3 + ((x - x0) / (x1 - x0 || 1)) * (W - 6), Y = (y) => Hh - 12 - ((y - lo) / (hi - lo || 1)) * (Hh - 18);
    const past = series.filter(([x]) => !forecastFrom || x < forecastFrom), fut = forecastFrom ? series.filter(([x]) => x >= forecastFrom - 1) : [];
    const pl = (pts) => pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
    const zero = lo < 0 && hi > 0 ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(255,255,255,.18)" stroke-dasharray="2 3"/>` : '';
    return `<svg class="line" viewBox="0 0 ${W} ${Hh}">${zero}
      <polyline points="${pl(past)}" fill="none" stroke="#f3d488" stroke-width="1.7" stroke-linejoin="round"/>
      ${fut.length > 1 ? `<polyline points="${pl(fut)}" fill="none" stroke="#f3d488" stroke-width="1.5" stroke-dasharray="3 3" opacity=".75"/>` : ''}
      <text x="3" y="${Hh - 1}" class="sx">${Math.floor(x0)}</text><text x="${W - 3}" y="${Hh - 1}" text-anchor="end" class="sx">${Math.floor(x1)}${forecastFrom ? ' (dashed: forecast)' : ''}</text></svg>`;
  }
  function ledgerItem(i) {
    if (i.kind === 'bars') {
      const max = Math.max(...i.bars.map((b) => b.value));
      return `<div class="lg-card wide"><div class="lg-l">${esc(i.label)}</div>
        ${i.bars.map((b) => `<div class="lg-bar"><span>${esc(b.label)}</span><i><b style="width:${(b.value / max) * 100}%"></b></i><em>${unitFmt(b.value, i.unit)}</em></div>`).join('')}
        <div class="src">${unitNote(i.unit) ? `${esc(unitNote(i.unit))} · ` : ''}${cite(i.dataset)}</div></div>`;
    }
    return `<div class="lg-card"><div class="lg-l">${esc(i.label)}</div><div class="lg-v">${unitFmt(i.value, i.unit)}</div>
      <div class="lg-u">${esc(unitNote(i.unit))}${unitNote(i.unit) ? ' · ' : ''}${esc(String(i.year ?? ''))}${i.note ? ` · ${esc(i.note)}` : ''}</div>
      ${line(i.series, i)}<div class="src">${cite(i.dataset)}</div></div>`;
  }
  function ledgerHTML(tab) {
    const Lg = world.ledger;
    const tabs = [...Lg.sections.map((x) => [x.id, x.title]), ['chronicle', 'Chronicle']];
    const cur = tabs.some(([id]) => id === tab) ? tab : tabs[0][0];
    let body;
    if (cur === 'chronicle') {
      const ev = Lg.chronicle.events;
      body = `<p class="lg-blurb">Natural disasters as reported each year: people affected and deaths, by hazard.</p>
        <div class="chron">${ev.map((e) => `<div class="ev"><span class="ev-y">${e.year}</span><span class="ev-h">${esc(e.hazard)}</span><span class="ev-a">${e.affected != null ? `${fmt(e.affected)} affected` : ''}</span><span class="ev-d">${e.deaths != null ? `${fmt(e.deaths)} deaths` : ''}</span></div>`).join('')}</div>
        <div class="src">${cite(Lg.chronicle.dataset)}</div>`;
    } else {
      const sec = Lg.sections.find((x) => x.id === cur);
      body = `<p class="lg-blurb">${esc(sec.blurb)}</p><div class="lg-grid">${sec.items.map(ledgerItem).join('')}</div>`;
    }
    return `<div class="lg-head"><h2>Ledger</h2><span class="lg-sub">The state of the country as the API records it, ${esc(world.generated)}</span></div>
      <div class="lg-tabs" role="tablist">${tabs.map(([id, t]) => `<button role="tab" class="lg-tab${id === cur ? ' on' : ''}" data-ledger="${id}">${esc(t)}</button>`).join('')}</div>${body}`;
  }
  $('#modal-body').addEventListener('click', (e) => {
    const t = e.target.closest('[data-ledger]');
    if (t) $('#modal-body').innerHTML = ledgerHTML(t.dataset.ledger);
  });
  $('#btn-ledger')?.addEventListener('click', () => openModal(ledgerHTML()));

  $('#btn-almanac')?.addEventListener('click', () => openModal(almanacHTML()));
  $('#btn-about')?.addEventListener('click', () => openModal(aboutHTML()));
  $('#btn-home').addEventListener('click', () => ctx.home());
  $('#btn-zin').addEventListener('click', () => ctx.zoom(1.6));
  $('#btn-zout').addEventListener('click', () => ctx.zoom(1 / 1.6));

  // ----- URL hash: #lens=poverty&city=LK-2101
  function writeHash() {
    const p = new URLSearchParams();
    if (state.lens !== 'terrain') p.set('lens', state.lens);
    const s = state.selected;
    if (s?.type === 'city') p.set('city', s.city.id);
    else if (s?.type === 'hex') p.set('hex', s.hex);
    const str = p.toString();
    history.replaceState(null, '', str ? `#${str}` : location.pathname + location.search);
  }
  function restoreFromHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('lens') && lenses.some((l) => l.id === p.get('lens'))) setLens(p.get('lens'));
    else setLens('terrain');
    const c = p.get('city') && world.cities.find((k) => k.id === p.get('city'));
    const z = Number(p.get('z')) || 14;
    const quiet = p.get('panel') === '0'; // a framed view with no panel open, for share links and screenshots
    if (c) { if (!quiet) ctx.select({ type: 'city', city: c, hex: c.hex }); ctx.jumpToHex(c.hex, z); }
    else if (p.get('hex')) { const i = Number(p.get('hex')); if (world.hexes.district[i] >= 0) { ctx.select({ type: 'hex', hex: i }); ctx.jumpToHex(i, z); } }
    if (p.get('about') != null) openModal(aboutHTML());
    if (p.get('almanac') != null) openModal(almanacHTML());
    if (p.get('ledger') != null) openModal(ledgerHTML(p.get('ledger') || undefined));
  }

  return { showSelection, hover, restoreFromHash };
}
