// log-io.js — export and import of a complete duel log as JSON.
// Import validates the shape and recomputes the hash, so a tampered or
// truncated log is refused instead of replayed.
(function (global) {
  'use strict';

  function exportDuelLog(log) {
    return JSON.stringify(log, null, 2);
  }

  function fail(message) { throw new Error('Invalid duel log: ' + message); }

  function importDuelLog(text) {
    var log;
    try { log = JSON.parse(text); } catch (err) { fail('not JSON (' + err.message + ')'); }
    if (!log || typeof log !== 'object') fail('top level is not an object');
    if (log.format !== 'botarena/duel-log/v1') fail('format must be botarena/duel-log/v1');
    if (typeof log.seed !== 'string' || !log.seed) fail('seed missing');
    if (!log.bots || typeof log.bots.a !== 'string' || typeof log.bots.b !== 'string') fail('bots.a / bots.b missing');
    if (!Array.isArray(log.orders) || log.orders.length !== 30) fail('orders must hold exactly 30 orders');
    log.orders.forEach(function (order, i) {
      if (!Number.isInteger(order.size) || order.size < 1 || order.size > 5) fail('order ' + i + ' size out of range');
      if (!Number.isInteger(order.ceiling) || order.ceiling < 8 || order.ceiling > 28) fail('order ' + i + ' ceiling out of range');
    });
    if (!Array.isArray(log.playings) || log.playings.length !== 2) fail('playings must hold the two seatings');
    log.playings.forEach(function (playing, p) {
      if (!Array.isArray(playing.entries) || playing.entries.length !== 30) fail('playing ' + (p + 1) + ' must hold 30 entries');
    });
    if (!log.totals || !Number.isInteger(log.totals.a) || !Number.isInteger(log.totals.b)) fail('totals missing');
    var expected = global.BotArena.engine.duelLogHash(log);
    if (log.hash !== expected) fail('hash mismatch (log says ' + log.hash + ', recomputed ' + expected + ')');
    return log;
  }

  // Re-run the duel from its seed and check the imported log matches the
  // engine byte for byte. Only possible when both bots are built in.
  function verifyDuelLog(log) {
    var botA = global.BotArena.bots.botById(log.bots.a);
    var botB = global.BotArena.bots.botById(log.bots.b);
    if (!botA || !botB) return { verified: false, reason: 'unknown bot id, hash check only' };
    var rerun = global.BotArena.engine.runDuel(log.seed, botA, botB);
    return {
      verified: JSON.stringify(rerun) === JSON.stringify(log),
      reason: 're-ran seed "' + log.seed + '" with the built-in bots'
    };
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.logIo = {
    exportDuelLog: exportDuelLog,
    importDuelLog: importDuelLog,
    verifyDuelLog: verifyDuelLog
  };
})(typeof window !== 'undefined' ? window : globalThis);
