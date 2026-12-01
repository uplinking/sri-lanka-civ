// Lenses: each colours every land hex by one real figure, at the level the data exists (hex, DSD, district or
// province). `level` is shown in the legend so nobody mistakes a district figure for a local one.
import { PROVINCE_COLORS } from './art.js';

const SEQ = [[247, 240, 214], [233, 196, 106], [214, 128, 64], [168, 62, 62], [92, 30, 60]];
const SEQ_GREEN = [[245, 240, 220], [190, 220, 160], [110, 180, 120], [40, 120, 110], [18, 60, 80]];
const SEQ_BLUE = [[244, 240, 226], [180, 214, 222], [98, 164, 196], [44, 102, 158], [24, 46, 104]];
const DIV = [[176, 62, 52], [232, 170, 120], [244, 236, 220], [130, 186, 200], [36, 98, 150]];
const ELEV = [[96, 140, 84], [176, 180, 110], [196, 164, 112], [150, 116, 84], [236, 232, 224]];

export function ramp(stops, t) {
  t = Math.min(1, Math.max(0, t));
  const k = t * (stops.length - 1), j = Math.min(stops.length - 2, Math.floor(k)), f = k - j;
  const a = stops[j], b = stops[j + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

const fmt = (v, d = 0) => (v == null ? '—' : v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (v, d = 1) => (v == null ? '—' : `${fmt(v, d)}%`);

export function makeLenses(world) {
  const h = world.hexes, D = world.districts, Y = world.years;
  const dist = (i) => (h.district[i] >= 0 ? D[h.district[i]] : null);
  const dsd = (i) => (h.dsd[i] >= 0 ? world.dsds[h.dsd[i]] : null);
  const density = (i) => (h.pop[i] > 0 && h.gnArea[i] > 0 ? h.pop[i] / h.gnArea[i] : null);
  const growth = (i) => (h.pop2012[i] > 200 ? (h.pop[i] / h.pop2012[i] - 1) * 100 : null);
  const linear = (lo, hi) => (v) => (v - lo) / (hi - lo);
  const log = (lo, hi) => (v) => (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo));
  const provs = world.provinces;

  return [
    { id: 'terrain', label: 'Terrain', group: 'Map', blurb: 'Land cover and relief, as drawn.' },
    {
      id: 'political', label: 'Provinces', group: 'Map', level: 'province', dataset: 'demographics', year: 2024,
      value: (i) => (dist(i) ? provs.indexOf(dist(i).province) : null),
      color: (v) => hexToRgb(PROVINCE_COLORS[provs[v]]), format: (v) => provs[v],
      categories: provs.map((p) => ({ label: p, color: PROVINCE_COLORS[p] })),
      blurb: 'The nine provinces and their 25 districts.',
    },
    {
      id: 'density', label: 'Population density', group: 'People', level: 'hex (GN divisions)', dataset: 'demographics', year: 2024, unit: 'people per km²',
      value: density, t: log(20, 20000), stops: SEQ, format: (v) => `${fmt(v)} /km²`, ticks: [20, 200, 2000, 20000],
      blurb: 'People per km² of the GN divisions whose centres fall in each hex, Census 2024.',
    },
    {
      id: 'growth', label: 'Population change 2012–2024', group: 'People', level: 'hex (GN divisions)', dataset: 'demographics', year: '2012–2024', unit: '%',
      value: growth, t: linear(-30, 30), stops: DIV, format: (v) => `${v > 0 ? '+' : ''}${fmt(v, 1)}%`, ticks: [-30, -15, 0, 15, 30],
      blurb: 'Change in residents between the 2012 and 2024 censuses. Hexes with fewer than 200 people in 2012 are left blank.',
    },
    {
      id: 'older', label: 'Aged 60 and over', group: 'People', level: 'DSD', dataset: 'census-age-sex-dsd', year: 2024, unit: '% of residents',
      value: (i) => dsd(i)?.older ?? null, t: linear(8, 26), stops: SEQ_BLUE, format: (v) => pct(v), ticks: [8, 14, 20, 26],
      blurb: 'Share of residents aged 60 or more, Census 2024, by Divisional Secretariat Division.',
    },
    {
      id: 'poverty', label: 'Poverty headcount', group: 'Prosperity', level: 'district', dataset: 'poverty-headcount-district', year: Y.poverty, unit: '% of people',
      value: (i) => dist(i)?.poverty ?? null, t: linear(0, 45), stops: SEQ, format: (v) => pct(v), ticks: [0, 15, 30, 45],
      blurb: 'Share of people below the official poverty line, HIES 2019 (the latest district series in the API).',
    },
    {
      id: 'banks', label: 'Bank branches per 100,000', group: 'Prosperity', level: 'district', dataset: 'bank-branches-density', year: Y.banks, unit: 'per 100,000 people',
      value: (i) => dist(i)?.bankDensity ?? null, t: linear(10, 31), stops: SEQ_GREEN, format: (v) => fmt(v, 1), ticks: [10, 17, 24, 31],
      blurb: 'Banking density reported by the Central Bank.',
    },
    {
      id: 'informal', label: 'Informal work', group: 'Work', level: 'district', dataset: 'informal-sector-employment-district', year: Y.informal, unit: '% of non-farm jobs',
      value: (i) => dist(i)?.informal ?? null, t: linear(34, 58), stops: SEQ, format: (v) => pct(v), ticks: [34, 42, 50, 58],
      blurb: 'Informal-sector share of non-agricultural employment, Labour Force Survey 2025.',
    },
    {
      id: 'unemployment', label: 'Unemployment', group: 'Work', level: 'province', dataset: 'unemployment-by-province', year: Y.unemployment, unit: '% of labour force',
      value: (i) => dist(i)?.unemployment ?? null, t: linear(2.5, 5.5), stops: SEQ, format: (v) => pct(v), ticks: [2.5, 3.5, 4.5, 5.5],
      blurb: 'Unemployment rate by province, both sexes. Provincial, so every district in a province shares one colour.',
    },
    {
      id: 'computer', label: 'Computer literacy', group: 'Knowledge', level: 'district', dataset: 'computer-digital-literacy', year: Y.literacy, unit: '% of people 5+',
      value: (i) => dist(i)?.science ?? null, t: linear(18, 52), stops: SEQ_GREEN, format: (v) => pct(v), ticks: [18, 30, 42, 52],
      blurb: 'People aged 5 and over who can use a computer on their own, Census 2024.',
    },
    {
      id: 'piped', label: 'Piped drinking water', group: 'Homes', level: 'DSD', dataset: 'census-households-dsd', year: 2024, unit: '% of households',
      value: (i) => dsd(i)?.piped ?? null, t: linear(0, 100), stops: SEQ_BLUE, format: (v) => pct(v), ticks: [0, 25, 50, 75, 100],
      blurb: 'Households whose main drinking water is piped, Census 2024, by DSD.',
    },
    {
      id: 'firewood', label: 'Cooking with firewood', group: 'Homes', level: 'DSD', dataset: 'census-households-dsd', year: 2024, unit: '% of households',
      value: (i) => dsd(i)?.firewood ?? null, t: linear(0, 100), stops: SEQ, format: (v) => pct(v), ticks: [0, 25, 50, 75, 100],
      blurb: 'Households cooking mainly with firewood, Census 2024, by DSD.',
    },
    {
      id: 'elevation', label: 'Elevation', group: 'Land', level: 'hex', dataset: 'hillshade', year: 2000, unit: 'metres',
      value: (i) => (world.terrainNames[h.terrain[i]] === 'ocean' || world.terrainNames[h.terrain[i]] === 'shallows' ? null : Math.max(0, h.elev[i])),
      t: (v) => Math.sqrt(v / 2100), stops: ELEV, format: (v) => `${fmt(v)} m`, ticks: [0, 250, 1000, 2000],
      blurb: 'Mean SRTM elevation of 19 points in each hex.',
    },
  ];
}

export function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function lensColor(lens, v) {
  if (v == null) return null;
  if (lens.color) return lens.color(v);
  return ramp(lens.stops, lens.t(v));
}
