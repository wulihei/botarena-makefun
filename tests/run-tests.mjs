// run-tests.mjs — automated self-tests for the BotArena engine.
// Run: node tests/run-tests.mjs   (exit code 1 on any failure)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { console };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const file of ['duel-engine.js', 'bots.js', 'leaderboard.js', 'version-compare.js', 'log-io.js']) {
  vm.runInContext(readFileSync(join(root, 'game/src', file), 'utf8'), sandbox, { filename: file });
}
const { engine, bots, leaderboard, versionCompare, logIo } = sandbox.BotArena;

let passed = 0, failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}
function eq(name, a, b) { check(name, a === b, JSON.stringify(a) + ' !== ' + JSON.stringify(b)); }

console.log('Determinism');
{
  const a = engine.runDuel('arena-2026', bots.botById('taktik-v2'), bots.botById('marge-v1'));
  const b = engine.runDuel('arena-2026', bots.botById('taktik-v2'), bots.botById('marge-v1'));
  eq('same seed + bots -> identical log JSON', JSON.stringify(a), JSON.stringify(b));
  eq('same seed + bots -> identical hash', a.hash, b.hash);
  const c = engine.runDuel('arena-2027', bots.botById('taktik-v2'), bots.botById('marge-v1'));
  check('different seed -> different orders', JSON.stringify(a.orders) !== JSON.stringify(c.orders));
  eq('hash recomputes from log', engine.duelLogHash(a), a.hash);
}

console.log('Rules');
{
  const orders = engine.ordersFromSeed('rules');
  eq('exactly 30 orders', orders.length, 30);
  check('sizes within 1..5', orders.every(o => o.size >= 1 && o.size <= 5));
  check('ceilings within 8..28', orders.every(o => o.ceiling >= 8 && o.ceiling <= 28));

  let allOk = true, detail = '';
  for (const seed of ['s1', 's2', 's3', 'league-1', 'x'.repeat(40)]) {
    for (const botA of bots.BOTS) for (const botB of bots.BOTS) {
      const log = engine.runDuel(seed, botA, botB);
      if (log.playings.length !== 2) { allOk = false; detail = 'playings'; }
      // seats swapped between playings
      if (log.playings[0].seats[0] !== botA.id || log.playings[1].seats[0] !== botB.id) { allOk = false; detail = 'seat swap'; }
      for (const playing of log.playings) {
        if (playing.entries.length !== 30) { allOk = false; detail = 'entries'; }
        let cap = [24, 24], score = [0, 0];
        for (const e of playing.entries) {
          for (let seat = 0; seat < 2; seat++) {
            const judged = engine.judgeBid(e.bids[seat], { size: e.size, ceiling: e.ceiling }, cap[seat]);
            if (judged.valid !== e.bidValid[seat]) { allOk = false; detail = 'validity mismatch'; }
            if (e.bidValid[seat] && !(e.bids[seat] > e.cost && e.bids[seat] <= e.ceiling)) { allOk = false; detail = 'valid bid out of range'; }
          }
          const valid = [0, 1].filter(s => e.bidValid[s]);
          let expectedWinner = null;
          if (valid.length === 2) expectedWinner = e.bids[0] === e.bids[1] ? engine.PRIORITY_SEAT : (e.bids[0] < e.bids[1] ? 0 : 1);
          else if (valid.length === 1) expectedWinner = valid[0];
          if (e.winnerSeat !== expectedWinner) { allOk = false; detail = 'winner mismatch'; }
          if (e.winnerSeat !== null) {
            if (e.profit !== e.bids[e.winnerSeat] - e.cost) { allOk = false; detail = 'profit'; }
            cap[e.winnerSeat] -= e.size;
            score[e.winnerSeat] += e.profit;
          } else if (e.profit !== 0) { allOk = false; detail = 'unfilled profit'; }
          if (cap[0] < 0 || cap[1] < 0) { allOk = false; detail = 'negative capacity'; }
          if (e.capacityAfter[0] !== cap[0] || e.capacityAfter[1] !== cap[1]) { allOk = false; detail = 'capacityAfter'; }
          if (e.scoreAfter[0] !== score[0] || e.scoreAfter[1] !== score[1]) { allOk = false; detail = 'scoreAfter'; }
        }
        if (playing.score[0] !== score[0] || playing.score[1] !== score[1]) { allOk = false; detail = 'playing score'; }
      }
      if (log.totals.a !== log.playings[0].score[0] + log.playings[1].score[1]) { allOk = false; detail = 'totals a'; }
      if (log.totals.b !== log.playings[0].score[1] + log.playings[1].score[0]) { allOk = false; detail = 'totals b'; }
      const expectedWinner = log.totals.a > log.totals.b ? botA.id : log.totals.b > log.totals.a ? botB.id : null;
      if (log.winner !== expectedWinner) { allOk = false; detail = 'duel winner'; }
    }
  }
  check('all bot pairs x seeds obey every rule', allOk, detail);

  // Tie goes to the fixed priority seat; unprofitable order goes to nobody.
  const tieBot = { id: 'tie', bid: () => 10 };
  const tieLog = engine.runPlaying([{ index: 0, size: 1, ceiling: 20 }], [tieBot, tieBot]);
  eq('equal valid bids -> priority seat wins', tieLog.entries[0].winnerSeat, engine.PRIORITY_SEAT);
  const passBot = { id: 'pass', bid: () => null };
  const nobody = engine.runPlaying([{ index: 0, size: 5, ceiling: 8 }], [passBot, passBot]);
  eq('no valid bid -> nobody wins', nobody.entries[0].winnerSeat, null);
  eq('bid at cost is invalid', engine.judgeBid(9, { size: 3, ceiling: 20 }, 24).valid, false);
  eq('bid above ceiling is invalid', engine.judgeBid(21, { size: 3, ceiling: 20 }, 24).valid, false);
  eq('bid without capacity is invalid', engine.judgeBid(10, { size: 3, ceiling: 20 }, 2).valid, false);
}

console.log('Bots');
{
  check('at least 4 built-in bots', bots.BOTS.length >= 4, String(bots.BOTS.length));
  const view = { order: { size: 3, ceiling: 20 }, cost: 9, costPerUnit: 3, myCapacity: 24, seat: 0, orderIndex: 5, ordersRemaining: 25 };
  for (const bot of bots.BOTS) {
    const bids = new Set(Array.from({ length: 20 }, () => bot.bid({ ...view, order: { ...view.order } })));
    eq(bot.id + ' is deterministic on the same view', bids.size, 1);
    const bid = [...bids][0];
    check(bot.id + ' bid is valid or pass', bid === null || engine.judgeBid(bid, view.order, view.myCapacity).valid);
  }
  check('two families have two versions', bots.familiesWithVersions().length >= 2);
}

console.log('Leaderboard');
{
  const league = leaderboard.runRoundRobin(bots.BOTS, leaderboard.LEAGUE_SEEDS);
  const pairs = bots.BOTS.length * (bots.BOTS.length - 1) / 2;
  eq('every pair duels on every seed', league.duels.length, pairs * leaderboard.LEAGUE_SEEDS.length);
  for (const row of league.rows) {
    eq(row.bot.id + ' played count', row.played, (bots.BOTS.length - 1) * leaderboard.LEAGUE_SEEDS.length);
    eq(row.bot.id + ' W+D+L = played', row.wins + row.draws + row.losses, row.played);
    eq(row.bot.id + ' league points = 3W + D', row.leaguePoints, row.wins * 3 + row.draws);
    check(row.bot.id + ' average score consistent', Math.abs(row.averageScore - row.totalScore / row.played) < 1e-9);
  }
  const sorted = [...league.rows].sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageMargin - x.averageMargin);
  eq('rows sorted by league points', league.rows[0].bot.id, sorted[0].bot.id);
  const again = leaderboard.runRoundRobin(bots.BOTS, leaderboard.LEAGUE_SEEDS);
  eq('league is deterministic', JSON.stringify(again.rows.map(r => [r.bot.id, r.leaguePoints])),
    JSON.stringify(league.rows.map(r => [r.bot.id, r.leaguePoints])));
  console.log('  league: ' + league.rows.map(r => r.bot.name + ' ' + r.leaguePoints + 'pts').join(' · '));
}

console.log('Version comparison');
{
  const family = bots.familiesWithVersions().find(f => f.family === 'Taktik');
  const [botX, botY] = [family.versions[0], family.versions[1]];
  const opponents = bots.BOTS.filter(b => b.family !== 'Taktik').slice(0, 3);
  const seeds = ['version-1', 'version-2', 'version-3'];
  const cmp = versionCompare.compareVersions(botX, botY, opponents, seeds);
  eq('3 opponents x 3 seeds = 9 matches', cmp.matches.length, 9);
  eq('score delta consistent', cmp.summary.scoreDelta, cmp.summary.y.totalScore - cmp.summary.x.totalScore);
  let recount = 0, changedOk = true;
  for (const match of cmp.matches) {
    // Independently recount changed orders from the two logs.
    for (let p = 0; p < 2; p++) for (let i = 0; i < 30; i++) {
      const ox = versionCompare.outcomeFor(match.logX.playings[p].entries[i], botX.id);
      const oy = versionCompare.outcomeFor(match.logY.playings[p].entries[i], botY.id);
      if (ox.result !== oy.result || ox.profit !== oy.profit) recount++;
    }
    for (const c of match.changed) {
      const ox = versionCompare.outcomeFor(match.logX.playings[c.playing - 1].entries[c.orderIndex], botX.id);
      const oy = versionCompare.outcomeFor(match.logY.playings[c.playing - 1].entries[c.orderIndex], botY.id);
      if (ox.result !== c.before.result || oy.result !== c.after.result) changedOk = false;
      if (ox.result === oy.result && ox.profit === oy.profit) changedOk = false;
    }
    eq('same seed for both versions vs ' + match.opponent.id, match.logX.seed, match.logY.seed);
    check('same orders for both versions', JSON.stringify(match.logX.orders) === JSON.stringify(match.logY.orders));
  }
  eq('changed-order count recounts exactly', cmp.summary.changedOrderCount, recount);
  check('every listed change really changed', changedOk);
  console.log('  Taktik v1->v2 delta: ' + cmp.summary.scoreDelta + 'c, changed orders: ' + recount);
}

console.log('Log export / import');
{
  const log = engine.runDuel('io-seed', bots.botById('sprint-v1'), bots.botById('zufall-fix-v1'));
  const text = logIo.exportDuelLog(log);
  const back = logIo.importDuelLog(text);
  eq('export -> import round-trips byte-identical', JSON.stringify(back), JSON.stringify(log));
  check('verifyDuelLog re-runs to the same log', logIo.verifyDuelLog(back).verified);
  let refused = false;
  try {
    const tampered = JSON.parse(text);
    tampered.totals.a += 100;
    logIo.importDuelLog(JSON.stringify(tampered));
  } catch { refused = true; }
  check('tampered log is refused (hash mismatch)', refused);
  refused = false;
  try { logIo.importDuelLog('{"format":"nope"}'); } catch { refused = true; }
  check('foreign JSON is refused', refused);
  refused = false;
  try { logIo.importDuelLog('not json'); } catch { refused = true; }
  check('non-JSON is refused', refused);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
