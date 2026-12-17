'use strict';

const W = 5, H = 5, CELL = 64;
const NOUNS = ['BABA', 'KEKE', 'SAMI', 'AAS', 'GABA', 'EBBA', 'ZABA', 'MINNE', 'ROCK', 'FLAG', 'RIVER', 'TEXT', 'SQUARE'];
const EMOJI = { BABA: '🐑', KEKE: '🦔', SAMI: '🐻‍❄️', AAS: '🦙', GABA: '🐴', EBBA: '🦦', ZABA: '🐸', MINNE: '🐼', ROCK: '🪨', FLAG: '🚩', RIVER: '🌊', TEXT: '🔤' };
// BABA (polar bear) and KEKE (hedgehog) are the only characters by default —
// no character select unless the "alternate characters (dev)" checkbox is on.
const CHARACTERS = [
  { noun: 'BABA', name: 'Baba', emoji: '🐑', color: '#ff6b9d' },
  { noun: 'KEKE', name: 'Keke', emoji: '🦔', color: '#4dabf7' },
  { noun: 'SAMI', name: 'Sami', emoji: '🐻‍❄️', color: '#ff6b9d' },
  { noun: 'AAS', name: 'Aas', emoji: '🦙', color: '#4dabf7' },
  { noun: 'GABA', name: 'Gaba', emoji: '🐴', color: '#b388ff' },
  { noun: 'EBBA', name: 'Ebba', emoji: '🦦', color: '#ffd166' },
  { noun: 'ZABA', name: 'Zaba', emoji: '🐸', color: '#7bed9f' },
  { noun: 'MINNE', name: 'Minne', emoji: '🐼', color: '#b2bec3' },
];
const DEFAULT_ENABLED = [true, true, false, false, false, false, false, false]; // BABA + KEKE, always the defaults
// Emoji graphics (Noto Color Emoji 128px PNGs, Apache-2.0 — see README) shipped
// locally in img/, so the board does not depend on the device having an emoji font.
const SPRITE_IMG = {
  BABA: 'img/baba.png', KEKE: 'img/keke.png',
  SAMI: 'img/sami.png', AAS: 'img/aas.png', GABA: 'img/gaba.png', EBBA: 'img/ebba.png',
  ZABA: 'img/zaba.png', MINNE: 'img/minne.png', ROCK: 'img/rock.png', FLAG: 'img/flag.png',
  RIVER: 'img/river.png', TEXT: 'img/text.png',
};

const PLAYER_NOUNS = CHARACTERS.map(c => c.noun);
const PLAYER_NAMES = CHARACTERS.map(c => c.name);
const PLAYER_EMOJI = CHARACTERS.map(c => c.emoji);
const PLAYER_COLORS = CHARACTERS.map(c => c.color);
// River terrain of the WORLD 1: THE PLAINS board. Matrix notation (row,col), 1-indexed:
// (1,1),(2,1),(2,2),(2,3),(3,3),(4,3),(4,4),(4,5),(5,5)  ->  stored 0-indexed as (x=col-1, y=row-1).
// The river is called RIVER (noun 'RIVER'); it is terrain, not a tile — future rules will interact with it.
const RIVER = new Set(['0,0', '0,1', '1,1', '2,1', '2,2', '2,3', '3,3', '4,3', '4,4']);
// Home spots BY PLAYER RANK: PLAYER 1 lower-left, PLAYER 2 upper-right (opposite
// diagonals), then the other corners, then edge midpoints.
const HOME_CORNERS = [[0, H - 1], [W - 1, 0], [0, 0], [W - 1, H - 1], [2, 0], [2, H - 1], [0, 2], [W - 1, 2]];
function isRiverCell(x, y) { return RIVER.has(x + ',' + y); }
function riverAt(S, x, y) { return (S.river || RIVER).has(x + ',' + y); }

// Levels (PDF: each level brings in only TWO rule/property tiles on top of the
// base tiles — flag/rock/win + RIVER/TEXT nouns). The developer option at the
// BOTTOM of the dropdown has all of them and is preselected for now.
const ALL_PROPS = ['CURIOUS', 'FAST', 'STOP', 'SINK', 'MELT', 'HOT', 'OPEN', 'SHUT', 'DEFEAT', 'WRAP', 'THIRSTY', 'STRONG', 'SCARED', 'SHEEP'];
// props we invented that are NOT in the youtube playthrough -> purple tiles
const CUSTOM_PROPS = ['STOP', 'SINK', 'OPEN', 'SHUT', 'DEFEAT', 'WRAP'];
// Level cards ("modifiers") in the order they appear in the campaign video
// (world 1, then world 2). A card is named after its permanent rule when it
// has one (e.g. RIVER IS HOT instead of HOT/MELT). `fixed` rules are printed
// as permanent purple tiles in the board corners (see syncFixedTiles).
const MODIFIERS = [
  { id: 'more-rock-flag', name: 'MORE ROCK MORE FLAG', tiles: [{ noun: 'ROCK' }, { noun: 'FLAG' }] },
  { id: 'fast', name: 'FAST', tiles: [{ prop: 'FAST' }] },
  { id: 'hot-melt', name: 'RIVER IS HOT', tiles: [{ prop: 'HOT' }, { prop: 'MELT' }], fixed: [['RIVER', 'HOT']] },
  { id: 'curious', name: 'FLAG IS CURIOUS', tiles: [{ prop: 'CURIOUS' }], fixed: [['FLAG', 'CURIOUS']] },
  { id: 'square', name: 'SQUARE', tiles: [{ noun: 'SQUARE' }] },
  { id: 'win-harder', name: 'WIN HARDER', tiles: [{ prop: 'WIN' }, { prop: 'WIN' }] },
  { id: 'thirsty', name: 'ROCK IS THIRSTY', tiles: [{ prop: 'THIRSTY' }], fixed: [['ROCK', 'THIRSTY']] },
  { id: 'strong', name: 'STRONG', tiles: [{ prop: 'STRONG' }] },
  { id: 'scared', name: 'ROCK IS SCARED', tiles: [{ prop: 'SCARED' }], fixed: [['ROCK', 'SCARED']] },
  { id: 'sheep', name: 'ROCK IS SHEEP', tiles: [{ prop: 'SHEEP' }, { prop: 'SHEEP' }], fixed: [['ROCK', 'SHEEP']] },
];
// levelId: 'base' (no cards), 'm:<id1>,<id2>' (one or two different cards),
// 'd...' = developer (all tiles, infinite) — combinable: 'dm:<id1>,<id2>'
function parseLevel(levelId) {
  let rest = levelId || 'base';
  let dev = false;
  if (rest[0] === 'd') { dev = true; rest = rest.slice(1); }
  let mods = [];
  if (rest.slice(0, 2) === 'm:') mods = rest.slice(2).split(',').filter(Boolean);
  return { dev, mods };
}
const BASE_TILES = [{ prop: 'WIN' }, { prop: 'WIN' }, { noun: 'ROCK' }, { noun: 'FLAG' }];
// tray order: IS WIN first, then nouns (NOUNS order), then all properties (ALL_PROPS order)
function sortSupply(supply) {
  // WIN first, then nouns, then the other properties — alphabetical within each group
  return supply.slice().sort((a, b) => {
    const grp = (t) => (t.prop ? (t.prop === 'WIN' ? 0 : 2) : 1);
    const ga = grp(a), gb = grp(b);
    if (ga !== gb) return ga - gb;
    return (a.prop || a.noun).localeCompare(b.prop || b.noun);
  });
}
function supplyFor(levelId) {
  const { dev, mods } = parseLevel(levelId);
  if (dev) {
    // developer: ONE of each tile (placing does not consume, see doPlace)
    return sortSupply([{ prop: 'WIN' }, { noun: 'ROCK' }, { noun: 'FLAG' }, { noun: 'RIVER' }, { noun: 'TEXT' }, { noun: 'SQUARE' }]
      .concat(ALL_PROPS.map(p => ({ prop: p }))));
  }
  const out = BASE_TILES.slice();
  for (const id of mods) {
    const m = MODIFIERS.find(mm => mm.id === id);
    if (m) for (const t of m.tiles) out.push({ prop: t.prop, noun: t.noun });
  }
  return sortSupply(out);
}
function activeChars(S) {
  const out = [];
  for (let i = 0; i < CHARACTERS.length; i++) if (S.enabled[i]) out.push(i);
  return out;
}
function charAtRank(S, rank) { return CHARACTERS[activeChars(S)[rank]]; }
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

let nextId = 1;
// UI hook for THIRSTY ties (set once by the UI; null in tests -> first option)
let UI_THIRSTY_CHOOSER = null;
function setThirstyChooser(fn) { UI_THIRSTY_CHOOSER = fn; }
let UI_CURIOUS_CHOOSER = null;
function setCuriousChooser(fn) { UI_CURIOUS_CHOOSER = fn; }
const obj = (type, x, y) => ({ id: nextId++, kind: 'object', type, x, y });
const nounTile = (noun, x, y) => ({ id: nextId++, kind: 'word', noun, x, y });
const propTile = (prop, owner, x, y) => ({ id: nextId++, kind: 'word', prop, label: 'IS ' + prop, owner, x, y });

function firstFreeCell(entities, nearX, nearY) {
  const free = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!entities.some(e => e.x === x && e.y === y)) free.push([x, y, Math.abs(x - nearX) + Math.abs(y - nearY)]);
  }
  free.sort((a, b) => a[2] - b[2]);
  return [free[0][0], free[0][1]];
}

function createGame(enabled, scenario, levelId) {
  levelId = levelId || 'base';
  enabled = (enabled && enabled.length === CHARACTERS.length) ? enabled.slice() : DEFAULT_ENABLED.slice();
  const numPlayers = enabled.filter(Boolean).length;
  nextId = 1;
  scenario = scenario || {
    score: [0, 0], wins: [0, 0], bo3: false, clocks: [true, true], firstPlayer: 0,
    worldPoints: [0, 0], scenariosPlayed: 0,
  };
  scenario.numPlayers = numPlayers;
  for (const key of ['score', 'wins', 'worldPoints', 'clocks']) {
    while (scenario[key].length < numPlayers) scenario[key].push(key === 'clocks' ? true : 0);
    scenario[key].length = numPlayers;
  }
  const entities = [
    obj('ROCK', 0, 0), obj('ROCK', W - 1, H - 1),
    obj('FLAG', 2, 2),
  ];
  // spawn corners follow SELECTION order: first selected -> lower-left (0,4),
  // second selected -> upper-right (4,0) (opposite diagonals), then the other
  // corners/edge midpoints — corner if free, else nearest free cell
  const order = activeChars({ enabled });
  order.forEach((ci, i) => {
    const [cx, cy] = HOME_CORNERS[i];
    const [fx, fy] = firstFreeCell(entities, cx, cy);
    entities.push(obj(CHARACTERS[ci].noun, fx, fy));
  });
  const supply = supplyFor(levelId);
  const pl = parseLevel(levelId);
  const S = {
    entities, supply, numPlayers, enabled, level: levelId, mods: pl.mods, dev: pl.dev, spawnOrder: order.slice(),
    turn: ((scenario && scenario.firstPlayer) || 0) % numPlayers, gameTurn: 0, actionsLeft: 1, // rotate starter across games
    challenge: null, over: null, scenarioOver: false,
    scenario,
    selectedId: null, placeIdx: null,
    log: [], rules: [], _prevRules: [], history: [],
    river: new Set(RIVER),
    _loopSteps: 0, _thirstyPending: [], _thirstyChooser: UI_THIRSTY_CHOOSER, _curiousPending: [], _curiousChooser: UI_CURIOUS_CHOOSER, _pendingFinish: false,
    _resigned: new Set(), _thirstyDone: new Set(),
    dlog: [], _dseq: 0,
  };
  S.mods = pl.mods; S.dev = pl.dev;
  syncFixedTiles(S);
  ensureParsed(S);
  S._prevRules = ruleList(S);
  return S;
}

// Permanent printed tiles in the margin around the board. The P1 noun tile
// (left-middle, over IS P1) and the bottom IS P1 exist whenever at least one
// character is active; the P2 noun tile (top-middle, next to IS P2) and the
// right IS P2 exist when at least two are active. They cannot be moved or
// otherwise interacted with, but tiles on the board can point at them (and the
// printed nouns can point into the board) to form rules.
// Coordinates are board coords extended by one margin cell (-1 and 5).
function syncFixedTiles(S) {
  S.entities = S.entities.filter(e => !e.fixed);
  const a = activeChars(S);
  if (a.length >= 1) {
    const n0 = CHARACTERS[a[0]].noun;
    S.entities.push(
      { id: nextId++, kind: 'word', noun: n0, fixed: true, x: -1, y: 2 },
      { id: nextId++, kind: 'word', prop: 'YOU', owner: 0, label: 'IS PLAYER 1', fixed: true, x: -1, y: 3 },
      { id: nextId++, kind: 'word', prop: 'YOU', owner: 0, label: 'IS PLAYER 1', fixed: true, x: 2, y: 5 },
    );
  }
  if (a.length >= 2) {
    const n1 = CHARACTERS[a[1]].noun;
    S.entities.push(
      { id: nextId++, kind: 'word', noun: n1, fixed: true, x: 2, y: -1 },
      { id: nextId++, kind: 'word', prop: 'YOU', owner: 1, label: 'IS PLAYER 2', fixed: true, x: 3, y: -1 },
      { id: nextId++, kind: 'word', prop: 'YOU', owner: 1, label: 'IS PLAYER 2', fixed: true, x: 5, y: 2 },
    );
  }
  // Permanent level-card rules, printed as purple tiles: first rule in the
  // top-left corner, second in the lower-left corner (noun + property tile).
  const fixedRules = [];
  for (const id of (S.mods || [])) {
    const m = MODIFIERS.find(mm => mm.id === id);
    if (m && m.fixed) for (const fr of m.fixed) fixedRules.push(fr);
  }
  const corners = [[-1, -1], [-1, 5]];
  fixedRules.slice(0, 2).forEach(([noun, prop], i) => {
    const [cx, cy] = corners[i];
    S.entities.push(
      { id: nextId++, kind: 'word', noun, fixed: true, perm: true, x: cx, y: cy },
      { id: nextId++, kind: 'word', prop, owner: null, label: 'IS ' + prop, fixed: true, perm: true, x: cx + 1, y: cy },
    );
  });
  ensureParsed(S);
}

// new game button / N key: rotate the starting player, then start a fresh game.
// The previous game state is pushed onto the new game's history, so undo (Z)
// can backtrace across new game / win / loss.
function newGame(S, levelId) {
  const before = snapshot(S);
  S.scenario.firstPlayer = (S.scenario.firstPlayer || 0) + 1;
  const S2 = S.scenarioOver ? newScenario(S.scenario, S.enabled, levelId) : createGame(S.enabled, S.scenario, levelId);
  carryLog(S, S2, 'NEW GAME', `ACTION newgame starter=P${S2.turn + 1}`);
  S2.history.unshift({ boundary: true, snap: before, prevHistory: S.history }); // reference, not a copy
  if (S2.history.length > 500) S2.history.pop();
  return S2;
}

// Changing the modifier cards starts a new game with those cards (same scenario/score).
// Like newGame, the previous game is attached to the new history as a boundary entry,
// so undo (Z) can backtrace across the rules change.
function changeRules(S, levelId) {
  const before = snapshot(S);
  const old = S;
  const S2 = createGame(S.enabled, S.scenario, levelId);
  carryLog(old, S2, 'RULES CHANGED', `ACTION rules=${levelId}`);
  S2.history.unshift({ boundary: true, snap: before, prevHistory: old.history }); // reference, not a copy
  if (S2.history.length > 500) S2.history.pop();
  return S2;
}

function newScenario(prev, enabled, levelId) {
  enabled = (enabled && enabled.length === CHARACTERS.length) ? enabled : (prev && prev.enabled ? prev.enabled.slice() : DEFAULT_ENABLED.slice());
  const numPlayers = enabled.filter(Boolean).length;
  const sc = {
    score: new Array(numPlayers).fill(0),
    wins: new Array(numPlayers).fill(0),
    bo3: false,
    clocks: new Array(numPlayers).fill(true),
    worldPoints: new Array(numPlayers).fill(0),
    scenariosPlayed: prev ? prev.scenariosPlayed : 0,
    firstPlayer: prev ? (prev.firstPlayer || 0) : 0,
    numPlayers,
  };
  if (prev) prev.worldPoints.forEach((v, i) => { if (i < numPlayers) sc.worldPoints[i] = v; });
  if (prev) prev.score.forEach((v, i) => { if (i < numPlayers) sc.score[i] = v; }); // scenario points carry over
  sc.enabled = enabled.slice();
  return createGame(enabled, sc, levelId);
}

// Toggle a character on/off in the LIVE game (undoable). Active players are
// always P1, P2, ... in written order, so toggling can re-rank everyone.
// Enabling spawns the figure as close as possible to its home corner;
// disabling removes the figure and that character's placed property tiles.
function setEnabled(S, ci, on) {
  if (on === S.enabled[ci]) return false;
  pushHistory(S, snapshot(S));
  const oldActive = activeChars(S);
  S.enabled[ci] = on;
  const newActive = activeChars(S);
  const c = CHARACTERS[ci];
  S.spawnOrder = (S.spawnOrder || []).filter(x => x !== ci);
  if (on) {
    const rank = newActive.indexOf(ci);
    S.spawnOrder.push(ci);
    if (S._resigned) S._resigned.delete(ci); // re-enabled character rejoins the turn rotation
    // the home corner follows the PLAYER rank (active order = button order), same as
    // the margin rules and charAtRank — NOT the click order, so labels and corners agree
    const [cx, cy] = HOME_CORNERS[rank];
    const [fx, fy] = firstFreeCell(S.entities, cx, cy);
    S.entities.push(obj(c.noun, fx, fy));
    log(S, `${c.emoji} ${c.name} (PLAYER ${rank + 1}) drops in at ${fx},${fy}`);
  } else {
    S.entities = S.entities.filter((e) => {
      if (e.kind === 'object' && e.type === c.noun) return false;
      if (e.kind === 'word' && e.owner !== undefined && e.owner !== null && oldActive[e.owner] === ci) return false;
      return true;
    });
    if (S.challenge && (oldActive[S.challenge.challenger] === ci || newActive.length < 2)) S.challenge = null; // sudden death needs the challenger and 2 players
    if (S.turn >= newActive.length) S.turn = 0;
    log(S, `${c.emoji} ${c.name} drops out`);
  }
  // remap placed-tile owners from old ranks to new ranks
  const remap = oldActive.map((oc) => newActive.indexOf(oc));
  for (const e of S.entities) if (e.kind === 'word' && e.owner !== undefined && e.owner !== null) e.owner = remap[e.owner];
  S.numPlayers = newActive.length;
  syncFixedTiles(S);
  S.scenario.numPlayers = newActive.length;
  // scenario score/wins/world points/clocks follow the CHARACTER, not the rank:
  // remap each old rank's value onto that character's new rank (new characters start fresh)
  for (const key of ['score', 'wins', 'worldPoints', 'clocks']) {
    const a = S.scenario[key];
    S.scenario[key] = newActive.map(nc => {
      const oldRank = oldActive.indexOf(nc);
      return (oldRank >= 0 && oldRank < a.length) ? a[oldRank] : (key === 'clocks' ? true : 0);
    });
  }
  if (S.selectedId) {
    const sel = S.entities.find(e => e.id === S.selectedId);
    if (!sel || !yourThings(S, S.turn).includes(sel)) S.selectedId = null;
  }
  ensureParsed(S);
  return true;
}

function parseRules(S) {
  const rules = [{ noun: 'ALL', prop: 'PUSH', owner: null, permanent: true }];
  const propAt = new Map();
  const nounTiles = [];
  for (const e of S.entities) {
    if (e.kind !== 'word') continue;
    if (e.prop) propAt.set(e.x + ',' + e.y, e);
    else if (e.noun) nounTiles.push(e);
  }
  for (const n of nounTiles) {
    const r = propAt.get((n.x + 1) + ',' + n.y);
    if (r) rules.push({ noun: n.noun, prop: r.prop, owner: r.owner, permanent: !!r.fixed, _tile: r.id });
    const d = propAt.get(n.x + ',' + (n.y + 1));
    if (d) rules.push({ noun: n.noun, prop: d.prop, owner: d.owner, permanent: !!d.fixed, _tile: d.id });
  }
  // printed margin tiles cover PLAYER 1 (always) and PLAYER 2 (2+ players); PLAYER 3+ are implicit
  activeChars(S).forEach((ci, rank) => {
    if (rank >= 2) rules.push({ noun: CHARACTERS[ci].noun, prop: 'YOU', owner: rank, permanent: true });
  });
  return rules;
}

function ensureParsed(S) {
  const rules = parseRules(S);
  S.rules = rules;
  const propMap = {}, youOwners = {};
  for (const r of rules) {
    (propMap[r.noun] = propMap[r.noun] || {})[r.prop] = true;
    // a noun can be YOU for SEVERAL players at once (e.g. ROCK IS PLAYER 1 + ROCK IS PLAYER 2)
    if (r.prop === 'YOU') {
      if (!youOwners[r.noun]) youOwners[r.noun] = [];
      if (!youOwners[r.noun].includes(r.owner)) youOwners[r.noun].push(r.owner);
    }
  }
  S._propMap = propMap;
  S._youOwners = youOwners;
}

function ruleList(S) {
  const fmt = (r) => {
    const prop = r.prop === 'YOU' && r.owner !== null && r.owner !== undefined ? 'PLAYER ' + (r.owner + 1) : r.prop;
    return r.noun + ' IS ' + prop + (r.permanent ? ' (default)' : '');
  };
  // formed (non-default) rules first, default rules below
  return S.rules.filter(r => !r.permanent).map(fmt).sort()
    .concat(S.rules.filter(r => r.permanent).map(fmt).sort());
}

// Word tiles are TEXT: they carry whatever `TEXT IS ...` rules say (so
// `TEXT IS PLAYER n` makes them that player's YOU things, movable), but they
// are never the object they name — you win by touching the actual FLAG object,
// not the word "FLAG" (unless TEXT IS WIN). The permanent printed tiles in the
// margin are exempt: TEXT rules never apply to them.
const typeOf = (e) => (e.kind === 'object' ? e.type : (e.fixed ? null : 'TEXT'));
// A word tile is TEXT (all word tiles) and, if it is the property tile of a
// currently formed rule, also SQUARE (unlike TEXT, SQUARE is dynamic — it
// changes as rules form and break).
function typesOf(S, e) {
  if (e.kind === 'object') return [e.type];
  if (e.fixed) return [];
  const t = ['TEXT'];
  if (e.prop && S.rules.some(r => !r.permanent && r._tile === e.id)) t.push('SQUARE');
  return t;
}
function propsOf(S, e) { const out = {}; for (const t of typesOf(S, e)) Object.assign(out, S._propMap[t] || {}); return out; }
function isYou(S, e) { return !!propsOf(S, e).YOU; }
function isWin(S, e) { return !!propsOf(S, e).WIN; }
function youOwners(S, e) {
  const out = [];
  for (const t of typesOf(S, e)) for (const o of (S._youOwners[t] || [])) if (!out.includes(o)) out.push(o);
  return out;
}
function youOwner(S, e) { return youOwners(S, e)[0]; }
function isYouBy(S, e, p) { return !!propsOf(S, e).YOU && youOwners(S, e).includes(p); }
function entitiesAt(S, x, y) { return S.entities.filter(e => e.x === x && e.y === y); }

function log(S, msg) {
  S.log.unshift(msg);
  if (S.log.length > 8) S.log.pop();
  dlog(S, msg); // also into the detailed debug log
}
// detailed, greppable debug log of every action (shown under the help text; "debug log (dev)" checkbox)
function dlog(S, msg) {
  if (!S.dlog) return;
  msg = String(msg)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '') // no emojis in the log
    .replace(/\s{2,}/g, ' ').trim();
  S.dlog.push(msg); // the <ol> in the UI provides the numbering
  if (S.dlog.length > 500) S.dlog.shift();
}
// carry the debug log across a new game, with a blank line separating games
function carryLog(from, to, label, note) {
  to.dlog = from.dlog || [];
  to._dseq = from._dseq || 0;
  if (to.dlog) dlog(to, '------ ' + label + ' ------'); // via dlog() so the 500-line cap still applies
  if (note) dlog(to, note);
}
function entName(e) {
  return (e.kind === 'object' ? e.type : (e.prop ? 'IS ' + e.prop : e.noun)) + '#' + e.id;
}

function snapshot(S) {
  return JSON.stringify({
    entities: S.entities, supply: S.supply, turn: S.turn, gameTurn: S.gameTurn,
    actionsLeft: S.actionsLeft, challenge: S.challenge, over: S.over,
    scenarioOver: S.scenarioOver, scenario: S.scenario, numPlayers: S.numPlayers, enabled: S.enabled,
    selectedId: S.selectedId, placeIdx: S.placeIdx, _prevRules: S._prevRules, _thirstyPending: S._thirstyPending || [], _curiousPending: S._curiousPending || [], _pendingFinish: !!S._pendingFinish, nextId,
    _entered: S._entered || [], _reactedC: Array.from(S._reactedC || []), _reactedS: Array.from(S._reactedS || []), _loopSteps: S._loopSteps || 0, _thirstyDone: Array.from(S._thirstyDone || []), _resigned: Array.from(S._resigned || []),
    river: Array.from(S.river || RIVER), level: S.level, spawnOrder: S.spawnOrder, mods: S.mods, dev: S.dev,
    // NOTE: history is deliberately NOT embedded here (that would nest recursively
    // and explode JSON size); newGame attaches the chain explicitly at game boundaries
  });
}

function pushHistory(S, before) {
  S.history.unshift(before);
  if (S.history.length > 500) S.history.pop();
}

// Sets don't survive JSON — after restoring a snapshot, re-wrap the array forms
// back into Sets and restore the global id counter (keeps ids unique after undo/restore)
function normalizeSets(S, snap) {
  if (typeof snap.nextId === 'number') nextId = snap.nextId;
  if (Array.isArray(S.river)) S.river = new Set(S.river);
  if (Array.isArray(S._reactedC)) S._reactedC = new Set(S._reactedC);
  if (Array.isArray(S._reactedS)) S._reactedS = new Set(S._reactedS);
  if (Array.isArray(S._thirstyDone)) S._thirstyDone = new Set(S._thirstyDone);
  if (Array.isArray(S._resigned)) S._resigned = new Set(S._resigned);
}

function undo(S) {
  if (!S.history || S.history.length === 0) return false;
  const keepNet = S.net; // live connection object — not part of the snapshot
  const h = S.history.shift();
  if (typeof h !== 'string') {
    // game boundary: restore the previous game and its history BY REFERENCE
    // (never serialize the chain into the entry — that would grow quadratically)
    S.history = h.prevHistory || [];
    const snap = JSON.parse(h.snap);
    Object.assign(S, snap);
    normalizeSets(S, snap); // nextId + river + reaction/resign sets re-wrapped from JSON arrays
    ensureParsed(S);
    if (keepNet) S.net = keepNet;
    log(S, '↩ undone');
    return true;
  }
  const snap = JSON.parse(h);
  Object.assign(S, snap);
  normalizeSets(S, snap);
  ensureParsed(S);
  if (keepNet) S.net = keepNet;
  log(S, '↩ undone');
  return true;
}

// Flatten the (possibly boundary-chained) undo history into a plain JSON-safe array
// and rebuild it. Invariant: a boundary entry is always the LAST entry of its array
// (newGame unshifts it into a fresh history, later actions unshift in front of it).
// Capped so a persisted game never blows past storage limits.
function histToJSON(h, cap) {
  cap = cap || 300;
  const out = [];
  let cur = h;
  while (cur && cur.length && out.length < cap) {
    for (const e of cur) {
      if (out.length >= cap) break;
      out.push(typeof e === 'string' ? e : { boundary: true, snap: e.snap });
    }
    const b = cur.find(e => typeof e !== 'string');
    cur = b ? b.prevHistory : null;
  }
  return out;
}
function histFromJSON(arr) {
  const top = [];
  let cur = top;
  for (const e of arr || []) {
    if (typeof e === 'string') cur.push(e);
    else {
      const prev = [];
      cur.push({ boundary: true, snap: e.snap, prevHistory: prev });
      cur = prev;
    }
  }
  return top;
}

function end(S, winner, reason) {
  S.over = { winner, reason };
  if (winner !== null) {
    const sc = S.scenario;
    sc.wins[winner]++;
    const target = sc.bo3 ? 2 : 1;
    if (sc.wins[winner] >= target) {
      sc.score[winner]++;
      sc.scenariosPlayed++;
      S.scenarioOver = true;
      if (sc.scenariosPlayed % 5 === 0) {
        if (sc.score[0] > sc.score[1]) sc.worldPoints[0]++;
        else if (sc.score[1] > sc.score[0]) sc.worldPoints[1]++;
      }
    }
  }
  const wch = (winner === null || winner === undefined || !activeChars(S)[winner]) ? null : charAtRank(S, winner);
  log(S, (winner === null || !wch) ? '🥇 ' + reason : `${wch.emoji} ${wch.name} (PLAYER ${winner + 1}) ${reason}`);
  dlog(S, `end winner=${winner} reason="${reason}"`);
}

// Videogame destruction rules, applied after every action (and after CURIOUS
// cascades): SINK objects are destroyed when they share a cell with anything;
// MELT objects are destroyed when they touch a HOT object (an object that is
// both HOT and MELT melts itself); DEFEAT objects destroy YOU objects that
// share their cell. RIVER is a noun: river cells count as RIVER, so
// RIVER IS WIN / RIVER IS DEFEAT / RIVER IS SINK affect the terrain itself.
// Infinite-loop ruling (FAQ): if resolving one action runs 100 steps, the
// player who last took an action loses.
function bumpLoop(S, actor) {
  if (S.over) return true;
  S._loopSteps = (S._loopSteps || 0) + 1;
  if (S._loopSteps >= 100) {
    const a = (actor === undefined || actor === null) ? S.turn : actor;
    end(S, S.numPlayers === 2 ? 1 - a : null, 'infinite loop (100 steps) — the last action loses');
    return true;
  }
  return false;
}

function resolveDestructive(S, actor) {
  for (;;) {
    if (bumpLoop(S, actor)) return;
    ensureParsed(S);
    const riverP = S._propMap['RIVER'] || {};
    const dead = new Set();
    const riverDead = [];
    for (const e of S.entities) {
      const p = propsOf(S, e);
      const cell = entitiesAt(S, e.x, e.y);
      if (e.kind !== 'object') {
        // word tiles sink too (TEXT IS SINK etc.) — fixed printed tiles never do
        if (!e.fixed && p.SINK && cell.length > 1) dead.add(e.id);
        continue;
      }
      if (p.SINK && cell.length > 1) dead.add(e.id);
      // MELT is destroyed by HOT — including RIVER IS HOT: a MELT thing standing on the river
      if (p.MELT && (p.HOT || (riverP.HOT && riverAt(S, e.x, e.y)) || cell.some(o => o !== e && propsOf(S, o).HOT))) dead.add(e.id);
      if (isYou(S, e) && cell.some(o => o !== e && propsOf(S, o).DEFEAT)) dead.add(e.id);
      if (isYou(S, e) && riverP.DEFEAT && riverAt(S, e.x, e.y)) dead.add(e.id);
    }
    if (riverP.SINK) {
      for (const k of S.river || []) {
        const [x, y] = k.split(',').map(Number);
        if (entitiesAt(S, x, y).length > 0) riverDead.push(k);
      }
    }
    if (!dead.size && !riverDead.length) return;
    const removed = S.entities.filter(e => dead.has(e.id));
    S.entities = S.entities.filter(e => !dead.has(e.id));
    recycleTiles(S, removed);
    if (S.river) for (const k of riverDead) S.river.delete(k);
  }
}

function resolve(S, actor) {
  ensureParsed(S);
  const rl = ruleList(S);
  for (const r of rl) if (!S._prevRules.includes(r)) log(S, '➕ ' + r);
  for (const r of S._prevRules) if (!rl.includes(r)) log(S, '➖ ' + r);
  S._prevRules = rl;

  resolveDestructive(S, actor);
  ensureParsed(S);

  const riverP = S._propMap['RIVER'] || {};
  const winners = new Set();
  for (const e of S.entities) {
    if (!isYou(S, e)) continue;
    let won = !!(riverP.WIN && riverAt(S, e.x, e.y));
    for (const o of entitiesAt(S, e.x, e.y)) {
      if (o !== e && isWin(S, o)) won = true;
    }
    if (won) for (const ow of youOwners(S, e)) winners.add(ow);
  }
  if (winners.size >= 2) end(S, actor, 'both YOU on WIN — last action wins');
  else if (winners.size === 1) end(S, [...winners][0], 'YOU shared a space with WIN');

  // a PLAYER whose YOU things were all destroyed loses (videogame DEFEAT/SINK)
  if (!S.over && S.numPlayers >= 1) {
    const alive = [];
    for (let r = 0; r < S.numPlayers; r++) if (yourThings(S, r).length) alive.push(r);
    if (alive.length === 0) {
      if (S.numPlayers === 1) {
        const ch = charAtRank(S, 0);
        end(S, null, `${ch.name} lost — no YOU things left`); // a lone player who is destroyed LOSES, not wins
      } else end(S, actor, 'all YOU things destroyed — last action wins');
    }
    else if (alive.length < S.numPlayers && S.numPlayers === 2) {
      const loser = 1 - alive[0];
      end(S, alive[0], `${charAtRank(S, loser).emoji} ${charAtRank(S, loser).name} has no YOU things left`);
    }
  }
}

function stackable(S, m, o) {
  return (isYou(S, m) && isWin(S, o)) || (isWin(S, m) && isYou(S, o));
}

// OPEN opens SHUT (videogame-faithful): a SHUT thing is "open" while an OPEN
// thing shares its cell.
function openedInCell(S, o) {
  return entitiesAt(S, o.x, o.y).some(x => x !== o && propsOf(S, x).OPEN);
}
function shutBlocked(S, o, entrant) {
  return propsOf(S, o).SHUT && !openedInCell(S, o) && !propsOf(S, entrant).OPEN;
}
// Things with these properties are NOT pushed (despite ALL IS PUSH) — you enter
// their cell and stack instead, which is what makes SINK / DEFEAT / MELT able
// to trigger at all. OPEN things are enterable too (videogame doors).
function enterableProp(p) { return !!(p.OPEN || p.SINK || p.DEFEAT || p.MELT); }

// Chain push: everything in the path is pushed (ALL IS PUSH); the move only
// fails if the chain runs into the edge of the board or a STOP / shut thing.
// A YOU mover may still stack onto a WIN thing instead of pushing it.
// Videogame properties: STOP = immovable wall; OPEN/SINK/DEFEAT/MELT = enterable,
// not pushed (OPEN also opens SHUT things it touches); WEAK = destroyed when
// pushed (collected in `dead`, the chain passes through its cell).
function wrapCoord(v, lim) { return (v % lim + lim) % lim; }
function gather(S, m, e, dx, dy, list, dead, path) {
  path = path || new Set();
  if (path.has(e.id)) return false; // e is already on the active push path — a cycle blocks the whole move (no infinite recursion)
  path.add(e.id);
  let tx = e.x + dx, ty = e.y + dy;
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) {
    // WRAP: off the grid -> wrap to the other side (the printed margin tiles
    // outside the grid never block this); otherwise the edge blocks the move,
    // unless the mover is STRONG: a pushed thing at the border is shoved off
    // the board and destroyed
    if (propsOf(S, e).WRAP) { tx = wrapCoord(tx, W); ty = wrapCoord(ty, H); }
    else if (e !== m && propsOf(S, m).STRONG) { dead.add(e); return true; }
    else return false;
  }
  const strong = !!propsOf(S, m).STRONG; // STRONG pushes even STOP / shut things
  // RIVER IS STOP: the river terrain itself blocks entry (STRONG pushes STOP things, not terrain)
  if (riverAt(S, tx, ty) && (S._propMap['RIVER'] || {}).STOP && !strong) return false;
  const ents = entitiesAt(S, tx, ty).filter(o => o !== e && o !== m && !o.fixed && !list.includes(o) && !dead.has(o)); // never recurse into the mover (push cycle), margin tiles never interact
  for (const o of ents) {
    const p = propsOf(S, o);
    if (p.STOP && !strong) return false;
    if (p.SHUT && !openedInCell(S, o)) {
      if (propsOf(S, e).OPEN && !strong) continue; // an OPEN entrant stacks onto the shut thing, opening it
      if (!strong) return false;
    }
    if (stackable(S, m, o)) continue;
    if (enterableProp(p)) continue; // enterable things are entered, not pushed
    if (p.WEAK) {
      if (!gather(S, m, o, dx, dy, list, dead, path)) return false;
      dead.add(o);
      continue;
    }
    if (!gather(S, m, o, dx, dy, list, dead, path)) return false;
  }
  for (const o of ents) {
    const p = propsOf(S, o);
    if (dead.has(o) || stackable(S, m, o) || enterableProp(p) || p.WEAK) continue;
    if (p.SHUT && !openedInCell(S, o) && (propsOf(S, e).OPEN || !strong)) continue; // shut things are only pushed by STRONG (or stacked on by OPEN)
    list.push(o);
  }
  return true;
}

function canMove(S, m, dx, dy) {
  if (dx === 0 && dy === 0) return false;
  const list = [], dead = new Set();
  if (!gather(S, m, m, dx, dy, list, dead)) return false;
  // only ONE thing may be pushed per move, unless the mover is STRONG
  if (list.length + dead.size > 1 && !propsOf(S, m).STRONG) return false;
  return true;
}

function doMove(S, m, dx, dy, pull) {
  if (m.fixed) return false; // printed permanent tiles never move
  const list = [];
  const dead = new Set();
  if (!gather(S, m, m, dx, dy, list, dead)) return false;
  if (list.length + dead.size > 1 && !propsOf(S, m).STRONG) return false;
  const ox = m.x, oy = m.y;
  // apply WRAP when a moved thing leaves the grid
  const stepX = (e, v) => (v < 0 || v >= W) && propsOf(S, e).WRAP ? wrapCoord(v, W) : v;
  const stepY = (e, v) => (v < 0 || v >= H) && propsOf(S, e).WRAP ? wrapCoord(v, H) : v;
  const ev = [];
  if (S._entered) {
    ev.push({ id: m.id, fx: ox, fy: oy, tx: stepX(m, ox + dx), ty: stepY(m, oy + dy) });
    for (const o of list) ev.push({ id: o.id, fx: o.x, fy: o.y, tx: stepX(o, o.x + dx), ty: stepY(o, o.y + dy) });
  }
  for (const o of list) { o.x = stepX(o, o.x + dx); o.y = stepY(o, o.y + dy); }
  m.x = stepX(m, m.x + dx); m.y = stepY(m, m.y + dy);
  let pulled = null;
  if (pull) {
    // the "behind" cell can be a margin cell at the board edge — the permanent
    // printed tiles there only exist to form rules and are never pulled
    const behind = entitiesAt(S, ox - dx, oy - dy).filter(e => !e.fixed);
    if (behind.length > 0) {
      const p = behind[0]; // pull only one thing
      const pp = propsOf(S, p);
      const strong = !!propsOf(S, m).STRONG; // STRONG can pull things that normally can't be pulled (STOP/SHUT/SCARED)
      if (pp.WEAK) dead.add(p); // WEAK breaks when pulled
      else if ((!pp.STOP || strong) && (!pp.SCARED || strong) && (!(pp.SHUT && !openedInCell(S, p)) || strong)) {
        if (S._entered) ev.push({ id: p.id, fx: p.x, fy: p.y, tx: ox, ty: oy });
        p.x = ox; p.y = oy;
        pulled = p;
      }
    }
  }
  let removed = [];
  if (dead.size) {
    removed = S.entities.filter(e => dead.has(e));
    S.entities = S.entities.filter(e => !dead.has(e));
    recycleTiles(S, removed);
  }
  // SHEEP: when a SHEEP thing moves, every other SHEEP thing moves the same
  // amount in the same direction, if its destination cell is free (no pushing)
  if (S._entered) {
    const movedIds = new Set([m.id, ...list.map(o => o.id)]);
    if (pulled) movedIds.add(pulled.id);
    const movers = [[m, dx, dy]].concat(list.map(o => [o, dx, dy]));
    if (pulled) movers.push([pulled, dx, dy]); // a pulled thing also moves in the mover's direction (into the vacated cell)
    for (const [e, edx, edy] of movers) {
      if (!S.entities.includes(e) || !propsOf(S, e).SHEEP) continue;
      const followers = S.entities.slice()
        .filter(o => o !== e && !movedIds.has(o.id) && !o.fixed && propsOf(S, o).SHEEP)
        .sort((a, b) => (b.x * edx + b.y * edy) - (a.x * edx + a.y * edy)); // furthest along the move direction first, so push chains resolve in order
      for (const o of followers) {
        let tx = o.x + edx, ty = o.y + edy;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) {
          if (!propsOf(S, o).WRAP) continue;
          tx = wrapCoord(tx, W); ty = wrapCoord(ty, H);
        }
        const blockers = entitiesAt(S, tx, ty).filter(x => x !== o && !x.fixed);
        if (blockers.length > 1) continue; // can only push one thing
        if (blockers.length === 1) {
          const b = blockers[0], bp = propsOf(S, b);
          if (enterableProp(bp) || stackable(S, o, b)) { /* enter/stack instead of pushing */ }
          else if (bp.STOP || (bp.SHUT && !openedInCell(S, b))) continue;
          else {
            // push the blocker one step, if its own target is free
            let bx = b.x + edx, by = b.y + edy;
            if (bx < 0 || by < 0 || bx >= W || by >= H) {
              if (!propsOf(S, b).WRAP) continue;
              bx = wrapCoord(bx, W); by = wrapCoord(by, H);
            }
            if (entitiesAt(S, bx, by).some(x => x !== b && !x.fixed)) continue;
            ev.push({ id: b.id, fx: b.x, fy: b.y, tx: bx, ty: by });
            b.x = bx; b.y = by;
            movedIds.add(b.id);
          }
        }
        ev.push({ id: o.id, fx: o.x, fy: o.y, tx, ty });
        o.x = tx; o.y = ty;
        movedIds.add(o.id);
      }
    }
  }
  if (S._entered) S._entered.push(...ev); // enter-events (for CURIOUS/SCARED): from -> to
  if (S.dlog) {
    dlog(S, `mv ent=${entName(m)} from=${ox},${oy} to=${m.x},${m.y} kind=move`);
    for (const o of list) dlog(S, `mv ent=${entName(o)} to=${o.x},${o.y} kind=push`);
    if (pulled) dlog(S, `mv ent=${entName(pulled)} to=${pulled.x},${pulled.y} kind=pull`);
    for (const e of removed) dlog(S, `destroyed ent=${entName(e)}`);
  }
  return true;
}

function placeTargets(S, p) {
  const targets = new Set();
  for (const e of S.entities) {
    if (!isYouBy(S, e, p)) continue;
    for (const [dx, dy] of DIRS) {
      const x = e.x + dx, y = e.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (entitiesAt(S, x, y).length === 0) targets.add(x + ',' + y);
    }
  }
  return targets;
}

function canPlace(S, p) {
  return S.supply.length > 0 && placeTargets(S, p).size > 0;
}

// Destroyed word tiles go back to the supply (they can be placed again later);
// in the developer level nothing is ever consumed or returned.
function recycleTiles(S, removed) {
  if (S.dev) return;
  for (const e of removed) {
    if (e.kind === 'word' && !e.fixed && e.prop) S.supply.push({ prop: e.prop });
    else if (e.kind === 'word' && !e.fixed && e.noun) S.supply.push({ noun: e.noun });
  }
  S.supply = sortSupply(S.supply);
}

function doPlace(S, p, idx, x, y) {
  const t = S.supply[idx];
  const e = t.prop ? propTile(t.prop, p, x, y) : nounTile(t.noun, x, y);
  S.entities.push(e);
  if (!S.dev) S.supply.splice(idx, 1); // developer level: infinite tiles
  // Placing DOES scare adjacent SCARED things, but does NOT trigger CURIOUS
  // (FAQ: a freshly placed rule only triggers from the next action on)
  if (S._entered) S._entered.push({ id: e.id, fx: null, fy: null, tx: x, ty: y, placed: true });
  return e;
}

function legalMoves(S, p) {
  const res = [];
  for (const e of S.entities) {
    if (!isYouBy(S, e, p)) continue;
    for (const [dx, dy] of DIRS) if (canMove(S, e, dx, dy)) res.push([e, dx, dy]);
  }
  return res;
}

function hasLegalAction(S, p) {
  return legalMoves(S, p).length > 0 || canPlace(S, p);
}

function yourThings(S, p) {
  return S.entities.filter(e => isYouBy(S, e, p));
}

function act(S, p, fn) {
  if (S.over || S.scenarioOver) return false;
  if (S.turn !== p || S.actionsLeft <= 0) return false;
  if (S.net && S.net.myIndex !== undefined && S.net.myIndex !== p) return false; // online: only your own turns
  if (S._curiousPending && S._curiousPending.length) return false; // a CURIOUS choice is pending — the actor must pick first
  const before = snapshot(S);
  S._entered = [];
  S._loopSteps = 0;
  S._thirstyPending = [];
  S._curiousPending = [];
  S._reactedC = new Set();
  S._reactedS = new Set();
  S._pendingFinish = false;
  S._thirstyDone = new Set(); // each THIRSTY thing resolves at most once per turn
  if (!fn()) { S._entered = []; return false; }
  pushHistory(S, before);
  S.actionsLeft--;
  resolve(S, p);
  if (!S.over) {
    resolveCascade(S, p); // CURIOUS/SCARED react to everything that entered this action
    resolve(S, p);        // their movement may have changed rules / created a WIN
  }
  if (S._curiousPending && S._curiousPending.length) {
    // a CURIOUS step is ambiguous: the ACTOR picks the target before the turn can pass
    S._pendingFinish = true;
    return true;
  }
  S._entered = [];
  finishAction(S, p);
  return true;
}

// next player in turn order, skipping resigned characters
function nextTurn(S, from) {
  let t = (from + 1) % S.numPlayers;
  let g = 0;
  while (S._resigned && S._resigned.has(activeChars(S)[t]) && g++ <= S.numPlayers) t = (t + 1) % S.numPlayers;
  return t;
}

// the tail of an action: challenge countdown / end-of-turn (THIRSTY, turn pass) / cannot-act loss
function finishAction(S, p) {
  if (S.challenge) {
    if (!S.over) {
      S.challenge.left--;
      if (S.challenge.left <= 0) end(S, S.challenge.challenger, 'opponent failed to win within 10 actions');
      else S.actionsLeft = 1;
    }
  } else if (!S.over && S.actionsLeft <= 0) {
    // THIRSTY triggers at the end of the turn
    resolveThirsty(S, p);
    if (!S.over) { resolveCascade(S, p); resolve(S, p); }
    S._entered = [];
    S.turn = nextTurn(S, S.turn); // resigned players are skipped
    S.gameTurn++;
    S.actionsLeft = S.gameTurn === 0 ? 1 : 2;
    S.selectedId = null;
    S.placeIdx = null;
  }
  if (!S.over && !(S._thirstyPending && S._thirstyPending.length) && !(S._curiousPending && S._curiousPending.length) && S.numPlayers > 0 && !hasLegalAction(S, S.turn)) {
    const ch = charAtRank(S, S.turn);
    end(S, (S.turn + 1) % S.numPlayers, `${ch.emoji} ${ch.name} cannot take an action`);
  }
}

function moveSelected(S, p, dx, dy, pull) {
  ensureParsed(S);
  const yours = yourThings(S, p);
  let sel = S.entities.find(e => e.id === S.selectedId);
  if (!sel || !yours.includes(sel)) sel = yours[0];
  if (!sel) return false;
  return act(S, p, () => {
    if (!canMove(S, sel, dx, dy)) return false;
    dlog(S, `ACTION move player=${p + 1} ent=${entName(sel)} dir=${dx},${dy} pull=${!!pull}`);
    doMove(S, sel, dx, dy, pull);
    // FAST (diary #3): move as many spaces as you like in a single direction
    if (propsOf(S, sel).FAST) {
      let g = 0;
      while (g++ < 25 && canMove(S, sel, dx, dy)) doMove(S, sel, dx, dy, false); // cap: WRAP could loop forever
    }
    return true;
  });
}

// FAST with an explicit destination square: slide toward (tx,ty), stop early if blocked
function fastMoveTo(S, p, dx, dy, tx, ty, pull) {
  ensureParsed(S);
  const yours = yourThings(S, p);
  let sel = S.entities.find(e => e.id === S.selectedId);
  if (!sel || !yours.includes(sel)) sel = yours[0];
  if (!sel || !propsOf(S, sel).FAST) return false;
  if (sel.x === tx && sel.y === ty) return false; // no-op slide rejected
  if ((dx !== 0) === (dy !== 0)) return false; // slide must be axis-aligned
  // the destination must be a cell the FAST slide can actually reach (checked on a clone)
  if (!fastReach(S, sel, dx, dy).some(([cx, cy]) => cx === tx && cy === ty)) return false;
  return act(S, p, () => {
    dlog(S, `ACTION fast-move player=${p + 1} ent=${entName(sel)} dir=${dx},${dy} to=${tx},${ty}`);
    let g = 0, first = true;
    // the first step may PULL (like a normal move); the slide itself never pulls
    while ((sel.x !== tx || sel.y !== ty) && g++ < 20 && canMove(S, sel, dx, dy)) {
      doMove(S, sel, dx, dy, first ? !!pull : false);
      first = false;
    }
    return sel.x === tx && sel.y === ty;
  });
}

// where a thing ends up when stepping (dx,dy) — off-grid wraps if it is WRAP
function walkTarget(S, th, dx, dy) {
  let tx = th.x + dx, ty = th.y + dy;
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) {
    if (!propsOf(S, th).WRAP) return null;
    tx = wrapCoord(tx, W); ty = wrapCoord(ty, H);
  }
  return [tx, ty];
}
// Which of player p's YOU things can walk to cell (x,y) — returns [[thing, dx, dy], ...].
// Axis-aligned only; FAST things count if the cell is on their slide ray.
function moversTo(S, p, x, y) {
  const out = [];
  for (const th of yourThings(S, p)) {
    for (const [dx, dy] of DIRS) {
      let hit;
      if (propsOf(S, th).FAST) {
        // FAST: any cell on the slide ray (even several steps away / wrapped)
        hit = fastReach(S, th, dx, dy).some(([cx, cy]) => cx === x && cy === y);
      } else {
        const t = walkTarget(S, th, dx, dy);
        hit = !!(t && t[0] === x && t[1] === y && canMove(S, th, dx, dy));
      }
      if (hit) out.push([th, dx, dy]);
    }
  }
  return out;
}

// cells a FAST thing could slide to in direction (dx,dy) — computed on a clone
function fastReach(S, sel, dx, dy) {
  const S2 = { ...S, entities: S.entities.map(e => ({ ...e })), supply: S.supply.slice(), river: new Set(S.river || []), _entered: null, dlog: null, history: [] }; // clone all mutable state; dlog nulled: the simulated slide must not pollute the real debug log
  const m = S2.entities.find(e => e.id === sel.id);
  const cells = [];
  let g = 0;
  while (g++ < 20 && canMove(S2, m, dx, dy)) {
    doMove(S2, m, dx, dy, false);
    cells.push([m.x, m.y]);
  }
  return cells;
}

// CURIOUS (board game, per design diary #3): when anything ENTERS a CURIOUS
// object's row or column — i.e. arrives in a cell of that row/column from
// outside it (placing does NOT count as entering, per the FAQ) — the CURIOUS
// thing moves 1 space towards it. Merely moving along the same row/column
// does NOT trigger it. SCARED: when something moves directly next to a SCARED
// thing (edge-adjacent, not diagonal, and not merely moving within adjacency),
// it flees as far as possible in the opposite direction. Effects cascade
// (a push can make a rock move, which makes another curious thing move, ...);
// each enter-event triggers each reactive thing at most once; 100 resolution
// steps in one action = the last actor loses (see bumpLoop).
function resolveCascade(S, actor) {
  const reactedC = S._reactedC = S._reactedC || new Set(); // consumed enter-events (persist across a CURIOUS-choice pause)
  const reactedS = S._reactedS = S._reactedS || new Set();
  for (;;) {
    if (bumpLoop(S, actor)) return;
    ensureParsed(S);
    const evs = S._entered || [];
    let moved = false;
    const curious = S.entities.filter(e => !e.fixed && propsOf(S, e).CURIOUS);
    for (const c of curious) {
      // all enter-events that put something new into c's row/column this action
      const cands = [];
      evs.forEach((ev, i) => {
        if (ev.placed) return; // FAQ: placing does NOT trigger CURIOUS
        if (reactedC.has(c.id + ':' + i)) return;
        const e = S.entities.find(x => x.id === ev.id);
        if (!e || e === c) return;
        const inLineNew = ev.tx === c.x || ev.ty === c.y;
        const wasInLine = ev.fx !== null && (ev.fx === c.x || ev.fy === c.y);
        if (!(inLineNew && !wasInLine)) return;
        cands.push([i, Math.abs(ev.tx - c.x) + Math.abs(ev.ty - c.y), ev]);
      });
      if (!cands.length) continue;
      cands.sort((a, b) => a[1] - b[1]); // nearest first = engine default
      let chosen = cands[0];
      if (cands.length > 1) {
        // several things entered at once: the player who CAUSED the move decides which one it approaches
        let pick = null;
        const hasChooser = typeof S._curiousChooser === 'function';
        if (hasChooser) pick = S._curiousChooser(cands.map(cc => [cc[2].tx, cc[2].ty]), c);
        if (hasChooser && pick == null) {
          // defer to the UI: pause the cascade; the turn cannot pass until the actor picks
          S._curiousPending = S._curiousPending || [];
          if (!S._curiousPending.some(q => q.eid === c.id)) {
            S._curiousPending.push({ eid: c.id, events: cands.map(cc => [cc[0], cc[2].tx, cc[2].ty]), actor });
            dlog(S, `curious-choice? ent=${entName(c)} targets=${cands.map(cc => cc[2].tx + ',' + cc[2].ty).join('|')} actor=P${(actor ?? S.turn) + 1}`);
          }
          return;
        }
        if (pick != null) {
          const hit = cands.find(cc => cc[2].tx === pick[0] && cc[2].ty === pick[1]);
          if (hit) chosen = hit;
        }
      }
      for (const cc of cands) reactedC.add(c.id + ':' + cc[0]); // one step per action, toward the chosen entrant
      const ev = chosen[2];
      // direction is toward the CELL that was entered, not the mover's current cell
      const dx = Math.sign(ev.tx - c.x), dy = Math.sign(ev.ty - c.y);
      const dirs = Math.abs(ev.tx - c.x) >= Math.abs(ev.ty - c.y)
        ? [[dx, 0], [0, dy]]
        : [[0, dy], [dx, 0]];
      for (const [mx, my] of dirs) {
        if (mx === 0 && my === 0) continue;
        const tx = c.x + mx, ty = c.y + my;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
        if (entitiesAt(S, tx, ty).some(x => !x.fixed && !stackable(S, c, x))) continue; // CURIOUS cannot push, but may stack onto a YOU+WIN cell
        doMove(S, c, mx, my, false); dlog(S, `curious ent=${entName(c)} to=${c.x},${c.y}`); moved = true; break;
      }
    }
    const scared = S.entities.filter(e => !e.fixed && propsOf(S, e).SCARED);
    for (const c of scared) {
      // SCARED reacts when anything ENTERS an edge-adjacent space — including
      // being placed or pushed there (placed events have fx=null -> wasAdj=false)
      const trig = [];
      evs.forEach((ev, i) => {
        if (reactedS.has(c.id + ':' + i)) return;
        const e = S.entities.find(x => x.id === ev.id);
        if (!e || e === c) return;
        const newAdj = Math.abs(ev.tx - c.x) + Math.abs(ev.ty - c.y) === 1;   // ended up directly next to it
        const wasAdj = ev.fx !== null && Math.abs(ev.fx - c.x) + Math.abs(ev.fy - c.y) === 1;
        if (newAdj && !wasAdj) trig.push([i, Math.sign(c.x - ev.tx), Math.sign(c.y - ev.ty)]);
      });
      if (!trig.length) continue;
      for (const [i] of trig) reactedS.add(c.id + ':' + i);
      const dirs = new Set(trig.map(([, fx, fy]) => fx + ',' + fy));
      if (dirs.size > 1) continue; // would have to flee in multiple directions -> paralyzed, doesn't move
      const [, fdx, fdy] = trig[0]; // flee in the opposite direction, as far as possible
      if (fdx === 0 && fdy === 0) continue;
      let fled = false;
      for (;;) {
        if (bumpLoop(S, actor)) break;
        const tx = c.x + fdx, ty = c.y + fdy;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) break; // against the wall it cannot flee (video)
        if (entitiesAt(S, tx, ty).some(x => !x.fixed)) break; // SCARED does not push while fleeing
        doMove(S, c, fdx, fdy, false); moved = true; fled = true;
      }
      if (fled) dlog(S, `scared ent=${entName(c)} fled-to=${c.x},${c.y}`);
    }
    if (!moved) return;
  }
}
function resolveCurious(S, actor) { resolveCascade(S, actor); }

// The actor picks which entrant an ambiguous CURIOUS thing approaches; afterwards the
// paused action finishes (challenge countdown / turn pass) — the other player cannot move first.
function pickCurious(S, eid, tx, ty) {
  const pend = S._curiousPending || [];
  const i = pend.findIndex(q => q.eid === eid);
  if (i < 0) return false;
  const q = pend.splice(i, 1)[0];
  const c = S.entities.find(x => x.id === eid);
  const ev = q.events.find(e => e[1] === tx && e[2] === ty);
  if (!c || !ev) return false;
  S._loopSteps = 0;
  if (!S._entered) S._entered = [];
  S._reactedC = S._reactedC || new Set();
  for (const e of q.events) S._reactedC.add(c.id + ':' + e[0]); // consume all candidates
  S._reactedS = S._reactedS || new Set();
  const dx = Math.sign(tx - c.x), dy = Math.sign(ty - c.y);
  const dirs = Math.abs(tx - c.x) >= Math.abs(ty - c.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
  for (const [mx, my] of dirs) {
    if (mx === 0 && my === 0) continue;
    const cx = c.x + mx, cy = c.y + my;
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
    if (entitiesAt(S, cx, cy).some(x => !x.fixed && !stackable(S, c, x))) continue;
    doMove(S, c, mx, my, false); break;
  }
  dlog(S, `curious-choice ent=${entName(c)} toward=${tx},${ty} actor=P${q.actor + 1}`);
  if (!S.over) { resolveCascade(S, q.actor); resolve(S, q.actor); }
  if (!(S._curiousPending && S._curiousPending.length)) S._entered = [];
  if (!S.over && !(S._curiousPending && S._curiousPending.length)) {
    if (S._pendingFinish) { S._pendingFinish = false; finishAction(S, q.actor); }
    else if (!(S._thirstyPending && S._thirstyPending.length) && S.numPlayers > 0 && !hasLegalAction(S, S.turn)) {
      const ch = charAtRank(S, S.turn);
      end(S, (S.turn + 1) % S.numPlayers, `${ch.emoji} ${ch.name} cannot take an action`);
    }
  }
  return true;
}

// THIRSTY: at the end of a turn, a THIRSTY thing that is not on the river moves
// to the closest river cell (orthogonal steps). If several river cells are
// equally close, the player chooses the target — the UI defers via
// S._thirstyPending + pickThirsty (S._thirstyChooser returns null); the engine
// default is the first option.
// THIRSTY destinations: the nearest river cell in each of the 4 straight
// directions, keeping only the closest ones (entries [x, y, dx, dy])
function thirstyOptions(S, e) {
  const river = S.river || RIVER;
  if (!river || !river.size) return [];
  let best = Infinity;
  const opts = [];
  for (const [dx, dy] of DIRS) {
    for (let d = 1; d <= Math.max(W, H); d++) {
      const x = e.x + dx * d, y = e.y + dy * d;
      if (x < 0 || y < 0 || x >= W || y >= H) break;
      if (river.has(x + ',' + y)) {
        if (d < best) { best = d; opts.length = 0; opts.push([x, y, dx, dy]); }
        else if (d === best) opts.push([x, y, dx, dy]);
        break; // nearest river cell in this direction
      }
    }
  }
  opts.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return opts;
}
// THIRSTY moves in ONE straight direction only, pushing its way if legal
function moveToward(S, e, tx, ty, actor) {
  const dx = Math.sign(tx - e.x), dy = Math.sign(ty - e.y);
  if ((dx !== 0) === (dy !== 0)) return; // diagonal target: not a straight line, stay
  let g = 0;
  while ((e.x !== tx || e.y !== ty) && g++ < 10) {
    if (bumpLoop(S, actor)) return;
    if (!canMove(S, e, dx, dy)) return; // blocked -> stays
    doMove(S, e, dx, dy, false);
  }
}
function resolveThirsty(S, actor) {
  ensureParsed(S);
  S._thirstyDone = S._thirstyDone || new Set();
  for (const e of S.entities.slice()) {
    if (S.over) return;
    if (e.fixed || !propsOf(S, e).THIRSTY) continue;
    if (S._thirstyDone.has(e.id)) continue; // already handled this turn — never re-queue (softlock guard)
    S._thirstyDone.add(e.id);
    if (riverAt(S, e.x, e.y)) continue;
    const opts = thirstyOptions(S, e);
    if (!opts.length) continue;
    const dests = opts.map(o => [o[0], o[1]]);
    let target = dests[0];
    if (dests.length > 1 && typeof S._thirstyChooser === 'function') {
      const c = S._thirstyChooser(dests.map(d => d.slice()), e);
      if (c == null) {
        S._thirstyPending = S._thirstyPending || [];
        if (!S._thirstyPending.some(q => q.eid === e.id)) S._thirstyPending.push({ eid: e.id, options: dests, actor });
        continue;
      }
      target = c;
    }
    dlog(S, `thirsty ent=${entName(e)} from=${e.x},${e.y}` + (dests.length > 1 ? ` options=${dests.map(d => d.join(',')).join('|')}` : '') + ` chose=${target[0]},${target[1]}`);
    moveToward(S, e, target[0], target[1], actor);
    dlog(S, `thirsty ent=${entName(e)} to=${e.x},${e.y}`);
  }
}
// UI hook: the player picked one of the tied closest river cells for a THIRSTY thing
function pickThirsty(S, eid, tx, ty) {
  const pend = S._thirstyPending || [];
  const i = pend.findIndex(q => q.eid === eid);
  if (i < 0) return false;
  const q = pend.splice(i, 1)[0];
  const e = S.entities.find(x => x.id === eid);
  if (!e) return false;
  S._loopSteps = 0;
  if (!S._entered) S._entered = [];
  S._reactedC = new Set(); S._reactedS = new Set();
  moveToward(S, e, tx, ty, q.actor);
  if (!S.over) { resolveCascade(S, q.actor); resolve(S, q.actor); resolveThirsty(S, q.actor); }
  if (!S.over) { resolveCascade(S, q.actor); resolve(S, q.actor); }
  S._entered = [];
  if (!S.over && !(S._thirstyPending && S._thirstyPending.length) && !(S._curiousPending && S._curiousPending.length) && S.numPlayers > 0 && !hasLegalAction(S, S.turn)) {
    const ch = charAtRank(S, S.turn);
    end(S, (S.turn + 1) % S.numPlayers, `${ch.emoji} ${ch.name} cannot take an action`);
  }
  return true;
}

function place(S, p, idx, x, y) {
  return act(S, p, () => {
    if (idx >= S.supply.length) return false;
    if (!placeTargets(S, p).has(x + ',' + y)) return false;
    const t = S.supply[idx];
    dlog(S, `ACTION place player=${p + 1} tile=${t.prop ? 'IS_' + t.prop : t.noun} at=${x},${y}`);
    doPlace(S, p, idx, x, y);
    return true;
  });
}

function challenge(S, p) {
  if (S.over || S.challenge || S.numPlayers !== 2) return false; // sudden death is a 2-player mechanic
  if (S.turn !== p) return false;
  if (S._curiousPending && S._curiousPending.length) return false;
  if (S.net && S.net.myIndex !== undefined && S.net.myIndex !== p) return false; // online: only your own turns
  if (S.actionsLeft <= 0) return false; // sudden death is allowed any time during your turn, even after the first action
  const maxActions = S.gameTurn === 0 ? 1 : 2;
  if (S.actionsLeft < maxActions) {
    // sudden death after 1 of 2 actions: revert the action(s) already taken this turn,
    // so the challenge always starts from a clean turn
    undo(S);
    dlog(S, `ACTION challenge player=${p + 1} (sudden death) - first action of the turn reverted`);
  } else {
    dlog(S, `ACTION challenge player=${p + 1} (sudden death)`);
  }
  pushHistory(S, snapshot(S));
  S.challenge = { challenger: p, left: 10 };
  S.turn = nextTurn(S, p); // sudden death: opponent's turn, skipping resigned players
  S.actionsLeft = 2;
  S.placeIdx = null;
  const opp = S.turn;
  log(S, `⚔ ${charAtRank(S, p).emoji} ${charAtRank(S, p).name} starts sudden death — ${charAtRank(S, opp).emoji} ${charAtRank(S, opp).name} gets 10 actions to win`);
  if (!S.over && !hasLegalAction(S, S.turn)) end(S, p, 'opponent cannot act');
  return true;
}

// Resign: the current player gives up — all of their YOU things disappear from the
// board. With 2 players the other player wins. With more players the game continues
// without them. If the removal also kills every OTHER player, it is a DRAW —
// resigning never counts as a win for the resigning player.
function resign(S, p) {
  if (S.over || S.scenarioOver || S.numPlayers === 0) return false;
  if (S.turn !== p) return false;
  if (S._curiousPending && S._curiousPending.length) return false;
  if (S.net && S.net.myIndex !== undefined && S.net.myIndex !== p) return false; // online: only your own turns
  pushHistory(S, snapshot(S));
  S._resigned = S._resigned || new Set();
  S._resigned.add(activeChars(S)[p]); // resigned characters are skipped in the turn rotation
  const name = charAtRank(S, p).name;
  const mine = S.entities.filter(e => !e.fixed && isYouBy(S, e, p));
  if (mine.length) S.entities = S.entities.filter(e => !mine.includes(e));
  S.challenge = null;
  dlog(S, `ACTION resign player=${p + 1} (${name}) - ${mine.length} YOU thing(s) removed`);
  const alive = [];
  for (let q = 0; q < S.numPlayers; q++) if (yourThings(S, q).length) alive.push(q);
  if (alive.length === 1 && alive[0] !== p) {
    end(S, alive[0], `${name} resigned`);
  } else if (alive.length <= 1) { // nobody left, or only the resigner: draw, never a win for p
    end(S, null, alive.length === 0
      ? `${name} resigned and nobody is left on the board`
      : `${name} resigned; taking the last other player down does not count as a win`);
  } else {
    // more than 2 players and others are still alive: game continues without p
    let t = (p + 1) % S.numPlayers;
    while (!alive.includes(t)) t = (t + 1) % S.numPlayers;
    S.turn = t; S.gameTurn++; S.actionsLeft = 2; S.selectedId = null; S.placeIdx = null;
    log(S, `${charAtRank(S, p).emoji} ${name} resigns — the game continues without them`);
    if (!hasLegalAction(S, S.turn)) {
      const others = alive.filter(q => q !== S.turn);
      end(S, others.length === 1 ? others[0] : null, `${charAtRank(S, S.turn).name} cannot take an action`);
    }
  }
  return true;
}

function spendClock(S, p) {
  const sc = S.scenario;
  if (sc.bo3 || !sc.clocks[p]) return false;
  if (sc.score[0] !== 0 || sc.score[1] !== 0) return false;
  if (S.over) return false;
  pushHistory(S, snapshot(S));
  sc.bo3 = true;
  sc.clocks[p] = false;
  log(S, `🕐 PLAYER ${p + 1} spends their clock — this scenario is best 2 of 3`);
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    W, H, NOUNS, EMOJI, createGame, newScenario, parseRules, ensureParsed, ruleList,
    propsOf, isYou, isWin, youOwner, youOwners, isYouBy, entitiesAt, canMove, doMove, placeTargets, canPlace,
    doPlace, legalMoves, hasLegalAction, yourThings, act, moveSelected, place, challenge, newGame, changeRules, resign, histToJSON, histFromJSON,
    spendClock, resolve, undo, snapshot, setEnabled, activeChars, charAtRank, isRiverCell,
    resolveCurious, resolveCascade, resolveThirsty, pickThirsty, thirstyOptions, setThirstyChooser, setCuriousChooser, pickCurious, bumpLoop, dlog,
    fastMoveTo, fastReach, moversTo, walkTarget, wrapCoord, syncFixedTiles, resolveDestructive,
    riverAt, openedInCell,
    RIVER, HOME_CORNERS, CHARACTERS, DEFAULT_ENABLED, MODIFIERS, parseLevel, supplyFor, ALL_PROPS, CUSTOM_PROPS, SPRITE_IMG, typesOf,
    NOUNS, PLAYER_NOUNS, PLAYER_EMOJI, PLAYER_COLORS, PLAYER_NAMES,
  };
}

if (typeof document !== 'undefined') initUI();

function initUI() {
  setThirstyChooser(() => null); // THIRSTY ties defer to a tap on a highlighted water cell
  setCuriousChooser(() => null); // ambiguous CURIOUS reactions defer to a tap (the actor picks)
  let levelId = 'base'; // no level cards by default; 'dev' = developer (all tiles, infinite)
  let S = createGame(undefined, undefined, levelId);
  let pullOn = false;
  const board = document.getElementById('board');
  const EXT = 7; // 5x5 board + 1-cell margin ring with the permanent printed tiles
  board.style.gridTemplateColumns = `repeat(${EXT}, var(--cell))`;
  const cells = [];
  for (let ry = 0; ry < EXT; ry++) {
    for (let rx = 0; rx < EXT; rx++) {
      const d = document.createElement('div');
      d.className = 'cell' + (rx === 0 || ry === 0 || rx === EXT - 1 || ry === EXT - 1 ? ' margin' : '');
      d.dataset.rx = rx; d.dataset.ry = ry;
      d.addEventListener('click', () => onCellClick(rx, ry));
      board.appendChild(d);
      cells.push(d);
    }
  }

  function spriteImg(type) {
    return '<img class="spr" src="' + (SPRITE_IMG[type] || SPRITE_IMG.ROCK) + '" alt="' + type + '">';
  }

  function activeSelectable() {
    return yourThings(S, S.turn);
  }

  function selected() {
    const yours = activeSelectable();
    let sel = S.entities.find(e => e.id === S.selectedId);
    // with multiple YOUs there is no implicit choice — the PLAYER must tap one
    if (!sel || !yours.includes(sel)) sel = yours.length === 1 ? yours[0] : null;
    if (sel) S.selectedId = sel.id;
    return sel;
  }

  function onCellClick(rx, ry) {
    if (S.over || S.scenarioOver) return;
    const x = rx - 1, y = ry - 1;
    if (x < 0 || y < 0 || x >= W || y >= H) return; // margin ring is not clickable
    if (S._curiousPending && S._curiousPending.length) { // CURIOUS choice: the actor taps the entrant to chase
      const q = S._curiousPending[0];
      if (q.events.some(([, tx, ty]) => tx === x && ty === y)) { pickCurious(S, q.eid, x, y); render(); return; }
      return;
    }
    if (S._thirstyPending && S._thirstyPending.length) { // THIRSTY tie: tap one of the highlighted water cells
      const q = S._thirstyPending[0];
      if (q.options.some(([ox, oy]) => ox === x && oy === y)) pickThirsty(S, q.eid, x, y);
      render();
      return;
    }
    if (S.fastDir) { // FAST: a tapped square is the destination (armed dir, else the tapped dir)
      const sel = selected();
      if (sel) {
        const tdx = Math.sign(x - sel.x), tdy = Math.sign(y - sel.y);
        const ok = fastMoveTo(S, S.turn, S.fastDir.dx, S.fastDir.dy, x, y, pullOn)
          || ((tdx !== 0) !== (tdy !== 0) && fastMoveTo(S, S.turn, tdx, tdy, x, y, pullOn));
        if (ok) S.fastDir = null;
      }
      render();
      return;
    }
    if (S.placeIdx !== null) {
      if (place(S, S.turn, S.placeIdx, x, y)) S.placeIdx = null;
      render();
      return;
    }
    const yours = activeSelectable();
    const explicit = yours.find(e => e.id === S.selectedId);
    // a thing is already selected: tapping a cell it can walk to (even one holding
    // another of your YOUs — it gets pushed) walks there instead of selecting
    if (explicit) {
      const mv = moversTo(S, S.turn, x, y).find(([th]) => th === explicit);
      if (mv) {
        const [th, dx, dy] = mv;
        if (propsOf(S, th).FAST) fastMoveTo(S, S.turn, dx, dy, x, y, pullOn);
        else moveSelected(S, S.turn, dx, dy, pullOn);
        render();
        return;
      }
    }
    // otherwise tapping one of your things selects it
    const mine = entitiesAt(S, x, y).find(e => yours.includes(e));
    if (mine) { S.selectedId = mine.id; render(); return; }
    // tap a highlighted cell to walk there; if several of your things could go
    // there, that is ambiguous -> choose the thing first
    const movers = moversTo(S, S.turn, x, y);
    if (movers.length === 1) {
      const [th, dx, dy] = movers[0];
      S.selectedId = th.id;
      if (propsOf(S, th).FAST) fastMoveTo(S, S.turn, dx, dy, x, y, pullOn);
      else moveSelected(S, S.turn, dx, dy, pullOn);
      render();
      return;
    }
    if (movers.length > 1) {
      log(S, 'several of your things can walk there — tap the one to move first');
      render();
    }
  }

  // which YOUR thing moves in direction (dx,dy): the explicit selection if set,
  // else the unique thing that can move that way — no ambiguity, no choosing needed
  function pickMover(dx, dy) {
    const yours = activeSelectable();
    if (!yours.length) return null;
    const cur = S.entities.find(e => e.id === S.selectedId);
    if (cur && yours.includes(cur)) return cur;
    if (yours.length === 1) return yours[0];
    const movers = yours.filter(y => canMove(S, y, dx, dy));
    if (movers.length === 1) return movers[0];
    return movers.length === 0 ? null : 'ambiguous';
  }

  function tryMove(dx, dy) {
    if (S.over || S.scenarioOver) return;
    if ((S._thirstyPending && S._thirstyPending.length) || (S._curiousPending && S._curiousPending.length)) return; // a pending choice comes first // THIRSTY choice first
    const sel = pickMover(dx, dy);
    if (sel === 'ambiguous') {
      log(S, 'multiple things are YOU — tap one of your highlighted things to choose which to move first');
      render();
      return;
    }
    if (!sel) return;
    S.selectedId = sel.id;
    if (propsOf(S, sel).FAST) { // FAST: ask for a direction, then a destination square
      S.fastDir = { dx, dy };
      const fch = CHARACTERS.find(c => c.noun === sel.type);
      const fname = fch ? fch.name : (sel.prop ? 'IS ' + sel.prop : (sel.noun || 'thing'));
      log(S, `FAST: ${fname} — now tap a highlighted square to slide there`);
      render();
      return;
    }
    moveSelected(S, S.turn, dx, dy, pullOn);
    render();
  }

  function render() {
    for (let i = 0; i < cells.length; i++) {
      cells[i].innerHTML = '';
      cells[i].className = 'cell' + (i % EXT === 0 || i / EXT < 1 || i % EXT === EXT - 1 || i / EXT >= EXT - 1 ? ' margin' : '');
    }
    const sel = selected();
    // border the current player's YOU things on the board (thicker on the selected
    // one) — also shows which things can be picked when there are multiple YOUs
    const turnYous = (!S.over && !S.scenarioOver && S.numPlayers > 0) ? yourThings(S, S.turn) : [];
    const turnChar = S.numPlayers > 0 ? charAtRank(S, S.turn) : null;
    let targets = new Set();  // walk targets (green outline)
    let ptargets = new Set(); // place targets (gold outline)
    // a cell containing one of your own YOU things is never a walk target —
    // tapping it selects that thing instead (unambiguous controls)
    const ownYouCell = (x, y) => entitiesAt(S, x, y).some(e => turnYous.includes(e));
    if (S.placeIdx !== null) ptargets = placeTargets(S, S.turn);
    else {
      const walkCells = (th) => {
        const cells = [];
        if (propsOf(S, th).FAST) {
          // FAST: every square it can slide to, in all 4 directions
          for (const [dx, dy] of DIRS) for (const [cx, cy] of fastReach(S, th, dx, dy)) cells.push([cx, cy]);
        } else {
          for (const [dx, dy] of DIRS) {
            const t = walkTarget(S, th, dx, dy);
            if (t && canMove(S, th, dx, dy)) cells.push(t);
          }
        }
        return cells;
      };
      const explicit = turnYous.find(e => e.id === S.selectedId);
      if (explicit) {
        // a thing is chosen: show all its walk tiles (no ambiguity anymore) —
        // including cells holding another of your YOUs it can walk onto (push)
        for (const [cx, cy] of walkCells(explicit)) targets.add(cx + ',' + cy);
      } else {
        // no thing chosen: if ANY square is reachable by 2+ of your things, show NO
        // walk tiles at all — choose the thing first; otherwise show all walkable ones
        let contested = false;
        const walkable = [];
        for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
          if (ownYouCell(cx, cy)) continue;
          const n = moversTo(S, S.turn, cx, cy).length;
          if (n > 1) contested = true;
          if (n >= 1) walkable.push(cx + ',' + cy);
        }
        if (!contested) for (const k of walkable) targets.add(k);
      }
    }
    if (S._thirstyPending && S._thirstyPending.length) for (const [ox, oy] of S._thirstyPending[0].options) targets.add(ox + ',' + oy);
    let ctargets = new Set(); // CURIOUS choice cells = candidate entrant cells (cyan outline)
    if (S._curiousPending && S._curiousPending.length) {
      for (const [, tx, ty] of S._curiousPending[0].events) ctargets.add(tx + ',' + ty);
    }
    const byCell = new Map();
    for (const e of S.entities) {
      const k = (e.x + 1) + ',' + (e.y + 1);
      if (!byCell.has(k)) byCell.set(k, []);
      byCell.get(k).push(e);
    }
    for (let ry = 0; ry < EXT; ry++) {
      for (let rx = 0; rx < EXT; rx++) {
        const cell = cells[ry * EXT + rx];
        const x = rx - 1, y = ry - 1;
        if (x >= 0 && y >= 0 && x < W && y < H && riverAt(S, x, y)) cell.classList.add('water');
        if (x >= 0 && y >= 0 && x < W && y < H && ptargets.has(x + ',' + y)) cell.classList.add('ptarget');
        if (x >= 0 && y >= 0 && x < W && y < H && targets.has(x + ',' + y)) cell.classList.add('target');
        if (x >= 0 && y >= 0 && x < W && y < H && ctargets.has(x + ',' + y)) cell.classList.add('ctarget');
        const ents = byCell.get(rx + ',' + ry) || [];
        if (ents.length > 1) cell.classList.add('stack');
        for (const e of ents) {
          const sp = document.createElement('span');
          if (e.kind === 'object') {
            sp.className = 'ent obj obj-' + e.type;
            const ch = CHARACTERS.find(c => c.noun === e.type);
            if (ch) { sp.style.background = ch.color + '44'; sp.style.borderRadius = '50%'; }
            sp.innerHTML = spriteImg(e.type);
          } else if (e.prop) {
            sp.className = 'ent word prop-' + e.prop.toLowerCase() + (e.fixed ? ' fixed' : '') + (e.perm ? ' perm' : '') + (CUSTOM_PROPS.includes(e.prop) ? ' custom' : '');
            sp.textContent = e.label;
          } else {
            sp.className = 'ent word noun' + (e.fixed ? ' fixed' : '') + (e.perm ? ' perm' : '');
            sp.textContent = e.noun;
          }
          if (turnYous.includes(e)) {
            sp.classList.add('sel');
            if (turnChar) sp.style.setProperty('--selc', turnChar.color);
            if (sel && e.id === sel.id) sp.classList.add('cur');
          }
          cell.appendChild(sp);
        }
      }
    }

    const turnEl = document.getElementById('turn');
    turnEl.style.background = S.challenge ? '#8b1e2d' : ''; // sudden death: status goes red
    turnEl.style.color = S.challenge ? '#fff' : '';
    const tally = (S.scenario && S.scenario.score) || [];
    document.getElementById('streak').textContent = tally.some(w => w > 0) ? tally.join('–') : ''; // e.g. 2–3
    const cur = S.numPlayers > 0 ? charAtRank(S, S.turn) : null;
    if (S.over) {
      const w = S.over.winner;
      const wch = (w === null || !activeChars(S)[w]) ? null : charAtRank(S, w); // stale winner rank (players changed) must not crash
      turnEl.innerHTML = w === null
        ? `🤝 DRAW — ${S.over.reason}`
        : (wch ? `<span style="color:${wch.color}">${spriteImg(wch.noun)} ${wch.name} (PLAYER ${w + 1}) WINS</span> — ${S.over.reason}` : S.over.reason);
    } else if (S.challenge) {
      const opp = (S.challenge.challenger + 1) % S.numPlayers;
      const och = charAtRank(S, opp);
      turnEl.innerHTML = `⚔ Sudden death: <span style="color:${och.color}">${spriteImg(och.noun)} ${och.name} (PLAYER ${opp + 1})</span> must win in <b>${S.challenge.left}</b> actions`;
    } else if (!cur) {
      turnEl.textContent = 'no players enabled — toggle someone on above';
    } else {
      turnEl.innerHTML = `<span style="color:${cur.color}">${spriteImg(cur.noun)} ${cur.name} (PLAYER ${S.turn + 1})</span> — actions: ${'●'.repeat(S.actionsLeft)}${'○'.repeat(Math.max(0, (S.gameTurn === 0 ? 1 : 2) - S.actionsLeft))}`;
    }
    if (!S.over) { // pending-choice prompts also show during sudden death
      if (S._thirstyPending && S._thirstyPending.length) turnEl.innerHTML += ' — <b>THIRSTY</b>: tap a highlighted water cell';
      if (S._curiousPending && S._curiousPending.length) turnEl.innerHTML += ' — <b>CURIOUS</b>: you decide — tap a highlighted cell';
    }

    const tray = document.getElementById('supply');
    tray.innerHTML = '';
    S.supply.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'tile' + (t.prop ? ' prop-' + t.prop.toLowerCase() : ' noun') + (t.prop && CUSTOM_PROPS.includes(t.prop) ? ' custom' : '') + (S.placeIdx === i ? ' picked' : '');
      b.textContent = t.prop ? 'IS ' + t.prop : t.noun;
      b.title = 'Click, then click a highlighted cell to place';
      b.addEventListener('click', () => {
        if (S.over || S.scenarioOver) return;
        S.placeIdx = S.placeIdx === i ? null : i;
        render();
      });
      tray.appendChild(b);
    });
    document.getElementById('supply-empty').style.display = S.supply.length ? 'none' : 'block';

    document.getElementById('btn-challenge').disabled = S.over || S.scenarioOver || S.challenge !== null || S.actionsLeft <= 0 || S.numPlayers !== 2; // sudden death is 2-player only
    document.getElementById('btn-resign').disabled = !!(S.over || S.scenarioOver) || S.numPlayers === 0; // nothing to resign with 0 players
    document.getElementById('btn-undo').disabled = !S.history || S.history.length === 0; // greyed out until there is something to undo
    document.querySelectorAll('#players button').forEach((b, i) => {
      b.classList.toggle('on', !!S.enabled[i]);
    });
    // modifier dropdowns reflect the current game's levelId
    const pl = parseLevel(S.level || 'base');
    document.getElementById('devmode').checked = !!pl.dev;
    document.getElementById('mod1').value = pl.mods[0] || 'none';
    document.getElementById('mod2').value = pl.mods[1] || 'none';

    const ov = document.getElementById('overlay');
    if (S.over || S.scenarioOver) {
      ov.classList.remove('hidden');
      let html = '';
      if (S.over) {
        const w = S.over.winner;
        const wch = (w === null || !activeChars(S)[w]) ? null : charAtRank(S, w); // stale winner rank must not crash
        html += (w === null || !wch)
          ? `<div class="big">🤝 DRAW</div><div class="sub">${S.over.reason}</div>`
          : `<div class="big" style="color:${wch.color}">${spriteImg(wch.noun)} ${wch.name} (PLAYER ${w + 1}) wins the game!</div><div class="sub">${S.over.reason}</div>`;
        html += `<div class="sub">(N) new game — the starting player rotates</div>`;
      }
      ov.innerHTML = html;
    } else {
      ov.classList.add('hidden');
    }

    // debug log (dev) panel under the help text
    const dw = document.getElementById('dlog-wrap');
    dw.classList.toggle('off', !document.getElementById('dlogon').checked);
    const dl = document.getElementById('dlog');
    const esc = (m) => m.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    dl.innerHTML = (S.dlog || []).map(m => '<li>' + esc(m) + '</li>').join('');
    dl.scrollTop = dl.scrollHeight;

    saveAll(); // persist the entire state (board + history + log + ui) after every action
    netSend();  // and broadcast it to the opponent when online
  }

  const KEYMAP = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  };
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(SELECT|INPUT|BUTTON|TEXTAREA)$/.test(e.target.tagName)) return; // don't hijack keys while typing in a field
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyN') { // N = new game (rotates the starting player)
      S = newGame(S, S.level || levelId); // keep the CURRENT level, not a stale local
      if (NET) S.net = NET;
      render();
      return;
    }
    if (e.code === 'KeyZ') {
      undo(S);
      render();
      return;
    }
    if (S.over || S.scenarioOver) return;
    if ((S._thirstyPending && S._thirstyPending.length) || (S._curiousPending && S._curiousPending.length)) return; // a pending choice comes first // THIRSTY choice first (tap a highlighted water cell)
    const m = KEYMAP[e.code];
    if (!m) return;
    if (S.fastDir) { S.fastDir = { dx: m[0], dy: m[1] }; render(); return; } // re-aim the FAST ray
    tryMove(m[0], m[1]);
  });

  document.querySelectorAll('#dpad button[data-dx]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (S.fastDir) { S.fastDir = { dx: Number(b.dataset.dx), dy: Number(b.dataset.dy) }; render(); return; }
      tryMove(Number(b.dataset.dx), Number(b.dataset.dy));
    });
  });
  document.getElementById('btn-pull').addEventListener('click', () => {
    pullOn = !pullOn;
    document.getElementById('btn-pull').textContent = 'PULL\n' + (pullOn ? '\u25cf ON' : '\u25cb off');
    document.getElementById('btn-pull').classList.toggle('on', pullOn);
  });
  document.getElementById('btn-undo').addEventListener('click', () => { undo(S); render(); });
  document.getElementById('dlogcopy').addEventListener('click', async () => {
    const text = Array.from(document.querySelectorAll('#dlog li')).map(li => li.textContent).join('\n');
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      ta.remove();
    }
    dlog(S, 'ACTION copylog=' + text.split('\n').length + ' lines');
    render();
  });
  document.getElementById('dlogon').addEventListener('change', (e) => {
    document.getElementById('dlog-wrap').classList.toggle('off', !e.target.checked);
    dlog(S, `ACTION checkbox debuglog=${e.target.checked}`);
  });

  document.getElementById('btn-challenge').addEventListener('click', () => { challenge(S, S.turn); render(); });
  document.getElementById('btn-resign').addEventListener('click', () => { resign(S, S.turn); render(); });
  document.getElementById('btn-newgame').addEventListener('click', () => {
    S = newGame(S, S.level || levelId); // rotates the starting player (keep the current level)
    if (NET) S.net = NET;
    render();
  });
  // two level-card ("modifier") dropdowns — pick none, one, or two DIFFERENT cards
  const mod1 = document.getElementById('mod1'), mod2 = document.getElementById('mod2'), devChk = document.getElementById('devmode');
  for (const sel of [mod1, mod2]) {
    const none = document.createElement('option');
    none.value = 'none'; none.textContent = '(none selected)';
    sel.appendChild(none);
    MODIFIERS.forEach(m => {
      const o = document.createElement('option');
      o.value = m.id; o.textContent = m.name;
      sel.appendChild(o);
    });
  }
  function currentLevelId() {
    const mods = [mod1.value, mod2.value].filter(v => v && v !== 'none');
    const s = (devChk.checked ? 'd' : '') + (mods.length ? 'm:' + mods.join(',') : '');
    return s || 'base';
  }
  // Full-state persistence: on EVERY action (every render) the entire game (board +
  // undo history + debug log) and the UI checkboxes are saved to localStorage as ONE
  // slot, overwriting the previous save (so no multiple sets are kept). On page load
  // the saved game is restored; the "restore state? (dev)" button re-applies that slot.
  // (localStorage instead of cookies: cookies cap at ~4KB, too small for board+history.)
  const SAVEKEY = 'baba-save' + (new URLSearchParams(location.search).get('slot') || ''); // ?slot= namespaces embedded copies
  function saveAll() {
    try {
      localStorage.setItem(SAVEKEY, JSON.stringify({
        snap: snapshot(S),
        hist: histToJSON(S.history),
        dlog: S.dlog,
        ui: { alt: altChk.checked },
      }));
    } catch (e) { /* storage full/unavailable — best effort */ }
  }
  function applySave(d) {
    const keepNet = S.net; // live connection object — not part of the snapshot
    const snap = JSON.parse(d.snap);
    Object.assign(S, snap);
    if (keepNet) S.net = keepNet;
    normalizeSets(S, snap); // nextId + river + reaction/resign sets re-wrapped from JSON arrays
    S.history = histFromJSON(d.hist || []);
    if (d.dlog) S.dlog = d.dlog;
    ensureParsed(S);
    const pl = parseLevel(S.level || 'base');
    mod1.value = pl.mods[0] || 'none';
    mod2.value = pl.mods[1] || 'none';
    devChk.checked = !!S.dev;
    altChk.checked = !!(d.ui && d.ui.alt);
    document.getElementById('players').hidden = !altChk.checked;
    levelId = currentLevelId();
  }
  // reset (dev): wipe the saved data and start completely fresh — deliberately NOT
  // undoable: the new game has an empty history, so Z/undo has nothing to revert
  document.getElementById('reset').addEventListener('click', () => {
    try { localStorage.removeItem(SAVEKEY); } catch (e) {}
    if (NET && NET.ws) { try { NET.ws.close(); } catch (e) {} }
    NET = null;
    history.replaceState(null, '', location.pathname + location.search); // drop any #room=CODE but keep the query string (?slot=, ?net=1)
    mod1.value = 'none';
    mod2.value = 'none';
    devChk.checked = false;
    onlineChk.checked = false;
    netrow.hidden = true;
    levelId = 'base';
    S = newScenario(null, S.enabled, 'base'); // fresh game + scenario: score/world points cleared, history empty
    dlog(S, 'ACTION reset=cleared saved data, fresh game (not undoable)');
    render();
  });
  // one-shot BUTTON: re-apply the saved full state (board + history + ui)
  document.getElementById('restore').addEventListener('click', () => {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVEKEY) || 'null'); } catch (err) { d = null; }
    if (!d || !d.snap) { dlog(S, 'ACTION restore=no saved state'); render(); return; }
    applySave(d);
    dlog(S, 'ACTION restore=applied saved game (board + history + ui)');
    render();
  });
  function rebuild() {
    levelId = currentLevelId();
    // changing modifiers starts a new game with those cards; the old game stays on
    // the history (boundary entry), so undo (Z) backtraces across the change
    S = changeRules(S, levelId);
    if (NET) S.net = NET;
    render();
  }
  mod1.addEventListener('change', () => { if (mod1.value !== 'none' && mod2.value === mod1.value) mod2.value = 'none'; rebuild(); });
  mod2.addEventListener('change', () => { if (mod2.value !== 'none' && mod1.value === mod2.value) mod1.value = 'none'; rebuild(); });
  devChk.addEventListener('change', () => {
    // dev toggle applies to the CURRENT game (no restart): infinite supply of all tiles,
    // still composes with up to two modifier cards (e.g. their RIVER IS HOT rule)
    S.dev = devChk.checked;
    S.level = currentLevelId();
    // the supply is intentionally NOT reset here — toggling dev only switches
    // infinite vs. consumed tiles for future placements/recycling
    dlog(S, `ACTION checkbox dev=${devChk.checked}`);
    render();
  });
  // character select is hidden unless "alternate characters (dev)" is checked.
  // Toggling the checkbox does NOT restart the game and keeps BABA + KEKE chosen;
  // it just reveals toggles for ALL characters, so any of them can be changed/replaced.
  const pwrap = document.getElementById('players');
  const altChk = document.getElementById('altchars');
  CHARACTERS.forEach((c, i) => {
    const b = document.createElement('button');
    b.insertAdjacentHTML('afterbegin', spriteImg(c.noun));
    b.appendChild(document.createTextNode(' ' + c.name));
    b.title = 'toggle PLAYER (active players become PLAYER 1, PLAYER 2, … in this order)';
    b.addEventListener('click', () => { setEnabled(S, i, !S.enabled[i]); render(); });
    pwrap.appendChild(b);
  });
  altChk.addEventListener('change', () => {
    pwrap.hidden = !altChk.checked; // in place: no restart, BABA + KEKE stay chosen
    dlog(S, `ACTION checkbox altchars=${altChk.checked}`);
    render();
  });

  let touchStart = null;
  board.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touchStart = [t.clientX, t.clientY];
  }, { passive: true });
  board.addEventListener('touchend', (e) => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart[0], dy = t.clientY - touchStart[1];
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; // tap, not swipe — let click handle it
    e.preventDefault();
    if (S.over || S.scenarioOver) return;
    if ((S._thirstyPending && S._thirstyPending.length) || (S._curiousPending && S._curiousPending.length)) return; // a pending choice comes first // THIRSTY choice first
    const dirx = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0;
    const diry = dirx === 0 ? Math.sign(dy) : 0;
    const sel = pickMover(dirx, diry);
    if (sel === 'ambiguous') {
      log(S, 'multiple things are YOU — tap one of your highlighted things to choose which to move first');
      render();
      return;
    }
    if (!sel) { render(); return; }
    S.selectedId = sel.id;
    if (propsOf(S, sel).FAST) return; // swiping is ignored for FAST — direction key + tap a square instead
    moveSelected(S, S.turn, dirx, diry, pullOn);
    render();
  }, { passive: false });

  // on page load: restore the last saved game, so play (and undo) continue across reloads
  try {
    const raw = localStorage.getItem(SAVEKEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && d.snap) { applySave(d); dlog(S, 'ACTION load=restored saved game (board + history + ui)'); }
    }
  } catch (e) { /* corrupt/unavailable save -> fresh game */ }

  // ---- online play (dev): relay = the Cloudflare worker; rooms are just codes ----
  const RELAY = 'wss://baba-relay.eightyx.workers.dev/';
  let NET = null;               // { ws, code, myIndex, isHost, peerSeen }
  let applyingRemote = false;   // true while applying an opponent blob (don't echo it back)

  function netBlob() {
    return { snap: snapshot(S), hist: histToJSON(S.history), dlog: S.dlog, ui: { alt: altChk.checked } };
  }
  function netPost(dir, extra) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(Object.assign({ t: 'net', dir, code: NET && NET.code, turn: S.turn, ents: S.entities.length, hist: S.history.length }, extra || {}), '*');
      }
    } catch (e) {}
  }
  function netSend() {
    if (!NET || !NET.ws || NET.ws.readyState !== 1 || applyingRemote) return;
    try {
      const msg = JSON.stringify({ t: 'state', blob: netBlob() });
      NET.ws.send(msg);
      netPost('sent', { bytes: msg.length });
    } catch (e) {}
  }
  function netStatus(msg) { const el = document.getElementById('netstatus'); if (el) el.textContent = msg; }
  function netConnect(code, isHost) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!code) { netStatus('enter a room code'); return; }
    if (NET && NET.ws) { try { NET.ws.close(); } catch (e) {} }
    const ws = new WebSocket(RELAY + '?room=' + encodeURIComponent(code));
    NET = { ws, code, myIndex: isHost ? 0 : 1, isHost, peerSeen: false };
    if (isHost) {
      // host starts a fresh game as PLAYER 1 and broadcasts it; the URL carries the code
      S.scenario.firstPlayer = 0;
      S = createGame(S.enabled, S.scenario, levelId);
      S.net = NET;
      history.replaceState(null, '', '#room=' + code);
      dlog(S, `ACTION net=host room=${code}`);
      document.getElementById('hostcode').textContent = code;
      netStatus('hosting ' + code + ' — share the code, or copy this page\'s link (#room=' + code + ')');
    } else {
      S.net = NET;
      dlog(S, `ACTION net=join room=${code}`);
      document.getElementById('hostcode').textContent = '';
      netStatus('joining ' + code + ' — waiting for host…');
    }
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ t: 'hi', from: NET.myIndex }));
      if (isHost) ws.send(JSON.stringify({ t: 'public', on: !!document.getElementById('roompublic').checked }));
      render(); // host: broadcasts the initial game state; joiner: just marks status
    });
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'hi') { NET.peerSeen = true; netStatus('opponent connected — room ' + NET.code); dlog(S, 'ACTION net=peer connected'); netPost('peer', {}); return; }
      if (m.t === 'state' && m.blob && m.blob.snap) {
        NET.peerSeen = true;
        applyingRemote = true;
        try {
          applySave(m.blob);
          S.net = NET;
          dlog(S, 'ACTION net=received state');
          netPost('recv', { bytes: ev.data.length });
          netStatus('connected — room ' + NET.code);
          render();
        } finally {
          applyingRemote = false; // never stay stuck: a throw here would freeze syncing
        }
      }
    });
    ws.addEventListener('close', () => { netStatus('disconnected'); document.getElementById('hostcode').textContent = ''; dlog(S, 'ACTION net=disconnected'); });
    ws.addEventListener('error', () => { netStatus('connection error'); });
    render();
  }

  const onlineChk = document.getElementById('online');
  const netrow = document.getElementById('netrow');
  const roomcode = document.getElementById('roomcode');
  onlineChk.addEventListener('change', () => {
    netrow.hidden = !onlineChk.checked;
    dlog(S, `ACTION checkbox online=${onlineChk.checked}`);
    render();
  });
  document.getElementById('btn-host').addEventListener('click', () => {
    let code = '';
    while (code.length < 5) code += Math.random().toString(36).replace(/[^a-z0-9]/g, '');
    netConnect(code.slice(0, 5).toUpperCase(), true);
  });
  document.getElementById('btn-join').addEventListener('click', () => {
    if (roomcode.value.trim()) netConnect(roomcode.value.trim(), false);
  });
  document.getElementById('btn-list').addEventListener('click', async () => {
    const el = document.getElementById('roomlist');
    el.innerHTML = '';
    try {
      const r = await fetch('https://baba-relay.eightyx.workers.dev/?list=1');
      const list = await r.json();
      if (!Array.isArray(list) || !list.length) { el.textContent = '(no public rooms right now)'; return; }
      for (const c of list) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = c; b.title = 'join public room ' + c;
        b.addEventListener('click', () => netConnect(c, false));
        el.appendChild(b);
      }
    } catch (e) { netStatus('could not fetch the room list'); }
  });
  // opening the page with #room=CODE pre-fills the join UI
  const hm = (location.hash || '').match(/room=([A-Za-z0-9]+)/);
  if (hm) { onlineChk.checked = true; netrow.hidden = false; roomcode.value = hm[1].toUpperCase(); }
  if (new URLSearchParams(location.search).get('net') === '1') { onlineChk.checked = true; netrow.hidden = false; } // ?net=1 for embedded/lobby use

  render();
}
