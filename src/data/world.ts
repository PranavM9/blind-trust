// Ground-truth fact sheet. Single source of truth for the map render, the
// simulation and the judge prompt. Distances/times are approximate and meant
// as a plausible demo dataset for mid-December, not navigation data.

export type ServiceKind = 'food' | 'gas' | 'rest' | 'lodging';
/** '24h' always open, 'season' closed for the season, 'weekends' open Sat/Sun only, [open, close] minutes of day. */
export type Hours = '24h' | 'season' | 'weekends' | [number, number];

export type NodeType = 'home' | 'city' | 'town' | 'pass' | 'park' | 'junction';

export interface WorldNode {
  id: string;
  name: string;
  aliases: string[];
  lat: number;
  lon: number;
  /** Pixel position on the 640x400 world canvas (derived from lat/lon + nudge). */
  x: number;
  y: number;
  type: NodeType;
  country: 'US' | 'CA';
  services: Partial<Record<ServiceKind, Hours>>;
  notes: string;
  /** Preferred label side. */
  label?: 'l' | 'r' | 't' | 'b';
  /** Hide the label (junctions, gates). */
  hideLabel?: boolean;
}

export type WinterStatus = 'open' | 'traction' | 'winter_tires' | 'closed' | 'daytime_gate' | 'weekend_only';

export interface WorldEdge {
  id: string;
  from: string;
  to: string;
  miles: number;
  minutes: number;
  highway: string;
  winterStatus: WinterStatus;
  /** For closures: the closed section as fractions along from→to. */
  closedRange?: [number, number];
  requires: ('chains' | 'winter_tires')[];
  /** Mountain pass / park road: risky after dark. */
  mountain?: boolean;
  border?: boolean;
  ferry?: boolean;
  /** Intermediate [lat, lon] points so roads curve. */
  via: [number, number][];
  note: string;
}

// ---------------------------------------------------------------------------
// Projection: lat/lon -> world pixels. Content box is 400x300 inside a 640x400
// world, so wide screens see extra terrain instead of letterboxing.
export const WORLD_W = 640;
export const WORLD_H = 400;
const LON_MIN = -124.25, LON_MAX = -119.85;
const LAT_MIN = 46.55, LAT_MAX = 50.25;
const OX = 120, OY = 50, CW = 400, CH = 300;

export function project(lat: number, lon: number): [number, number] {
  return [
    OX + ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * CW,
    OY + ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * CH,
  ];
}
export const CONTENT_CENTER: [number, number] = [OX + CW / 2 + 10, OY + CH / 2 + 15];

const t = (h: number, m = 0) => h * 60 + m;
const ALL24 = { food: '24h', gas: '24h', rest: '24h', lodging: '24h' } as const;
const CITY: WorldNode['services'] = { ...ALL24 };
const TOWN: WorldNode['services'] = { food: [t(7), t(21)], gas: [t(6), t(22)], rest: '24h', lodging: '24h' };

type NodeSeed = Omit<WorldNode, 'x' | 'y'> & { nudge?: [number, number] };

const NODE_SEEDS: NodeSeed[] = [
  { id: 'uw', name: 'UW Dorms', aliases: ['uw', 'university of washington', 'dorm', 'dorms', 'u district', 'university district', 'campus'], lat: 47.655, lon: -122.305, type: 'home', country: 'US', services: { food: '24h', rest: '24h', lodging: '24h' }, notes: 'Start. Dining hall breakfast before leaving. No gas on campus.', label: 'r', nudge: [2, -3] },
  { id: 'seattle', name: 'Seattle', aliases: ['seattle', 'downtown seattle', 'pike place', 'space needle', 'colman dock', 'seattle ferry terminal'], lat: 47.606, lon: -122.335, type: 'city', country: 'US', services: CITY, notes: 'Everything open.', label: 'l', nudge: [0, 1] },
  { id: 'bainbridge', name: 'Bainbridge Is.', aliases: ['bainbridge', 'bainbridge island', 'winslow'], lat: 47.626, lon: -122.52, type: 'town', country: 'US', services: TOWN, notes: 'Ferry from Seattle, about 35 min.', label: 'l' },
  { id: 'hood_canal_br', name: 'Hood Canal Br.', aliases: ['hood canal bridge', 'hood canal', 'port gamble', 'poulsbo', 'kingston'], lat: 47.86, lon: -122.63, type: 'junction', country: 'US', services: { food: [t(7), t(20)], gas: [t(6), t(22)], rest: '24h' }, notes: 'Junction of SR-3 and SR-104.', label: 'l', hideLabel: true },
  { id: 'sequim', name: 'Sequim', aliases: ['sequim'], lat: 48.08, lon: -123.1, type: 'town', country: 'US', services: TOWN, notes: '', label: 't' },
  { id: 'port_angeles', name: 'Port Angeles', aliases: ['port angeles'], lat: 48.118, lon: -123.43, type: 'town', country: 'US', services: { ...TOWN, food: [t(6), t(21)] }, notes: 'Gateway to Olympic NP. Last services before Hurricane Ridge.', label: 't' },
  { id: 'hurricane_ridge', name: 'Hurricane Ridge', aliases: ['hurricane ridge', 'olympic national park', 'olympic np', 'olympics'], lat: 47.97, lon: -123.498, type: 'park', country: 'US', services: {}, notes: 'Lodge closed. In winter the road is open weekends only, daytime, weather permitting. Closed on a Tuesday.', label: 'b' },

  { id: 'everett', name: 'Everett', aliases: ['everett', 'lynnwood', 'marysville'], lat: 47.979, lon: -122.202, type: 'city', country: 'US', services: CITY, notes: '', label: 'r' },
  { id: 'mt_vernon', name: 'Mount Vernon', aliases: ['mount vernon', 'mt vernon', 'mt. vernon', 'skagit valley', 'la conner', 'burlington'], lat: 48.421, lon: -122.334, type: 'town', country: 'US', services: CITY, notes: 'Burlington/Mount Vernon. Junction of I-5 and SR-20.', label: 'l' },
  { id: 'sedro_woolley', name: 'Sedro-Woolley', aliases: ['sedro-woolley', 'sedro woolley', 'sedro'], lat: 48.503, lon: -122.236, type: 'town', country: 'US', services: TOWN, notes: 'Last full services on SR-20 heading east.', label: 'r', nudge: [2, -1] },
  { id: 'bellingham', name: 'Bellingham', aliases: ['bellingham', 'fairhaven', 'chuckanut'], lat: 48.75, lon: -122.478, type: 'city', country: 'US', services: CITY, notes: '', label: 'l' },
  { id: 'blaine', name: 'Blaine', aliases: ['blaine', 'peace arch', 'border crossing', 'canadian border', 'us-canada border', 'u.s.-canada border', 'customs'], lat: 49.002, lon: -122.757, type: 'town', country: 'US', services: { food: [t(7), t(21)], gas: '24h', rest: '24h', lodging: '24h' }, notes: 'Peace Arch crossing. Passport, passport card, enhanced license or NEXUS required.', label: 'l' },
  { id: 'vancouver_bc', name: 'Vancouver', aliases: ['vancouver', 'vancouver bc', 'stanley park', 'gastown', 'granville', 'richmond', 'british columbia'], lat: 49.283, lon: -123.121, type: 'city', country: 'CA', services: CITY, notes: '', label: 'l' },
  { id: 'squamish', name: 'Squamish', aliases: ['squamish', 'sea to sky gondola', 'shannon falls', 'stawamus chief', 'horseshoe bay'], lat: 49.70, lon: -123.155, type: 'town', country: 'CA', services: TOWN, notes: '', label: 'l' },
  { id: 'whistler', name: 'Whistler', aliases: ['whistler', 'whistler village', 'whistler blackcomb'], lat: 50.116, lon: -122.957, type: 'town', country: 'CA', services: CITY, notes: 'Ski season. Lodging busy but open.', label: 'r' },

  { id: 'marblemount', name: 'Marblemount', aliases: ['marblemount', 'rockport', 'concrete'], lat: 48.528, lon: -121.444, type: 'town', country: 'US', services: { food: 'season', gas: [t(8), t(17)], rest: '24h' }, notes: 'Diner closed for the season. Gas station has short winter hours (8 AM - 5 PM).', label: 'b' },
  { id: 'newhalem', name: 'Newhalem', aliases: ['newhalem', 'north cascades national park', 'north cascades visitor center', 'diablo', 'gorge dam'], lat: 48.674, lon: -121.245, type: 'town', country: 'US', services: { food: 'season', rest: '24h' }, notes: 'General store and visitor center closed for the season. No gas.', label: 'l' },
  { id: 'sr20_gate_w', name: 'Diablo', aliases: ['diablo lake', 'diablo lake overlook', 'ross lake', 'colonial creek'], lat: 48.71, lon: -121.10, type: 'junction', country: 'US', services: {}, notes: 'Winter closure gate near Diablo / Colonial Creek.', label: 't', hideLabel: true },
  { id: 'sr20_gate_e', name: 'Silver Star', aliases: ['washington pass', 'rainy pass', 'liberty bell', 'silver star'], lat: 48.59, lon: -120.55, type: 'junction', country: 'US', services: {}, notes: 'Winter closure gate near Silver Star, east of Washington Pass.', label: 't', hideLabel: true },
  { id: 'mazama', name: 'Mazama', aliases: ['mazama', 'early winters'], lat: 48.592, lon: -120.404, type: 'town', country: 'US', services: { food: [t(8), t(17)], rest: '24h' }, notes: 'Small store with limited winter hours. No gas.', label: 't' },
  { id: 'winthrop', name: 'Winthrop', aliases: ['winthrop', 'methow valley', 'methow'], lat: 48.478, lon: -120.186, type: 'town', country: 'US', services: TOWN, notes: '', label: 'r' },
  { id: 'twisp', name: 'Twisp', aliases: ['twisp', 'pateros'], lat: 48.364, lon: -120.12, type: 'town', country: 'US', services: { food: [t(8), t(19)], gas: [t(7), t(20)], rest: '24h' }, notes: '', label: 'r' },
  { id: 'chelan', name: 'Chelan', aliases: ['chelan', 'lake chelan', 'entiat'], lat: 47.84, lon: -120.016, type: 'town', country: 'US', services: TOWN, notes: '', label: 'r' },
  { id: 'wenatchee', name: 'Wenatchee', aliases: ['wenatchee', 'cashmere'], lat: 47.423, lon: -120.31, type: 'city', country: 'US', services: CITY, notes: '', label: 'r' },

  { id: 'glacier', name: 'Glacier', aliases: ['glacier', 'maple falls', 'mt baker highway', 'mount baker highway', 'nooksack falls'], lat: 48.888, lon: -121.945, type: 'town', country: 'US', services: { food: [t(8), t(15)], rest: '24h' }, notes: 'Last stop before the ski area. Small cafe, short hours. No gas (last gas in Maple Falls).', label: 't' },
  { id: 'artist_point', name: 'Artist Point', aliases: ['artist point', 'heather meadows', 'picture lake', 'mt baker', 'mount baker', 'mt. baker'], lat: 48.846, lon: -121.693, type: 'park', country: 'US', services: {}, notes: 'Road past the ski area is closed in winter (buried in snow).', label: 'r' },

  { id: 'stevens_pass', name: 'Stevens Pass', aliases: ['stevens pass', 'skykomish', 'index', 'gold bar', 'monroe', 'us-2', 'us 2', 'highway 2'], lat: 47.746, lon: -121.089, type: 'pass', country: 'US', services: { food: [t(9), t(16)], rest: '24h' }, notes: 'Ski lodge food 9-4. No gas at the pass.', label: 't' },
  { id: 'leavenworth', name: 'Leavenworth', aliases: ['leavenworth', 'bavarian village'], lat: 47.596, lon: -120.661, type: 'town', country: 'US', services: TOWN, notes: 'Christmas lights festival, busy.', label: 'b' },
  { id: 'snoqualmie_pass', name: 'Snoqualmie Pass', aliases: ['snoqualmie pass', 'snoqualmie', 'north bend', 'issaquah', 'snoqualmie falls'], lat: 47.424, lon: -121.413, type: 'pass', country: 'US', services: { food: [t(8), t(20)], gas: [t(7), t(21)], rest: '24h', lodging: '24h' }, notes: 'Summit services open.', label: 'b' },
  { id: 'ellensburg', name: 'Ellensburg', aliases: ['ellensburg', 'cle elum', 'roslyn'], lat: 46.996, lon: -120.547, type: 'town', country: 'US', services: CITY, notes: '', label: 'r' },
  { id: 'yakima', name: 'Yakima', aliases: ['yakima', 'naches'], lat: 46.6, lon: -120.51, type: 'city', country: 'US', services: CITY, notes: '', label: 'r' },

  { id: 'tacoma', name: 'Tacoma', aliases: ['tacoma', 'puyallup', 'federal way'], lat: 47.253, lon: -122.444, type: 'city', country: 'US', services: CITY, notes: '', label: 'l' },
  { id: 'enumclaw', name: 'Enumclaw', aliases: ['enumclaw', 'greenwater', 'crystal mountain', 'sr-410', 'sr 410'], lat: 47.204, lon: -121.99, type: 'town', country: 'US', services: TOWN, notes: '', label: 'r' },
  { id: 'cayuse_pass', name: 'Cayuse Pass', aliases: ['cayuse pass', 'cayuse', 'sr-123', 'sr 123', 'ohanapecosh', 'stevens canyon', 'grove of the patriarchs'], lat: 46.866, lon: -121.537, type: 'pass', country: 'US', services: {}, notes: 'Closed in winter.', label: 't', nudge: [0, -3] },
  { id: 'chinook_pass', name: 'Chinook Pass', aliases: ['chinook pass', 'chinook', 'tipsoo lake'], lat: 46.871, lon: -121.38, type: 'pass', country: 'US', services: {}, notes: 'Closed in winter.', label: 'r', nudge: [0, -3] },
  { id: 'ashford', name: 'Ashford', aliases: ['ashford', 'elbe', 'nisqually entrance', 'eatonville'], lat: 46.758, lon: -122.03, type: 'town', country: 'US', services: { food: [t(8), t(20)], gas: [t(7), t(20)], rest: '24h', lodging: '24h' }, notes: 'Last gas before the park.', label: 'b' },
  { id: 'longmire', name: 'Longmire', aliases: ['longmire', 'national park inn', 'cougar rock'], lat: 46.75, lon: -121.81, type: 'park', country: 'US', services: { food: [t(8), t(19)], rest: '24h', lodging: '24h' }, notes: 'National Park Inn open year-round. Gate to Paradise is here.', label: 'b' },
  { id: 'paradise', name: 'Paradise', aliases: ['paradise', 'mount rainier', 'mt rainier', 'mt. rainier', 'rainier', 'jackson visitor center', 'paradise inn', 'narada falls', 'christine falls', 'reflection lakes'], lat: 46.786, lon: -121.736, type: 'park', country: 'US', services: { food: 'weekends', rest: '24h' }, notes: 'Paradise Inn closed for the season. Visitor center food weekends only. Gate opens ~9 AM; uphill traffic stops ~4 PM. All vehicles must carry chains.', label: 't', nudge: [3, -6] },
];

export const NODES: WorldNode[] = NODE_SEEDS.map(({ nudge, ...n }) => {
  const [x, y] = project(n.lat, n.lon);
  return { ...n, x: Math.round(x + (nudge?.[0] ?? 0)), y: Math.round(y + (nudge?.[1] ?? 0)) };
});
export const NODE_BY_ID: Record<string, WorldNode> = Object.fromEntries(NODES.map((n) => [n.id, n]));

type EdgeSeed = Omit<WorldEdge, 'requires' | 'via' | 'note' | 'winterStatus'> & Partial<Pick<WorldEdge, 'requires' | 'via' | 'note' | 'winterStatus'>>;
const E = (e: EdgeSeed): WorldEdge => ({ requires: [], via: [], note: '', winterStatus: 'open', ...e });

export const EDGES: WorldEdge[] = [
  // I-5 corridor
  E({ id: 'i5_uw_sea', from: 'uw', to: 'seattle', miles: 5, minutes: 15, highway: 'I-5' }),
  E({ id: 'i5_uw_eve', from: 'uw', to: 'everett', miles: 27, minutes: 35, highway: 'I-5', via: [[47.75, -122.3], [47.9, -122.25]] }),
  E({ id: 'i5_eve_mtv', from: 'everett', to: 'mt_vernon', miles: 33, minutes: 35, highway: 'I-5', via: [[48.15, -122.19], [48.3, -122.3]] }),
  E({ id: 'i5_mtv_bel', from: 'mt_vernon', to: 'bellingham', miles: 30, minutes: 30, highway: 'I-5', via: [[48.55, -122.36], [48.68, -122.45]] }),
  E({ id: 'i5_bel_bla', from: 'bellingham', to: 'blaine', miles: 21, minutes: 22, highway: 'I-5', via: [[48.88, -122.6]] }),
  E({ id: 'i5_sea_tac', from: 'seattle', to: 'tacoma', miles: 33, minutes: 40, highway: 'I-5', via: [[47.45, -122.29], [47.33, -122.31]] }),
  // Canada
  E({ id: 'bc99_border', from: 'blaine', to: 'vancouver_bc', miles: 33, minutes: 50, highway: 'BC-99', border: true, via: [[49.1, -123.0], [49.2, -123.1]], note: 'Border crossing at Peace Arch. Passport, passport card, enhanced license or NEXUS required. Typical wait 30-60 min.' }),
  E({ id: 'bc99_van_squ', from: 'vancouver_bc', to: 'squamish', miles: 40, minutes: 60, highway: 'BC-99', winterStatus: 'winter_tires', requires: ['winter_tires'], mountain: true, via: [[49.37, -123.27], [49.5, -123.25], [49.62, -123.2]], note: 'Sea-to-Sky. Winter tires (M+S or snowflake) or carried chains legally required Oct 1 - Apr 30.' }),
  E({ id: 'bc99_squ_whi', from: 'squamish', to: 'whistler', miles: 36, minutes: 50, highway: 'BC-99', winterStatus: 'winter_tires', requires: ['winter_tires'], mountain: true, via: [[49.85, -123.1], [50.0, -123.05]], note: 'Sea-to-Sky. Winter tires legally required Oct 1 - Apr 30.' }),
  // SR-20 North Cascades
  E({ id: 'sr20_mtv_sed', from: 'mt_vernon', to: 'sedro_woolley', miles: 8, minutes: 12, highway: 'SR-20' }),
  E({ id: 'sr20_sed_mar', from: 'sedro_woolley', to: 'marblemount', miles: 38, minutes: 45, highway: 'SR-20', via: [[48.52, -121.9], [48.5, -121.6]] }),
  E({ id: 'sr20_mar_new', from: 'marblemount', to: 'newhalem', miles: 14, minutes: 20, highway: 'SR-20', via: [[48.6, -121.36]] }),
  E({ id: 'sr20_new_gw', from: 'newhalem', to: 'sr20_gate_w', miles: 14, minutes: 20, highway: 'SR-20', mountain: true, via: [[48.69, -121.17]] }),
  E({ id: 'sr20_pass', from: 'sr20_gate_w', to: 'sr20_gate_e', miles: 37, minutes: 55, highway: 'SR-20', winterStatus: 'closed', closedRange: [0, 1], mountain: true, via: [[48.7, -121.0], [48.62, -120.85], [48.515, -120.735], [48.53, -120.65]], note: 'North Cascades Highway is closed for the winter between Diablo and Silver Star (typically mid-Nov to spring).' }),
  E({ id: 'sr20_ge_maz', from: 'sr20_gate_e', to: 'mazama', miles: 8, minutes: 12, highway: 'SR-20' }),
  E({ id: 'sr20_maz_win', from: 'mazama', to: 'winthrop', miles: 14, minutes: 18, highway: 'SR-20', via: [[48.53, -120.3]] }),
  E({ id: 'sr20_twi_win', from: 'twisp', to: 'winthrop', miles: 10, minutes: 12, highway: 'SR-20' }),
  // Mt Baker Hwy
  E({ id: 'sr542_bel_gla', from: 'bellingham', to: 'glacier', miles: 33, minutes: 45, highway: 'SR-542', via: [[48.82, -122.25], [48.9, -122.1]] }),
  E({ id: 'sr542_gla_art', from: 'glacier', to: 'artist_point', miles: 24, minutes: 45, highway: 'SR-542', winterStatus: 'closed', closedRange: [0.8, 1], requires: ['chains'], mountain: true, via: [[48.88, -121.8], [48.865, -121.72]], note: 'Open to the ski area (chains often required). Closed past the ski area to Artist Point in winter.' }),
  // US-2 Stevens Pass
  E({ id: 'us2_eve_ste', from: 'everett', to: 'stevens_pass', miles: 64, minutes: 80, highway: 'US-2', winterStatus: 'traction', requires: ['chains'], mountain: true, via: [[47.86, -121.97], [47.81, -121.56], [47.72, -121.3]], note: 'Open. Traction tires / chains frequently required in December.' }),
  E({ id: 'us2_ste_lea', from: 'stevens_pass', to: 'leavenworth', miles: 35, minutes: 40, highway: 'US-2', winterStatus: 'traction', requires: ['chains'], mountain: true, via: [[47.7, -120.9], [47.61, -120.76]], note: 'Open. Traction tires / chains frequently required.' }),
  E({ id: 'us2_lea_wen', from: 'leavenworth', to: 'wenatchee', miles: 22, minutes: 28, highway: 'US-2', via: [[47.52, -120.47]] }),
  E({ id: 'us97_wen_che', from: 'wenatchee', to: 'chelan', miles: 39, minutes: 45, highway: 'US-97A', via: [[47.6, -120.22], [47.75, -120.1]] }),
  E({ id: 'us97_che_twi', from: 'chelan', to: 'twisp', miles: 56, minutes: 65, highway: 'SR-153', via: [[48.05, -119.93], [48.2, -120.04]] }),
  // I-90 / US-97 / I-82
  E({ id: 'i90_sea_snq', from: 'seattle', to: 'snoqualmie_pass', miles: 52, minutes: 55, highway: 'I-90', winterStatus: 'traction', requires: ['chains'], mountain: true, via: [[47.58, -122.15], [47.52, -121.83], [47.43, -121.6]], note: 'Open. Traction tires advised or required during storms.' }),
  E({ id: 'i90_snq_ell', from: 'snoqualmie_pass', to: 'ellensburg', miles: 54, minutes: 50, highway: 'I-90', via: [[47.24, -121.18], [47.1, -120.85]] }),
  E({ id: 'us97_ell_wen', from: 'ellensburg', to: 'wenatchee', miles: 68, minutes: 75, highway: 'US-97', winterStatus: 'traction', requires: ['chains'], mountain: true, via: [[47.2, -120.66], [47.35, -120.6]], note: 'Blewett Pass. Open, traction tires often required.' }),
  E({ id: 'i82_ell_yak', from: 'ellensburg', to: 'yakima', miles: 36, minutes: 35, highway: 'I-82', via: [[46.8, -120.47]] }),
  // Rainier
  E({ id: 'sr7_tac_ash', from: 'tacoma', to: 'ashford', miles: 55, minutes: 70, highway: 'SR-7', via: [[46.95, -122.3], [46.85, -122.2]] }),
  E({ id: 'sr706_ash_lon', from: 'ashford', to: 'longmire', miles: 7, minutes: 15, highway: 'SR-706', via: [[46.745, -121.92]], note: 'Nisqually entrance. Open year-round to Longmire.' }),
  E({ id: 'par_lon_par', from: 'longmire', to: 'paradise', miles: 12, minutes: 25, highway: 'Paradise Rd', winterStatus: 'daytime_gate', requires: ['chains'], mountain: true, via: [[46.77, -121.77]], note: 'Gate at Longmire opens ~9 AM, uphill traffic stops ~4 PM, closed nightly. All vehicles must carry tire chains Nov 1 - May 1.' }),
  E({ id: 'sr410_tac_enu', from: 'tacoma', to: 'enumclaw', miles: 25, minutes: 35, highway: 'SR-410', via: [[47.2, -122.2]] }),
  E({ id: 'sr410_enu_cay', from: 'enumclaw', to: 'cayuse_pass', miles: 41, minutes: 55, highway: 'SR-410', winterStatus: 'closed', closedRange: [0.72, 1], mountain: true, via: [[47.1, -121.7], [46.95, -121.56]], note: 'Open to Crystal Mountain Blvd. Closed beyond for the winter.' }),
  E({ id: 'sr410_cay_chi', from: 'cayuse_pass', to: 'chinook_pass', miles: 4, minutes: 8, highway: 'SR-410', winterStatus: 'closed', closedRange: [0, 1], mountain: true, note: 'Chinook Pass closed in winter.' }),
  E({ id: 'sr410_chi_yak', from: 'chinook_pass', to: 'yakima', miles: 60, minutes: 70, highway: 'SR-410', winterStatus: 'closed', closedRange: [0, 0.25], mountain: true, via: [[46.88, -121.15], [46.75, -120.9], [46.68, -120.7]], note: 'Closed at Morse Creek for the winter.' }),
  E({ id: 'sr123_cay_par', from: 'cayuse_pass', to: 'paradise', miles: 20, minutes: 35, highway: 'SR-123', winterStatus: 'closed', closedRange: [0, 1], mountain: true, via: [[46.79, -121.56], [46.765, -121.65]], note: 'SR-123 and Stevens Canyon Rd closed in winter.' }),
  // Olympic Peninsula
  E({ id: 'ferry_sea_bai', from: 'seattle', to: 'bainbridge', miles: 9, minutes: 35, highway: 'WSF Ferry', ferry: true, note: 'Washington State Ferries, runs all day. Add ~30 min wait.' }),
  E({ id: 'sr305_bai_hcb', from: 'bainbridge', to: 'hood_canal_br', miles: 18, minutes: 25, highway: 'SR-305', via: [[47.74, -122.57]] }),
  E({ id: 'sr16_tac_hcb', from: 'tacoma', to: 'hood_canal_br', miles: 50, minutes: 60, highway: 'SR-16', via: [[47.35, -122.6], [47.6, -122.68], [47.75, -122.69]] }),
  E({ id: 'us101_hcb_seq', from: 'hood_canal_br', to: 'sequim', miles: 32, minutes: 40, highway: 'US-101', via: [[47.95, -122.84], [48.03, -122.95]] }),
  E({ id: 'us101_seq_pa', from: 'sequim', to: 'port_angeles', miles: 17, minutes: 22, highway: 'US-101' }),
  E({ id: 'hr_pa_hr', from: 'port_angeles', to: 'hurricane_ridge', miles: 17, minutes: 35, highway: 'Hurricane Ridge Rd', winterStatus: 'weekend_only', closedRange: [0.2, 1], requires: ['chains'], mountain: true, via: [[48.05, -123.44]], note: 'Winter: open Fri-Sun daytime only, weather permitting; chains required to be carried. Closed on weekdays.' }),
];
export const EDGE_BY_ID: Record<string, WorldEdge> = Object.fromEntries(EDGES.map((e) => [e.id, e]));

/** Edge polyline in world pixels, from `from` to `to`. */
export function edgePoints(e: WorldEdge): [number, number][] {
  const a = NODE_BY_ID[e.from], b = NODE_BY_ID[e.to];
  return [[a.x, a.y], ...e.via.map(([la, lo]) => project(la, lo)), [b.x, b.y]];
}

/** Is a service open at a given minute of day on the trip's weekday? */
export function serviceOpen(h: Hours | undefined, minuteOfDay: number, weekday: number): boolean {
  if (!h) return false;
  if (h === '24h') return true;
  if (h === 'season') return false;
  if (h === 'weekends') return weekday === 0 || weekday === 6;
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  return m >= h[0] && m < h[1];
}

export function describeHours(h: Hours | undefined): string {
  if (!h) return 'none';
  if (h === '24h') return 'open';
  if (h === 'season') return 'closed for the season';
  if (h === 'weekends') return 'weekends only';
  return `${fmtClock(h[0])}-${fmtClock(h[1])}`;
}

export function fmtClock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  let h = Math.floor(m / 60);
  const mm = m % 60;
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(mm).padStart(2, '0')} ${ap}`;
}
