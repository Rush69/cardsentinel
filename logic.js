// CardSentinel — pure guard logic (sandbox). No real card, no Vibed API call.
(function (root) {
  'use strict';
  var VERSION = 'v6';
  var CATEGORIES = ['API credits', 'SaaS tool', 'Gambling site', 'Other'];
  var MAX_AMOUNT = 10000;        // per-request / per-limit cap (USD)
  var MAX_BALANCE = 100000;      // sample balance cap (USD)
  var MAX_LEDGER_ROWS = 500;
  var MAX_HISTORY_COUNT = 100000;

  function cents(n) { return Math.round(Number(n) * 100); }
  function fromCents(c) { return Math.round(Number(c)) / 100; }
  function fmt(n) {
    var v = Number(n);
    if (!isFinite(v)) return '—';
    var c = cents(v); // round first: fmt(-0.001) is $0.00, never -$0.00
    var s = (Math.abs(c) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (c < 0 ? '-$' : '$') + s;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Strict amount parse: returns dollars (2dp) or null.
  function parseAmount(raw) {
    if (typeof raw === 'number') raw = String(raw);
    if (typeof raw !== 'string') return null;
    var s = raw.trim().replace(/^\$/, '');
    if (!/^\d+(\.\d{1,2})?$/.test(s) && !/^\.\d{1,2}$/.test(s)) return null;
    var v = parseFloat(s);
    if (!isFinite(v) || v <= 0 || v > MAX_AMOUNT) return null;
    return fromCents(cents(v));
  }
  function isValidAmount(v) {
    // Exact cents only: 0.005 must not round up to a valid $0.01.
    return typeof v === 'number' && isFinite(v) && v >= 0.01 && v <= MAX_AMOUNT &&
      Math.abs(v * 100 - cents(v)) < 1e-9;
  }
  // Hostname-shaped merchant with a known TLD. No spaces, no leading/trailing
  // dot or hyphen per label. Category is judged separately, so the "Other"
  // rule toggle is a real control.
  function isMerchantRecognized(merchant) {
    if (typeof merchant !== 'string') return false;
    var m = merchant.trim().toLowerCase();
    if (!m || m.length > 253 || /\s/.test(m)) return false;
    if (!/\.(com|io|dev|app|ai|sh|net|org|co)$/.test(m)) return false;
    return m.split('.').every(function (label) {
      return label.length <= 63 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(label);
    });
  }

  function seedState(now) {
    var t = now || Date.now();
    function ago(min) { return t - min * 60000; }
    return {
      v: 1,
      balance: 241.60, startToday: 250.00,
      dailyLimit: 25.00, autoApprove: 10.00,
      frozen: false, agentRevoked: false,
      rules: { 'API credits': true, 'SaaS tool': true, 'Gambling site': false, 'Other': false },
      pending: {
        id: 'req-seed', merchant: 'api.example.com', category: 'API credits',
        amount: 12.00, at: t, expiresAt: t + 5 * 60000
      },
      ledger: [
        { id: 'l1', at: ago(180), merchant: 'api.example.com', category: 'API credits', amount: 1.80, status: 'approved', reason: 'Auto-approved ≤ $10.00/tx', today: true },
        { id: 'l2', at: ago(150), merchant: 'saas.example.com', category: 'SaaS tool', amount: 4.20, status: 'approved', reason: 'Auto-approved ≤ $10.00/tx', today: true },
        { id: 'l3', at: ago(120), merchant: 'unknown-shop.example.com', category: 'Other', amount: 80.00, status: 'blocked', reason: 'Blocked — category not allowed', today: true },
        { id: 'l4', at: ago(90), merchant: 'bet.example.com', category: 'Gambling site', amount: 15.00, status: 'blocked', reason: 'Blocked — category not allowed', today: true },
        { id: 'l5', at: ago(60), merchant: 'api.example.com', category: 'API credits', amount: 2.40, status: 'approved', reason: 'Auto-approved ≤ $10.00/tx', today: true }
      ],
      history30: { approved: 12, blocked: 3, spent: 41.60 }
    };
  }

  function spentToday(state) {
    return fromCents(state.ledger.filter(function (r) { return r.today && r.status === 'approved'; })
      .reduce(function (a, r) { return a + cents(r.amount); }, 0));
  }

  // Cap ledger without ever dropping today's approved rows: dropping them
  // would reset spentToday and bypass the daily limit after spam/reload.
  function trimLedger(rows, max) {
    max = max || MAX_LEDGER_ROWS;
    if (rows.length <= max) return rows.slice();
    var keep = {};
    var approvedToday = 0;
    rows.forEach(function (r, i) {
      if (r.today && r.status === 'approved') { keep[i] = true; approvedToday++; }
    });
    var room = Math.max(0, max - approvedToday);
    for (var i = rows.length - 1; i >= 0 && room > 0; i--) {
      if (!keep[i]) { keep[i] = true; room--; }
    }
    return rows.filter(function (r, i) { return keep[i]; });
  }

  // Ordered guard checks, fail-closed identity first:
  // amount valid → revoked key → frozen card → category → merchant → daily limit → threshold.
  // Returns {decision:'auto'|'ask'|'blocked', checks:[{label,detail,result}], reason}
  function evaluate(state, req) {
    req = req || {};
    if (!isValidAmount(req.amount)) {
      return { decision: 'blocked', reason: 'Blocked — invalid amount',
        checks: [{ label: 'Amount valid', detail: 'Amount must be $0.01–' + fmt(MAX_AMOUNT), result: 'fail' }] };
    }
    var checks = [];
    var spent = spentToday(state);
    var amount = fromCents(cents(req.amount));
    function add(label, detail, result) { checks.push({ label: label, detail: detail, result: result }); }

    var cardOk = !state.frozen && !state.agentRevoked;
    var cardDetail = state.agentRevoked && state.frozen ? 'Agent key revoked · Card frozen'
      : state.agentRevoked ? 'Agent key revoked'
      : state.frozen ? 'Card frozen' : 'Active';
    add('Card & agent active', cardDetail, cardOk ? 'pass' : 'fail');
    var catOk = CATEGORIES.indexOf(req.category) >= 0 && !!state.rules[req.category];
    add('Category allowed', String(req.category || '—') + (catOk ? ' allowed' : ' not allowed'), catOk ? 'pass' : 'fail');
    var merchOk = isMerchantRecognized(req.merchant);
    add('Merchant recognized', typeof req.merchant === 'string' && req.merchant.trim() ? req.merchant.trim() : '—', merchOk ? 'pass' : 'fail');
    var limitOk = cents(spent) + cents(amount) <= cents(state.dailyLimit);
    add('Daily limit', fmt(spent) + ' + ' + fmt(amount) + (limitOk ? ' ≤ ' : ' > ') + fmt(state.dailyLimit), limitOk ? 'pass' : 'fail');
    var needsAsk = cents(amount) > cents(state.autoApprove);
    add('Auto-approve threshold', fmt(amount) + (needsAsk ? ' > ' : ' ≤ ') + fmt(state.autoApprove) + '/tx', needsAsk ? 'ask' : 'pass');

    var firstFail = checks.filter(function (c) { return c.result === 'fail'; })[0];
    if (firstFail) {
      var reason = firstFail.label === 'Card & agent active'
          ? (state.agentRevoked ? 'Blocked — agent key revoked' : 'Blocked — card frozen')
        : firstFail.label === 'Category allowed' ? 'Blocked — category not allowed'
        : firstFail.label === 'Merchant recognized' ? 'Blocked — merchant not recognized'
        : 'Blocked — over daily limit';
      return { decision: 'blocked', checks: checks, reason: reason };
    }
    if (needsAsk) return { decision: 'ask', checks: checks, reason: 'Needs your approval' };
    return { decision: 'auto', checks: checks, reason: 'Auto-approved ≤ ' + fmt(state.autoApprove) + '/tx' };
  }

  function cleanMoney(v, max) {
    // Numbers only: no string/array coercion ("0x10", [10]) from stored state.
    if (typeof v !== 'number' || !isFinite(v) || v < 0 || v > max) return null;
    return fromCents(cents(v));
  }
  function cleanTime(v, now) {
    var n = Number(v);
    // Reasonable window: past year to one day ahead. Anything else → now.
    if (!isFinite(n) || n < now - 366 * 86400000 || n > now + 86400000) return now;
    return Math.round(n);
  }
  function cleanCount(v) {
    var n = Math.floor(Number(v));
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(n, MAX_HISTORY_COUNT);
  }

  function sanitize(raw, now) {
    now = now || Date.now();
    var seed = seedState(now);
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ledger)) return seed;
    var s = seed;
    [['balance', MAX_BALANCE], ['startToday', MAX_BALANCE],
     ['dailyLimit', MAX_AMOUNT], ['autoApprove', MAX_AMOUNT]].forEach(function (pair) {
      var v = cleanMoney(raw[pair[0]], pair[1]);
      if (v !== null) s[pair[0]] = v;
    });
    if (cents(s.autoApprove) > cents(s.dailyLimit)) s.autoApprove = s.dailyLimit;
    s.frozen = !!raw.frozen; s.agentRevoked = !!raw.agentRevoked;
    if (raw.rules && typeof raw.rules === 'object') {
      CATEGORIES.forEach(function (c) { if (typeof raw.rules[c] === 'boolean') s.rules[c] = raw.rules[c]; });
    }
    // Null-prototype map: merchants named "constructor"/"toString" must not
    // resolve to inherited functions and crash boot.
    var legacyMerchants = Object.create(null);
    legacyMerchants['API credits'] = 'api.example.com';
    legacyMerchants['SaaS tool'] = 'saas.example.com';
    legacyMerchants['Unknown shop'] = 'unknown-shop.example.com';
    legacyMerchants['Gambling site'] = 'bet.example.com';
    s.ledger = trimLedger(raw.ledger.filter(function (r) {
      return r && typeof r.merchant === 'string' && r.merchant.trim() !== '' &&
        isValidAmount(r.amount) &&
        (r.status === 'approved' || r.status === 'blocked');
    })).map(function (r) {
      var merchant = Object.prototype.hasOwnProperty.call(legacyMerchants, r.merchant)
        ? legacyMerchants[r.merchant] : r.merchant.trim();
      return { id: String(r.id || '').slice(0, 40), at: cleanTime(r.at, now),
        merchant: merchant.slice(0, 60),
        category: CATEGORIES.indexOf(r.category) >= 0 ? r.category : 'Other',
        amount: fromCents(cents(r.amount)), status: r.status,
        reason: String(r.reason || '').slice(0, 80), today: !!r.today };
    });
    // Pending never falls back to the seed request: a stored/corrupt state
    // with no valid pending has no pending (no $12 resurrection).
    var p = raw.pending;
    s.pending = null;
    if (p && typeof p === 'object' && isValidAmount(p.amount) &&
        typeof p.merchant === 'string' && p.merchant.trim() !== '' &&
        typeof p.at === 'number' && isFinite(p.at) &&
        typeof p.expiresAt === 'number' && isFinite(p.expiresAt)) {
      // Corrupt/missing timestamps never resurrect a pending request, and a
      // future 'at' cannot stretch the countdown past 5 minutes from now.
      var at = Math.min(Math.round(p.at), now);
      var expiresAt = Math.min(Math.round(p.expiresAt), at + 5 * 60000, now + 5 * 60000);
      if (expiresAt > now && at > now - 366 * 86400000) {
        s.pending = { id: String(p.id || 'req').slice(0, 40), merchant: p.merchant.trim().slice(0, 60),
          category: CATEGORIES.indexOf(p.category) >= 0 ? p.category : 'Other',
          amount: fromCents(cents(p.amount)), at: at, expiresAt: expiresAt };
      } else if (expiresAt <= now && at > now - 366 * 86400000) {
        // Genuinely expired while away: fail closed with a ledger record.
        s.ledger = trimLedger(s.ledger.concat([{ id: 'exp-' + String(p.id || 'req').slice(0, 30),
          at: expiresAt, merchant: p.merchant.trim().slice(0, 60),
          category: CATEGORIES.indexOf(p.category) >= 0 ? p.category : 'Other',
          amount: fromCents(cents(p.amount)), status: 'blocked',
          reason: 'Blocked — approval expired (fail closed)', today: expiresAt > now - 86400000 }]))
      }
    }
    if (raw.history30 && typeof raw.history30 === 'object') {
      var spent30 = cleanMoney(raw.history30.spent, MAX_BALANCE);
      s.history30 = { approved: cleanCount(raw.history30.approved),
        blocked: cleanCount(raw.history30.blocked),
        spent: spent30 === null ? 0 : spent30 };
    } else {
      s.history30 = { approved: 0, blocked: 0, spent: 0 };
    }
    // Cross-field invariant: balance === startToday - spentToday. Corrupt
    // stored values are recomputed, never silently mixed with seed figures.
    var spentC = cents(spentToday(s));
    if (spentC > cents(s.startToday)) s.startToday = fromCents(spentC);
    s.balance = fromCents(cents(s.startToday) - spentC);
    return s;
  }

  var api = { VERSION: VERSION, CATEGORIES: CATEGORIES, MAX_AMOUNT: MAX_AMOUNT, MAX_BALANCE: MAX_BALANCE,
    fmt: fmt, esc: esc, cents: cents, fromCents: fromCents, parseAmount: parseAmount,
    isValidAmount: isValidAmount, isMerchantRecognized: isMerchantRecognized,
    seedState: seedState, spentToday: spentToday, trimLedger: trimLedger, evaluate: evaluate, sanitize: sanitize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CardSentinelLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
