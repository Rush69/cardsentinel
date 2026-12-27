const L = require('./logic.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log('FAIL', name, 'got', got, 'want', want); }
}
const s = L.seedState(1000000);
eq('spent today', L.spentToday(s), 8.40);
eq('balance math', Math.round((s.startToday - L.spentToday(s)) * 100) / 100, 241.60);
eq('fmt', L.fmt(241.6), '$241.60');
eq('fmt thousands', L.fmt(1000), '$1,000.00');
eq('parse ok', L.parseAmount('12.50'), 12.50);
eq('parse .5', L.parseAmount('.5'), 0.5);
eq('parse reject alpha', L.parseAmount('abc'), null);
eq('parse reject 3dp', L.parseAmount('1.234'), null);
eq('parse reject zero', L.parseAmount('0'), null);
eq('parse reject neg', L.parseAmount('-5'), null);
eq('parse reject comma', L.parseAmount('1,000'), null);
eq('seed pending asks', L.evaluate(s, s.pending).decision, 'ask');
eq('small auto', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 2 }).decision, 'auto');
eq('over limit blocked', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 80 }).decision, 'blocked');
eq('over limit reason', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 80 }).reason, 'Blocked — over daily limit');
eq('gambling blocked', L.evaluate(s, { merchant: 'bet.example.com', category: 'Gambling site', amount: 5 }).reason, 'Blocked — category not allowed');
eq('other blocked', L.evaluate(s, { merchant: 'shop.example.com', category: 'Other', amount: 5 }).decision, 'blocked');
const f = L.seedState(1); f.frozen = true;
eq('frozen blocked', L.evaluate(f, { merchant: 'api.example.com', category: 'API credits', amount: 2 }).reason, 'Blocked — card frozen');
const r = L.seedState(1); r.agentRevoked = true;
eq('revoked blocked', L.evaluate(r, { merchant: 'api.example.com', category: 'API credits', amount: 2 }).reason, 'Blocked — agent key revoked');
// exact limit edge: 8.40 + 16.60 = 25.00 passes limit, asks approval
eq('exact limit asks', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 16.60 }).decision, 'ask');
eq('one cent over blocked', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 16.61 }).decision, 'blocked');
// auto threshold edge
eq('at threshold auto', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 10 }).decision, 'auto');
eq('above threshold ask', L.evaluate(s, { merchant: 'api.example.com', category: 'API credits', amount: 10.01 }).decision, 'ask');
// sanitize corrupt
eq('sanitize null seeds', L.sanitize(null, 5).balance, 241.60);
const bad = L.sanitize({ ledger: [{ merchant: 'X', amount: 'NaN', status: 'approved' }, { merchant: 'Y', amount: 3, status: 'approved', today: true }], balance: -9 }, 5);
eq('sanitize drops bad row', bad.ledger.length, 1);
eq('sanitize balance recomputed start-spent', bad.balance, 247);
eq('checks count', L.evaluate(s, s.pending).checks.length, 5);
// Gemini live v1 defects: guard order revoked -> frozen -> category -> merchant -> limit -> threshold
eq('check order', L.evaluate(s, s.pending).checks.map(c => c.label),
  ['Card & agent active', 'Category allowed', 'Merchant recognized', 'Daily limit', 'Auto-approve threshold']);
eq('revoked beats over-limit', L.evaluate(r, { merchant: 'api.example.com', category: 'API credits', amount: 80 }).reason, 'Blocked — agent key revoked');
eq('frozen beats over-limit', L.evaluate(f, { merchant: 'api.example.com', category: 'API credits', amount: 80 }).reason, 'Blocked — card frozen');
const both = L.seedState(1); both.agentRevoked = true; both.frozen = true;
eq('revoked+frozen reason revoked', L.evaluate(both, { merchant: 'api.example.com', category: 'API credits', amount: 2.50 }).reason, 'Blocked — agent key revoked');
eq('revoked+frozen detail shows both', L.evaluate(both, { merchant: 'api.example.com', category: 'API credits', amount: 2.50 }).checks[0].detail, 'Agent key revoked · Card frozen');
eq('category beats over-limit', L.evaluate(s, { merchant: 'bet.example.com', category: 'Gambling site', amount: 80 }).reason, 'Blocked — category not allowed');
eq('merchant beats over-limit', L.evaluate(s, { merchant: 'unknown', category: 'API credits', amount: 80 }).reason, 'Blocked — merchant not recognized');
eq('small revoked fail-closed', L.evaluate(r, { merchant: 'api.example.com', category: 'API credits', amount: 2.50 }).decision, 'blocked');
eq('small frozen fail-closed', L.evaluate(f, { merchant: 'api.example.com', category: 'API credits', amount: 2.50 }).decision, 'blocked');
// UI regression locks (index.html / sw.js)
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const sw = fs.readFileSync(__dirname + '/sw.js', 'utf8');
function has(name, hay, needle) { eq(name, hay.includes(needle), true); }
has('toast above nav', html, 'bottom:calc(98px + env(safe-area-inset-bottom))');
eq('toast not at top', html.includes('#toast{position:fixed;top:'), false);
has('user-select none controls', html, 'button,summary,.tgl,.slidewrap,nav');
has('destructive rose button', html, '.btn-danger{background:var(--rose)');
has('modal danger wiring', html, "danger ? 'btn-danger' : 'btn-approve'");
has('status chips separate', html, 'stchip st-revoked');
has('status frozen chip', html, 'stchip st-frozen');
has('approvals warn revoked', html, 'Agent key revoked — every sample request is blocked');
has('approvals warn frozen', html, 'Card frozen — every sample request is blocked');
has('frozen card styling', html, '.vcard.frozen{');
has('toast keyboard lift', html, 'body.kb #toast');
has('toast dismiss on focus', html, "addEventListener('focusin'");
eq('seed merchants are domains', s.ledger.map(r=>r.merchant),
  ['api.example.com','saas.example.com','unknown-shop.example.com','bet.example.com','api.example.com']);
const legacy = L.sanitize({ledger:[{merchant:'SaaS tool',amount:4.2,status:'approved',today:true}]},5);
eq('legacy merchant migrated', legacy.ledger[0].merchant, 'saas.example.com');
eq('no recognised spelling', (html+require('fs').readFileSync(__dirname+'/logic.js','utf8')).includes('recognised'), false);
has('revoke button syncs', html, 'AGENT KEY REVOKED — RESTORE (DEMO)');
has('logic v6 script', html, 'logic.js?v=6');
has('sw v6 cache', sw, 'cardsentinel-v6');
has('sw precaches logic v6', sw, "'logic.js?v=6'");
eq('logic version v6', L.VERSION, 'v6');
has('modal above toast', html, 'align-items:flex-end;z-index:70}');
has('toast dismissed on modal open', html, 'function openModal(title, body, okLabel, cb, extraHtml, danger){\n  dismissToast();');
has('dismiss clears timer', html, 'clearTimeout(toastTimer); toastTimer = null;');
has('funds today wording', html, "'Funds today '");
eq('no starting balance wording', html.includes('Starting balance today'), false);
eq('30d spent seed', s.history30.spent, 41.60);
eq('deny-able pending still ask', L.evaluate(s, s.pending).decision, 'ask');
// ---- Gemini internal audit (27 Dec 2026): P0/P1 behavioral regressions ----
// P0-1 seed l3 reason matches guard order
eq('seed l3 reason category', s.ledger[2].reason, 'Blocked — category not allowed');
eq('seed l3 replay reason matches', L.evaluate(s, s.ledger[2]).reason, s.ledger[2].reason);
// P0-2 prototype merchants do not crash sanitize
['constructor','toString','hasOwnProperty','__proto__'].forEach(m=>{
  const out=L.sanitize({ledger:[{merchant:m,amount:1,status:'approved',today:true}]},1000000);
  eq('prototype merchant safe '+m, out.ledger[0].merchant, m);
});
// P0-3 invalid amounts blocked with invalid-amount reason, never auto
[0,-50,NaN,Infinity,-Infinity,0.001,10000.01,'5',null,undefined].forEach((amt,i)=>{
  const ev=L.evaluate(s,{merchant:'api.example.com',category:'API credits',amount:amt});
  eq('invalid amount blocked '+i, ev.decision+'|'+ev.reason, 'blocked|Blocked — invalid amount');
});
eq('min amount auto', L.evaluate(s,{merchant:'api.example.com',category:'API credits',amount:0.01}).decision,'auto');
// P0-4 expiry gate wired into decide + deny-freeze (behavioral core: expiresAt check)
has('decide checks expiry first', html, 'function decide(approved){\n  if (decideBusy) return;\n  if (expirePendingIfNeeded()) return;');
has('expiry uses Date.now vs expiresAt', html, 'if (!p || Date.now() < p.expiresAt) return false;');
has('deny-freeze checks expiry', html, 'if (expirePendingIfNeeded()) return;\n      var snap = snapshot();');
// P1 sanitize corrupt inputs
const corrupt=L.sanitize({balance:1e309,startToday:'',dailyLimit:99999,autoApprove:50,
  ledger:[
    {merchant:'api.example.com',amount:-5,status:'approved',today:true},
    {merchant:'api.example.com',amount:0.001,status:'approved',today:true},
    {merchant:'api.example.com',amount:1e309,status:'approved',today:true},
    {merchant:'api.example.com',amount:99999,status:'approved',today:true},
    {merchant:'',amount:5,status:'approved',today:true},
    {merchant:'api.example.com',amount:5,status:'approved',today:true,at:1e15},
    {merchant:'api.example.com',amount:5,status:'blocked',today:true,at:-999}
  ],
  pending:{merchant:'api.example.com',category:'API credits',amount:1e309},
  history30:{approved:1e9,blocked:-3,spent:-41.60}},1000000);
eq('sanitize corrupt ledger keeps 2', corrupt.ledger.length, 2);
eq('sanitize no phantom abs spend', L.spentToday(corrupt), 5);
eq('sanitize balance invariant on Infinity', corrupt.balance, 245);
eq('sanitize dailyLimit capped to seed', corrupt.dailyLimit, 25);
eq('sanitize autoApprove clamped to daily', corrupt.autoApprove, 25);
eq('sanitize corrupt pending null not seed', corrupt.pending, null);
eq('sanitize history count capped', corrupt.history30.approved, 100000);
eq('sanitize history negative blocked 0', corrupt.history30.blocked, 0);
eq('sanitize history negative spent 0', corrupt.history30.spent, 0);
eq('sanitize absurd timestamp replaced', corrupt.ledger[0].at, 1000000);
eq('sanitize missing pending no resurrection', L.sanitize({ledger:[]},1000000).pending, null);
eq('sanitize missing history zeroed', L.sanitize({ledger:[]},1000000).history30, {approved:0,blocked:0,spent:0});
const many=L.sanitize({ledger:Array.from({length:900},()=>({merchant:'api.example.com',amount:1,status:'blocked'}))},1000000);
eq('sanitize ledger capped 500', many.ledger.length, 500);
const pendBadTime=L.sanitize({ledger:[],pending:{merchant:'api.example.com',category:'API credits',amount:12,at:1000000,expiresAt:999999999}},1000000);
eq('sanitize pending expiry clamped 5min', pendBadTime.pending.expiresAt, 1000000+300000);
// P1 top-up cap + save rollback wiring
has('topup cap guard', html, 'Sample balance cap reached');
has('commit rollback helper', html, 'function commit(snap){');
eq('no bare save-render left', html.includes('save(); render()'), false);
has('rollback re-sanitizes snapshot', html, 'state = L.sanitize(JSON.parse(snap))');
// P1 fmt / cents
eq('fmt negative', L.fmt(-2.5), '-$2.50');
eq('fmt NaN dash', L.fmt(NaN), '—');
eq('fmt Infinity dash', L.fmt(Infinity), '—');
eq('cents exact', L.cents(0.1)+L.cents(0.2), 30);
// P1/P2 esc behavioral + merchant regex + Other toggle is real
eq('esc all five', L.esc('<a href="x">\'&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
eq('merchant trailing space trimmed ok', L.isMerchantRecognized('api.example.com '), true);
eq('merchant inner space rejected', L.isMerchantRecognized('api example.com'), false);
eq('merchant leading dot rejected', L.isMerchantRecognized('.example.com'), false);
eq('merchant bare tld rejected', L.isMerchantRecognized('example'), false);
eq('merchant plain domain ok', L.isMerchantRecognized('example.com'), true);
const otherOn=L.seedState(1); otherOn.rules['Other']=true;
eq('other toggle on allows domain', L.evaluate(otherOn,{merchant:'shop.example.com',category:'Other',amount:2}).decision,'auto');
eq('other toggle off blocks category', L.evaluate(s,{merchant:'shop.example.com',category:'Other',amount:2}).reason,'Blocked — category not allowed');
// P2 double-tap guards + limits validation
has('decide busy guard', html, 'var decideBusy = false;');
has('sim busy guard', html, 'var simBusy = false;');
has('limits auto<=daily validation', html, 'Auto-approve cannot exceed daily limit');
// claims softened
eq('no absolute card-number claim', html.includes('Virtual card number is never given to the agent'), false);
has('server-side enforcement disclosed', html, 'Real enforcement requires server-side Vibed integration');
has('agent key demo label disclosed', html, 'the agent key is a demo label with no authentication');
// ---- Gemini delta v5 (83/100): micro-patch regressions ----
// P1 ledger cap never drops today approved (daily-limit bypass via spam)
const spam=Array.from({length:600},()=>({merchant:'bet.example.com',category:'Gambling site',amount:15,status:'blocked',today:true}));
const quota=L.sanitize({ledger:[{merchant:'api.example.com',amount:24,status:'approved',today:true}].concat(spam)},1000000);
eq('ledger cap keeps today approved spend', L.spentToday(quota), 24);
eq('ledger cap still bounded', quota.ledger.length<=500, true);
eq('over-limit still blocked after spam cap', L.evaluate(quota,{merchant:'api.example.com',category:'API credits',amount:2}).reason,'Blocked — over daily limit');
has('addLedger trims preserving approved', html, 'state.ledger = L.trimLedger(state.ledger);');
has('ledger push not unshift', html, 'state.ledger.push({');
eq('no ledger unshift', html.includes('ledger.unshift'), false);
// P1 pending resurrection / future-at stretch
eq('pending corrupt expiresAt null', L.sanitize({ledger:[],pending:{merchant:'api.example.com',amount:12,at:1000000,expiresAt:'x'}},1000000).pending, null);
eq('pending missing at null', L.sanitize({ledger:[],pending:{merchant:'api.example.com',amount:12,expiresAt:1300000}},1000000).pending, null);
const futureAt=L.sanitize({ledger:[],pending:{merchant:'api.example.com',amount:12,at:1000000+86400000,expiresAt:1000000+86400000+300000}},1000000);
eq('pending future at clamped 5min from now', futureAt.pending.expiresAt, 1000000+300000);
const expired=L.sanitize({ledger:[],pending:{merchant:'api.example.com',category:'API credits',amount:12,at:1000000-600000,expiresAt:1000000-300000}},1000000);
eq('pending expired while away null', expired.pending, null);
eq('pending expired ledger record', expired.ledger.length===1 && expired.ledger[0].status, 'blocked');
// P1 cross-field invariant
const cross=L.sanitize({balance:9999,startToday:250,ledger:[{merchant:'api.example.com',amount:8.40,status:'approved',today:true}]},1000000);
eq('cross-field balance recomputed', cross.balance, 241.60);
const cross2=L.sanitize({balance:10,startToday:5,ledger:[{merchant:'api.example.com',amount:8,status:'approved',today:true}]},1000000);
eq('cross-field spent>start clamps', [cross2.startToday,cross2.balance], [8,0]);
// P1 sw single index key, versioned logic
eq('sw no dot-slash duplicate key', sw.includes("'./'"), false);
has('sw doc cached as index.html', sw, "cache.put('index.html', c)");
// P2 amount exact cents, coercion, fmt, merchant TLD/label, cooldown, claims
[0.005,0.009,1.005].forEach((amt,i)=>{
  eq('sub-cent amount invalid '+i, L.evaluate(s,{merchant:'api.example.com',category:'API credits',amount:amt}).reason,'Blocked — invalid amount');
});
eq('cleanMoney string rejected via sanitize', L.sanitize({ledger:[],startToday:'0x10'},1000000).startToday, 250);
eq('ledger string amount dropped', L.sanitize({ledger:[{merchant:'api.example.com',amount:'5',status:'approved',today:true}]},1000000).ledger.length, 0);
eq('ledger array amount dropped', L.sanitize({ledger:[{merchant:'api.example.com',amount:[5],status:'approved',today:true}]},1000000).ledger.length, 0);
eq('fmt negative zero', L.fmt(-0.001), '$0.00');
eq('merchant .ai ok', L.isMerchantRecognized('api.example.ai'), true);
eq('merchant .org ok', L.isMerchantRecognized('example.org'), true);
eq('merchant label >63 rejected', L.isMerchantRecognized('a'.repeat(64)+'.com'), false);
has('simulate 400ms cooldown', html, 'setTimeout(function(){ simBusy = false; }, 400)');
has('webhook badge simulated', html, 'simulated match today · sample');
has('revoke label demo', html, 'REVOKE AGENT KEY (DEMO)');
console.log(pass + '/' + (pass + fail) + ' PASS');
process.exit(fail ? 1 : 0);
