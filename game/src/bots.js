// bots.js — the built-in deterministic bots and the bot interface.
//
// Bot interface: a bot is { id, name, family, version, blurb, bid(view) }.
// bid(view) returns an integer bid in cents, or null to pass. The view is
// the visible state only: { order: {size, ceiling}, cost, costPerUnit,
// myCapacity, seat, orderIndex, ordersRemaining }. Bots must be
// deterministic: the same view must always give the same bid.
(function (global) {
  'use strict';

  // Shared guard rails: never bid when the order cannot be served or cannot
  // pay above cost; clamp every bid into (cost, ceiling].
  function clampBid(view, wanted) {
    if (view.myCapacity < view.order.size) return null;
    if (view.order.ceiling <= view.cost) return null;
    var bid = Math.round(wanted);
    if (bid <= view.cost) bid = view.cost + 1;
    if (bid > view.order.ceiling) bid = view.order.ceiling;
    return bid;
  }

  function fractionBid(view, fraction) {
    return clampBid(view, view.cost + fraction * (view.order.ceiling - view.cost));
  }

  // Sprint: volume first. Bids one cent above cost and takes almost every
  // order it can still serve; wins often, earns thin margins, runs dry late.
  var sprint = {
    id: 'sprint-v1', name: 'Sprint', family: 'Sprint', version: 'v1',
    blurb: 'Lowest possible bid (cost + 1). Wins volume, earns thin margins.',
    bid: function (view) { return clampBid(view, view.cost + 1); }
  };

  // Marge: margin first. Bids near the ceiling and only wins when the
  // opponent passes or overbids; few orders, fat profit each.
  function margeBot(version, fraction) {
    return {
      id: 'marge-' + version, name: 'Marge ' + version, family: 'Marge', version: version,
      blurb: 'Bids at ' + Math.round(fraction * 100) + '% of the headroom above cost. Few wins, fat margins.',
      bid: function (view) { return fractionBid(view, fraction); }
    };
  }

  // Taktik: adaptive. Compares remaining capacity with the orders still to
  // come: capacity-rich phases bid low to convert stock into points,
  // capacity-poor phases bid high or pass thin orders to protect the rest.
  function taktikV1(view) {
    var expectedDemand = view.ordersRemaining * 2.2; // average order is ~3 units, not all winnable
    var pressure = view.myCapacity / Math.max(1, expectedDemand); // >1 rich, <1 scarce
    if (pressure < 0.35 && view.order.ceiling - view.cost <= 3) return null;
    var fraction = pressure > 0.9 ? 0.08 : pressure > 0.6 ? 0.3 : pressure > 0.4 ? 0.55 : 0.8;
    return fractionBid(view, fraction);
  }

  // Taktik v2 adds margin-per-capacity: an order is only worth scarce
  // capacity when its headroom per unit beats what later orders may offer.
  function taktikV2(view) {
    var headroom = view.order.ceiling - view.cost;
    if (headroom <= 0 || view.myCapacity < view.order.size) return null;
    var marginPerUnit = headroom / view.order.size;
    var expectedDemand = view.ordersRemaining * 2.2;
    var pressure = view.myCapacity / Math.max(1, expectedDemand);
    if (pressure < 0.45 && marginPerUnit < 2.2) return null; // save capacity for better orders
    if (pressure < 0.25 && marginPerUnit < 3.5) return null;
    var base = pressure > 0.9 ? 0.05 : pressure > 0.65 ? 0.22 : pressure > 0.45 ? 0.45 : 0.7;
    var sweetener = marginPerUnit >= 4 ? -0.08 : 0; // rich orders are worth bidding keener for
    return fractionBid(view, Math.max(0.03, base + sweetener));
  }

  var taktik1 = {
    id: 'taktik-v1', name: 'Taktik v1', family: 'Taktik', version: 'v1',
    blurb: 'Adapts to remaining capacity vs remaining orders: rich bids low, scarce bids high.',
    bid: taktikV1
  };
  var taktik2 = {
    id: 'taktik-v2', name: 'Taktik v2', family: 'Taktik', version: 'v2',
    blurb: 'Taktik plus margin-per-capacity: passes thin orders when capacity is scarce.',
    bid: taktikV2
  };

  // Zufall-fix: seeded pseudo-random. The "random" fraction is a pure hash
  // of the visible state, so replays reproduce it exactly.
  function zufallBid(view) {
    var text = [view.orderIndex, view.order.size, view.order.ceiling, view.myCapacity, view.seat].join(':');
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    var fraction = 0.05 + ((h >>> 0) % 1000) / 1000 * 0.9;
    return fractionBid(view, fraction);
  }

  var zufall = {
    id: 'zufall-fix-v1', name: 'Zufall-fix', family: 'Zufall-fix', version: 'v1',
    blurb: 'Seeded pseudo-random fraction of the headroom. Deterministic, unreadable.',
    bid: zufallBid
  };

  var BOTS = [sprint, margeBot('v1', 0.85), margeBot('v2', 0.68), taktik1, taktik2, zufall];

  function botById(id) {
    for (var i = 0; i < BOTS.length; i++) if (BOTS[i].id === id) return BOTS[i];
    return null;
  }

  function familiesWithVersions() {
    var byFamily = {};
    BOTS.forEach(function (bot) {
      byFamily[bot.family] = byFamily[bot.family] || [];
      byFamily[bot.family].push(bot);
    });
    return Object.keys(byFamily)
      .filter(function (family) { return byFamily[family].length >= 2; })
      .map(function (family) { return { family: family, versions: byFamily[family] }; });
  }

  global.BotArena = global.BotArena || {};
  global.BotArena.bots = {
    BOTS: BOTS,
    botById: botById,
    familiesWithVersions: familiesWithVersions,
    clampBid: clampBid,
    fractionBid: fractionBid
  };
})(typeof window !== 'undefined' ? window : globalThis);
