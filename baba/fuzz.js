// Self-play fuzzer: plays N seeded random games across random modifier cards,
// resolving THIRSTY/CURIOUS prompts randomly, and checks invariants after every action.
// Usage: node fuzz.js [games=200] [seed=1]
const G = require('./game.js');

const GAMES = Number(process.argv[2] || 200);
const SEED0 = Number(process.argv[3] || 1);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MODS = G.MODIFIERS.map(m => m.id);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function randomLevel(rng) {
  const n = Math.floor(rng() * 3); // 0..2 cards
  const mods = [];
  const pool = MODS.slice();
  for (let i = 0; i < n; i++) mods.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  const dev = rng() < 0.15 ? 'd' : '';
  return dev + (mods.length ? 'm:' + mods.join(',') : '') || 'base';
}

function checkInvariants(S, ctx) {
  const errs = [];
  const ids = new Set();
  for (const e of S.entities) {
    if (ids.has(e.id)) errs.push(`duplicate entity id ${e.id}`);
    ids.add(e.id);
    const lim = e.fixed ? 5 : 4; // fixed margin tiles live at -1/5, objects on 0..4
    if (!(e.x >= -1 && e.x <= lim && e.y >= -1 && e.y <= lim)) errs.push(`entity ${e.id} out of range at ${e.x},${e.y}`);
    if (!e.fixed && (e.x < 0 || e.y < 0 || e.x > 4 || e.y > 4)) errs.push(`non-fixed entity ${e.id} off-board at ${e.x},${e.y}`);
  }
  for (const t of S.supply) if (!t.prop && !t.noun) errs.push('supply entry without prop/noun');
  if (S.history.length > 500) errs.push(`history too long: ${S.history.length}`);
  if (S.dlog && S.dlog.length > 500) errs.push(`dlog too long: ${S.dlog.length}`);
  if (!(S.turn >= 0 && S.turn < Math.max(1, S.numPlayers))) errs.push(`bad turn ${S.turn} (numPlayers=${S.numPlayers})`);
  if (!(S.actionsLeft >= 0 && S.actionsLeft <= 2)) errs.push(`bad actionsLeft ${S.actionsLeft}`);
  if (S.over && S.over.winner !== null && !(S.over.winner >= 0 && S.over.winner < 8)) errs.push(`bad winner ${S.over.winner}`); // winner rank may exceed numPlayers after a post-game player toggle
  if (errs.length) throw new Error(ctx + ': ' + errs.join('; '));
}

function playGame(seed) {
  const rng = mulberry32(seed);
  const level = randomLevel(rng);
  let S = G.createGame(undefined, undefined, level);
  S._thirstyChooser = () => null;  // defer ties -> exercise the pending path
  S._curiousChooser = () => null;
  const stats = { actions: 0, undos: 0, challenges: 0, resigns: 0, newGames: 0, ruleChanges: 0, ends: [], loops: 0, pendings: 0 };
  try {
    for (let step = 0; step < 400; step++) {
      checkInvariants(S, `seed=${seed} step=${step} level=${level}`);
      if (S.over || S.scenarioOver) {
        stats.ends.push(`${S.over ? 'winner=' + S.over.winner : 'scenarioOver'} (${S.over ? S.over.reason : ''})`);
        if (S.scenarioOver) break;
        if (rng() < 0.7) { S = G.newGame(S, S.level); stats.newGames++; continue; }
        break;
      }
      // resolve pending choices first (random pick)
      if (S._curiousPending && S._curiousPending.length) {
        const q = S._curiousPending[0];
        const ev = q.events[Math.floor(rng() * q.events.length)];
        G.pickCurious(S, q.eid, ev[1], ev[2]);
        stats.pendings++;
        continue;
      }
      if (S._thirstyPending && S._thirstyPending.length) {
        const q = S._thirstyPending[0];
        const o = q.options[Math.floor(rng() * q.options.length)];
        G.pickThirsty(S, q.eid, o[0], o[1]);
        stats.pendings++;
        continue;
      }
      const p = S.turn;
      const roll = rng();
      if (roll < 0.04 && G.undo(S)) { stats.undos++; continue; }
      if (roll < 0.05 && S.numPlayers === 2 && G.challenge(S, p)) { stats.challenges++; continue; }
      if (roll < 0.055 && G.resign(S, p)) { stats.resigns++; stats.ends.push('resign'); break; }
      if (roll < 0.06) { S = G.changeRules(S, randomLevel(rng)); stats.ruleChanges++; S._thirstyChooser = () => null; S._curiousChooser = () => null; continue; }
      if (roll < 0.075) { // toggle a character on/off mid-game (multi-player paths)
        const ci = Math.floor(rng() * 8);
        G.setEnabled(S, ci, !S.enabled[ci]);
        if (S.turn >= S.numPlayers) S.turn = 0;
        continue;
      }
      // move: pick one of your things + a direction (+ maybe pull)
      const yours = G.yourThings(S, p);
      if (!yours.length) break;
      const sel = yours[Math.floor(rng() * yours.length)];
      S.selectedId = sel.id;
      const [dx, dy] = DIRS[Math.floor(rng() * 4)];
      const pull = rng() < 0.3;
      let ok;
      if (G.propsOf(S, sel).FAST && rng() < 0.5) {
        const reach = G.fastReach(S, sel, dx, dy);
        if (reach.length) {
          const t = reach[Math.floor(rng() * reach.length)];
          ok = G.fastMoveTo(S, p, dx, dy, t[0], t[1]);
        } else ok = false;
      } else {
        // pull invariant: if the move succeeds with pull on and the cell behind had a
        // pullable thing, that thing must end up on the mover's origin cell
        const before = S.entities.map(e => ({ ...e }));
        const dlogMark = S.dlog.length;
        ok = G.moveSelected(S, p, dx, dy, pull);
        if (ok && pull && dlogMark < 450) { // skip when the log is near its 500 cap (slice would be empty)
          const mv = before.find(e => e.id === sel.id);
          const behindCell = before.filter(e => !e.fixed && e.x === mv.x - dx && e.y === mv.y - dy);
          if (behindCell.length) {
            const b0 = behindCell[0];
            const bp = G.propsOf(S, b0);
            const strong = G.propsOf(S, mv).STRONG;
            const pullable = !(bp.STOP && !strong) && !(bp.SCARED && !strong) && !((bp.SHUT && !bp.OPEN) && !strong) && !bp.WEAK;
            if (pullable) {
              // check the move-time log, not the final position (cascades may move it after)
              const pulled = S.dlog.slice(dlogMark).some(l => l.includes('kind=pull') && l.includes('#' + b0.id));
              if (!pulled) throw new Error(`seed=${seed} step=${step}: pull move but behind thing ${b0.type}#${b0.id} was not pulled (log: ${S.dlog.slice(dlogMark).join(' / ')})`);
            }
          }
        }
      }
      if (!ok && rng() < 0.5) {
        // place a random tile at a random legal target
        const targets = Array.from(G.placeTargets ? [] : []); // placeholder
        const tset = G.placeTargets(S, p);
        const keys = Array.from(tset);
        if (keys.length && S.supply.length) {
          const idx = Math.floor(rng() * S.supply.length);
          const [x, y] = keys[Math.floor(rng() * keys.length)].split(',').map(Number);
          G.place(S, p, idx, x, y);
        }
      }
      stats.actions++;
      if (S.over && /infinite loop/.test(S.over.reason || '')) stats.loops++;
    }
    checkInvariants(S, `seed=${seed} end level=${level}`);
    return { seed, level, stats, ok: true };
  } catch (e) {
    return { seed, level, ok: false, error: e.message, stack: e.stack.split('\n').slice(0, 4).join(' | ') };
  }
}

const results = [];
for (let i = 0; i < GAMES; i++) results.push(playGame(SEED0 + i));

const fails = results.filter(r => !r.ok);
const loopEnds = results.filter(r => r.ok && r.stats.loops > 0);
console.log(`played ${results.length} games`);
console.log(`failures: ${fails.length}, games ending in infinite-loop ruling: ${loopEnds.length}`);
for (const f of fails.slice(0, 10)) console.log('FAIL', JSON.stringify(f));
const dist = {};
for (const r of results) if (r.ok) dist[r.level] = (dist[r.level] || 0) + 1;
console.log('level distribution:', JSON.stringify(dist));
const tot = results.filter(r => r.ok).map(r => r.stats);
if (tot.length) {
  const sum = k => tot.reduce((a, s) => a + s[k], 0);
  console.log(`totals: actions=${sum('actions')} undos=${sum('undos')} challenges=${sum('challenges')} pendings=${sum('pendings')} newGames=${sum('newGames')} ruleChanges=${sum('ruleChanges')}`);
}
process.exit(fails.length ? 1 : 0);
