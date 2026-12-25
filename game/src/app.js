// app.js — the five BotArena screens, all driven by the real duel engine.
// Arena (live duel), Replay (step a finished duel from its seed),
// Leaderboard (round-robin), Versions (X vs Y), Developer (interface + log IO).
(function () {
  'use strict';
  var BA = window.BotArena;
  var engine = BA.engine, bots = BA.bots;

  function $(id) { return document.getElementById(id); }
  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function botName(id) { var b = bots.botById(id); return b ? b.name : id; }

  // ---- shared duel stage (arena + replay) -------------------------------
  // cursor = how many of the 60 orders (2 playings x 30) are revealed.
  function stageHtml(log, cursor, opts) {
    var playingIndex = cursor === 0 ? 0 : Math.min(1, Math.floor((cursor - 1) / 30));
    var playing = log.playings[playingIndex];
    var revealedInPlaying = Math.max(0, Math.min(30, cursor - playingIndex * 30));
    var entry = revealedInPlaying > 0 ? playing.entries[revealedInPlaying - 1] : null;
    var seatBotIds = playing.seats;
    var scores = entry ? entry.scoreAfter : [0, 0];
    var capacities = entry ? entry.capacityAfter : [engine.START_CAPACITY, engine.START_CAPACITY];
    var finished = cursor >= 60;

    function fighter(seat) {
      var side = seatBotIds[seat] === log.bots.a ? 'a' : 'b';
      var bidHtml = '<span class="hint">sealed bid…</span>';
      if (entry) {
        if (entry.bids[seat] === null) bidHtml = 'passed';
        else bidHtml = 'bid ' + entry.bids[seat] + 'c' +
          (entry.bidValid[seat] ? '' : ' <span class="invalid">invalid: ' + esc(entry.bidReasons[seat]) + '</span>');
        if (entry.winnerSeat === seat) bidHtml += ' · <strong>wins +' + entry.profit + 'c</strong>';
      }
      return '<div class="fighter ' + side + '">' +
        '<div class="seat">Seat ' + seat + (seat === engine.PRIORITY_SEAT ? ' · tie priority' : '') + '</div>' +
        '<div class="name">' + esc(botName(seatBotIds[seat])) + '</div>' +
        '<div class="score">' + scores[seat] + 'c</div>' +
        '<div class="bid">' + bidHtml + '</div>' +
        '<div class="capacity"><div class="bar"><div class="fill" style="width:' +
          (capacities[seat] / engine.START_CAPACITY * 100) + '%"></div></div>' +
        '<div class="cap-label">capacity ' + capacities[seat] + ' / ' + engine.START_CAPACITY + '</div></div>' +
        '</div>';
    }

    var orderHtml;
    if (!entry) {
      var first = log.orders[0];
      orderHtml = '<div class="order-title">Playing 1 of 2 · order 1 of 30 next</div>' +
        '<div class="order-main">Size ' + first.size + ' · ceiling ' + first.ceiling + 'c</div>' +
        '<div class="order-sub">cost ' + engine.orderCost(first) + 'c · press play or step</div>';
    } else {
      var verdict;
      if (entry.winnerSeat === null) verdict = 'No valid bid — order unfilled';
      else {
        var side = seatBotIds[entry.winnerSeat] === log.bots.a ? 'win-a' : 'win-b';
        verdict = '<span class="' + side + '">' + esc(botName(entry.winnerBot)) + '</span> wins the order, +' + entry.profit + 'c';
      }
      orderHtml = '<div class="order-title">Playing ' + (playingIndex + 1) + ' of 2 · order ' +
          (entry.orderIndex + 1) + ' of 30</div>' +
        '<div class="order-main">Size ' + entry.size + ' · ceiling ' + entry.ceiling + 'c</div>' +
        '<div class="order-sub">cost ' + entry.cost + 'c (' + engine.COST_PER_UNIT + 'c × ' + entry.size + ' units)</div>' +
        '<div class="verdict">' + verdict + '</div>' +
        (opts.explain ? '<p class="explain">' + esc(engine.explainOrder(entry, seatBotIds.map(botName))) + '</p>' : '');
    }

    var resultHtml = '';
    if (finished) {
      resultHtml = '<div class="card result-banner">' + (log.winner
        ? esc(botName(log.winner)) + ' wins the duel ' +
          Math.max(log.totals.a, log.totals.b) + 'c : ' + Math.min(log.totals.a, log.totals.b) + 'c'
        : '<span class="draw">Draw</span> ' + log.totals.a + 'c : ' + log.totals.b + 'c') + '</div>';
    } else if (cursor > 30) {
      resultHtml = '<div class="hint" style="text-align:center;margin-bottom:12px">Playing 1 totals: ' +
        esc(botName(log.bots.a)) + ' ' + log.playings[0].score[0] + 'c · ' +
        esc(botName(log.bots.b)) + ' ' + log.playings[0].score[1] + 'c — seats swapped for playing 2.</div>';
    }

    var rows = '';
    log.playings.forEach(function (p, pi) {
      p.entries.forEach(function (e) {
        var globalIndex = pi * 30 + e.orderIndex;
        if (globalIndex >= cursor) return;
        rows += '<tr' + (globalIndex === cursor - 1 ? ' class="current"' : '') + '>' +
          '<td>' + (pi + 1) + ' · #' + (e.orderIndex + 1) + '</td>' +
          '<td>' + e.size + '</td><td>' + e.ceiling + 'c</td><td>' + e.cost + 'c</td>' +
          '<td>' + (e.bids[0] === null ? 'pass' : e.bids[0] + 'c') + '</td>' +
          '<td>' + (e.bids[1] === null ? 'pass' : e.bids[1] + 'c') + '</td>' +
          '<td>' + (e.winnerBot ? esc(botName(e.winnerBot)) : '—') + '</td>' +
          '<td>' + (e.profit ? '+' + e.profit + 'c' : '0') + '</td>' +
          '<td>' + e.scoreAfter[0] + ' : ' + e.scoreAfter[1] + '</td></tr>';
      });
    });

    return '<div class="seed-banner">' +
        '<span class="label">Seed</span><span class="value">' + esc(log.seed) + '</span>' +
        '<span class="label">Log hash</span><span class="value hash">' + esc(log.hash) + '</span>' +
      '</div>' +
      '<div class="scoreboard">' + fighter(0) + '<div class="vs">VS</div>' + fighter(1) + '</div>' +
      '<div class="card order-card">' + orderHtml + '</div>' +
      '<div class="progress"><div class="fill" style="width:' + (cursor / 60 * 100) + '%"></div></div>' +
      resultHtml +
      (rows ? '<div class="card log-scroll"><table><thead><tr><th>Order</th><th>Size</th><th>Ceiling</th>' +
        '<th>Cost</th><th>' + esc(botName(seatBotIds[0])) + ' (seat 0)</th><th>' + esc(botName(seatBotIds[1])) +
        ' (seat 1)</th><th>Winner</th><th>Profit</th><th>Score</th></tr></thead><tbody>' + rows +
        '</tbody></table></div>' : '');
  }

  function transportHtml(prefix, cursor, playing) {
    return '<div class="transport">' +
      '<button id="' + prefix + '-back"' + (cursor === 0 ? ' disabled' : '') + '>◀ Step back</button>' +
      '<button id="' + prefix + '-play" class="primary">' + (playing ? '❚❚ Pause' : '▶ Play') + '</button>' +
      '<button id="' + prefix + '-step"' + (cursor >= 60 ? ' disabled' : '') + '>Step forward ▶</button>' +
      '<button id="' + prefix + '-restart">Restart</button>' +
      '<span class="hint">order ' + cursor + ' / 60</span></div>';
  }

  // A duel player: log + cursor + timer, rendered into a stage element.
  function makePlayer(stageId, prefix, explain) {
    var state = { log: null, cursor: 0, timer: null };
    function render() {
      $(stageId).innerHTML = stageHtml(state.log, state.cursor, { explain: explain }) +
        transportHtml(prefix, state.cursor, !!state.timer);
      $(prefix + '-back').onclick = function () { pause(); state.cursor = Math.max(0, state.cursor - 1); render(); };
      $(prefix + '-step').onclick = function () { pause(); state.cursor = Math.min(60, state.cursor + 1); render(); };
      $(prefix + '-restart').onclick = function () { pause(); state.cursor = 0; render(); };
      $(prefix + '-play').onclick = function () { state.timer ? pause() : play(); render(); };
    }
    function play() {
      if (state.cursor >= 60) state.cursor = 0;
      state.timer = setInterval(function () {
        state.cursor++;
        if (state.cursor >= 60) pause();
        render();
      }, 650);
    }
    function pause() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
    return {
      load: function (log, cursor) { pause(); state.log = log; state.cursor = cursor || 0; render(); },
      log: function () { return state.log; },
      pause: pause
    };
  }

  // ---- Arena -------------------------------------------------------------
  var arena = makePlayer('arena-stage', 'arena', false);
  function fillBotSelect(select, selectedId) {
    select.innerHTML = bots.BOTS.map(function (bot) {
      return '<option value="' + bot.id + '"' + (bot.id === selectedId ? ' selected' : '') + '>' +
        esc(bot.name) + '</option>';
    }).join('');
  }
  function newArenaDuel(cursor) {
    var botA = bots.botById($('arena-bot-a').value);
    var botB = bots.botById($('arena-bot-b').value);
    var seed = $('arena-seed').value.trim() || 'arena-2026';
    arena.load(engine.runDuel(seed, botA, botB), cursor || 0);
  }

  // ---- Replay ------------------------------------------------------------
  var replay = makePlayer('replay-stage', 'replay', true);
  function openReplay(cursor) {
    var botA = bots.botById($('replay-bot-a').value);
    var botB = bots.botById($('replay-bot-b').value);
    var seed = $('replay-seed').value.trim() || 'arena-2026';
    replay.load(engine.runDuel(seed, botA, botB), cursor || 0);
  }

  // ---- Leaderboard -------------------------------------------------------
  function renderLeague() {
    var league = BA.leaderboard.runRoundRobin(bots.BOTS, BA.leaderboard.LEAGUE_SEEDS);
    $('league-note').textContent = bots.BOTS.length + ' bots · every pair on seeds ' +
      league.seeds.join(', ') + ' · each duel plays both seatings · win 3 pts, draw 1 pt.';
    var rows = league.rows.map(function (row, i) {
      return '<tr' + (i === 0 ? ' class="champion"' : '') + '><td>' + (i + 1) + '. ' + esc(row.bot.name) +
        '</td><td>' + row.played + '</td><td>' + row.wins + '</td><td>' + row.draws + '</td><td>' + row.losses +
        '</td><td>' + row.leaguePoints + '</td><td>' + row.averageScore.toFixed(1) + 'c</td><td>' +
        (row.averageMargin >= 0 ? '+' : '') + row.averageMargin.toFixed(1) + 'c</td></tr>';
    }).join('');
    $('leaderboard-stage').innerHTML =
      '<div class="card"><table><thead><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>' +
      '<th>League pts</th><th>Avg score</th><th>Avg margin</th></tr></thead><tbody>' + rows +
      '</tbody></table><p class="hint">' + league.duels.length + ' duels computed live by the engine — ' +
      'change a bot in bots.js and re-run to see the table move.</p></div>';
  }

  // ---- Version comparison ------------------------------------------------
  function renderVersions() {
    var familyName = $('version-family').value;
    var family = bots.familiesWithVersions().filter(function (f) { return f.family === familyName; })[0];
    if (!family) return;
    var botX = family.versions[0], botY = family.versions[family.versions.length - 1];
    var opponents = bots.BOTS.filter(function (b) { return b.family !== familyName; }).slice(0, 3);
    var base = $('version-seed').value.trim() || 'version';
    var seeds = [base + '-1', base + '-2', base + '-3'];
    var cmp = BA.versionCompare.compareVersions(botX, botY, opponents, seeds);
    var s = cmp.summary;
    var delta = s.scoreDelta;
    var html = '<div class="card"><div class="result-banner">' + esc(botX.name) + ' → ' + esc(botY.name) +
      ': <span class="' + (delta >= 0 ? 'delta-pos' : 'delta-neg') + '">' + (delta >= 0 ? '+' : '') + delta +
      'c</span> total over ' + cmp.matches.length + ' duels</div>' +
      '<table><thead><tr><th>Version</th><th>W</th><th>D</th><th>L</th><th>Total score</th></tr></thead><tbody>' +
      '<tr><td>' + esc(botX.name) + ' (old)</td><td>' + s.x.wins + '</td><td>' + s.x.draws + '</td><td>' + s.x.losses + '</td><td>' + s.x.totalScore + 'c</td></tr>' +
      '<tr><td>' + esc(botY.name) + ' (new)</td><td>' + s.y.wins + '</td><td>' + s.y.draws + '</td><td>' + s.y.losses + '</td><td>' + s.y.totalScore + 'c</td></tr>' +
      '</tbody></table><p class="hint">Same three opponents (' + opponents.map(function (o) { return esc(o.name); }).join(', ') +
      '), same seeds (' + seeds.join(', ') + '). ' + s.changedOrderCount + ' orders changed outcome:</p></div>';

    cmp.matches.forEach(function (match) {
      html += '<div class="card"><strong>vs ' + esc(match.opponent.name) + ' · seed ' + esc(match.seed) +
        '</strong> <span class="hint">' + esc(botX.name) + ' ' + match.logX.totals.a + 'c : ' + match.logX.totals.b +
        'c → ' + esc(botY.name) + ' ' + match.logY.totals.a + 'c : ' + match.logY.totals.b + 'c</span>';
      if (!match.changed.length) html += '<p class="hint">No order changed outcome.</p>';
      else {
        html += '<table><thead><tr><th>Playing · order</th><th>Size</th><th>Ceiling</th><th>' +
          esc(botX.name) + '</th><th>' + esc(botY.name) + '</th></tr></thead><tbody>' +
          match.changed.map(function (c) {
            function out(o) { return o.result + (o.profit ? ' +' + o.profit + 'c' : ''); }
            return '<tr><td>' + c.playing + ' · #' + (c.orderIndex + 1) + '</td><td>' + c.size +
              '</td><td>' + c.ceiling + 'c</td><td>' + out(c.before) + '</td><td>' + out(c.after) + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
      html += '</div>';
    });
    $('versions-stage').innerHTML = html;
  }

  // ---- Developer: log export / import ------------------------------------
  function setLogStatus(text, ok) {
    var el = $('log-status');
    el.textContent = text;
    el.className = 'status ' + (ok ? 'ok' : 'err');
  }
  function wireDeveloper() {
    $('dev-bot-list').innerHTML = bots.BOTS.map(function (bot) {
      return '<li><strong>' + esc(bot.name) + '</strong> <span class="hint">(' + bot.id + ')</span> — ' + esc(bot.blurb) + '</li>';
    }).join('');
    $('log-export').onclick = function () {
      $('log-text').value = BA.logIo.exportDuelLog(arena.log());
      setLogStatus('Exported the current arena duel (seed ' + arena.log().seed + ', hash ' + arena.log().hash + ').', true);
    };
    $('log-download').onclick = function () {
      if (!$('log-text').value) $('log-export').click();
      var blob = new Blob([$('log-text').value], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'botarena-duel-' + arena.log().seed + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    };
    $('log-import').onclick = function () {
      try {
        var log = BA.logIo.importDuelLog($('log-text').value);
        var check = BA.logIo.verifyDuelLog(log);
        $('replay-bot-a').value = log.bots.a;
        $('replay-bot-b').value = log.bots.b;
        $('replay-seed').value = log.seed;
        replay.load(log, 60);
        setLogStatus('Imported and hash-verified. ' + (check.verified
          ? 'Re-running the seed reproduces this log exactly. It is loaded in Replay.'
          : 'Note: ' + check.reason + '.'), true);
      } catch (err) {
        setLogStatus(err.message, false);
      }
    };
    $('log-file').onchange = function () {
      var file = $('log-file').files[0];
      if (!file) return;
      file.text().then(function (text) { $('log-text').value = text; $('log-import').click(); });
    };
  }

  // ---- Tabs + init ---------------------------------------------------------
  function showScreen(name) {
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.dataset.screen === name);
    });
    document.querySelectorAll('.screen').forEach(function (screen) {
      screen.classList.toggle('active', screen.id === 'screen-' + name);
    });
    if (name !== 'arena') arena.pause();
    if (name !== 'replay') replay.pause();
  }

  function init() {
    fillBotSelect($('arena-bot-a'), 'taktik-v2');
    fillBotSelect($('arena-bot-b'), 'marge-v1');
    fillBotSelect($('replay-bot-a'), 'taktik-v2');
    fillBotSelect($('replay-bot-b'), 'marge-v1');
    $('version-family').innerHTML = bots.familiesWithVersions().map(function (f) {
      return '<option value="' + esc(f.family) + '"' + (f.family === 'Taktik' ? ' selected' : '') + '>' + esc(f.family) + ' (' +
        f.versions.map(function (v) { return v.version; }).join(' → ') + ')</option>';
    }).join('');
    $('arena-new').onclick = function () { newArenaDuel(0); };
    $('replay-open').onclick = function () { openReplay(0); };
    $('league-run').onclick = renderLeague;
    $('version-run').onclick = renderVersions;
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.onclick = function () { showScreen(tab.dataset.screen); };
    });
    wireDeveloper();
    newArenaDuel(0);
    openReplay(0);
    renderLeague();
    renderVersions();

    // Screenshot / deep-link states: ?shot=arena|replay|leaderboard|versions
    var shot = new URLSearchParams(location.search).get('shot');
    if (shot === 'arena') { newArenaDuel(16); showScreen('arena'); }
    else if (shot === 'replay') { openReplay(43); showScreen('replay'); }
    else if (shot === 'leaderboard') showScreen('leaderboard');
    else if (shot === 'versions') showScreen('versions');
    else if (shot === 'developer') showScreen('developer');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
