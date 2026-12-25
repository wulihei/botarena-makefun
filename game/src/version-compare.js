// version-compare.js — bot version X vs version Y against the same three
// opponents on the same seeds, listing every order whose outcome changed.
(function (global) {
  'use strict';

  // Outcome of one order from the tested bot's point of view.
  function outcomeFor(entry, testedBotId) {
    if (entry.winnerBot === null) return { result: 'nobody', profit: 0 };
    if (entry.winnerBot === testedBotId) return { result: 'won', profit: entry.profit };
    return { result: 'lost', profit: 0 };
  }

  function changedOrders(logX, logY, botX, botY) {
    var changed = [];
    for (var p = 0; p < 2; p++) {
      for (var i = 0; i < logX.playings[p].entries.length; i++) {
        var ex = logX.playings[p].entries[i];
        var ey = logY.playings[p].entries[i];
        var ox = outcomeFor(ex, botX.id);
        var oy = outcomeFor(ey, botY.id);
        if (ox.result !== oy.result || ox.profit !== oy.profit) {
          changed.push({
            playing: p + 1,
            orderIndex: i,
            size: ex.size,
            ceiling: ex.ceiling,
            before: ox,
            after: oy
          });
        }
      }
    }
    return changed;
  }

  function compareVersions(botX, botY, opponents, seeds) {
    var engine = global.BotArena.engine;
    var matches = [];
    var summary = {
      x: { wins: 0, draws: 0, losses: 0, totalScore: 0 },
      y: { wins: 0, draws: 0, losses: 0, totalScore: 0 },
      changedOrderCount: 0
    };
    opponents.forEach(function (opponent) {
      seeds.forEach(function (seed) {
        var logX = engine.runDuel(seed, botX, opponent);
        var logY = engine.runDuel(seed, botY, opponent);
        var changed = changedOrders(logX, logY, botX, botY);
        summary.changedOrderCount += changed.length;
        [['x', logX, botX], ['y', logY, botY]].forEach(function (triple) {
          var side = summary[triple[0]], log = triple[1], bot = triple[2];
          side.totalScore += log.totals.a;
          if (log.winner === bot.id) side.wins++;
          else if (log.winner === null) side.draws++;
          else side.losses++;
        });
        matches.push({
          opponent: opponent, seed: seed, logX: logX, logY: logY, changed: changed
        });
      });
    });
    summary.scoreDelta = summary.y.totalScore - summary.x.totalScore;
    return { botX: botX, botY: botY, opponents: opponents, seeds: seeds, matches: matches, summary: summary };
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.versionCompare = {
    outcomeFor: outcomeFor,
    changedOrders: changedOrders,
    compareVersions: compareVersions
  };
})(typeof window !== 'undefined' ? window : globalThis);
