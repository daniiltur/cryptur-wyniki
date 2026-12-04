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
  const px = (v) => (/^[A-Z]{6}$/.test(SYM) && !/XAU/.test(SYM) ? Number(v).toFixed(/JPY/.test(SYM) ? 3 : 5) : String(v)).replace(".", ",");
  const nice = (s) => (/^[A-Z]{6}$/.test(s) ? s.slice(0, 3) + "/" + s.slice(3) : s);
  const SIDE = { buy: "kupno", sell: "sprzedaż" };
  const MARKETS = ["złoto", "waluty", "krypto", "indeksy", "akcje"];
  const STATUS = [["zamknięta", "Zamknięte"], ["bez domknięcia", "Bez domknięcia"], ["otwarta", "Otwarte"], ["pominięta", "Pominięte"]];
  const plural = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
  const state = { status: "zamknięta", market: "all", month: "all", limit: 25 };
  let T = [];

  function stats(list) {
    const c = list.filter((t) => t.status === "zamknięta").sort((a, b) => a.closed.localeCompare(b.closed));
    const rs = c.map((t) => t.r);
    let cum = 0, pk = 0, dd = 0;
    const curve = c.map((t) => { cum += t.r; pk = Math.max(pk, cum); dd = Math.min(dd, cum - pk); return { t, cum }; });
    const win = rs.filter((x) => x > 0.05).length, loss = rs.filter((x) => x < -0.05).length;
    return { c, n: c.length, win, loss, flat: c.length - win - loss, sum: cum, avg: c.length ? cum / c.length : 0, wr: c.length ? (win / c.length) * 100 : 0, dd, curve, rq: c.filter((t) => t.remainderByQuotes).length };
  }

  function renderSummary(s) {
    const big = $("#sumR");
    big.textContent = sR(s.sum);
    big.className = "big " + cls(s.sum);
    const first = T.reduce((m, t) => (t.opened < m ? t.opened : m), T[0].opened);
    $("#sumHint").textContent = `${s.n} ${plural(s.n, "zamknięta transakcja", "zamknięte transakcje", "zamkniętych transakcji")} od ${fDateY.format(new Date(first))}` + (s.rq ? ` · w ${s.rq} reszta policzona z notowań` : "");
    const tile = (l, v, h, c = "") => `<div class="tile"><span class="label">${l}</span><span class="v ${c}">${v}</span><span class="h">${h}</span></div>`;
    $("#tiles").innerHTML =
      tile("Skuteczność", num(s.wr, 0) + "%", `${s.win} na plus, ${s.loss} na minus${s.flat ? `, ${s.flat} na BE` : ""}`) +
      tile("Średni wynik", sR(s.avg), "na jedną zamkniętą transakcję", cls(s.avg)) +
      tile("Maks. obsunięcie", sR(s.dd, 1), "najgłębszy spadek krzywej od szczytu", s.dd < 0 ? "neg" : "") +
      tile("Stop loss", String(s.c.filter((t) => t.r <= -0.95).length), "pełnych stopów −1R, wszystkie w sumie");
    const un = T.filter((t) => t.status === "bez domknięcia"), op = T.filter((t) => t.status === "otwarta");
    const realized = un.reduce((a, t) => a + t.rRealized, 0);
    $("#unsettledNote").innerHTML = !un.length ? (op.length ? `Otwarte teraz: ${op.length}. Wchodzą do wyniku dopiero po zamknięciu.` : "") : `<b>${un.length} ${plural(un.length, "transakcja", "transakcje", "transakcji")} bez domknięcia</b> nie ${un.length === 1 ? "wchodzi" : "wchodzą"} do sumy: po TP w kanale nie napisałem, jak zamknęła się reszta. Zamknięte części dają razem ${sR(realized)}, reszta to brak danych. Uzupełnię je i wtedy wejdą do wyniku.` + (op.length ? ` Otwarte teraz: ${op.length}.` : "");
  }

  function renderCurve(s) {
    const el = $("#curve");
    const pts = [{ cum: 0, t: null }].concat(s.curve);
    const W = el.clientWidth || 600, H = el.clientHeight || 280, pl = 40, pr = 12, pt = 12, pb = 28;
    const ys = pts.map((p) => p.cum);
    const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys);
    const step = (() => { const raw = (hi - lo) / 4 || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; })();
    const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const X = (i) => pl + (i / (pts.length - 1)) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
    let g = "";
    for (let v = y0; v <= y1 + 1e-9; v += step) {
      g += `<line class="${Math.abs(v) < 1e-9 ? "zero" : "gridl"}" x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${v > 0 ? "+" : v < 0 ? "−" : ""}${num(v, step < 1 ? 1 : 0)}</text>`;
    }
    const ticks = [];
    let lastM = "";
    pts.forEach((p, i) => { if (!p.t) return; const m = monthKey(p.t.closed); if (m !== lastM) { ticks.push([i, p.t.closed]); lastM = m; } });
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
      cd.setAttribute("fill", p.t.r > 0.05 ? "var(--tp)" : p.t.r < -0.05 ? "var(--sl)" : "var(--muted)");
      tip.innerHTML = `<b>${esc(nice(p.t.sym))}</b> <span class="m">${SIDE[p.t.side]} · post #${p.t.post}</span><br><span class="m">zamknięta ${fDT.format(new Date(p.t.closed))}</span><br>wynik <b class="${cls(p.t.r)}">${sR(p.t.r)}</b> · suma <b>${sR(p.cum)}</b>`;
      tip.style.opacity = 1;
      const tw = tip.offsetWidth, left = X(i) + 12 + tw > W ? X(i) - 12 - tw : X(i) + 12;
      tip.style.left = Math.max(0, left) + "px"; tip.style.top = Math.max(0, Y(p.cum) - 70) + "px";
    };
    const out = () => { tip.style.opacity = 0; cx.setAttribute("x1", -10); cx.setAttribute("x2", -10); cd.setAttribute("cx", -10); };
    svg.addEventListener("mousemove", move); svg.addEventListener("touchstart", move, { passive: true }); svg.addEventListener("touchmove", move, { passive: true });
    svg.addEventListener("mouseleave", out); svg.addEventListener("touchend", () => setTimeout(out, 1600));
    const peak = s.curve.reduce((m, p) => Math.max(m, p.cum), 0);
    $("#curveFoot").textContent = `${s.n} transakcji po kolei (oś pozioma to kolejne zamknięcia, nie czas). Najwyżej: ${sR(peak)}. Teraz: ${sR(s.sum)}. Najgłębszy spadek od szczytu: ${sR(s.dd, 1)}.`;
    $("#curve").setAttribute("aria-label", `Wykres sumy R narastająco: ${s.n} transakcji, wynik ${sR(s.sum)}, maksymalne obsunięcie ${sR(s.dd, 1)}`);
  }

  function renderBreakdown() {
    const rows = MARKETS.map((m) => ({ m, s: stats(T.filter((t) => t.market === m)) })).filter((x) => x.s.n);
    const max = Math.max(...rows.map((x) => Math.abs(x.s.sum)), 1);
    $("#byMarket").innerHTML = rows.map(({ m, s }) => {
      const w = (Math.abs(s.sum) / max) * 50;
      return `<div class="bar-row"><div>${m[0].toUpperCase() + m.slice(1)}<span class="n">${s.n} ${plural(s.n, "transakcja", "transakcje", "transakcji")}</span></div><div class="track"><div class="fill ${s.sum >= 0 ? "p" : "n"}" style="width:${w}%"></div></div><div class="val ${cls(s.sum)}">${sR(s.sum)}</div></div>`;
    }).join("") + `<p class="sub">Krypto to BTC i ETH, indeksy to GER40. Akcje: na razie bez transakcji z wejściem i stopem, więc 0.</p>`;
    const months = [...new Set(T.filter((t) => t.closed).map((t) => monthKey(t.closed)))].sort();
    $("#byMonth").innerHTML = `<table class="mini"><thead><tr><th>Miesiąc</th><th class="r">Transakcje</th><th class="r">Skuteczność</th><th class="r">Suma R</th></tr></thead><tbody>` +
      months.map((mk) => { const s = stats(T.filter((t) => t.closed && monthKey(t.closed) === mk)); const label = fMonth.format(new Date(mk + "-15T12:00:00Z"));
        return `<tr><td>${label[0].toUpperCase() + label.slice(1)}</td><td class="r">${s.n}</td><td class="r">${num(s.wr, 0)}%</td><td class="r ${cls(s.sum)}"><b>${sR(s.sum)}</b></td></tr>`; }).join("") + `</tbody></table>`;
  }

  function evText(t, e) {
    const shares = t.tps.length === 3 ? [25, 25, 50] : t.tps.length === 4 ? [25, 25, 25, 25] : [];
    if (e.type === "tp") { const sh = e.share ? Math.round(e.share * 100) : shares[e.tp - 1];
      return `TP${e.tp} ${e.price ? "zrealizowany po " + px(e.price) : px(t.tps[e.tp - 1])}${e.tp === t.tps.length ? ", zamknięta reszta" : sh ? `, zamknięte ${sh}%` : ""}`; }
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
    else if (t.status === "bez domknięcia") { res = `<span class="part">${sR(t.rRealized)}</span>`; sub = `zamknięta część ·${Math.round(t.openShare * 100)}% brak danych`; }
    else if (t.status === "otwarta") { res = "w grze"; sub = "otwarta"; }
    else { res = "—"; sub = "nie liczę"; }
    const tags = (t.remainderByQuotes ? `<span class="tag">z notowań</span>` : "");
    const lv = `<div class="levels"><div class="lv e"><span class="k">Wejście</span><span class="x">${px(t.entry[0])} – ${px(t.entry[1])}</span></div><div class="lv s"><span class="k">Stop loss</span><span class="x">${px(t.sl)}</span></div>` +
      t.tps.map((p, i) => `<div class="lv t"><span class="k">Take profit ${i + 1}</span><span class="x">${px(p)}</span>${t.rrTp ? ` <span class="hit">${(t.tpHit || []).includes(i + 1) ? "✓ " : ""}${num(t.rrTp[i], 2)}R</span>` : ""}</div>`).join("") + `</div>`;
    const ev = `<ul class="events"><li><time>${fDT.format(new Date(t.opened))}</time><span>Sygnał, post #${t.post}</span></li>` +
      t.events.map((e) => `<li><time>${fDT.format(new Date(e.at))}</time><span>${esc(evText(t, e))} · ${e.post == null ? "z notowań" + (e.priceSource ? " " + esc(e.priceSource) : "") : "post #" + e.post + (e.byQuotes ? ", czas z notowań" : "")}</span></li>`).join("") + `</ul>`;
    const fl = (t.flags || []).filter((x) => !/stary dziennik|starym dzienniku|stary dziennik/i.test(x));
    const notes = (t.reason ? [t.reason] : []).concat(fl);
    return `<details class="tr"><summary><span class="d">${d}</span><span><span class="sym">${esc(nice(t.sym))}</span><span class="side">${SIDE[t.side]}</span>${tags}</span><span class="meta">${esc(t.market)} · post #${t.post}<span class="d-m"> · ${d}</span></span><span class="res">${res}<small>${esc(sub)}</small></span></summary><div class="body">${lv}${ev}${notes.length ? `<div class="flags">${notes.map((n) => `<p>${esc(n[0].toUpperCase() + n.slice(1))}</p>`).join("")}</div>` : ""}</div></details>`;
  }

  function renderFilters() {
    const cnt = (k, v) => T.filter((t) => t[k] === v).length;
    $("#fStatus").innerHTML = STATUS.filter(([v]) => cnt("status", v)).map(([v, l]) => `<button class="chip" role="radio" data-k="status" data-v="${v}" aria-checked="${state.status === v}">${l}<span class="c">${cnt("status", v)}</span></button>`).join("");
    $("#fMarket").innerHTML = [["all", "Wszystkie rynki"]].concat(MARKETS.filter((m) => cnt("market", m)).map((m) => [m, m[0].toUpperCase() + m.slice(1)]))
      .map(([v, l]) => `<button class="chip" role="radio" data-k="market" data-v="${v}" aria-checked="${state.market === v}">${l}</button>`).join("");
    const months = [...new Set(T.map((t) => monthKey(t.opened)))].sort().reverse();
    $("#fMonth").innerHTML = `<option value="all">Każdy miesiąc</option>` + months.map((m) => { const l = fMonth.format(new Date(m + "-15T12:00:00Z")); return `<option value="${m}" ${state.month === m ? "selected" : ""}>${l}</option>`; }).join("");
  }

  function renderList() {
    const items = T.filter((t) => t.status === state.status && (state.market === "all" || t.market === state.market) && (state.month === "all" || monthKey(t.opened) === state.month))
      .sort((a, b) => b.opened.localeCompare(a.opened));
    const shown = items.slice(0, state.limit);
    $("#list").innerHTML = items.length ? shown.map(row).join("") + (items.length > shown.length ? `<button class="chip more" id="more">Pokaż wszystkie (${items.length})</button>` : "") : `<p class="empty">Brak transakcji dla tych filtrów.</p>`;
    const m = $("#more"); if (m) m.addEventListener("click", () => { state.limit = 1e9; renderList(); });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest(".chip[data-k]"); if (!b) return;
    state[b.dataset.k] = b.dataset.v; state.limit = 25; renderFilters(); renderList();
  });
  $("#fMonth").addEventListener("change", (e) => { state.month = e.target.value; state.limit = 25; renderList(); });

  fetch("trades.json", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((data) => {
    T = data.trades;
    const s = stats(T);
    renderSummary(s); renderCurve(s); renderBreakdown(); renderFilters(); renderList();
    $("#updated").textContent = `Dane z kanału VIP Cryptur, ostatni post: ${fDT.format(new Date(data.updated))} (czas polski). Każda transakcja ma numer posta.`;
    let w = innerWidth; addEventListener("resize", () => { if (Math.abs(innerWidth - w) > 20) { w = innerWidth; renderCurve(s); } });
  }).catch(() => { $("#list").innerHTML = `<p class="empty">Nie udało się wczytać transakcji. Odśwież stronę.</p>`; });
})();
