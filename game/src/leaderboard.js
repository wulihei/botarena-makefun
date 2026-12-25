// leaderboard.js — round-robin league over all built-in bots.
// Every pair duels on every league seed; each duel already plays the order
// sequence twice with seats swapped, so both seatings are covered.
(function (global) {
  'use strict';

  var LEAGUE_SEEDS = ['league-1', 'league-2', 'league-3', 'league-4', 'league-5'];

  function runRoundRobin(bots, seeds) {
    var engine = global.BotArena.engine;
    var table = {};
    bots.forEach(function (bot) {
      table[bot.id] = {
        bot: bot, played: 0, wins: 0, draws: 0, losses: 0,
        leaguePoints: 0, totalScore: 0, totalMargin: 0
      };
    });
    var duels = [];
    for (var i = 0; i < bots.length; i++) {
      for (var j = i + 1; j < bots.length; j++) {
        seeds.forEach(function (seed) {
          var log = engine.runDuel(seed, bots[i], bots[j]);
          duels.push(log);
          var a = table[bots[i].id], b = table[bots[j].id];
          a.played++; b.played++;
          a.totalScore += log.totals.a; b.totalScore += log.totals.b;
          a.totalMargin += log.totals.a - log.totals.b;
          b.totalMargin += log.totals.b - log.totals.a;
          if (log.winner === bots[i].id) { a.wins++; b.losses++; a.leaguePoints += 3; }
          else if (log.winner === bots[j].id) { b.wins++; a.losses++; b.leaguePoints += 3; }
          else { a.draws++; b.draws++; a.leaguePoints += 1; b.leaguePoints += 1; }
        });
      }
    }
    var rows = bots.map(function (bot) {
      var row = table[bot.id];
      row.averageScore = row.played ? row.totalScore / row.played : 0;
      row.averageMargin = row.played ? row.totalMargin / row.played : 0;
      return row;
    });
    rows.sort(function (x, y) {
      return y.leaguePoints - x.leaguePoints ||
        y.averageMargin - x.averageMargin ||
        y.averageScore - x.averageScore ||
        x.bot.id.localeCompare(y.bot.id);
    });
    return { seeds: seeds.slice(), rows: rows, duels: duels };
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.leaderboard = {
    LEAGUE_SEEDS: LEAGUE_SEEDS,
    runRoundRobin: runRoundRobin
  };
})(typeof window !== 'undefined' ? window : globalThis);
