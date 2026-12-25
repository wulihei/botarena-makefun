// duel-engine.js — the deterministic sealed-bid duel engine.
// One order sequence (30 orders) is played twice with the seats swapped.
// Same seed + same two bots always produce the identical duel log.
(function (global) {
  'use strict';

  var ORDERS_PER_DUEL = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3; // cents per capacity unit
  var PRIORITY_SEAT = 0; // fixed: seat 0 wins equal valid bids

  // xmur3 string hash -> seed for mulberry32. Pure integer math, so every
  // browser and Node produce the same stream for the same seed text.
  function hashSeedText(text) {
    var h = 1779033703 ^ text.length;
    for (var i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rngFromSeed(seed) {
    return mulberry32(hashSeedText(String(seed))());
  }

  // The 30 orders of a duel: size 1-5 capacity units, price ceiling 8-28 cents.
  function ordersFromSeed(seed) {
    var rng = rngFromSeed(seed);
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      orders.push({
        index: i,
        size: 1 + Math.floor(rng() * 5),
        ceiling: 8 + Math.floor(rng() * 21)
      });
    }
    return orders;
  }

  function orderCost(order) { return COST_PER_UNIT * order.size; }

  // Why a bid counts or not. A valid bid is an integer above cost, at or
  // under the ceiling, from a bot that still holds enough capacity.
  function judgeBid(bid, order, capacity) {
    if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
    if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer' };
    if (capacity < order.size) return { valid: false, reason: 'not enough capacity' };
    if (bid <= orderCost(order)) return { valid: false, reason: 'at or below cost (' + orderCost(order) + ')' };
    if (bid > order.ceiling) return { valid: false, reason: 'above the ceiling (' + order.ceiling + ')' };
    return { valid: true, reason: 'valid' };
  }

  // The visible state a bot may use: the order, its own remaining capacity,
  // its seat, and where the playing stands. The opponent's bid stays sealed.
  function botView(order, seat, capacity, orderIndex) {
    return {
      order: { size: order.size, ceiling: order.ceiling },
      costPerUnit: COST_PER_UNIT,
      cost: orderCost(order),
      myCapacity: capacity,
      seat: seat,
      orderIndex: orderIndex,
      ordersRemaining: ORDERS_PER_DUEL - orderIndex
    };
  }

  // One playing of the sequence: seatBots[0] sits in seat 0 (tie priority),
  // seatBots[1] in seat 1. Both start again from 24 capacity.
  function runPlaying(orders, seatBots) {
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var entries = [];
    for (var i = 0; i < orders.length; i++) {
      var order = orders[i];
      var bids = [null, null];
      var judged = [null, null];
      for (var seat = 0; seat < 2; seat++) {
        var raw = seatBots[seat].bid(botView(order, seat, capacity[seat], i));
        bids[seat] = (raw === undefined ? null : raw);
        judged[seat] = judgeBid(bids[seat], order, capacity[seat]);
      }
      var winnerSeat = null;
      if (judged[0].valid && judged[1].valid) {
        if (bids[0] < bids[1]) winnerSeat = 0;
        else if (bids[1] < bids[0]) winnerSeat = 1;
        else winnerSeat = PRIORITY_SEAT; // equal bids: fixed seat priority
      } else if (judged[0].valid) winnerSeat = 0;
      else if (judged[1].valid) winnerSeat = 1;

      var profit = 0;
      if (winnerSeat !== null) {
        profit = bids[winnerSeat] - orderCost(order);
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
      }
      entries.push({
        orderIndex: i,
        size: order.size,
        ceiling: order.ceiling,
        cost: orderCost(order),
        bids: bids,
        bidValid: [judged[0].valid, judged[1].valid],
        bidReasons: [judged[0].reason, judged[1].reason],
        winnerSeat: winnerSeat,
        winnerBot: winnerSeat === null ? null : seatBots[winnerSeat].id,
        profit: profit,
        capacityAfter: [capacity[0], capacity[1]],
        scoreAfter: [score[0], score[1]]
      });
    }
    return {
      seats: [seatBots[0].id, seatBots[1].id],
      entries: entries,
      score: score,
      capacityLeft: capacity
    };
  }

  // A full duel: the same 30 orders twice, seats swapped, totals decide.
  function runDuel(seed, botA, botB) {
    var orders = ordersFromSeed(seed);
    var first = runPlaying(orders, [botA, botB]);
    var second = runPlaying(orders, [botB, botA]);
    var totals = {
      a: first.score[0] + second.score[1],
      b: first.score[1] + second.score[0]
    };
    var winner = totals.a > totals.b ? botA.id : (totals.b > totals.a ? botB.id : null);
    var log = {
      format: 'botarena/duel-log/v1',
      seed: String(seed),
      bots: { a: botA.id, b: botB.id },
      prioritySeat: PRIORITY_SEAT,
      rules: {
        orders: ORDERS_PER_DUEL,
        startCapacity: START_CAPACITY,
        costPerUnit: COST_PER_UNIT
      },
      orders: orders,
      playings: [first, second],
      totals: totals,
      winner: winner,
      result: winner === null ? 'draw' : 'win'
    };
    log.hash = duelLogHash(log);
    return log;
  }

  // cyrb53 over the canonical JSON of the log (hash field excluded).
  function duelLogHash(log) {
    var copy = {};
    Object.keys(log).forEach(function (k) { if (k !== 'hash') copy[k] = log[k]; });
    var text = JSON.stringify(copy);
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    var hex = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    return hex.slice(0, 12);
  }

  // Plain-language reason one order ended the way it did (replay screen).
  function explainOrder(entry, seatNames) {
    var names = seatNames || ['Seat 0', 'Seat 1'];
    function bidText(seat) {
      if (entry.bids[seat] === null) return names[seat] + ' passed';
      return names[seat] + ' bid ' + entry.bids[seat] + 'c' +
        (entry.bidValid[seat] ? '' : ' (invalid: ' + entry.bidReasons[seat] + ')');
    }
    var head = bidText(0) + '; ' + bidText(1) + '. ';
    if (entry.winnerSeat === null) {
      return head + 'No valid bid, so the order goes to nobody and no capacity is spent.';
    }
    var w = entry.winnerSeat, l = 1 - w;
    var why;
    if (!entry.bidValid[l]) why = 'the only valid bid wins';
    else if (entry.bids[0] === entry.bids[1]) why = 'equal bids, and seat ' + PRIORITY_SEAT + ' has fixed priority';
    else why = 'the lowest valid bid wins the sealed auction';
    return head + names[w] + ' takes it because ' + why + ': pays ' + entry.size +
      ' capacity, cost ' + entry.cost + 'c, profit ' + entry.profit + 'c.';
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.engine = {
    ORDERS_PER_DUEL: ORDERS_PER_DUEL,
    START_CAPACITY: START_CAPACITY,
    COST_PER_UNIT: COST_PER_UNIT,
    PRIORITY_SEAT: PRIORITY_SEAT,
    ordersFromSeed: ordersFromSeed,
    orderCost: orderCost,
    judgeBid: judgeBid,
    botView: botView,
    runPlaying: runPlaying,
    runDuel: runDuel,
    duelLogHash: duelLogHash,
    explainOrder: explainOrder
  };
})(typeof window !== 'undefined' ? window : globalThis);
