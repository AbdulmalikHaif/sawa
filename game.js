/* منطق لعبة سَوا — المضيف يمسك الحالة ويرسلها لصاحبه بعد كل حركة */
// إذا المتصفح جاب صفحة قديمة من الكاش مع كود جديد، نعيد التحميل بنسخة جديدة مرة وحدة
if (!document.getElementById("stName")) {
  let tried = false; try { tried = sessionStorage.getItem("sawa-reload") === "1"; sessionStorage.setItem("sawa-reload", "1"); } catch (e) {}
  if (!tried) { const q = new URLSearchParams(location.search); q.set("v", Date.now()); location.replace(location.pathname + "?" + q); }
} else { try { sessionStorage.removeItem("sawa-reload"); } catch (e) {} }
{
const NOOP = document.createElement("div");
const $ = s => document.querySelector(s) || NOOP; // عنصر ناقص ما يوقف اللعبة كلها
const AR = n => String(n); // أرقام عربية 0-9
const EN = s => String(s).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
const clean = (s, n = 16) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

const LEVELS = { 1: "rabt", 2: "tahaddi", 3: "arqam", 4: "tashabuh", 5: "arqam", 6: "tahaddi", 7: "rabt" };
const TOP = 7, START = 4, MAXNUM = 50;
const TYPES = {
  tashabuh: { name: "تشابه", c: "var(--sh)", rule: "كمّلوا الجملة. كل واحد يكتب كلمة — لازم تطلع نفس الكلمة." },
  tahaddi:  { name: "تحدي",  c: "var(--ch)", rule: "كل واحد يكتب جوابه، وبعدها تشوفون إذا جبتوها." },
  arqam:    { name: "أرقام", c: "var(--ar)", rule: "كل واحد معه رقم سري من 1 إلى 50. تكلموا وأقنعوا بعض بدون ما تقولون أرقامكم، وبعدها كل واحد يختار مرة وحدة مين رقمه أقل. إذا اختلفتوا أو غلطتوا تنزلون." },
  rabt:     { name: "ربط",   c: "var(--rb)", rule: "اكتبوا كلمة وحدة تربط الكلمتين. إذا اختلفتوا، كلماتكم تصير هي الجديدة — عندكم 3 محاولات." }
};
const TIMERS = [0, 15, 30, 45, 60];
const timerLabel = t => t ? `${AR(t)} ثانية` : "بدون موقت";
const CARDS = window.CARDS || { tashabuh: [], tahaddi: [], rabt: [] };

// تطبيع الجواب: نفس الكلمة لو اختلف الهمز/التاء المربوطة/"ال"/الأرقام
const norm = s => EN(String(s || "").toLowerCase())
  .replace(/[ً-ٰٟـ]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
  .replace(/[^\p{L}\p{N}]/gu, "").replace(/^ال(?=..)/, "");

let role = null, me = 0, net = null, code = "", V = null; // V = آخر حالة وصلتنا
let S = null;                                          // حالة المضيف فقط
let lastSeen = 0, localDeadline = 0, hostTimer = null, lastCardKey = "";

/* ================= المضيف ================= */
function freshState(names) {
  return { phase: "lobby", names, online: [true, false], timer: 0, lvl: START, joker: true, type: null, card: null, cardId: 0, nums: null,
    attempt: 1, answers: [null, null], votes: [null, null], match: false, outcome: null, log: "", win: null, moves: 0, deadline: 0 };
}
const piles = {};
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pull(t) { if (!piles[t] || !piles[t].length) piles[t] = shuffle(CARDS[t] || []); return piles[t].pop(); }

// بطاقات الأرقام: 1–50، كل واحد ياخذ رقم، وبعد المرحلة ترجع للكومة وتنخلط
let numPool = shuffle(Array.from({ length: MAXNUM }, (_, i) => i + 1));
function takeNums() { if (numPool.length < 2) numPool = shuffle(Array.from({ length: MAXNUM }, (_, i) => i + 1)); return [numPool.pop(), numPool.pop()]; }
function returnNums() { if (S.nums) { numPool.push(...S.nums); numPool = shuffle(numPool); S.nums = null; } }
function resetGame() {
  if (S.nums) { returnNums(); }
  Object.assign(S, { lvl: START, joker: true, type: null, card: null, attempt: 1, answers: [null, null], votes: [null, null],
    match: false, outcome: null, log: "", win: null, moves: 0, deadline: 0 });
}
function startAnswering() {
  S.answers = [null, null]; S.votes = [null, null]; S.match = false; S.outcome = null; S.phase = "answer";
  clearTimeout(hostTimer);
  S.deadline = S.timer ? Date.now() + S.timer * 1000 : 0;
  if (S.timer) hostTimer = setTimeout(() => { if (S.phase === "answer") { S.answers = S.answers.map(a => a ?? ""); reveal(); push(); } }, S.timer * 1000 + 300);
}
function drawCard() {
  returnNums();
  S.type = LEVELS[S.lvl]; S.attempt = 1; S.cardId++;
  if (S.type === "arqam") { S.nums = takeNums(); S.card = { nums: true }; }
  else if (S.type === "rabt") {
    const a = pull("rabt"); let b = pull("rabt"), guard = 0;
    while (b === a && guard++ < 5) b = pull("rabt");
    S.card = { pair: [a, b] };
  } else S.card = { text: pull(S.type) };
  startAnswering();
}
function reveal() {
  clearTimeout(hostTimer); S.phase = "reveal"; S.deadline = 0;
  const [a, b] = S.answers, empty = !a || !b;
  if (S.type === "arqam") { // الجواب = رقم اللاعب اللي اختاروه (0 أو 1)
    const low = S.nums[0] < S.nums[1] ? "0" : "1";
    S.match = !empty && a === b && a === low; S.outcome = S.match ? "up" : "down"; return;
  }
  S.match = !empty && norm(a) === norm(b);
  if (S.match) S.outcome = "up";
  else if (empty) S.outcome = (S.type === "rabt" && S.attempt < 3) ? "retry" : "down";
}
function resolveVotes() { // القرار مشترك: ما يصير شي لين الاثنين يختارون نفس الشي
  if (!S.votes[0] || S.votes[0] !== S.votes[1]) return;
  S.outcome = S.votes[0] === "yes" ? "up" : (S.type === "rabt" && S.attempt < 3) ? "retry" : "down";
}
function applyOutcome() {
  const o = S.outcome;
  if (o === "retry") {
    if (S.answers[0] && S.answers[1]) S.card = { pair: [S.answers[0], S.answers[1]] };
    S.attempt++; startAnswering(); return;
  }
  returnNums();
  const from = S.lvl; S.moves++; S.lvl += o === "up" ? 1 : -1;
  if (S.lvl > TOP) { S.lvl = TOP; S.phase = "end"; S.win = true; return; }
  if (S.lvl < 1) { S.lvl = 1; S.phase = "end"; S.win = false; return; }
  S.phase = "ready"; S.card = null;
  S.log = o === "up" ? `كفو! طلعتوا من ${AR(from)} إلى ${AR(S.lvl)} ⬆` : `أوه.. نزلتوا من ${AR(from)} إلى ${AR(S.lvl)} ⬇`;
}
function act(p, a) {
  if (!S || !a) return;
  switch (a.t) {
    case "ping": if (!S.online[p]) { S.online[p] = true; break; } return;
    case "hello": S.names[p] = clean(a.name) || (p ? "اللاعب 2" : "اللاعب 1"); S.online[p] = true; if (S.phase === "lobby") { resetGame(); S.phase = "ready"; } break;
    case "timer": S.timer = TIMERS.includes(+a.v) ? +a.v : 0; break;
    case "draw": if (S.phase !== "ready") return; drawCard(); break;
    case "answer":
      if (S.phase !== "answer") return;
      if (S.type === "arqam") { // اختيار واحد بس — اللعبة تعرف الأرقام فتحكم هي: اختلفتوا أو غلطتوا = نزول
        if (S.answers[p] != null || !["0", "1"].includes(String(a.text))) return;
        S.answers[p] = String(a.text);
        if (S.answers[0] != null && S.answers[1] != null) reveal();
        break;
      }
      if (S.answers[p] != null) return;
      S.answers[p] = clean(a.text, 40);
      if (S.answers[0] != null && S.answers[1] != null) reveal();
      break;
    case "joker": if (S.phase !== "answer" || !S.joker || S.attempt > 1 || S.answers.some(x => x != null)) return; S.joker = false; drawCard(); break;
    case "vote": if (S.phase !== "reveal" || S.outcome || !["yes", "no"].includes(a.v)) return; S.votes[p] = a.v; resolveVotes(); break; // يقدر يغير صوته لين يتفقون
    case "next": if (S.phase !== "reveal" || !S.outcome) return; applyOutcome(); break;
    case "again": if (S.phase !== "end") return; resetGame(); S.phase = "ready"; break;
    default: return;
  }
  push();
}
// ما نرسل الأجوبة قبل الكشف
function view(p) {
  const v = JSON.parse(JSON.stringify(S));
  if (S.nums && S.phase === "answer") v.nums = S.nums.map((n, i) => i === p ? n : null);
  v.sub = S.answers.map(x => x != null);
  if (S.phase === "answer") { v.mypick = S.type === "arqam" ? S.answers[p] : null; v.disagree = S.type === "arqam" && S.answers[0] != null && S.answers[1] != null && S.answers[0] !== S.answers[1]; v.answers = [null, null]; }
  v.remain = S.deadline ? Math.max(0, S.deadline - Date.now()) : 0;
  v.counts = { tashabuh: CARDS.tashabuh.length, tahaddi: CARDS.tahaddi.length, rabt: CARDS.rabt.length, arqam: MAXNUM };
  delete v.deadline;
  return v;
}
function push() { net && net.send({ t: "state", s: view(1) }); render(view(0)); }

/* ================= الاتصال ================= */
function send(a) { if (role === "host") act(0, a); else net && net.send(a); }
const errText = e => ({ "peer-unavailable": "ما لقينا غرفة بهذا الكود", "network": "مشكلة في الاتصال بالنت", "server-error": "سيرفر الاتصال مو متاح الحين، جرّب بعد شوي", "browser-incompatible": "متصفحك ما يدعم اللعب أونلاين" }[e] || "صار خطأ في الاتصال، جرّب مرة ثانية");

function createRoom(tries = 0) {
  const name = clean($("#myName").value);
  if (!name) return homeErr("اكتب اسمك أول");
  if (!window.Peer) return homeErr("ما قدرنا نحمّل مكتبة الاتصال — تأكد من النت");
  saveName(name); homeErr("جاري إنشاء الغرفة…", true); $("#tileCreate").disabled = true;
  code = String(Math.floor(1000 + Math.random() * 9000));
  role = "host"; me = 0; S = freshState([name, ""]);
  net = Net.host(code, {
    onOpen: () => { homeErr(""); push(); },
    onMsg: m => { lastSeen = Date.now(); act(1, m); },
    onJoin: () => { lastSeen = Date.now(); S.online[1] = true; push(); },
    onLeave: () => { S.online[1] = false; push(); },
    onError: e => {
      if (e === "unavailable-id" && tries < 4) { net.close(); return createRoom(tries + 1); }
      if (V) return; homeErr(errText(e)); role = null; $("#tileCreate").disabled = false;
    }
  });
}
function joinRoom() {
  const name = clean($("#myName").value), c = EN($("#joinCode").value).replace(/\D/g, "");
  if (!name) return homeErr("اكتب اسمك أول");
  if (c.length !== 4) return homeErr("الكود 4 أرقام");
  if (!window.Peer) return homeErr("ما قدرنا نحمّل مكتبة الاتصال — تأكد من النت");
  saveName(name); homeErr("جاري الدخول…", true);
  code = c; role = "guest"; me = 1;
  net = Net.join(code, {
    onOpen: () => { homeErr(""); net.send({ t: "hello", name }); },
    onMsg: m => {
      lastSeen = Date.now();
      if (m && m.t === "state" && m.s) render(m.s);
      if (m && m.t === "full") alertBox("الغرفة مليانة", "فيها لاعبين الحين. اطلب من صاحبك ينشئ غرفة جديدة.");
    },
    onLeave: () => alertBox("صاحبك طلع", "المضيف قفل الغرفة، فانتهت اللعبة."),
    onError: e => { if (V) alertBox("انقطع الاتصال", errText(e)); else { homeErr(errText(e)); role = null; } }
  });
}
function homeErr(t, info) { const e = $("#homeErr"); e.textContent = t; e.style.color = info ? "var(--mute)" : ""; }
function saveName(n) { try { localStorage.setItem("sawa-name", n); } catch (e) {} }
function alertBox(t, x) { $("#alertTitle").textContent = t; $("#alertText").textContent = x; $("#cardV").classList.remove("show"); $("#alertV").classList.add("show"); }
function leave() { try { net && net.close(); } catch (e) {} location.href = location.pathname + location.search.replace(/([?&])room=\d+&?/, "$1").replace(/[?&]$/, ""); }

/* ================= الرسم ================= */
function show(id) { ["landing", "home", "game"].forEach(s => $("#" + s).hidden = s !== id); document.body.classList.toggle("onLanding", id === "landing"); document.body.classList.toggle("inGame", id === "game"); }
function whoList(el, v) {
  el.innerHTML = "";
  v.names.forEach((n, i) => {
    const d = document.createElement("div"), dot = document.createElement("i"), s = document.createElement("span");
    dot.className = (i ? "b" : "") + (v.online[i] && n ? "" : " off");
    s.textContent = n ? `${n}${i === me ? " (أنت)" : ""}${v.online[i] ? "" : " — غير متصل"}` : "بانتظار صاحبك…";
    d.append(dot, s); el.append(d);
  });
}
function fillTimers(sel, val) {
  if (!sel.options.length) TIMERS.forEach(t => sel.add(new Option(timerLabel(t), t)));
  if (document.activeElement !== sel) sel.value = val;
}

function render(v) {
  V = v;
  if (v.remain) localDeadline = Date.now() + v.remain; else localDeadline = 0;
  $("#topNav").hidden = false; $("#roomPill").hidden = false; $("#roomCode").textContent = code;
  fillTimers($("#timerSel2"), v.timer);

  show("game");
  const t = TYPES[LEVELS[v.lvl]];
  // البرج
  const tw = $("#tower");
  if (!tw.children.length) {
    for (let l = TOP; l >= 1; l--) {
      const tt = TYPES[LEVELS[l]], d = document.createElement("div");
      d.className = "lvl"; d.style.setProperty("--c", tt.c); d.dataset.l = l;
      d.innerHTML = `<span class="n">${AR(l)}</span><span class="t">${tt.name}</span>`;
      tw.append(d);
    }
    const tok = document.createElement("div"); tok.className = "token"; tok.id = "tok"; tok.innerHTML = "<i></i><i></i>"; tw.append(tok);
  }
  [...$("#tok").children].forEach((i, k) => i.textContent = (v.names[k] || "?").charAt(0));
  document.querySelectorAll(".lvl").forEach(r => r.classList.toggle("here", +r.dataset.l === v.lvl));
  placeToken();
  document.querySelectorAll(".deck").forEach(d => d.classList.toggle("on", d.dataset.type === LEVELS[v.lvl]));
  document.querySelectorAll("[data-count]").forEach(s => s.textContent = s.dataset.count === "arqam" ? "من 1 إلى 50" : AR(v.counts[s.dataset.count] || 0) + " بطاقة");
  whoList($("#gameWho"), v);
  $("#log").textContent = v.log || "";
  $("#msgTitle").textContent = `بدء ${t.name}؟`;
  $("#msgText").textContent = `أنتم في الطابق ${AR(v.lvl)}. ${t.rule}`;
  $("#drawBtn").disabled = v.phase !== "ready" || !v.online[0] || !v.online[1];
  $("#msgTitle").classList.remove("waitDots");
  if (v.phase === "lobby") {
    $("#msgTitle").textContent = "بانتظار صاحبك"; $("#msgTitle").classList.add("waitDots");
    $("#msgText").textContent = `أرسل له كود الغرفة ${code} أو انسخ الرابط من الكود فوق. أول ما يدخل تقدرون تبدون.`;
  } else if (!v.online[1 - me]) $("#msgText").textContent = "صاحبك انقطع… أول ما يرجع بنفس الكود تكملون.";

  // البطاقة
  if (v.phase === "answer" || v.phase === "reveal") renderCard(v); else { $("#cardV").classList.remove("show"); lastCardKey = ""; }
  // النهاية
  if (v.phase === "end") {
    $("#endIcon").textContent = v.win ? "🏆" : "💀";
    $("#endTitle").textContent = v.win ? "فزتوا! أنتم على نفس الموجة" : "خسرتوا.. طحتوا من البرج";
    $("#endText").textContent = `${v.names[0]} و ${v.names[1]} — ${AR(v.moves)} بطاقة في هذي الجولة.`;
    $("#endV").classList.add("show");
  } else $("#endV").classList.remove("show");
}

function renderCard(v) {
  const t = TYPES[v.type], key = JSON.stringify([v.cardId, v.card, v.attempt, v.type]);
  const big = $("#big"); big.style.setProperty("--c", t.c);
  if (key !== lastCardKey) { // بطاقة جديدة: نبنيها من جديد
    lastCardKey = key;
    $("#cType").textContent = t.name; $("#cRule").textContent = t.rule;
    const b = $("#cBody"); b.innerHTML = "";
    if (v.card.nums) {
      const w = document.createElement("div"); w.className = "secret";
      const s1 = document.createElement("small"); s1.textContent = "رقمك السري";
      const n = document.createElement("b"); n.textContent = v.nums && v.nums[me] != null ? AR(v.nums[me]) : "؟";
      w.append(s1, n); b.append(w);
      $("#pickMe").textContent = "أنا رقمي أقل"; $("#pickOther").textContent = `${v.names[1 - me]} رقمه أقل`;
    } else if (v.card.pair) {
      const w = document.createElement("div"); w.className = "pair";
      const x = document.createElement("div"); x.textContent = v.card.pair[0];
      const em = document.createElement("em"); em.textContent = "+";
      const y = document.createElement("div"); y.textContent = v.card.pair[1];
      w.append(x, em, y); b.append(w);
    } else {
      const q = document.createElement("p"); q.className = "q";
      String(v.card.text).split("___").forEach((p, i, arr) => { q.append(p); if (i < arr.length - 1) { const s = document.createElement("span"); s.className = "blank"; q.append(s); } });
      b.append(q);
    }
    $("#ansIn").value = "";
    $("#cardV").classList.add("show");
  }
  $("#cAttempt").hidden = v.type !== "rabt";
  $("#cAttempt").textContent = `محاولة ${AR(v.attempt)} من 3`;
  const answering = v.phase === "answer", mine = v.sub[me], other = 1 - me;
  const isNum = v.type === "arqam";
  $("#ansForm").hidden = !answering || mine || isNum;
  $("#pickRow").hidden = !answering || !isNum || mine;
  if (isNum) {
    $("#pickMe").classList.toggle("picked", v.mypick === String(me));
    $("#pickOther").classList.toggle("picked", v.mypick === String(1 - me));
    $("#pickNote").textContent = mine ? `اخترت ✓ — بانتظار ${v.names[1 - me]}…` : "اختيارك نهائي، فكّر زين قبل تضغط";
  }

  $("#tWrap").hidden = !answering || !v.remain;
  $("#jokerBtn").hidden = !answering || !v.joker || v.attempt > 1 || v.sub.some(Boolean);
  const st = $("#status"); st.innerHTML = ""; st.hidden = !answering;
  if (answering) {
    v.names.forEach((n, i) => { const s = document.createElement("span"); s.className = v.sub[i] ? "done" : ""; s.textContent = `${n}${i === me ? " (أنت)" : ""}: ${v.sub[i] ? (isNum ? "اختار ✓" : "كتب ✓") : (isNum ? "يفكر…" : "يكتب…")}`; st.append(s); });
    if (!mine && !isNum) setTimeout(() => { if (document.activeElement !== $("#ansIn")) $("#ansIn").focus(); }, 50);
  }
  // الكشف
  $("#revealWrap").hidden = answering;
  $("#cBody").hidden = !answering && isNum;
  if (!answering) {
    const r = $("#reveal"); r.innerHTML = "";
    v.answers.forEach((a, i) => {
      const d = document.createElement("div"), s = document.createElement("small"), bb = document.createElement("b");
      if (!a) d.className = "empty";
      s.textContent = v.names[i] + (i === me ? " (أنت)" : "");
      if (isNum) { const pick = a === "" || a == null ? "ما اختار" : `اختار: ${a === String(i) ? "أنا" : v.names[+a]}`; s.textContent += " — رقمه"; bb.textContent = `${AR(v.nums[i])}`; const pk = document.createElement("small"); pk.textContent = pick; d.append(s, bb, pk); r.append(d); return; }
      bb.textContent = a || "ما لحق يكتب";
      d.append(s, bb); r.append(d);
    });
    const o = v.outcome, lastTry = v.type === "rabt" && v.attempt >= 3;
    let verdict = "";
    if (isNum) verdict = v.match ? "صح! عرفتوا مين الأقل 🎉 تطلعون طابق" : (v.answers[0] !== v.answers[1] ? "اختلفتوا ✗ تنزلون طابق" : "اتفقتوا بس غلط ✗ تنزلون طابق");
    else if (v.match) verdict = "نفس الكلمة! 🎉 تطلعون طابق";
    else if (o === "up") verdict = "اتفقتوا إنها صح ✓ تطلعون طابق";
    else if (o === "retry") verdict = (v.answers[0] && v.answers[1]) ? `ما تطابقت.. الحين اربطوا بين كلماتكم: «${v.answers[0]}» و «${v.answers[1]}»` : "ما لحقتوا.. نعيد المحاولة";
    else if (o === "down") verdict = v.type === "rabt" ? "خلصت المحاولات ✗ تنزلون طابق" : "غلط ✗ تنزلون طابق";
    else verdict = v.type === "rabt" ? "ما تطابقت. هي نفس الكلمة بس مكتوبة غير؟" : "جبتوها ولا غلطتوا؟ لازم تتفقون";
    $("#verdict").textContent = verdict;
    $("#voteRow").hidden = !!o;
    $("#voteYes").textContent = v.type === "rabt" ? "نفس الكلمة، احسبوها ✓" : "جبناها صح ✓";
    $("#voteNo").textContent = v.type === "rabt" ? (lastTry ? "لا، خسرنا الربط ✗" : "لا، نكمل بكلماتنا ↻") : "غلطنا ✗";
    $("#voteYes").classList.toggle("picked", v.votes[me] === "yes");
    $("#voteNo").classList.toggle("picked", v.votes[me] === "no");
    $("#nextBtn").hidden = !o;
    const dis = !o && v.votes[0] && v.votes[1] && v.votes[0] !== v.votes[1];
    $("#voteNote").textContent = dis ? "ما اتفقتوا! تناقشوا وغيّروا لين تختارون نفس الشي" : (!o && v.votes[me] ? `بانتظار ${v.names[other]}… (تقدر تغيّر)` : (!o && v.votes[other] ? `${v.names[other]} اختار، دورك` : ""));
  }
}
function placeToken() {
  if (!V) return;
  const row = document.querySelector(`.lvl[data-l="${V.lvl}"]`), tok = $("#tok");
  if (row && tok) tok.style.top = (row.offsetTop + row.offsetHeight / 2 - 17) + "px";
}
// نبض كل 3 ثواني عشان نعرف إذا أحد طلع
setInterval(() => {
  if (!net || !V) return;
  net.send({ t: "ping" });
  const gone = Date.now() - lastSeen > 10000;
  if (role === "host" && S && S.online[1] && gone) { S.online[1] = false; push(); }
  if (role === "guest" && gone && !$("#alertV").classList.contains("show")) alertBox("انقطع الاتصال", "ما نقدر نوصل للمضيف. يمكن طلع أو النت عنده فصل.");
}, 3000);
setInterval(() => {
  if (!V || V.phase !== "answer" || !localDeadline) return;
  const left = Math.max(0, localDeadline - Date.now()), total = (V.timer || 1) * 1000;
  $("#tBar").style.width = (left / total * 100) + "%";
  $("#tNum").textContent = `باقي ${AR(Math.ceil(left / 1000))} ثانية`;
}, 200);

/* ================= الأحداث ================= */
// خطوات التسجيل: الاسم ← (أنشئ | ادخل)
function stage(id) { ["stName", "stMode", "stJoin"].forEach(s => $("#" + s).hidden = s !== id); homeErr(""); const f = $("#" + id).querySelector("input"); if (f) setTimeout(() => f.focus(), 30); }
const qRoom = (new URLSearchParams(location.search).get("room") || "").replace(/\D/g, "").slice(0, 4);
function goPlay() { show("home"); stage("stName"); scrollTo(0, 0); }
$("#playBtn").onclick = goPlay; $("#playBtn2").onclick = goPlay;
$("#backLanding").onclick = () => show("landing");
$("#stName").addEventListener("submit", e => {
  e.preventDefault(); const n = clean($("#myName").value);
  if (!n) return homeErr("اكتب اسمك أول");
  saveName(n); $("#hiName").textContent = `أهلًا ${n}! وش تبي تسوي؟`;
  if (qRoom.length === 4) { $("#joinCode").value = qRoom; stage("stJoin"); } else stage("stMode");
});
$("#tileCreate").onclick = () => createRoom();
$("#tileJoin").onclick = () => stage("stJoin");
$("#backName").onclick = () => stage("stName");
$("#backMode").onclick = () => stage("stMode");
$("#stJoin").addEventListener("submit", e => { e.preventDefault(); joinRoom(); });
$("#timerSel2").onchange = e => send({ t: "timer", v: +e.target.value });
function inviteUrl() { const q = new URLSearchParams(location.search); q.delete("v"); q.set("room", code); return location.origin + location.pathname + "?" + q; }
$("#roomPill").onclick = async () => {
  try { await navigator.clipboard.writeText(inviteUrl()); $("#pillHint").textContent = "انسخ ✓"; } catch (e) { $("#pillHint").textContent = code; }
  setTimeout(() => $("#pillHint").textContent = "⧉", 1800);
};
// الوضع الليلي (يتذكره المتصفح)
function setTheme(dark) { document.documentElement.dataset.theme = dark ? "dark" : "light"; $("#darkTgl").checked = dark; try { localStorage.setItem("sawa-theme", dark ? "dark" : "light"); } catch (e) {} }
$("#darkTgl").onchange = e => setTheme(e.target.checked);
try { setTheme(localStorage.getItem("sawa-theme") === "dark"); } catch (e) {}
$("#copyLink").onclick = async () => {
  const url = inviteUrl();
  try { await navigator.clipboard.writeText(url); $("#copyLink").textContent = "انسخ ✓"; } catch (e) { $("#copyLink").textContent = url; }
};
$("#drawBtn").onclick = () => send({ t: "draw" });
$("#ansForm").addEventListener("submit", e => { e.preventDefault(); const a = clean($("#ansIn").value, 40); if (!a) return; send({ t: "answer", text: a }); });
$("#pickMe").onclick = () => send({ t: "answer", text: String(me) });
$("#pickOther").onclick = () => send({ t: "answer", text: String(1 - me) });
$("#jokerBtn").onclick = () => send({ t: "joker" });
$("#voteYes").onclick = () => send({ t: "vote", v: "yes" });
$("#voteNo").onclick = () => send({ t: "vote", v: "no" });
$("#nextBtn").onclick = () => send({ t: "next" });
$("#againBtn").onclick = () => send({ t: "again" });
$("#openSet").onclick = () => $("#setV").classList.add("show");
$("#closeSet").onclick = () => $("#setV").classList.remove("show");
$("#leave").onclick = leave;
$("#alertBtn").onclick = leave;
addEventListener("resize", placeToken);
// الطوابق اللي يجي فيها كل نوع (من LEVELS)
document.querySelectorAll(".deck").forEach(d => {
  const fl = Object.keys(LEVELS).filter(l => LEVELS[l] === d.dataset.type).map(AR);
  const f = d.querySelector(".floors"); if (f) f.textContent = fl.length > 1 ? `الطابقين ${fl.join(" و ")}` : `الطابق ${fl[0] || "—"}`;
});
addEventListener("beforeunload", () => { try { net && net.close(); } catch (e) {} });

try { $("#myName").value = localStorage.getItem("sawa-name") || ""; } catch (e) {}
if (qRoom.length === 4) $("#inviteNote").hidden = false;

}
