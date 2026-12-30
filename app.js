(() => {
  "use strict";
  const TZ = "Europe/Warsaw";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fDate = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, day: "2-digit", month: "2-digit" });
  const fDateY = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
  const fDT = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const fMonth = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, month: "long", year: "numeric" });
  const monthKey = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date(iso));
  const num = (x, d = 2) => Math.abs(x).toFixed(d).replace(".", ",");
  const sR = (x, d = 2) => (x > 0.004 ? "+" : x < -0.004 ? "−" : "") + num(x, d) + "R";
  const cls = (x) => (x > 0.05 ? "pos" : x < -0.05 ? "neg" : "");
  let SYM = "";
  const px = (v) => (/^[A-Z]{6}$/.test(SYM) && !/^(XAU|BTC|ETH|UNI)/.test(SYM) ? Number(v).toFixed(/JPY/.test(SYM) ? 3 : 5) : String(v)).replace(".", ",");
  const nice = (s) => (/^[A-Z0-9]{2,10}USDT$/.test(s) ? s.slice(0, -4) + "/USDT" : /^[A-Z]{6}$/.test(s) ? s.slice(0, 3) + "/" + s.slice(3) : s);
  const SIDE = { buy: "kupno", sell: "sprzedaż" };
  const MARKETS = ["złoto", "waluty", "krypto", "indeksy", "akcje"];
  const PUBLIC = document.documentElement.dataset.mode === "public";
  const STATUS = [["all", "Wszystkie"], ["zamknięta", "Zamknięte"], ["otwarta", "Aktywne / otwarte"], ["bez domknięcia", "Bez domknięcia"], ["pominięta", "Pominięte"]];
  const plural = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
  const state = { status: "all", market: "all", month: "all", limit: 25, period: "all", sort: "new", by: "market", calOff: 0 };
  const PERIODS = [["all", "Całość"], ["month", "Ten miesiąc"], ["30d", "30 dni"], ["7d", "7 dni"], ["day", "Dziś"]];
  const dayKey = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const isActiveTp = (t) => t.status === "otwarta" && t.rRealized != null && Array.isArray(t.tpHit) && t.tpHit.length > 0;
  const isCounted = (t) => t.status === "zamknięta" || isActiveTp(t);
  const effR = (t) => (t.status === "zamknięta" ? t.r : isActiveTp(t) ? t.rRealized : null);
  const effDate = (t) => (t.status === "zamknięta" ? t.closed : isActiveTp(t) ? (t.lastUpdate || t.opened) : t.opened);
  const inPeriod = (iso) => {
    if (state.period === "all") return true;
    const now = new Date(), d = new Date(iso);
    if (state.period === "day") return dayKey(iso) === dayKey(now.toISOString());
    if (state.period === "month") return monthKey(iso) === monthKey(now.toISOString());
    return now - d <= (state.period === "7d" ? 7 : 30) * 864e5;
  };
  const P = () => T.filter((t) => (isCounted(t) ? inPeriod(effDate(t)) : true));
  let T = [];

  function stats(list) {
    const c = list.filter(isCounted).sort((a, b) => effDate(a).localeCompare(effDate(b)));
    const closedOnly = list.filter((t) => t.status === "zamknięta");
    const activeTp = list.filter(isActiveTp);
    const rs = c.map(effR);
    let cum = 0, pk = 0, dd = 0;
    const curve = c.map((t) => { const rv = effR(t); cum += rv; pk = Math.max(pk, cum); dd = Math.min(dd, cum - pk); return { t, r: rv, at: effDate(t), cum }; });
    const win = rs.filter((x) => x > 0.05).length, loss = rs.filter((x) => x < -0.05).length;
    const gw = rs.filter((x) => x > 0).reduce((a, b) => a + b, 0), gl = -rs.filter((x) => x < 0).reduce((a, b) => a + b, 0);
    const closedSum = closedOnly.reduce((a, t) => a + t.r, 0), activeTpSum = activeTp.reduce((a, t) => a + t.rRealized, 0);
    return {
      pf: gl ? gw / gl : Infinity,
      avgWin: win ? rs.filter((x) => x > 0.05).reduce((a, b) => a + b, 0) / win : 0,
      avgLoss: loss ? rs.filter((x) => x < -0.05).reduce((a, b) => a + b, 0) / loss : 0,
      c, n: c.length, win, loss, flat: c.length - win - loss,
      sum: cum, avg: c.length ? cum / c.length : 0, wr: c.length ? (win / c.length) * 100 : 0, dd, curve,
      closedCount: closedOnly.length, closedSum,
      activeTpCount: activeTp.length, activeTpSum,
      fullStops: closedOnly.filter((t) => t.r <= -0.95).length,
      rq: closedOnly.filter((t) => t.remainderByQuotes).length
    };
  }

  function renderSummary(s) {
    const big = $("#sumR");
    big.textContent = sR(s.sum);
    big.className = "big " + cls(s.sum);
    $("#sumLabel").textContent = s.activeTpCount ? "Suma R · zamknięte + aktywne po TP" : "Suma R · zamknięte transakcje";
    $("#sumSplit").innerHTML = s.activeTpCount
      ? `${s.closedCount} ${plural(s.closedCount, "zamknięta", "zamknięte", "zamkniętych")} (${sR(s.closedSum)}) + ${s.activeTpCount} ${plural(s.activeTpCount, "aktywna po TP", "aktywne po TP", "aktywnych po TP")} (${sR(s.activeTpSum)}, stop na BE)`
      : "";
    const first = T.reduce((m, t) => (t.opened < m ? t.opened : m), T[0].opened);
    const lbl = PERIODS.find((p) => p[0] === state.period)[1].toLowerCase();
    $("#sumHint").textContent = `${s.n} ${plural(s.n, "transakcja w wyniku", "transakcje w wyniku", "transakcji w wyniku")} ` +
      (state.period === "all" ? `od ${fDateY.format(new Date(first))}` : `· okres: ${lbl}`) +
      (s.rq ? ` · w ${s.rq} reszta policzona z notowań` : "");
    const tile = (l, v, h, c = "") => `<div class="tile"><span class="label">${l}</span><span class="v ${c}">${v}</span><span class="h">${h}</span></div>`;
    $("#tiles").innerHTML =
      tile("Skuteczność", num(s.wr, 0) + "%", `${s.win} na plus, ${s.loss} na minus${s.flat ? `, ${s.flat} na BE` : ""}`) +
      tile("Średni wynik", sR(s.avg), "na jedną policzoną transakcję", cls(s.avg)) +
      tile("Maks. obsunięcie", sR(s.dd, 1), "najgłębszy spadek krzywej od szczytu", s.dd < 0 ? "neg" : "") +
      tile("Stop loss", String(s.fullStops), "pełnych stopów −1R, wszystkie w sumie") +
      tile("Profit factor", s.pf === Infinity ? "∞" : num(s.pf, 2), "suma zysków do sumy strat, w R") +
      tile("Zysk / strata", `${sR(s.avgWin)} <span class="slash">/</span> ${sR(s.avgLoss)}`, "średnio na transakcję na plus i na minus");
    const un = T.filter((t) => t.status === "bez domknięcia"), op = T.filter((t) => t.status === "otwarta");
    const realized = un.reduce((a, t) => a + t.rRealized, 0);
    $("#unsettledNote").innerHTML = !un.length
      ? (op.length ? `Aktywne w grze: ${op.length}. Do wyniku wchodzi część już zrealizowana na TP (pozostała część ma stop na BE i zostanie doliczona po zamknięciu).` : "")
      : `<b>${un.length} ${plural(un.length, "transakcja", "transakcje", "transakcji")} bez domknięcia</b> nie ${un.length === 1 ? "wchodzi" : "wchodzą"} do sumy: po TP w kanale nie napisałem, jak zamknęła się reszta. Zamknięte części dają razem ${sR(realized)}, reszta to brak danych.` + (op.length ? ` Aktywne teraz: ${op.length}.` : "");
  }

  function renderCurve(s) {
    const el = $("#curve");
    if (!s.n) { el.innerHTML = `<p class="empty">Brak transakcji w tym okresie.</p>`; $("#curveFoot").textContent = ""; return; }
    const pts = [{ cum: 0, t: null, r: 0, at: null }].concat(s.curve);
    const W = el.clientWidth || 600, H = el.clientHeight || 280, pl = 40, pr = 12, pt = 12, pb = 28;
    const ys = pts.map((p) => p.cum);
    const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys);
    const step = (() => { const raw = (hi - lo) / 4 || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; })();
    const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const X = (i) => pl + (i / Math.max(1, pts.length - 1)) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
    let g = "";
    for (let v = y0; v <= y1 + 1e-9; v += step) {
      g += `<line class="${Math.abs(v) < 1e-9 ? "zero" : "gridl"}" x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${v > 0 ? "+" : v < 0 ? "−" : ""}${num(v, step < 1 ? 1 : 0)}</text>`;
    }
    const ticks = [];
    let lastM = "";
    pts.forEach((p, i) => { if (!p.t) return; const m = monthKey(p.at); if (m !== lastM) { ticks.push([i, p.at]); lastM = m; } });
    ticks.forEach(([i, d]) => { g += `<text class="axis" x="${X(i)}" y="${H - 8}" text-anchor="start">${esc(fMonth.format(new Date(d)).split(" ")[0])}</text>`; });
    const d = pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(p.cum).toFixed(1)).join("");
    const area = d + `L${X(pts.length - 1).toFixed(1)},${Y(0)}L${X(0)},${Y(0)}Z`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${g}<path class="area" d="${area}"/><path class="line" d="${d}"/><line class="cross" id="cx" y1="${pt}" y2="${H - pb}" x1="-10" x2="-10"/><circle class="dot" id="cd" r="5" cx="-10" cy="-10"/></svg><div class="tip" id="tip"></div>`;
    const svg = el.querySelector("svg"), tip = el.querySelector("#tip"), cx = el.querySelector("#cx"), cd = el.querySelector("#cd");
    const move = (ev) => {
      const r = svg.getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(1, Math.min(pts.length - 1, Math.round(((x - pl) / (W - pl - pr)) * (pts.length - 1))));
      const p = pts[i];
      cx.setAttribute("x1", X(i)); cx.setAttribute("x2", X(i));
      cd.setAttribute("cx", X(i)); cd.setAttribute("cy", Y(p.cum));
      cd.setAttribute("fill", p.r > 0.05 ? "var(--tp)" : p.r < -0.05 ? "var(--sl)" : "var(--muted)");
      const stLbl = isActiveTp(p.t) ? `w grze po TP (${fDT.format(new Date(p.at))})` : `zamknięta ${fDT.format(new Date(p.at))}`;
      tip.innerHTML = `<b>${esc(nice(p.t.sym))}</b> <span class="m">${SIDE[p.t.side]} · post #${p.t.post}</span><br><span class="m">${stLbl}</span><br>wynik <b class="${cls(p.r)}">${sR(p.r)}</b> · suma <b>${sR(p.cum)}</b>`;
      tip.style.opacity = 1;
      const tw = tip.offsetWidth, left = X(i) + 12 + tw > W ? X(i) - 12 - tw : X(i) + 12;
      tip.style.left = Math.max(0, left) + "px"; tip.style.top = Math.max(0, Y(p.cum) - 70) + "px";
    };
    const out = () => { tip.style.opacity = 0; cx.setAttribute("x1", -10); cx.setAttribute("x2", -10); cd.setAttribute("cx", -10); };
    svg.addEventListener("mousemove", move); svg.addEventListener("touchstart", move, { passive: true }); svg.addEventListener("touchmove", move, { passive: true });
    svg.addEventListener("mouseleave", out); svg.addEventListener("touchend", () => setTimeout(out, 1600));
    const peak = s.curve.reduce((m, p) => Math.max(m, p.cum), 0);
    $("#curveFoot").textContent = `${s.n} transakcji po kolei (zamknięte i częściowo zrealizowane po TP). Najwyżej: ${sR(peak)}. Teraz: ${sR(s.sum)}. Najgłębszy spadek od szczytu: ${sR(s.dd, 1)}.`;
    $("#curve").setAttribute("aria-label", `Wykres sumy R narastająco: ${s.n} transakcji, wynik ${sR(s.sum)}, maksymalne obsunięcie ${sR(s.dd, 1)}`);
  }

  function renderBreakdown() {
    const PT = P();
    const keys = state.by === "market" ? MARKETS : [...new Set(PT.filter(isCounted).map((t) => t.sym))];
    const rows = keys.map((m) => ({ m, s: stats(PT.filter((t) => t[state.by] === m)) })).filter((x) => x.s.n).sort((a, b) => (state.by === "sym" ? b.s.sum - a.s.sum : 0));
    const max = Math.max(...rows.map((x) => Math.abs(x.s.sum)), 1);
    $("#h-by").textContent = state.by === "market" ? "Według rynku" : "Według instrumentu";
    $("#byMarket").innerHTML = (rows.length ? rows.map(({ m, s }) => {
      const w = (Math.abs(s.sum) / max) * 50;
      const name = state.by === "market" ? m[0].toUpperCase() + m.slice(1) : nice(m);
      return `<div class="bar-row"><div>${esc(name)}<span class="n">${s.n}× · ${s.win} plus / ${s.loss} minus</span></div><div class="track"><div class="fill ${s.sum >= 0 ? "p" : "n"}" style="width:${w}%"></div></div><div class="val ${cls(s.sum)}">${sR(s.sum)}</div></div>`;
    }).join("") : `<p class="empty">Brak transakcji w tym okresie.</p>`) + (state.by === "market" ? `<p class="sub">Krypto to m.in. BTC, ETH i UNI, indeksy to GER40. Akcje: na razie bez transakcji z wejściem i stopem, więc 0.</p>` : "");
    const months = [...new Set(PT.filter(isCounted).map((t) => monthKey(effDate(t))))].sort();
    $("#byMonth").innerHTML = `<table class="mini"><thead><tr><th>Miesiąc</th><th class="r">Transakcje</th><th class="r">Skuteczność</th><th class="r">Suma R</th></tr></thead><tbody>` +
      months.map((mk) => {
        const s = stats(PT.filter((t) => isCounted(t) && monthKey(effDate(t)) === mk));
        const label = fMonth.format(new Date(mk + "-15T12:00:00Z"));
        const cntTxt = s.activeTpCount ? `${s.n} <span class="m">(${s.activeTpCount} w grze)</span>` : String(s.n);
        return `<tr><td>${label[0].toUpperCase() + label.slice(1)}</td><td class="r">${cntTxt}</td><td class="r">${num(s.wr, 0)}%</td><td class="r ${cls(s.sum)}"><b>${sR(s.sum)}</b></td></tr>`;
      }).join("") + `</tbody></table>`;
  }

  function evText(t, e) {
    const shares = t.tps.length === 3 ? [25, 35, 40] : t.tps.length === 4 ? [25, 25, 25, 25] : [];
    if (e.type === "tp") {
      const sh = e.share ? Math.round(e.share * 100) : shares[e.tp - 1];
      const tpPx = t.tps[e.tp - 1] != null ? px(t.tps[e.tp - 1]) : "";
      return `TP${e.tp} ${e.price ? "zrealizowany po " + px(e.price) : tpPx}${e.tp === t.tps.length ? ", zamknięta reszta" : sh ? `, zamknięte ${sh}%` : ""}`;
    }
    if (e.type === "be") return `Stop na BE${e.level ? " (" + px(e.level) + ")" : ""}`;
    if (e.type === "slexit") return `Stop loss ${px(e.level)} (stop jeszcze nie na BE), reszta zamknięta`;
    if (e.type === "beexit") return `Cena wróciła do BE (${px(e.level)}), reszta zamknięta`;
    if (e.type === "slmove") return `Stop przesunięty na ${px(e.level)}`;
    if (e.type === "sl") return t.tpHit && t.tpHit.length || t.events.some((x) => x.type === "slmove" || x.type === "be") ? "Reszta zamknięta na stopie" : "Stop loss";
    if (e.type === "close") return e.price ? `Reszta domknięta ręcznie po ${px(e.price)}` : "Reszta domknięta ręcznie, bez podanej ceny";
    return e.type;
  }

  function row(t) {
    SYM = t.sym;
    const d = fDate.format(new Date(t.opened));
    let res = "", sub = "";
    if (t.status === "zamknięta") { res = `<span class="${cls(t.r)}">${sR(t.r)}</span>`; sub = t.outcome; }
    else if (t.status === "bez domknięcia") { res = `<span class="part">${sR(t.rRealized)}</span>`; sub = `zamknięta część · ${Math.round(t.openShare * 100)}% brak danych`; }
    else if (t.status === "otwarta") {
      res = t.rRealized != null ? `<span class="part">${sR(t.rRealized)}</span>` : "w grze";
      sub = t.rRealized != null ? `w grze · zamknięte ${100 - Math.round(t.openShare * 100)}%, reszta na BE` : "otwarta";
    }
    else { res = "—"; sub = "nie liczę"; }
    const tags = (t.remainderByQuotes ? `<span class="tag">z notowań</span>` : "") + (isActiveTp(t) ? `<span class="tag">w grze po TP</span>` : "");
    const lv = `<div class="levels"><div class="lv e"><span class="k">Wejście</span><span class="x">${px(t.entry[0])} – ${px(t.entry[1])}</span></div><div class="lv s"><span class="k">Stop loss</span><span class="x">${px(t.sl)}</span></div>` +
      t.tps.map((p, i) => {
        if (p == null) return `<div class="lv t"><span class="k">Take profit ${i + 1}</span><span class="x m">w grze (VIP)</span></div>`;
        const rr = t.rrTp && t.rrTp[i] != null ? ` <span class="hit">${(t.tpHit || []).includes(i + 1) ? "✓ " : ""}${num(t.rrTp[i], 2)}R</span>` : "";
        return `<div class="lv t"><span class="k">Take profit ${i + 1}</span><span class="x">${px(p)}</span>${rr}</div>`;
      }).join("") + `</div>`;
    const ev = `<ul class="events"><li><time>${fDT.format(new Date(t.opened))}</time><span>Sygnał, post #${t.post}</span></li>` +
      t.events.map((e) => `<li><time>${fDT.format(new Date(e.at))}</time><span>${esc(evText(t, e))} · ${e.post == null ? "z notowań" + (e.priceSource ? " " + esc(e.priceSource) : "") : "post #" + e.post + (e.byQuotes ? ", czas z notowań" : "")}</span></li>`).join("") + `</ul>`;
    const notePl = (s) => s === "в посте дважды «Take-profit 3»; второй считаю TP4" ? "w poście dwukrotnie „Take-profit 3”; drugi liczę jako TP4" : s;
    const fl = (t.flags || []).map(notePl).filter((x) => !/stary dziennik|starym dzienniku|[\u0400-\u04FF]/i.test(x));
    const notes = (t.reason ? [notePl(t.reason)].filter((x) => !/[\u0400-\u04FF]/.test(x)) : []).concat(fl);
    const rl = rail(t);
    return `<details class="tr"><summary><span class="d">${d}</span><span><span class="sym">${esc(nice(t.sym))}</span><span class="side">${SIDE[t.side]}</span>${tags}</span><span class="meta">${esc(t.market)} · post #${t.post}<span class="d-m"> · ${d}</span></span><span class="res">${res}<small>${esc(sub)}</small></span></summary><div class="body">${rl}${lv}${ev}${notes.length ? `<div class="flags">${notes.map((n) => `<p>${esc(n[0].toUpperCase() + n.slice(1))}</p>`).join("")}</div>` : ""}</div></details>`;
  }

  function matchStatus(t, st) {
    if (st === "all") return t.status !== "pominięta";
    return t.status === st;
  }

  function renderFilters() {
    const cnt = (v) => T.filter((t) => matchStatus(t, v)).length;
    $("#fStatus").innerHTML = STATUS.filter(([v]) => cnt(v)).map(([v, l]) => `<button class="chip" role="radio" data-k="status" data-v="${v}" aria-checked="${state.status === v}">${l}<span class="c">${cnt(v)}</span></button>`).join("");
    $("#fMarket").innerHTML = [["all", "Wszystkie rynki"]].concat(MARKETS.filter((m) => T.some((t) => t.market === m && t.status !== "pominięta")).map((m) => [m, m[0].toUpperCase() + m.slice(1)]))
      .map(([v, l]) => `<button class="chip" role="radio" data-k="market" data-v="${v}" aria-checked="${state.market === v}">${l}</button>`).join("");
    const months = [...new Set(T.map((t) => monthKey(t.opened)))].sort().reverse();
    $("#fMonth").innerHTML = `<option value="all">Każdy miesiąc</option>` + months.map((m) => { const l = fMonth.format(new Date(m + "-15T12:00:00Z")); return `<option value="${m}" ${state.month === m ? "selected" : ""}>${l}</option>`; }).join("");
  }

  function renderList() {
    const SORT = {
      new: (a, b) => b.opened.localeCompare(a.opened),
      old: (a, b) => a.opened.localeCompare(b.opened),
      best: (a, b) => (b.r ?? b.rRealized ?? -9) - (a.r ?? a.rRealized ?? -9),
      worst: (a, b) => (a.r ?? a.rRealized ?? 9) - (b.r ?? b.rRealized ?? 9)
    };
    const items = P().filter((t) => matchStatus(t, state.status) && (state.market === "all" || t.market === state.market) && (state.month === "all" || monthKey(t.opened) === state.month))
      .sort(SORT[state.sort]);
    const shown = items.slice(0, state.limit);
    $("#list").innerHTML = items.length ? shown.map(row).join("") + (items.length > shown.length ? `<button class="chip more" id="more">Pokaż wszystkie (${items.length})</button>` : "") : `<p class="empty">Brak transakcji dla tych filtrów.</p>`;
    const m = $("#more"); if (m) m.addEventListener("click", () => { state.limit = 1e9; renderList(); });
  }

  function renderPeriods() {
    $("#fPeriod").innerHTML = PERIODS.map(([v, l]) => `<button class="chip" role="radio" data-period="${v}" aria-checked="${state.period === v}">${l}</button>`).join("");
    $("#periodNote").textContent = state.period === "all" ? "" : "Okres liczę po dacie zamknięcia lub ostatniego zrealizowanego TP.";
  }

  function renderAll() {
    const s = stats(P());
    renderPeriods(); renderSummary(s); renderCurve(s); renderBreakdown(); renderFilters(); renderList();
  }

  function rail(t) {
    const validTps = t.tps.filter((p) => p != null);
    const lv = [t.sl, t.entry[0], t.entry[1], ...validTps], lo = Math.min(...lv), hi = Math.max(...lv), span = hi - lo || 1;
    const X = (p) => ((t.side === "buy" ? p - lo : hi - p) / span) * 100;
    const mid = (t.entry[0] + t.entry[1]) / 2, e = X(mid), hit = t.tpHit && t.tpHit.length ? Math.max(...t.tpHit) : 0;
    const sl = t.status === "zamknięta" && t.r <= -0.95;
    let h = `<div class="rail" aria-hidden="true"><span class="rl-base"></span><span class="rl-risk" style="left:${Math.min(X(t.sl), e)}%;width:${Math.abs(e - X(t.sl))}%"></span>`;
    if (hit && t.tps[hit - 1] != null) h += `<span class="rl-win" style="left:${e}%;width:${X(t.tps[hit - 1]) - e}%"></span>`;
    h += `<span class="rl-n s${sl ? " on" : ""}" style="left:${X(t.sl)}%"></span><span class="rl-n e" style="left:${e}%"></span>`;
    h += t.tps.map((p, i) => (p == null ? "" : `<span class="rl-n t${i < hit ? " on" : ""}" style="left:${X(p)}%"></span>`)).join("");
    return h + `</div><div class="rail-k"><span>SL</span><span>TP${t.tps.length}</span></div>`;
  }

  function renderOpen() {
    const op = T.filter((t) => t.status === "otwarta" || t.status === "bez domknięcia").sort((a, b) => b.opened.localeCompare(a.opened));
    if (PUBLIC && !op.length) {
      $("#live").hidden = true;
      $("#otwarte").hidden = true;
      return;
    }
    $("#otwarte").hidden = false;
    $("#live").hidden = !op.length;
    if (PUBLIC) {
      const hOpen = $("#h-open");
      if (hOpen) hOpen.textContent = "Aktywne po TP w grze";
      $("#liveTxt").textContent = `${op.length} ${plural(op.length, "aktywna po TP", "aktywne po TP", "aktywnych po TP")} teraz`;
    } else {
      $("#liveTxt").textContent = `${op.length} ${plural(op.length, "pozycja otwarta", "pozycje otwarte", "pozycji otwartych")} teraz`;
    }
    $("#openList").innerHTML = op.length ? op.map(row).join("") : `<p class="empty">Teraz nie ma otwartych pozycji. Nowa pojawi się tu po publikacji w VIP-ie.</p>`;
  }

  function renderTicker() {
    const c = T.filter(isCounted).sort((a, b) => effDate(b).localeCompare(effDate(a))).slice(0, 16);
    const items = c.map((t) => {
      const rv = effR(t);
      return `<span class="tk"><span class="dir">${t.side === "buy" ? "▲" : "▼"}</span><b>${esc(nice(t.sym))}</b><span class="${cls(rv)}">${sR(rv)}</span><span class="m">${fDate.format(new Date(effDate(t)))}</span></span>`;
    }).join("");
    $("#ticker").innerHTML = items + `<span aria-hidden="true" class="dup">${items}</span>`;
  }

  function renderCal() {
    const c = T.filter(isCounted), by = {};
    c.forEach((t) => { const k = dayKey(effDate(t)); (by[k] ||= { r: 0, n: 0 }); by[k].r += effR(t); by[k].n++; });
    const last = c.reduce((m, t) => (effDate(t) > m ? effDate(t) : m), effDate(c[0]));
    const [ry, rm] = dayKey(last).split("-").map(Number);
    const base = new Date(Date.UTC(ry, rm - 1 + state.calOff, 1)), y = base.getUTCFullYear(), m = base.getUTCMonth();
    const t0 = fMonth.format(new Date(Date.UTC(y, m, 15)));
    $("#calTitle").textContent = t0[0].toUpperCase() + t0.slice(1);
    const firstK = dayKey(c.reduce((m2, t) => (effDate(t) < m2 ? effDate(t) : m2), effDate(c[0]))).slice(0, 7), curK = `${y}-${String(m + 1).padStart(2, "0")}`;
    $("#calPrev").disabled = curK <= firstK; $("#calNext").disabled = state.calOff >= 0;
    const dow = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const maxAbs = Math.max(1, ...Object.values(by).map((o) => Math.abs(o.r)));
    let html = ["Pn", "Wt", "Śr", "Cz", "Pt", "Sb", "Nd"].map((d) => `<div class="dw">${d}</div>`).join("");
    for (let i = 0; i < dow; i++) html += `<div class="cell out"></div>`;
    let sum = 0, n = 0;
    for (let d = 1; d <= days; d++) {
      const k = `${curK}-${String(d).padStart(2, "0")}`, o = by[k];
      if (o) { sum += o.r; n += o.n; }
      const a = o ? (0.18 + 0.62 * Math.min(1, Math.abs(o.r) / maxAbs)).toFixed(2) : 0;
      const st = o ? `style="--a:${a}"` : "";
      html += `<div class="cell${o ? (o.r > 0.05 ? " p" : o.r < -0.05 ? " n" : " z") : ""}" ${st} title="${o ? `${d}.${m + 1}: ${sR(o.r)} · ${o.n} ${plural(o.n, "transakcja", "transakcje", "transakcji")}` : ""}"><span class="dd">${d}</span>${o ? `<span class="cr">${sR(o.r, 1)}</span>` : ""}</div>`;
    }
    $("#cal").innerHTML = html + `<p class="cal-sum">${n} ${plural(n, "transakcja", "transakcje", "transakcji")} w miesiącu · <b class="${cls(sum)}">${sR(sum)}</b></p>`;
  }

  document.addEventListener("click", (e) => {
    const p = e.target.closest(".chip[data-period]");
    if (p) { state.period = p.dataset.period; state.limit = 25; renderAll(); return; }
    const by = e.target.closest(".chip[data-by]");
    if (by) { state.by = by.dataset.by; document.querySelectorAll("#fBy .chip").forEach((x) => x.setAttribute("aria-checked", x === by)); renderBreakdown(); return; }
    const b = e.target.closest(".chip[data-k]"); if (!b) return;
    state[b.dataset.k] = b.dataset.v; state.limit = 25; renderFilters(); renderList();
  });
  $("#fMonth").addEventListener("change", (e) => { state.month = e.target.value; state.limit = 25; renderList(); });
  $("#fSort").addEventListener("change", (e) => { state.sort = e.target.value; renderList(); });
  $("#calPrev").addEventListener("click", () => { state.calOff--; renderCal(); });
  $("#calNext").addEventListener("click", () => { state.calOff++; renderCal(); });

  fetch("trades.json", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((data) => {
    T = data.trades;
    renderAll(); renderOpen(); renderTicker(); renderCal();
    $("#updated").textContent = `Dane z kanału VIP Cryptur, ostatnia aktualizacja: ${fDT.format(new Date(data.updated))} (czas polski). Każda transakcja ma numer posta.`;
    let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 20) { w = innerWidth; renderCurve(stats(P())); } });
  }).catch(() => { $("#list").innerHTML = `<p class="empty">Nie udało się wczytać transakcji. Odśwież stronę.</p>`; });
})();
