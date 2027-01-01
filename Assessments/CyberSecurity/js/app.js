/* Software security assessment. Runs entirely in the browser.
   Facilitator: start, collect answer codes, discuss results, agree actions, print a report.
   Participant: opens the #answer-... link, answers alone, sends back a short code. */
"use strict";
(() => {
  const KEY = "ma-security-assessment", DRAFT = "ma-security-answers", MIN_GROUP = 3, MAX_PEOPLE = 60;
  const EXAMPLE_ONLY = "This is the example. Choose New to collect real answers.";
  const $ = (s, r = document) => r.querySelector(s);
  const app = $("#app");
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

  /* ── Questions, indexed ── */
  const RADARS = DATA.radars.map(r => {
    const items = [];
    r.sections.forEach((s, si) => s.items.forEach(i => items.push({ ...i, section: s.name, si, radar: r.id, no: items.length + 1 })));
    return { ...r, items };
  });
  const byId = Object.fromEntries(RADARS.map(r => [r.id, r]));
  const ITEM = Object.fromEntries(RADARS.flatMap(r => r.items.map(i => [i.id, i])));
  const level = (it, v) => v % 2 ? it.levels[(v - 1) / 2] : `Between ${v - 1} and ${v + 1}`;

  /* ── Storage ── */
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const store = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, "0")).join("");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  /* ── Answer codes: MAS<version>.<id>.<role>.<scores per radar>.<check>
        "-" = radar not asked, 0 = "I don't know" ── */
  const check = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1296; return h.toString(36).padStart(2, "0"); };
  function encode(p) {
    const parts = RADARS.map(r => r.items.some(i => i.id in p.a) ? r.items.map(i => p.a[i.id] || 0).join("") : "-");
    const s = [`MAS${DATA.VERSION}`, p.id, p.role, ...parts].join(".");
    return `${s}.${check(s)}`;
  }
  function decode(code) {
    const f = code.trim().split(".");
    if (!/^MAS\d+$/.test(f[0])) return { error: "is not an answer code" };
    if (f[0] !== `MAS${DATA.VERSION}`) return { error: "comes from another version of the questions" };
    if (f.length !== 4 + RADARS.length || check(f.slice(0, -1).join(".")) !== f.at(-1)) return { error: "is incomplete or was changed" };
    const [, id, role] = f, a = {};
    if (!/^[0-9a-f]{8}$/.test(id) || !Object.hasOwn(DATA.roles, role)) return { error: "is not valid" };
    for (const [n, r] of RADARS.entries()) {
      const s = f[3 + n];
      if (s === "-") continue;
      if (s.length !== r.items.length || !/^[0-5]+$/.test(s)) return { error: "is not valid" };
      r.items.forEach((it, i) => { a[it.id] = +s[i]; });
    }
    return { person: { id, role, a } };
  }

  /* ── Saved assessments: keep only what we recognise ── */
  const text = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
  const isDate = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v);
  function clean(d) {
    if (!d || d.app !== "ma-security" || !Array.isArray(d.radars) || !Array.isArray(d.people)) return null;
    const o = { app: "ma-security", v: 1, name: text(d.name, 120), date: isDate(d.date) ? d.date : today(), example: d.example === true,
      radars: RADARS.map(r => r.id).filter(i => d.radars.includes(i)), people: [], evidence: {}, notes: {}, actions: [] };
    if (!o.radars.length) return null;
    for (const p of d.people.slice(0, MAX_PEOPLE)) {
      if (!p || !/^[0-9a-f]{8}$/.test(p.id) || !Object.hasOwn(DATA.roles, p.role) || typeof p.a !== "object" || !p.a) continue;
      const a = {};
      for (const k in p.a) if (Object.hasOwn(ITEM, k) && Number.isInteger(p.a[k]) && p.a[k] >= 0 && p.a[k] <= 5) a[k] = p.a[k];
      if (!o.people.some(x => x.id === p.id)) o.people.push({ id: p.id, role: p.role, a });
    }
    for (const k in d.evidence || {}) if (Object.hasOwn(ITEM, k) && d.evidence[k] === true) o.evidence[k] = true;
    for (const k in d.notes || {}) if (Object.hasOwn(ITEM, k) && text(d.notes[k], 2000)) o.notes[k] = text(d.notes[k], 2000);
    if (Array.isArray(d.actions)) for (const x of d.actions.slice(0, 200)) if (x && Object.hasOwn(ITEM, x.item))
      o.actions.push({ item: x.item, what: text(x.what, 500), owner: text(x.owner, 120), due: isDate(x.due) ? x.due : "", done: x.done === true });
    return o;
  }

  let S = clean(load(KEY)), earlier = null;
  let tab = "collect", radar = null, compare = "", open = new Set(), draft = null, local = false;
  let warned = false;
  const save = () => { if (S && !store(KEY, S) && !warned) { warned = true; toast("This browser is not saving your work. Use Export JSON before you close the page."); } };

  /* ── Statistics ── */
  function stat(id, people = S.people) {
    const all = people.filter(p => id in p.a).map(p => p.a[id]), v = all.filter(Boolean);
    return { n: v.length, unknown: all.length - v.length, asked: all.length, v,
      avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, lo: Math.min(...v), hi: Math.max(...v) };
  }
  const roleCount = (r, rad) => S.people.filter(p => p.role === r && (!rad || rad.items.some(i => i.id in p.a))).length;
  const comparePeople = () => compare === "earlier" ? earlier?.people : compare ? S.people.filter(p => p.role === compare) : null;

  function topics(r) {
    const a = r.items.map(i => ({ i, s: stat(i.id) })), out = [], used = new Set();
    const add = (list, n, why) => { for (const x of list) { if (!n) break; if (used.has(x.i.id)) continue; used.add(x.i.id); out.push({ ...x, why: why(x.s) }); n--; } };
    add(a.filter(x => x.s.n > 1 && x.s.hi - x.s.lo >= 2).sort((x, y) => (y.s.hi - y.s.lo) - (x.s.hi - x.s.lo) || x.s.avg - y.s.avg), 2,
      s => `Answers run from ${s.lo} to ${s.hi}. Ask what each side has seen.`);
    add(a.filter(x => x.s.asked > 2 && x.s.unknown / x.s.asked >= 1 / 3).sort((x, y) => y.s.unknown / y.s.asked - x.s.unknown / x.s.asked), 1,
      s => `${s.unknown} of ${s.asked} people do not know. Find out who does.`);
    add(a.filter(x => x.s.n && x.s.avg < 3).sort((x, y) => x.s.avg - y.s.avg), 2, s => `Low average: ${s.avg.toFixed(1)}. Agree one small next step.`);
    add(a.filter(x => x.s.n && x.s.avg >= 3.5 && !S.evidence[x.i.id]).sort((x, y) => y.s.avg - x.s.avg), 1, s => `Scored ${s.avg.toFixed(1)}, but no evidence seen yet.`);
    return out;
  }

  /* ── Radar drawing ── */
  function wrap(t, n) { const o = [""]; for (const w of t.split(" ")) { const l = o.length - 1; if (o[l] && (o[l] + " " + w).length > n) o.push(w); else o[l] += (o[l] ? " " : "") + w; } return o; }
  function drawRadar(r, compact, other) {
    const W = compact ? 360 : 720, R = compact ? 140 : 222, H = compact ? 360 : 600, cx = W / 2, cy = H / 2;
    const N = r.items.length, st = 2 * Math.PI / N, f = -Math.PI / 2;
    const P = (a, q) => [cx + Math.cos(a) * q, cy + Math.sin(a) * q], q = v => R * (.14 + .86 * v / 5), fx = p => p.map(n => n.toFixed(1)).join(" ");
    const arc = (a, b, i, o) => { const L = b - a > Math.PI ? 1 : 0; return `M${fx(P(a, o))}A${o} ${o} 0 ${L} 1 ${fx(P(b, o))}L${fx(P(b, i))}A${i} ${i} 0 ${L} 0 ${fx(P(a, i))}Z`; };
    let h = "", k = 0;
    r.sections.forEach((s, si) => {
      const a = f + k * st, b = a + s.items.length * st, last = si === r.sections.length - 1 && si % 2 === 0;
      h += `<path class="bg${si % 2}" d="${arc(a, b, 1, R)}"/><path class="s${last ? 2 : si % 2}" d="${arc(a + .012, b - .012, R + 3, R + (compact ? 11 : 27))}"/>`;
      if (!compact) {
        const m = (a + b) / 2, low = Math.sin(m) > .1, t = R + (low ? 19.5 : 10.5), [p, z] = low ? [P(b, t), P(a, t)] : [P(a, t), P(b, t)], id = `arc-${r.id}-${si}`;
        h += `<path id="${id}" fill="none" d="M${fx(p)}A${t} ${t} 0 0 ${low ? 0 : 1} ${fx(z)}"/><text class="sec" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${esc(s.name)}</textPath></text>`;
      }
      k += s.items.length;
    });
    for (let v = 1; v < 6; v++) h += `<circle class="ring" cx="${cx}" cy="${cy}" r="${q(v)}"/>`;
    const line = (people, cls) => { const pts = r.items.map((it, i) => { const s = stat(it.id, people); return s.n ? P(f + (i + .5) * st, q(s.avg)) : null; }).filter(Boolean); return pts.length > 1 ? `<path class="${cls}" d="M${pts.map(fx).join("L")}${pts.length === N ? "Z" : ""}"/>` : ""; };
    let marks = "", labels = "";
    r.items.forEach((it, i) => {
      const a = f + (i + .5) * st, s = stat(it.id), w = st * .3, e = P(a, R);
      h += `<line class="spoke" x1="${cx}" y1="${cy}" x2="${e[0]}" y2="${e[1]}"/>`;
      if (s.n) {
        h += `<path class="span" d="${arc(a - w, a + w, q(s.lo) - 5, q(s.hi) + 5)}"/>`;
        const by = {}; s.v.forEach(v => { by[v] = (by[v] || 0) + 1; });
        for (const v in by) for (let j = 0; j < by[v]; j++) { const g = (j - (by[v] - 1) / 2) * Math.min(8, 2 * w * q(+v) / by[v]), [x, y] = P(a, q(+v)); h += `<circle class="dot" r="3" cx="${x - Math.sin(a) * g}" cy="${y + Math.cos(a) * g}"/>`; }
        const [x, y] = P(a, q(s.avg)); marks += `<circle class="pt${S.evidence[it.id] ? " ev" : ""}" r="6.5" cx="${x}" cy="${y}"/>`;
      }
      const [x, y] = P(a, R + (compact ? 24 : 36)), c = Math.cos(a), L = compact ? [String(it.no)] : wrap(`${it.no} ${it.name}`, 16);
      const an = compact || Math.abs(c) < .12 ? "middle" : c > 0 ? "start" : "end", dy = compact ? 5 : (Math.sin(a) < -.7 ? -(L.length - 1) * 15 - 7 : Math.sin(a) > .7 ? 8 : -(L.length - 1) * 7.5) + 4;
      labels += `<g data-go="${it.id}"><path class="hit" d="${arc(a - st / 2, a + st / 2, 1, R)}"/><text text-anchor="${an}">${L.map((t, j) => `<tspan x="${x}" y="${y + dy + j * 15}">${esc(t)}</tspan>`).join("")}</text></g>`;
    });
    h += (other ? line(other, "cmp") : "") + line(S.people, "avg") + marks;
    for (let v = 1; v < 6; v++) h += `<text class="num" x="${cx + 4}" y="${cy - q(v) + 13}">${v}</text>`;
    return `<svg class="radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar for ${esc(r.name)}. The same numbers are in the list of practices.">${h}${labels}</svg>`;
  }
  const keyRow = other => `<div class="key radar"><span><svg viewBox="0 0 18 14"><rect class="span" width="18" height="14" rx="3"/></svg>Lowest to highest answer</span><span><svg viewBox="0 0 18 14"><circle class="pt ev" cx="9" cy="7" r="5.5"/></svg>Average, evidence seen</span><span><svg viewBox="0 0 18 14"><circle class="pt" cx="9" cy="7" r="5.5"/></svg>Average, no evidence yet</span>${other ? `<span><svg viewBox="0 0 18 14"><line class="cmp" x1="0" y1="7" x2="18" y2="7"/></svg>${esc(other)}</span>` : ""}</div>`;

  /* ── Small helpers ── */
  let tt; function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 4500); }
  const copy = (v, ok) => navigator.clipboard ? navigator.clipboard.writeText(v).then(() => toast(ok), () => toast("Copying was blocked. Select the text and copy it.")) : toast("Copying was blocked. Select the text and copy it.");
  function download(name, data, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
  const fileName = ext => `security-assessment-${(S.name || "team").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "team"}-${S.date}.${ext}`;
  const inviteLink = () => location.href.split("#")[0] + "#answer-" + S.radars.join("-");

  /* ── Home ── */
  function home() {
    $("#tools").innerHTML = "";
    app.innerHTML = `<div class="home"><div class="wrap stack">
      <h1>How secure is the way you build software?</h1>
      <p class="lede">A short entry assessment for teams. Everyone answers alone, then you look together at where the answers differ. It shows where to start. It is not an audit.</p>
      <h2>Choose what to assess</h2>
      <div class="grid4">${RADARS.map((r, i) => `<label class="card pickr"><span class="row"><input type="checkbox" name="r" value="${r.id}" ${i === 0 ? "checked" : ""}><b>${esc(r.name)}</b></span><span>${esc(r.about)}</span><span class="small">${r.items.length} questions. ${esc(r.who)}</span></label>`).join("")}</div>
      <div class="grid2"><div><label for="tname">Team or system</label><input type="text" id="tname" maxlength="120" placeholder="Payments team" autocomplete="off"></div></div>
      <div class="row"><button class="primary" data-do="start">Start an assessment</button><button data-do="example">See an example</button><button data-do="open">Open a saved file</button></div>
    </div></div>
    <div class="wrap stack"><h2>How it works</h2><ol class="steps">
      <li><b>Invite</b>Send one link to the team. Nobody needs an account.</li>
      <li><b>Answer alone</b>Each person picks the description closest to what really happens, then sends you a short code.</li>
      <li><b>Discuss</b>Start with the widest differences. Ask to see the evidence.</li>
      <li><b>Act</b>Agree a few actions with an owner and a date, and print the report.</li></ol>
      ${about()}</div>`;
  }
  const about = () => `<h2>What it covers, and what it does not</h2><p class="lede">It covers how software is designed, built, tested and run, and the culture around it. It does not assess networks, staff devices, physical security or legal compliance, so a good result is not proof of compliance.</p>
    <p class="small">The questions are original and draw on these books: ${Object.values(DATA.books).map(esc).join("; ")}. The authors have not reviewed or endorsed this tool.</p>`;

  /* ── Workspace ── */
  function work() {
    if (!S.radars.includes(radar)) radar = S.radars[0];
    $("#tools").innerHTML = `<button data-do="json">Export JSON</button><button data-do="csv">Export CSV</button><button data-do="open">Open</button><button data-do="new">New</button>`;
    const tabs = { collect: `Answers (${S.people.length})`, results: "Results", actions: `Actions (${S.actions.length})`, report: "Report" };
    app.innerHTML = `<div class="wrap stack"><div class="noprint stack">
      <div class="grid2"><div><label for="name">Team or system</label><input type="text" id="name" maxlength="120" value="${esc(S.name)}" autocomplete="off"></div><div><label for="date">Date</label><input type="date" id="date" value="${S.date}"></div></div>
      ${S.example ? `<p class="warn">This is an example with an invented team. Choose New to start your own.</p>` : ""}
      <div class="tabs" role="tablist">${Object.entries(tabs).map(([k, v]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${v}</button>`).join("")}</div></div>
      <div id="view" class="stack">${{ collect, results, actions, report }[tab]()}</div></div>`;
  }

  function collect() {
    return `<div class="res"><div class="stack">
      <h2>1. Invite the team</h2><p>Send this link. It opens the questions only: ${S.radars.map(i => esc(byId[i].name)).join(", ")}.</p>
      <p class="code" id="invite">${esc(inviteLink())}</p><button class="primary" data-do="copylink">Copy link</button>
      <h2>2. Add their codes</h2><label for="codes">Paste one or more answer codes</label><textarea id="codes" spellcheck="false" placeholder="MAS1…"></textarea>
      <div class="row"><button class="primary" data-do="addcodes">Add answers</button><button data-do="answerhere">Answer on this device</button></div>
      </div><div class="card stack"><h2>Answers so far</h2>${S.people.length ? `<ol class="ans">${S.people.map((p, i) => `<li><span><b>Answer ${i + 1}</b> · ${esc(DATA.roles[p.role])} <span class="small">${Object.values(p.a).filter(Boolean).length} scored</span></span><button data-del="${p.id}" aria-label="Remove answer ${i + 1}">Remove</button></li>`).join("")}</ol>` : `<p>None yet.</p>`}
      <p class="small">Codes hold a role and scores, not a name. In a small team a role can still identify a person, so agree how you will use the answers first.</p></div></div>`;
  }

  function results() {
    const r = byId[radar], answered = r.items.some(i => stat(i.id).asked);
    const roles = Object.keys(DATA.roles).filter(k => roleCount(k, r) >= MIN_GROUP);
    if (compare && compare !== "earlier" && !roles.includes(compare)) compare = "";
    const other = comparePeople(), label = compare === "earlier" ? `Earlier: ${earlier.date}` : compare ? `Only: ${DATA.roles[compare]}` : "";
    const head = `<div class="row seg">${S.radars.map(i => `<button data-radar="${i}" aria-pressed="${i === radar}">${esc(byId[i].name)}</button>`).join("")}</div>`;
    if (!answered) return head + `<p class="lede">No answers for this radar yet. Add answer codes first.</p>`;
    const t = topics(r);
    return head + `<div class="res"><div class="stack">${drawRadar(r, matchMedia("(max-width:560px)").matches, other)}${keyRow(label)}
        <p class="small">The centre is 1 and the outer ring is 5. A short blue bar means people agree. A long one means they see different things, so talk before you trust the average.</p>
        <div class="grid2"><div><label for="cmp">Compare with</label><select id="cmp"><option value="">Nothing</option>${roles.map(k => `<option value="${k}" ${compare === k ? "selected" : ""}>${esc(DATA.roles[k])}</option>`).join("")}${earlier ? `<option value="earlier" ${compare === "earlier" ? "selected" : ""}>Earlier assessment, ${earlier.date}</option>` : ""}</select></div><div class="row"><button data-do="openearlier">Load an earlier file</button></div></div>
        <p class="small">Groups appear when at least ${MIN_GROUP} people with the same role have answered.</p></div>
      <aside class="card stack"><h2>Talk about these first</h2>${t.length ? `<ul class="talk">${t.map(x => `<li><button class="link" data-go="${x.i.id}">${x.i.no} ${esc(x.i.name)}</button><p>${esc(x.why)}</p></li>`).join("")}</ul>` : "<p>No wide differences or low scores.</p>"}</aside></div>
      <h2>All practices</h2>${r.sections.map(s => `<h3>${esc(s.name)}</h3><div>${s.items.map(i => practice(ITEM[i.id])).join("")}</div>`).join("")}`;
  }
  function practice(it) {
    const s = stat(it.id), cnt = v => s.v.filter(x => x === v).length;
    return `<details class="pr" id="p-${it.id}" data-item="${it.id}" ${open.has(it.id) ? "open" : ""}><summary><span><b>${it.no} ${esc(it.name)}</b></span>
      <span class="dist" aria-label="How many people chose each score from 1 to 5">${[1, 2, 3, 4, 5].map(v => `<i class="${cnt(v) ? "on" : ""}">${cnt(v) || "·"}</i>`).join("")}</span>
      <span>${s.n ? `Avg <b>${s.avg.toFixed(1)}</b>` : "No score"}</span><span class="evs small">${S.evidence[it.id] ? "Evidence seen" : ""}</span></summary>
      <div class="body stack"><p>${esc(it.ask)}</p><ul class="lv">${[1, 2, 3, 4, 5].filter(v => v % 2 || cnt(v)).map(v => `<li class="${cnt(v) ? "" : "none"}"><b>${v}</b><span>${esc(level(it, v))}</span><span>${cnt(v) ? plural(cnt(v), "person", "people") : ""}</span></li>`).join("")}${s.unknown ? `<li><b>?</b><span>I don't know</span><span>${plural(s.unknown, "person", "people")}</span></li>` : ""}</ul>
      <p><b>Ask to see:</b> ${esc(it.see)}.</p>
      <label class="chk"><input type="checkbox" data-ev="${it.id}" ${S.evidence[it.id] ? "checked" : ""}>We have seen evidence</label>
      <div><label for="n-${it.id}">Notes from the discussion</label><textarea id="n-${it.id}" data-note="${it.id}" maxlength="2000">${esc(S.notes[it.id])}</textarea></div>
      <button data-act="${it.id}">Add an action</button></div></details>`;
  }

  const actions = () => `<h2>Actions</h2><p>Choose a few. One finished action is worth more than ten open ones.</p>${S.actions.length ? S.actions.map((a, i) => `<div class="act"><input type="checkbox" data-f="done" data-i="${i}" ${a.done ? "checked" : ""} aria-label="Done">
      <input type="text" class="what" data-f="what" data-i="${i}" maxlength="500" value="${esc(a.what)}" placeholder="What will change?" aria-label="Action"><input type="text" class="own" data-f="owner" data-i="${i}" maxlength="120" value="${esc(a.owner)}" placeholder="Owner" aria-label="Owner"><input type="date" data-f="due" data-i="${i}" value="${a.due}" aria-label="Due date"><button data-rm="${i}">Remove</button>
      <p class="small">${esc(byId[ITEM[a.item].radar].name)}: ${esc(ITEM[a.item].name)}</p></div>`).join("") : `<p>None yet. Open a practice in Results and choose Add an action.</p>`}`;

  function report() {
    const groups = Object.entries(DATA.roles).map(([k, v]) => [v, roleCount(k)]).filter(x => x[1]);
    return `<div class="rep stack"><div class="row noprint"><button class="primary" data-do="print">Print or save as PDF</button></div>
      <h1>Software security assessment</h1><p class="lede"><b>${esc(S.name || "Unnamed team")}</b> · ${S.date} · ${plural(S.people.length, "person", "people")} answered${groups.length ? ` (${groups.map(g => `${esc(g[0])} ${g[1]}`).join(", ")})` : ""}</p>
      ${S.example ? `<p class="warn">Example with an invented team.</p>` : ""}
      <p>These are people's own answers, not an audit. Read the differences between people before the averages. This report lists weaknesses, so share it only with people who need it.</p>
      <h2>Agreed actions</h2>${S.actions.length ? `<table><thead><tr><th>Action</th><th>Practice</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead><tbody>${S.actions.map(a => `<tr><td>${esc(a.what || "Not described")}</td><td>${esc(ITEM[a.item].name)}</td><td>${esc(a.owner || "None")}</td><td>${a.due || "None"}</td><td>${a.done ? "Done" : "Open"}</td></tr>`).join("")}</tbody></table>` : "<p>No actions agreed yet.</p>"}
      ${S.radars.map(id => { const r = byId[id]; if (!r.items.some(i => stat(i.id).asked)) return `<section class="stack"><h2>${esc(r.name)}</h2><p>No answers.</p></section>`;
        return `<section class="stack"><h2>${esc(r.name)}</h2><div class="rad">${drawRadar(r, false)}</div>${keyRow("")}<h3>Talk about these first</h3><ul class="talk">${topics(r).map(x => `<li><b>${x.i.no} ${esc(x.i.name)}.</b> ${esc(x.why)}</li>`).join("") || "<li>No wide differences or low scores.</li>"}</ul>
        <table><thead><tr><th>Practice</th><th>Average</th><th>Lowest to highest</th><th>Evidence</th></tr></thead><tbody>${r.items.map(i => { const s = stat(i.id); return `<tr><td>${i.no} ${esc(i.name)}${S.notes[i.id] ? `<br><span class="small">${esc(S.notes[i.id])}</span>` : ""}</td><td>${s.n ? s.avg.toFixed(1) : "None"}</td><td>${s.n ? `${s.lo} to ${s.hi}` : "None"}</td><td>${S.evidence[i.id] ? "Seen" : "Not yet"}</td></tr>`; }).join("")}</tbody></table></section>`; }).join("")}
      <div class="stack">${about()}<p>Mindful Agile · mindful-agile.com · info@mindful-agile.com</p></div>
      <p class="noprint">Want help with what you found? <a href="../../#contact">Book a discovery call</a>.</p></div>`;
  }

  /* ── Questionnaire ── */
  const qItems = () => draft.radars.flatMap(i => byId[i].items);
  function startAnswers(radars, here) {
    const d = here ? null : load(DRAFT);
    local = here;
    draft = d && Array.isArray(d.radars) && d.radars.join() === radars.join() && d.a && /^[0-9a-f]{8}$/.test(d.id) ? { id: d.id, role: Object.hasOwn(DATA.roles, d.role) ? d.role : "", radars, a: Object.fromEntries(Object.entries(d.a).filter(([k, v]) => Object.hasOwn(ITEM, k) && Number.isInteger(v) && v >= 0 && v <= 5)), at: -1 } : { id: newId(), role: "", radars, a: {}, at: -1 };
    question();
  }
  function question() {
    $("#tools").innerHTML = local ? `<button data-do="leave">Back to the assessment</button>` : "";
    const list = qItems(), n = list.length, done = list.filter(i => i.id in draft.a).length;
    if (!local) store(DRAFT, { id: draft.id, role: draft.role, radars: draft.radars, a: draft.a });
    if (draft.at < 0) {
      app.innerHTML = `<div class="wrap narrow stack"><h1>Your answers</h1><p class="lede">${n} questions about how your team builds software. Answer alone, and choose what really happens today, not what is planned.</p>
        <div><label for="role">Your role</label><select id="role"><option value="">Choose one</option>${Object.entries(DATA.roles).map(([k, v]) => `<option value="${k}" ${draft.role === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div>
        <p>${local ? "Your answers are added to this assessment when you finish." : "At the end you get a short code to send to your facilitator. It holds your role and scores, not your name. Nothing is sent automatically."}</p>
        <button class="primary" data-do="begin">${done ? "Continue" : "Start"}</button></div>`;
      return;
    }
    if (draft.at >= n) {
      const p = { id: draft.id, role: draft.role, a: draft.a };
      if (local) { S.people.push(p); draft = null; save(); tab = "collect"; work(); toast("Answers added."); return; }
      app.innerHTML = `<div class="wrap narrow stack"><h1>Done. Send your code</h1><p class="lede">Copy this code and send it to your facilitator by chat or email.</p><p class="code">${esc(encode(p))}</p>
        <div class="row"><button class="primary" data-do="copycode">Copy code</button><button data-do="back">Change my answers</button></div>
        <p class="small">If you change an answer, send the new code. It replaces the old one. Your answers stay in this browser until you clear them.</p><button class="link" data-do="cleardraft">Clear my answers from this browser</button></div>`;
      return;
    }
    const it = list[draft.at], v = draft.a[it.id];
    app.innerHTML = `<div class="wrap narrow stack"><progress max="${n}" value="${draft.at}" aria-label="Progress"></progress><p class="small">Question ${draft.at + 1} of ${n} · ${esc(byId[it.radar].name)}, ${esc(it.section)}</p>
      <h2 id="q" tabindex="-1">${esc(it.ask)}</h2>
      <div class="opts" role="group" aria-labelledby="q">${[1, 2, 3, 4, 5].map(x => `<button data-v="${x}" class="${x % 2 ? "" : "mid"}" aria-pressed="${v === x}"><b>${x}</b><span>${esc(level(it, x))}</span></button>`).join("")}<button data-v="0" class="mid" aria-pressed="${v === 0}"><b>?</b><span>I don't know</span></button></div>
      <div class="row"><button data-do="back">Back</button>${v !== undefined ? `<button data-do="next">Next</button>` : ""}</div></div>`;
    $("#q").focus({ preventScroll: true }); scrollTo(0, 0);
  }

  /* ── Example ── */
  function example() {
    const seed = n => () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648, rnd = seed(42);
    const base = { delivery: 2.7, coding: 3.5, threats: 2.1, culture: 2.6 }, lift = { dev: 0, tst: -.3, ops: -.2, sec: -.5, led: 1.3, prd: .2 };
    const people = ["dev", "dev", "dev", "tst", "ops", "prd", "led", "led", "led"].map((role, n) => ({ id: (n + 1).toString(16).padStart(8, "0"), role, a: {} })), mood = {};
    RADARS.forEach(r => r.items.forEach(i => { mood[i.id] = base[r.id] + (rnd() - .5) * 2.4; people.forEach(p => { p.a[i.id] = rnd() < .05 ? 0 : Math.max(1, Math.min(5, Math.round(mood[i.id] + lift[p.role] + (rnd() - .5) * 1.4))); }); }));
    return clean({ app: "ma-security", name: "Example: Payments team", date: today(), example: true, radars: RADARS.map(r => r.id), people,
      evidence: { "delivery.code-review": true, "coding.safe-queries": true, "coding.authentication": true, "threats.shared-diagram": true, "culture.champions": true },
      notes: { "delivery.incident-and-recovery": "There is a plan, but nobody in the room has practised it." },
      actions: [{ item: "delivery.incident-and-recovery", what: "Practise restoring the payments database", owner: "Operations lead", due: "", done: false }] });
  }

  function addCodes(raw) {
    if (S.example) return toast(EXAMPLE_ONLY);
    const list = raw.match(/MAS\d+\.[\w.\-]+/g) || [];
    if (!list.length) return toast("No answer code found. Codes start with MAS.");
    let added = 0, replaced = 0; const bad = [];
    for (const c of list) {
      const r = decode(c.replace(/[.\-]+$/, ""));
      if (r.error) { bad.push(r.error); continue; }
      const a = Object.fromEntries(Object.entries(r.person.a).filter(([k]) => S.radars.includes(ITEM[k].radar)));
      if (!Object.keys(a).length) { bad.push("is for other radars"); continue; }
      const i = S.people.findIndex(p => p.id === r.person.id), p = { ...r.person, a };
      if (i >= 0) { S.people[i] = p; replaced++; } else if (S.people.length < MAX_PEOPLE) { S.people.push(p); added++; } else bad.push(`is over the limit of ${MAX_PEOPLE} people`);
    }
    if (added + replaced) { save(); work(); }
    toast([added && `${plural(added, "answer")} added.`, replaced && `${plural(replaced, "answer")} replaced.`, bad.length && `${plural(bad.length, "code")} not added. The first one ${bad[0]}.`].filter(Boolean).join(" "));
  }
  /* The saved assessment plus readable results. Opening the file reads only the
     saved part and works the results out again, so editing "results" has no effect. */
  function exportData() {
    const round = n => n === null ? null : Math.round(n * 100) / 100;
    return { ...S, exportedAt: new Date().toISOString(), results: S.radars.map(id => ({
      radar: byId[id].name,
      practices: byId[id].items.map(i => { const s = stat(i.id); return {
        id: i.id, section: i.section, practice: i.name, question: i.ask,
        average: round(s.avg), lowest: s.n ? s.lo : null, highest: s.n ? s.hi : null,
        scored: s.n, doNotKnow: s.unknown, evidenceSeen: !!S.evidence[i.id], notes: S.notes[i.id] || ""
      }; }),
      discussFirst: topics(byId[id]).map(x => ({ id: x.i.id, practice: x.i.name, reason: x.why }))
    })) };
  }
  function csv() {
    const safe = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const rows = [["Radar", "Section", "Practice", "Average", "Lowest", "Highest", "Do not know", "Evidence seen", "Notes", ...S.people.map((p, i) => `Answer ${i + 1} (${DATA.roles[p.role]})`)]];
    for (const id of S.radars) for (const i of byId[id].items) { const s = stat(i.id); rows.push([byId[id].name, i.section, i.name, s.n ? s.avg.toFixed(1) : "", s.n ? s.lo : "", s.n ? s.hi : "", s.unknown, S.evidence[i.id] ? "Yes" : "No", S.notes[i.id] || "", ...S.people.map(p => p.a[i.id] || "")]); }
    return "\ufeff" + rows.map(r => r.map(safe).join(",")).join("\r\n");
  }
  function go(id) { open.add(id); const d = document.getElementById("p-" + id); if (!d) return; d.open = true; d.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); $("summary", d).focus({ preventScroll: true }); }
  const unsaved = () => S && !S.example && (S.people.length || S.actions.length);
  const replaceOk = () => !unsaved() || confirm("This replaces the assessment in this browser. Use Export JSON first if you want to keep it. Continue?");

  /* ── Events ── */
  let fileUse = "open";
  const DO = {
    start() { const radars = [...document.querySelectorAll("[name=r]:checked")].map(x => x.value); if (!radars.length) return toast("Choose at least one radar."); S = clean({ app: "ma-security", name: $("#tname").value.trim(), date: today(), radars, people: [] }); tab = "collect"; earlier = null; compare = ""; save(); work(); scrollTo(0, 0); },
    example() { S = example(); tab = "results"; earlier = null; compare = ""; open.clear(); save(); work(); scrollTo(0, 0); },
    new() { if (!replaceOk()) return; S = null; store(KEY, null); earlier = null; compare = ""; open.clear(); home(); scrollTo(0, 0); },
    open() { fileUse = "open"; $("#file").click(); }, openearlier() { fileUse = "earlier"; $("#file").click(); },
    json() { download(fileName("json"), JSON.stringify(exportData(), null, 2), "application/json"); }, csv() { download(fileName("csv"), csv(), "text/csv"); },
    print() { print(); }, copylink() { copy(inviteLink(), "Link copied."); }, addcodes() { addCodes($("#codes").value); },
    answerhere() { if (S.example) return toast(EXAMPLE_ONLY); startAnswers(S.radars, true); }, leave() { if (!Object.keys(draft.a).length || confirm("Leave without adding these answers?")) { draft = null; work(); } },
    begin() { const r = $("#role").value; if (!r) return toast("Choose your role first."); draft.role = r; const i = qItems().findIndex(x => !(x.id in draft.a)); draft.at = i < 0 ? 0 : i; question(); },
    back() { draft.at--; question(); }, next() { draft.at++; question(); },
    copycode() { copy(encode(draft), "Code copied. Now send it to your facilitator."); },
    cleardraft() { if (confirm("Clear your answers from this browser? Copy your code first.")) { store(DRAFT, null); draft = { id: newId(), role: "", radars: draft.radars, a: {}, at: -1 }; question(); } }
  };
  document.addEventListener("click", e => {
    const b = e.target.closest("button,[data-go]"); if (!b) return; const d = b.dataset;
    if (d.do) DO[d.do]();
    else if (d.tab) { tab = d.tab; work(); $(`[data-tab="${tab}"]`).focus(); }
    else if (d.radar) { radar = d.radar; work(); $(`[data-radar="${radar}"]`).focus(); }
    else if (d.go) { if (tab === "results") go(d.go); }
    else if (d.v !== undefined) { draft.a[qItems()[draft.at].id] = +d.v; draft.at++; question(); }
    else if (d.del) { if (confirm("Remove this answer?")) { S.people = S.people.filter(p => p.id !== d.del); save(); work(); } }
    else if (d.act) { S.actions.push({ item: d.act, what: "", owner: "", due: "", done: false }); save(); tab = "actions"; work(); [...document.querySelectorAll(".what")].at(-1).focus(); }
    else if (d.rm) { S.actions.splice(+d.rm, 1); save(); work(); }
  });
  document.addEventListener("input", e => {
    const t = e.target, d = t.dataset;
    if (d.note) { if (t.value.trim()) S.notes[d.note] = t.value; else delete S.notes[d.note]; }
    else if (t.id === "name") S.name = t.value; else if (t.id === "date" && isDate(t.value)) S.date = t.value;
    else if (d.f) S.actions[+d.i][d.f] = d.f === "done" ? t.checked : t.value;
    else return;
    save();
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.ev) { const id = t.dataset.ev; if (t.checked) S.evidence[id] = true; else delete S.evidence[id]; save(); const y = scrollY; work(); scrollTo(0, y); $(`[data-ev="${id}"]`).focus({ preventScroll: true }); }
    else if (t.id === "cmp") { compare = t.value; const y = scrollY; work(); scrollTo(0, y); $("#cmp").focus({ preventScroll: true }); }
    else if (t.id === "file" && t.files[0]) {
      const f = t.files[0]; t.value = "";
      if (f.size > 2e6) return toast("This file is too large to be an assessment.");
      f.text().then(x => { let o = null; try { o = clean(JSON.parse(x)); } catch { /* not JSON */ }
        if (!o) return toast("This is not a saved assessment.");
        if (fileUse === "earlier") { earlier = o; compare = "earlier"; work(); toast("Earlier assessment loaded for comparison."); }
        else if (replaceOk()) { S = o; earlier = null; compare = ""; open.clear(); tab = S.people.length ? "results" : "collect"; save(); work(); } }, () => toast("The file could not be read."));
    }
  });
  document.addEventListener("toggle", e => { const id = e.target.dataset?.item; if (id) e.target.open ? open.add(id) : open.delete(id); }, true);
  document.addEventListener("keydown", e => { if (!draft || draft.at < 0 || draft.at >= qItems().length || e.ctrlKey || e.metaKey || e.altKey) return; if (/^[1-5]$/.test(e.key)) $(`[data-v="${e.key}"]`)?.click(); });

  function route() {
    const m = location.hash.match(/^#answer-([a-z-]+)$/), ids = m ? RADARS.map(r => r.id).filter(i => m[1].split("-").includes(i)) : [];
    if (ids.length) startAnswers(ids, false); else { draft = null; S ? work() : home(); }
  }
  addEventListener("hashchange", route);
  route();
})();
