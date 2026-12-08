/* Resultatside for Nordsjorittet. VERSJON oppdateres av bygg_data.py. */
const VERSJON = "2026-12-08T12:46:33+01:00";
const SIDE = 50;

let meta = null;
let data = null;
let dataLovnad = null;
let visGen = 0;
let sokTimer = 0;
let treffCache = { nokkel: "", hits: null };
let adelCache = { nokkel: "", hits: null };

const STATUS_FULL = 0;
const STATUS_UTEN = 1;
const STATUS_BRUTT = 2;

function start() {
  if (window.self !== window.top) document.documentElement.classList.add("i-ramme");
  const rot = document.getElementById("innhold");
  fetch("data/meta.json?v=" + encodeURIComponent(VERSJON))
    .then((r) => {
      if (!r.ok) throw new Error("meta");
      return r.json();
    })
    .then((m) => {
      meta = m;
      render();
      window.addEventListener("hashchange", render);
      if ("ResizeObserver" in window) {
        const obs = new ResizeObserver(() => meldHoyde());
        obs.observe(document.body);
      }
    })
    .catch(() => {
      rot.textContent = "Kunne ikke laste oversikten. Last siden på nytt.";
    });
}

function render() {
  clearTimeout(sokTimer);
  const gen = ++visGen;
  const r = rute();
  merkNav(r.vis === "rytter" ? "" : r.vis);
  const rot = document.getElementById("innhold");
  rot.replaceChildren();
  rot.dataset.view = r.vis;
  if (r.vis === "sok") visSok(rot, r, gen);
  else if (r.vis === "aar") visAar(rot, r, gen);
  else if (r.vis === "rytter") visRytter(rot, r, gen);
  else if (r.vis === "adel") visAdel(rot, r, gen);
  else if (r.vis === "klubb") visKlubb(rot, r, gen);
  else visOversikt(rot);
  meldHoyde();
}

function rute() {
  const raw = (location.hash || "#/").replace(/^#/, "");
  const qpos = raw.indexOf("?");
  const path = (qpos === -1 ? raw : raw.slice(0, qpos)).replace(/^\/+|\/+$/g, "");
  const params = new URLSearchParams(qpos === -1 ? "" : raw.slice(qpos + 1));
  const deler = path ? path.split("/") : [];
  return { vis: deler[0] || "oversikt", deler, params };
}

function merkNav(vis) {
  document.querySelectorAll(".meny a").forEach((a) => {
    if (a.dataset.vis === vis) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

function settTittel(del) {
  document.title = del ? del + ": Nordsjørittet resultater" : "Nordsjørittet resultater";
}

function meldHoyde() {
  if (window.parent === window) return;
  const h = Math.ceil(document.documentElement.scrollHeight);
  window.parent.postMessage({ type: "nordsjorittet-hoyde", hoyde: h }, "*");
}

function lastData() {
  if (data) return Promise.resolve(data);
  if (!dataLovnad) {
    dataLovnad = fetch("data/resultat.json?v=" + encodeURIComponent(VERSJON))
      .then((r) => {
        if (!r.ok) throw new Error("resultat");
        return r.json();
      })
      .then((json) => {
        data = forbered(json);
        return data;
      })
      .catch((feil) => {
        dataLovnad = null;
        throw feil;
      });
  }
  return dataLovnad;
}

function forbered(json) {
  const foldetNavn = json.navn.map(fold);
  const foldetKlubb = json.klubb.map(fold);
  const navnOrd = foldetNavn.map(delOrd);
  const klubbOrd = foldetKlubb.map(delOrd);
  const rytterOrd = new Map();
  for (let r = 0; r < json.id.length; r++) {
    const id = json.id[r];
    const ekstra = navnOrd[json.navnI[r]];
    let ord = rytterOrd.get(id);
    if (!ord) {
      rytterOrd.set(id, ekstra.slice());
      continue;
    }
    for (let w = 0; w < ekstra.length; w++) {
      if (ord.indexOf(ekstra[w]) === -1) ord.push(ekstra[w]);
    }
  }
  const adelById = new Map();
  for (let i = 0; i < json.adel.id.length; i++) adelById.set(json.adel.id[i], i);
  const raderPerId = new Map();
  for (let i = 0; i < json.id.length; i++) {
    const id = json.id[i];
    let arr = raderPerId.get(id);
    if (!arr) raderPerId.set(id, (arr = []));
    arr.push(i);
  }
  const aarIndeks = new Map();
  let i = 0;
  const n = json.id.length;
  while (i < n) {
    const y = json.aar[i];
    const start = i;
    const loyper = [];
    while (i < n && json.aar[i] === y) {
      const L = json.loype[i];
      const ls = i;
      while (i < n && json.aar[i] === y && json.loype[i] === L) i++;
      loyper.push({ loype: L, start: ls, slutt: i });
    }
    aarIndeks.set(y, { start, slutt: i, loyper });
  }
  const teller = new Set();
  meta.loyper.forEach((l, idx) => {
    if (l.teller) teller.add(idx);
  });
  return Object.assign(json, { foldetNavn, foldetKlubb, navnOrd, klubbOrd, rytterOrd, adelById, raderPerId, aarIndeks, teller });
}

function medData(boks, gen, ferdig) {
  if (data) {
    ferdig(data);
    return;
  }
  boks.replaceChildren(el("p", { class: "laster", text: "Laster resultater..." }));
  lastData()
    .then(() => {
      if (gen !== visGen) return;
      ferdig(data);
      meldHoyde();
    })
    .catch(() => {
      if (gen !== visGen) return;
      boks.replaceChildren(el("p", { class: "feil", text: "Kunne ikke laste resultatene. Last siden på nytt." }));
      meldHoyde();
    });
}

function fold(s) {
  return String(s || "")
    .toLocaleLowerCase("nb")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/é/g, "e")
    .replace(/ö/g, "o")
    .replace(/ä/g, "a")
    .replace(/\s+/g, " ")
    .trim();
}

function delOrd(s) {
  if (!s) return [];
  return s.split(/[\s\-\/.,;:+]+/).filter(Boolean);
}

function sokTokens(q) {
  return delOrd(fold(q));
}

function harPrefiks(ord, token) {
  for (let i = 0; i < ord.length; i++) {
    if (ord[i].startsWith(token)) return true;
  }
  return false;
}

function passerOrd(navnOrd, klubbOrd, tokens) {
  for (let t = 0; t < tokens.length; t++) {
    if (!harPrefiks(navnOrd, tokens[t]) && !harPrefiks(klubbOrd, tokens[t])) return false;
  }
  return true;
}

function indekserTokens(tokens) {
  const navn = [];
  const klubb = [];
  for (let t = 0; t < tokens.length; t++) {
    navn.push(new Set());
    klubb.push(new Set());
  }
  for (const [id, ord] of data.rytterOrd) {
    for (let t = 0; t < tokens.length; t++) {
      if (harPrefiks(ord, tokens[t])) navn[t].add(id);
    }
  }
  const klubbOrd = data.klubbOrd;
  for (let c = 1; c < klubbOrd.length; c++) {
    const ord = klubbOrd[c];
    for (let t = 0; t < tokens.length; t++) {
      if (harPrefiks(ord, tokens[t])) klubb[t].add(c);
    }
  }
  return { navn, klubb };
}

function radPasserToken(i, indeks) {
  const id = data.id[i];
  const ci = data.klubbI[i];
  for (let t = 0; t < indeks.navn.length; t++) {
    if (!indeks.navn[t].has(id) && !indeks.klubb[t].has(ci)) return false;
  }
  return true;
}

function tall(n) {
  return Number(n).toLocaleString("nb-NO");
}

function tidTekst(sek, status) {
  if (status === STATUS_BRUTT) return "Brutt";
  if (status === STATUS_UTEN) return "Uten tid";
  if (!sek) return "";
  const h = Math.floor(sek / 3600);
  const m = Math.floor((sek % 3600) / 60);
  const s = sek % 60;
  const pad = (x) => String(x).padStart(2, "0");
  return pad(h) + ":" + pad(m) + ":" + pad(s);
}

function tidNode(sek, status) {
  const klasse = status === STATUS_BRUTT ? "tid tid-brutt" : status === STATUS_UTEN ? "tid tid-uten" : "tid";
  return el("span", { class: klasse, text: tidTekst(sek, status) });
}

function kmTekst(km) {
  if (km == null || km === "") return "";
  return Number(km).toLocaleString("nb-NO", { maximumFractionDigits: 1 }) + " km";
}

function kmhTekst(v) {
  if (!v) return "";
  return (v / 100).toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function loypeNavn(i) {
  return meta.loyper[i] ? meta.loyper[i].navn : "";
}

function loypeIndeks(id) {
  return meta.loyper.findIndex((l) => l.id === id);
}

function sisteAar() {
  const liste = meta.aar.filter((a) => !a.avlyst);
  return liste.length ? liste[liste.length - 1].aar : 2026;
}

function aarMeta(aar) {
  return meta.aar.find((a) => a.aar === aar) || null;
}

function el(tag, attrs, barn) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = String(v);
      else if (k === "selected" || k === "disabled" || k === "checked") node[k] = Boolean(v);
      else node.setAttribute(k, String(v));
    }
  }
  if (barn != null) {
    const liste = Array.isArray(barn) ? barn : [barn];
    for (const b of liste) {
      if (b == null || b === false) continue;
      node.append(b instanceof Node ? b : document.createTextNode(String(b)));
    }
  }
  return node;
}

function felt(label, kontroll) {
  const lab = el("label", { class: "felt" });
  lab.append(el("span", { text: label }), kontroll);
  return lab;
}

function velg(navn, valg, valgt) {
  const s = el("select", { name: navn });
  for (const [verdi, tekst] of valg) {
    s.append(el("option", { value: verdi, text: tekst, selected: verdi === valgt }));
  }
  return s;
}

function aarValg(medAlle) {
  const v = medAlle ? [["", "Alle år"]] : [];
  const liste = meta.aar.filter((a) => !a.avlyst);
  for (let i = liste.length - 1; i >= 0; i--) v.push([String(liste[i].aar), String(liste[i].aar)]);
  return v;
}

function loypeValg() {
  const v = [["", "Alle løyper"]];
  for (const l of meta.loyper) v.push([l.id, l.navn]);
  return v;
}

function navnLenke(id, navn, klasse) {
  const attrs = { href: "#/rytter/" + id, text: navn };
  if (klasse) attrs.class = klasse;
  return el("a", attrs);
}

function vinnerFragment(liste) {
  if (!liste || !liste.length) return "";
  const frag = document.createDocumentFragment();
  liste.forEach((v, i) => {
    if (i > 0) frag.append(document.createTextNode(i === liste.length - 1 ? " og " : ", "));
    frag.append(navnLenke(v.id, v.navn));
  });
  return frag;
}

function medalje(antall) {
  let niva = 0;
  if (antall >= 30) niva = 30;
  else if (antall >= 20) niva = 20;
  else if (antall >= 10) niva = 10;
  if (!niva) return null;
  return el("span", {
    class: "medalje medalje-" + niva,
    title: niva + " eller flere fullføringer",
    text: String(niva),
  });
}

function sideUt(antall, side) {
  const sider = Math.max(1, Math.ceil(antall / SIDE));
  const s = Math.min(Math.max(side || 1, 1), sider);
  return { s, sider, start: (s - 1) * SIDE };
}

function tekstViser(sideInfo, totalt) {
  if (!totalt) return "Ingen treff";
  const fra = sideInfo.start + 1;
  const til = Math.min(sideInfo.start + SIDE, totalt);
  return "Viser " + tall(fra) + "-" + tall(til) + " av " + tall(totalt);
}

function pager(sideInfo, totalt, gaaTil) {
  const rad = el("div", { class: "sider" });
  rad.append(el("p", { class: "sidetekst", text: tekstViser(sideInfo, totalt), "aria-live": "polite" }));
  const knapper = el("div", { class: "sideknapper" });
  const forrige = el("button", { type: "button", class: "sekundaer", text: "Forrige" });
  forrige.disabled = sideInfo.s <= 1;
  forrige.addEventListener("click", () => gaaTil(sideInfo.s - 1));
  const neste = el("button", { type: "button", class: "sekundaer", text: "Neste" });
  neste.disabled = sideInfo.s >= sideInfo.sider;
  neste.addEventListener("click", () => gaaTil(sideInfo.s + 1));
  const label = el("label", { class: "sidelabel" });
  label.append(document.createTextNode("Side "));
  const input = el("input", {
    type: "number",
    min: "1",
    max: String(sideInfo.sider),
    value: String(sideInfo.s),
    "aria-label": "Sidetall",
  });
  input.addEventListener("change", () => {
    const n = Number(input.value);
    if (n >= 1 && n <= sideInfo.sider) gaaTil(n);
  });
  label.append(input, document.createTextNode(" av " + tall(sideInfo.sider)));
  knapper.append(forrige, label, neste);
  rad.append(knapper);
  return rad;
}

function lagTabell(kolonner, rader, hevVinner, radHref) {
  const table = el("table", { class: "resultat" });
  const hr = el("tr");
  for (const k of kolonner) hr.append(el("th", { text: k.tittel, scope: "col" }));
  table.append(el("thead", null, hr));
  const tb = el("tbody");
  for (const rad of rader) {
    const tr = el("tr");
    if (hevVinner && data.plass[rad] === 1 && data.status[rad] === STATUS_FULL) tr.className = "vinner-rad";
    const href = radHref ? radHref(rad) : "";
    if (href) tr.classList.add("klikkbar");
    for (const k of kolonner) {
      const td = el("td");
      if (k.klasse) td.className = k.klasse;
      const innhold = k.celle(rad);
      if (innhold == null || innhold === "") td.textContent = "";
      else if (typeof innhold === "string" || typeof innhold === "number") td.textContent = String(innhold);
      else td.append(innhold);
      tr.append(td);
    }
    if (href) {
      tr.addEventListener("click", (ev) => {
        if (ev.target.closest("a")) return;
        location.hash = href;
      });
    }
    tb.append(tr);
  }
  table.append(tb);
  return el("div", { class: "tabell-ramme" }, table);
}

function resultatVisning(rader, kolonner, kortFn, hevVinner, radHref) {
  const wrap = el("div", { class: "resultat-visning" });
  wrap.append(lagTabell(kolonner, rader, hevVinner, radHref));
  const liste = el("div", { class: "kortliste" });
  for (const rad of rader) liste.append(kortFn(rad, hevVinner));
  wrap.append(liste);
  return wrap;
}

function kortRamme(i, hevVinner, linjer, plassTekst) {
  const art = el("article", {
    class: hevVinner && data.plass[i] === 1 && data.status[i] === STATUS_FULL ? "kort vinner-kort" : "kort",
  });
  const topp = el("div", { class: "kort-topp" });
  const visPlass = plassTekst != null ? plassTekst : (data.plass[i] ? String(data.plass[i]) : "");
  topp.append(
    el("span", { class: "kort-plass", text: visPlass }),
    tidNode(data.tid[i], data.status[i])
  );
  art.append(topp);
  for (const node of linjer) if (node) art.append(node);
  return art;
}

/* ---------- Oversikt ---------- */

function visOversikt(rot) {
  settTittel("");
  const seksjon = el("section");
  seksjon.append(el("h1", { text: "Resultater 1998-2026" }));
  seksjon.append(el("p", {
    class: "ingress",
    text: "Søkbare resultater for Nordsjørittet, sykkelrittet fra Egersund til Sandnes. Rittet ble ikke arrangert i 2020.",
  }));

  const form = el("form", { class: "sokelinje", role: "search" });
  const input = el("input", {
    type: "search",
    name: "q",
    placeholder: "Søk på navn eller klubb",
    "aria-label": "Søk på navn eller klubb",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
  });
  form.append(input, el("button", { type: "submit", text: "Søk" }));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    location.hash = q ? "#/sok?q=" + encodeURIComponent(q) : "#/sok";
  });
  seksjon.append(form);

  const vinnerSeksjon = el("section", { class: "seksjon" });
  vinnerSeksjon.append(el("h2", { text: "Vinnere av Egersund - Sandnes" }));
  vinnerSeksjon.append(vinnerTabell());
  seksjon.append(vinnerSeksjon);
  if (meta.fakta) seksjon.append(faktaInnhold(meta.fakta));
  rot.append(seksjon);
}

function aarLenke(aar, loypeId) {
  return el("a", { href: "#/aar/" + aar + "/" + (loypeId || "hoved"), text: String(aar) });
}

function aarRekke(aar, loypeId) {
  const span = el("span", { class: "aarrekke" });
  aar.forEach((y, i) => {
    if (i) span.append(document.createTextNode(", "));
    span.append(aarLenke(y, loypeId));
  });
  return span;
}

function faktaInnhold(fakta) {
  const rot = el("div", { class: "fakta" });
  rot.append(rekordSeksjon(fakta.rekorder || []));
  rot.append(seierSeksjon(fakta.seiere || {}));
  rot.append(klubbSeksjon(fakta.klubber || []));
  return rot;
}

function rekordLinje(etikett, liste, loypeId) {
  const p = el("p", { class: "rekord-linje" });
  p.append(el("span", { class: "rekord-kjonn", text: etikett }));
  if (!liste || !liste.length) {
    p.append(el("span", { text: "ingen" }));
    return p;
  }
  const navn = el("span", { class: "rekord-navn" });
  liste.forEach((v, i) => {
    if (i) navn.append(document.createTextNode(" og "));
    navn.append(navnLenke(v.id, v.navn));
  });
  p.append(navn);
  p.append(el("span", { class: "tid", text: liste[0].tid }));
  const aar = [];
  for (const v of liste) if (!aar.includes(v.aar)) aar.push(v.aar);
  p.append(aarRekke(aar, loypeId));
  return p;
}

function rekordSeksjon(rekorder) {
  const seksjon = el("section", { class: "seksjon" });
  seksjon.append(el("h2", { text: "Løyperekord" }));
  const grid = el("div", { class: "fakta-kort" });
  for (const loype of rekorder) {
    const kort = el("article");
    kort.append(el("h3", { text: loype.navn }));
    kort.append(rekordLinje("Herrer", loype.herrer, loype.id));
    kort.append(rekordLinje("Damer", loype.damer, loype.id));
    grid.append(kort);
  }
  seksjon.append(grid);
  seksjon.append(el("p", {
    class: "rekord-note",
    text: "Løypa har hatt endringer gjennom årene, så dette viser raskeste tid som er registrert.",
  }));
  return seksjon;
}

function seierSeksjon(seiere) {
  const seksjon = el("section", { class: "seksjon" });
  seksjon.append(el("h2", { text: "Flest seiere" }));
  const grid = el("div", { class: "to-kol" });
  for (const [tittel, nokkel] of [["Herrer", "herrer"], ["Damer", "damer"]]) {
    const del = el("div");
    del.append(el("h3", { text: tittel }));
    const rader = seiere[nokkel] || [];
    const table = el("table", { class: "resultat" });
    const hr = el("tr");
    for (const t of ["Navn", "Seiere", "År"]) hr.append(el("th", { text: t, scope: "col" }));
    table.append(el("thead", null, hr));
    const tb = el("tbody");
    for (const rad of rader) {
      const tr = el("tr");
      tr.append(el("td", null, navnLenke(rad.id, rad.navn)));
      tr.append(el("td", { class: "tallcelle", text: String(rad.antall) }));
      tr.append(el("td", null, aarRekke(rad.aar, "hoved")));
      tb.append(tr);
    }
    table.append(tb);
    del.append(el("div", { class: "tabell-ramme" }, table));
    grid.append(del);
  }
  seksjon.append(grid);
  return seksjon;
}

function klubbSeksjon(klubber) {
  const seksjon = el("section", { class: "seksjon" });
  seksjon.append(el("h2", { text: "Største klubb hvert år" }));
  const table = el("table", { class: "resultat" });
  const hr = el("tr");
  for (const t of ["År", "Klubb", "Antall"]) hr.append(el("th", { text: t, scope: "col" }));
  table.append(el("thead", null, hr));
  const tb = el("tbody");
  for (const rad of klubber) {
    const tr = el("tr");
    tr.append(el("td", { class: "tallcelle" }, aarLenke(rad.aar, "hoved")));
    const klubbCelle = el("td");
    (rad.klubber || []).forEach((navn, i) => {
      if (i) klubbCelle.append(document.createTextNode(", "));
      klubbCelle.append(el("a", { href: klubbHash(rad.aar, navn), text: navn }));
    });
    tr.append(klubbCelle);
    tr.append(el("td", { class: "tallcelle", text: tall(rad.antall) }));
    tb.append(tr);
  }
  table.append(tb);
  seksjon.append(el("div", { class: "tabell-ramme" }, table));
  return seksjon;
}

function klubbHash(aar, navn) {
  return "#/klubb/" + aar + "/" + encodeURIComponent(navn);
}

function klubbNokkel(s) {
  return String(s || "").toLocaleLowerCase("nb");
}

function visKlubb(rot, r, gen) {
  const aar = Number(r.deler[1]);
  let klubb = "";
  try {
    klubb = decodeURIComponent((r.deler.slice(2) || []).join("/"));
  } catch (e) {
    klubb = (r.deler.slice(2) || []).join("/");
  }
  settTittel(klubb || "Klubb");
  const seksjon = el("section");
  seksjon.append(el("p", { class: "tilbake" }, el("a", { href: "#/", text: "Tilbake til oversikten" })));
  const boks = el("div");
  seksjon.append(boks);
  rot.append(seksjon);
  if (!aar || !klubb) {
    boks.append(el("h1", { text: "Klubb" }), el("p", { class: "feil", text: "Fant ikke klubben." }));
    return;
  }
  medData(boks, gen, () => {
    const node = klubbInnhold(aar, klubb);
    boks.replaceChildren(node);
    const h = node.querySelector("h1");
    if (h) settTittel(h.textContent);
    meldHoyde();
  });
}

function klubbInnhold(aar, klubb) {
  const nokkel = klubbNokkel(klubb);
  const rader = [];
  for (let i = 0; i < data.id.length; i++) {
    if (data.aar[i] !== aar) continue;
    if (klubbNokkel(data.klubb[data.klubbI[i]]) !== nokkel) continue;
    rader.push(i);
  }
  rader.sort((a, b) => {
    if (data.loype[a] !== data.loype[b]) return data.loype[a] - data.loype[b];
    const pa = data.plass[a] || 100000;
    const pb = data.plass[b] || 100000;
    if (pa !== pb) return pa - pb;
    return a - b;
  });
  const rot = el("div");
  rot.append(el("h1", { text: klubb }));
  const linje = el("p", { class: "ingress" });
  const antallTekst = tall(rader.length) + (rader.length === 1 ? " start" : " starter");
  linje.append(aarLenke(aar, "hoved"), document.createTextNode(", " + antallTekst));
  rot.append(linje);
  if (!rader.length) {
    rot.append(el("p", { class: "tom", text: "Ingen starter." }));
    return rot;
  }
  const kolonner = [
    { tittel: "Navn", celle: (i) => navnLenke(data.id[i], data.navn[data.navnI[i]]) },
    { tittel: "Løype", celle: (i) => loypeNavn(data.loype[i]) },
    { tittel: "Klasse", celle: (i) => data.klasse[data.klasseI[i]] },
    { tittel: "Plass", klasse: "plass", celle: (i) => (data.plass[i] ? String(data.plass[i]) : "") },
    { tittel: "Tid", klasse: "tid", celle: (i) => tidNode(data.tid[i], data.status[i]) },
  ];
  rot.append(resultatVisning(rader, kolonner, kortKlubb, false));
  return rot;
}

function kortKlubb(i) {
  const biter = [loypeNavn(data.loype[i]), data.klasse[data.klasseI[i]]].filter(Boolean);
  return kortRamme(i, false, [
    navnLenke(data.id[i], data.navn[data.navnI[i]], "kort-navn"),
    el("p", { class: "kort-meta", text: biter.join(", ") }),
  ]);
}

function vinnerTabell() {
  const rader = [];
  for (const a of meta.aar.slice().reverse()) {
    if (a.avlyst) {
      rader.push({ aar: a.aar, avlyst: true });
      continue;
    }
    const hoved = (a.loyper || []).find((l) => l.id === "hoved");
    if (!hoved) continue;
    rader.push({ aar: a.aar, hoved });
  }
  const table = el("table", { class: "resultat" });
  const hr = el("tr");
  for (const tittel of ["År", "Km", "Herrer", "Tid", "Damer", "Tid"]) {
    hr.append(el("th", { text: tittel, scope: "col" }));
  }
  table.append(el("thead", null, hr));
  const tb = el("tbody");
  for (const rad of rader) {
    const tr = el("tr");
    if (rad.avlyst) {
      tr.append(el("td", { class: "tallcelle", text: "2020" }));
      const td = el("td", { text: "Ikke arrangert" });
      td.colSpan = 5;
      tr.append(td);
      tb.append(tr);
      continue;
    }
    const h = rad.hoved;
    tr.append(el("td", { class: "tallcelle" }, el("a", { href: "#/aar/" + rad.aar + "/hoved", text: String(rad.aar) })));
    tr.append(el("td", { class: "tallcelle", text: h.km != null ? kmTekst(h.km).replace(" km", "") : "" }));
    tr.append(el("td", null, vinnerFragment(h.herrer)));
    tr.append(el("td", { class: "tid" }, h.herrer && h.herrer.length ? el("span", { class: "tid", text: h.herrer[0].tid }) : ""));
    tr.append(el("td", null, vinnerFragment(h.damer)));
    tr.append(el("td", { class: "tid" }, h.damer && h.damer.length ? el("span", { class: "tid", text: h.damer[0].tid }) : ""));
    tb.append(tr);
  }
  table.append(tb);
  return el("div", { class: "tabell-ramme" }, table);
}

/* ---------- Søk ---------- */

function sokFraParams(params) {
  return {
    q: params.get("q") || "",
    aar: params.get("aar") || "",
    loyper: params.get("loyper") || "",
    klasse: params.get("klasse") || "",
    kjonn: params.get("kjonn") || "",
    sort: params.get("sort") || "nyeste",
    side: Number(params.get("side") || "1") || 1,
  };
}

function sokHash(f) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.aar) p.set("aar", f.aar);
  if (f.loyper) p.set("loyper", f.loyper);
  if (f.klasse) p.set("klasse", f.klasse);
  if (f.kjonn) p.set("kjonn", f.kjonn);
  if (f.sort && f.sort !== "nyeste") p.set("sort", f.sort);
  if (f.side && f.side > 1) p.set("side", String(f.side));
  const q = p.toString();
  return "/sok" + (q ? "?" + q : "");
}

function lesSokSkjema(form) {
  const f = new FormData(form);
  return {
    q: String(f.get("q") || "").trim(),
    aar: String(f.get("aar") || ""),
    loyper: String(f.get("loyper") || ""),
    klasse: String(f.get("klasse") || ""),
    kjonn: String(f.get("kjonn") || ""),
    sort: String(f.get("sort") || "nyeste"),
    side: 1,
  };
}

function visSok(rot, r, gen) {
  settTittel("Søk");
  const filter = sokFraParams(r.params);
  const seksjon = el("section");
  seksjon.append(el("h1", { text: "Søk i resultatene" }));
  const form = byggSokSkjema(filter);
  const boks = el("div");
  seksjon.append(form, boks);
  rot.append(seksjon);

  const oppdater = (beholdSide) => {
    const f = lesSokSkjema(form);
    if (beholdSide) f.side = beholdSide;
    history.replaceState(null, "", "#" + sokHash(f));
    fyllSok(boks, form, f, gen);
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    oppdater(0);
  });
  form.addEventListener("input", (e) => {
    if (e.target.name === "side") return;
    if (e.target.name === "q") {
      clearTimeout(sokTimer);
      sokTimer = setTimeout(() => oppdater(0), 180);
    } else oppdater(0);
  });
  form.querySelector("[data-nullstill]").addEventListener("click", (e) => {
    e.preventDefault();
    location.hash = "#/sok";
  });
  fyllSok(boks, form, filter, gen);
}

function byggSokSkjema(filter) {
  const form = el("form", { role: "search" });
  const q = el("input", {
    type: "search",
    name: "q",
    value: filter.q,
    placeholder: "Søk på navn eller klubb",
    "aria-label": "Søk på navn eller klubb",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
  });
  const klasse = el("select", { name: "klasse" });
  klasse.append(el("option", { value: "", text: "Alle klasser", selected: !filter.klasse }));
  if (filter.klasse) klasse.append(el("option", { value: filter.klasse, text: filter.klasse, selected: true }));
  const grid = el("div", { class: "filtre" });
  grid.append(
    felt("Søk", q),
    felt("År", velg("aar", aarValg(true), filter.aar)),
    felt("Løype", velg("loyper", loypeValg(), filter.loyper)),
    felt("Klasse", klasse),
    felt("Kjønn", velg("kjonn", [["", "Alle"], ["M", "Menn"], ["K", "Kvinner"]], filter.kjonn))
  );
  const handlinger = el("div", { class: "sok-handlinger" });
  handlinger.append(
    felt("Sortering", velg("sort", [["nyeste", "Nyeste"], ["plass", "Plass"], ["tid", "Tid"]], filter.sort)),
    el("button", { type: "button", class: "sekundaer", text: "Nullstill", "data-nullstill": "1" })
  );
  form.append(grid, handlinger);
  return form;
}

function sikreKlasse(select, valgt) {
  if (!data || select.dataset.klar === "1") return;
  const navn = data.klasse.filter(Boolean).slice();
  navn.sort((a, b) => a.localeCompare(b, "nb"));
  select.replaceChildren(el("option", { value: "", text: "Alle klasser" }));
  for (const n of navn) select.append(el("option", { value: n, text: n }));
  select.dataset.klar = "1";
  if (valgt) select.value = valgt;
}

let sokToken = 0;

function fyllSok(boks, form, filter, gen) {
  const token = ++sokToken;
  medData(boks, gen, () => {
    if (token !== sokToken || gen !== visGen) return;
    sikreKlasse(form.querySelector('[name="klasse"]'), filter.klasse);
    tegnSok(boks, filter);
  });
}

function filtrer(filter) {
  const tokens = sokTokens(filter.q || "");
  const tokenIndeks = tokens.length ? indekserTokens(tokens) : null;
  const aar = filter.aar ? Number(filter.aar) : 0;
  const loype = filter.loyper ? loypeIndeks(filter.loyper) : -1;
  const klasseNavn = filter.klasse || "";
  const kjonn = filter.kjonn === "M" ? 1 : filter.kjonn === "K" ? 2 : 0;
  const hits = [];
  const n = data.id.length;
  for (let i = 0; i < n; i++) {
    if (aar && data.aar[i] !== aar) continue;
    if (loype >= 0 && data.loype[i] !== loype) continue;
    if (klasseNavn && data.klasse[data.klasseI[i]] !== klasseNavn) continue;
    if (kjonn && data.kjonn[i] !== kjonn) continue;
    if (tokenIndeks && !radPasserToken(i, tokenIndeks)) continue;
    hits.push(i);
  }
  if (filter.sort === "plass") hits.sort(sammenlignPlass);
  else if (filter.sort === "tid") hits.sort(sammenlignTid);
  return hits;
}

function sammenlignPlass(a, b) {
  const pa = data.plass[a] || 100000;
  const pb = data.plass[b] || 100000;
  if (pa !== pb) return pa - pb;
  if (data.aar[a] !== data.aar[b]) return data.aar[b] - data.aar[a];
  return (data.tid[a] || 100000) - (data.tid[b] || 100000);
}

function sammenlignTid(a, b) {
  const ta = data.status[a] === STATUS_FULL && data.tid[a] ? data.tid[a] : 1000000;
  const tb = data.status[b] === STATUS_FULL && data.tid[b] ? data.tid[b] : 1000000;
  if (ta !== tb) return ta - tb;
  if (data.aar[a] !== data.aar[b]) return data.aar[b] - data.aar[a];
  return (data.plass[a] || 100000) - (data.plass[b] || 100000);
}

function hentTreff(filter) {
  const nokkel = [fold(filter.q), filter.aar, filter.loyper, filter.klasse, filter.kjonn, filter.sort].join("\n");
  if (treffCache.nokkel === nokkel && treffCache.hits) return treffCache.hits;
  const hits = filtrer(filter);
  treffCache = { nokkel, hits };
  return hits;
}

function sokKolonner() {
  return [
    { tittel: "År", klasse: "tallcelle", celle: (i) => String(data.aar[i]) },
    { tittel: "Løype", celle: (i) => loypeNavn(data.loype[i]) },
    { tittel: "Plass", klasse: "plass", celle: (i) => (data.plass[i] ? String(data.plass[i]) : "") },
    { tittel: "Navn", celle: (i) => navnLenke(data.id[i], data.navn[data.navnI[i]]) },
    { tittel: "Klubb", celle: (i) => data.klubb[data.klubbI[i]] },
    { tittel: "Klasse", celle: (i) => data.klasse[data.klasseI[i]] },
    { tittel: "Tid", klasse: "tid", celle: (i) => tidNode(data.tid[i], data.status[i]) },
  ];
}

function kortSok(i) {
  const metaLinje = [String(data.aar[i]), loypeNavn(data.loype[i]), data.klasse[data.klasseI[i]]].filter(Boolean).join(", ");
  const klubb = data.klubb[data.klubbI[i]];
  return kortRamme(i, false, [
    navnLenke(data.id[i], data.navn[data.navnI[i]], "kort-navn"),
    klubb ? el("p", { class: "kort-klubb", text: klubb }) : null,
    el("p", { class: "kort-meta", text: metaLinje }),
  ]);
}

function tegnSok(boks, filter) {
  const hits = hentTreff(filter);
  boks.replaceChildren();
  if (!hits.length) {
    boks.append(el("p", { class: "tom", text: "Ingen treff. Prøv et annet navn, en klubb eller færre filtre." }));
    meldHoyde();
    return;
  }
  const info = sideUt(hits.length, filter.side);
  const del = hits.slice(info.start, info.start + SIDE);
  const gaa = (side) => {
    const f = Object.assign({}, filter, { side });
    history.replaceState(null, "", "#" + sokHash(f));
    tegnSok(boks, f);
    boks.scrollIntoView({ block: "nearest" });
  };
  boks.append(pager(info, hits.length, gaa), resultatVisning(del, sokKolonner(), kortSok, false));
  if (info.sider > 1) boks.append(pager(info, hits.length, gaa));
  meldHoyde();
}

/* ---------- År ---------- */

function visAar(rot, r, gen) {
  const onsket = Number(r.deler[1]) || sisteAar();
  const aarObj = aarMeta(onsket);
  if (!aarObj || aarObj.avlyst) {
    settTittel("År");
    rot.append(el("h1", { text: "År for år" }));
    rot.append(el("p", { class: "ingress", text: onsket === 2020 ? "Nordsjørittet ble ikke arrangert i 2020." : "Fant ikke det året." }));
    rot.append(aarVelger(sisteAar(), ""));
    return;
  }
  const slug = r.deler[2] || "hoved";
  let loype = (aarObj.loyper || []).find((l) => l.id === slug) || aarObj.loyper[0];
  const side = Number(r.params.get("side") || "1") || 1;
  const kjonn = kjonnFraParams(r.params);
  settTittel(String(aarObj.aar));
  const seksjon = el("section");
  seksjon.append(el("h1", { text: "Resultater " + aarObj.aar }));
  seksjon.append(aarVelger(aarObj.aar, loype.id, kjonn));
  seksjon.append(faner(aarObj, loype.id, kjonn));
  seksjon.append(oppsummering(loype));
  seksjon.append(kjonnValg(aarObj.aar, loype.id, kjonn));
  const boks = el("div", { id: "aarresultat" });
  seksjon.append(boks);
  rot.append(seksjon);
  medData(boks, gen, () => tegnAar(boks, aarObj.aar, loype, side, kjonn));
}

function kjonnFraParams(params) {
  const k = params.get("kjonn") || "";
  return k === "M" || k === "K" ? k : "";
}

function aarHash(aar, loypeId, kjonn, side) {
  let path = "#/aar/" + aar + "/" + loypeId;
  const q = new URLSearchParams();
  if (kjonn === "M" || kjonn === "K") q.set("kjonn", kjonn);
  if (side > 1) q.set("side", String(side));
  const s = q.toString();
  return s ? path + "?" + s : path;
}

function kjonnValg(aar, loypeId, aktiv) {
  const nav = el("div", { class: "kjonnvalg", role: "group", "aria-label": "Kjønn" });
  for (const [kode, tekst] of [["", "Alle"], ["M", "Menn"], ["K", "Kvinner"]]) {
    const a = el("a", { href: aarHash(aar, loypeId, kode, 1), text: tekst });
    if (kode === aktiv) a.setAttribute("aria-current", "page");
    nav.append(a);
  }
  return nav;
}

function aarVelger(aar, loypeId, kjonn) {
  const sel = velg("aar", aarValg(false), String(aar));
  sel.addEventListener("change", () => {
    location.hash = aarHash(sel.value, loypeId || "hoved", kjonn || "", 1);
  });
  const lab = felt("År", sel);
  lab.classList.add("aarvelger");
  return lab;
}

function faner(aarObj, aktiv, kjonn) {
  const nav = el("div", { class: "faner", role: "tablist" });
  for (const l of aarObj.loyper) {
    const a = el("a", {
      href: aarHash(aarObj.aar, l.id, kjonn || "", 1),
      text: l.navn + " (" + tall(l.deltakere) + ")",
      role: "tab",
    });
    if (l.id === aktiv) a.setAttribute("aria-current", "page");
    nav.append(a);
  }
  return nav;
}

function oppsummering(loype) {
  const rad = el("div", { class: "oppsummering" });
  const felter = [
    ["Løype", loype.navn],
    ["Km", loype.km != null ? kmTekst(loype.km) : ""],
    ["Deltakere", tall(loype.deltakere)],
    ["Fullført", tall(loype.fullfort)],
    ["Uten tid", tall(loype.utenTid)],
    ["Brutt", tall(loype.brutt)],
  ];
  for (const [k, v] of felter) {
    const d = el("div");
    d.append(el("span", { text: k }), el("strong", { text: v || "0" }));
    rad.append(d);
  }
  const vinner = el("div", { class: "panel vinnerlinje" });
  const p1 = el("p");
  p1.append(document.createTextNode("Herrer: "), vinnerFragment(loype.herrer) || document.createTextNode("ingen"), document.createTextNode(loype.herrer && loype.herrer.length ? " (" + loype.herrer[0].tid + ")" : ""));
  const p2 = el("p");
  p2.append(document.createTextNode("Damer: "), vinnerFragment(loype.damer) || document.createTextNode("ingen"), document.createTextNode(loype.damer && loype.damer.length ? " (" + loype.damer[0].tid + ")" : ""));
  vinner.append(p1, p2);
  const wrap = el("div");
  wrap.append(rad, vinner);
  return wrap;
}

function kjonnRang(rader) {
  const med = [];
  for (const i of rader) {
    if (data.status[i] === STATUS_FULL && data.tid[i] > 0) med.push(i);
  }
  med.sort((a, b) => data.tid[a] - data.tid[b] || a - b);
  const map = new Map();
  for (let n = 0; n < med.length; n++) map.set(med[n], n + 1);
  return map;
}

function tegnAar(boks, aar, loype, side, kjonn) {
  const idx = loypeIndeks(loype.id);
  const infoAar = data.aarIndeks.get(aar);
  const blokk = infoAar && infoAar.loyper.find((l) => l.loype === idx);
  boks.replaceChildren();
  if (!blokk) {
    boks.append(el("p", { class: "tom", text: "Ingen resultater for denne løypen." }));
    return;
  }
  const kode = kjonn === "M" ? 1 : kjonn === "K" ? 2 : 0;
  const rader = [];
  for (let i = blokk.start; i < blokk.slutt; i++) {
    if (kode && data.kjonn[i] !== kode) continue;
    rader.push(i);
  }
  if (!rader.length) {
    boks.append(el("p", { class: "tom", text: kode ? "Ingen starter for dette kjønnet." : "Ingen resultater for denne løypen." }));
    meldHoyde();
    return;
  }
  const plassKjonn = kode ? kjonnRang(rader) : null;
  const info = sideUt(rader.length, side);
  const del = rader.slice(info.start, info.start + SIDE);
  const gaa = (nySide) => {
    location.hash = aarHash(aar, loype.id, kjonn, nySide);
  };
  const kolonner = [
    {
      tittel: "Plass",
      klasse: "plass",
      celle: (i) => {
        if (plassKjonn) {
          const p = plassKjonn.get(i);
          return p ? String(p) : "";
        }
        return data.plass[i] ? String(data.plass[i]) : "";
      },
    },
  ];
  if (plassKjonn) {
    kolonner.push({ tittel: "Totalt", klasse: "tallcelle", celle: (i) => (data.plass[i] ? String(data.plass[i]) : "") });
  }
  kolonner.push(
    { tittel: "Navn", celle: (i) => navnLenke(data.id[i], data.navn[data.navnI[i]]) },
    { tittel: "Klubb", celle: (i) => data.klubb[data.klubbI[i]] },
    { tittel: "Klasse", celle: (i) => data.klasse[data.klasseI[i]] },
    { tittel: "I klasse", klasse: "tallcelle", celle: (i) => (data.plassK[i] ? String(data.plassK[i]) : "") },
    { tittel: "Tid", klasse: "tid", celle: (i) => tidNode(data.tid[i], data.status[i]) },
    { tittel: "Km/t", klasse: "tallcelle", celle: (i) => kmhTekst(data.kmh[i]) }
  );
  const kort = (i, hev) => kortAar(i, hev, plassKjonn);
  boks.append(pager(info, rader.length, gaa), resultatVisning(del, kolonner, kort, true));
  if (info.sider > 1) boks.append(pager(info, rader.length, gaa));
  meldHoyde();
}

function kortAar(i, hev, plassKjonn) {
  const klasse = data.klasse[data.klasseI[i]];
  const kmh = kmhTekst(data.kmh[i]);
  const biter = [klasse, data.plassK[i] ? "nr. " + data.plassK[i] + " i klassen" : "", kmh ? kmh + " km/t" : ""].filter(Boolean);
  if (plassKjonn && data.plass[i]) biter.unshift("Totalt " + data.plass[i]);
  const klubb = data.klubb[data.klubbI[i]];
  const plassTekst = plassKjonn ? (plassKjonn.get(i) ? String(plassKjonn.get(i)) : "") : null;
  return kortRamme(i, hev, [
    navnLenke(data.id[i], data.navn[data.navnI[i]], "kort-navn"),
    klubb ? el("p", { class: "kort-klubb", text: klubb }) : null,
    el("p", { class: "kort-meta", text: biter.join(", ") }),
  ], plassTekst);
}

/* ---------- Rytter ---------- */

function visRytter(rot, r, gen) {
  const id = Number(r.deler[1]);
  settTittel("Rytter");
  const seksjon = el("section");
  const boks = el("div");
  seksjon.append(boks);
  rot.append(seksjon);
  if (!id) {
    boks.append(el("h1", { text: "Rytter" }), el("p", { class: "feil", text: "Fant ikke rytteren." }));
    return;
  }
  medData(boks, gen, () => {
    const node = rytterInnhold(id);
    boks.replaceChildren(node);
    const h = node.querySelector("h1");
    if (h) settTittel(h.textContent);
    meldHoyde();
  });
}

function rytterInnhold(id) {
  const idxs = data.raderPerId.get(id);
  if (!idxs || !idxs.length) {
    const tom = el("div");
    tom.append(el("h1", { text: "Rytter" }), el("p", { class: "feil", text: "Fant ikke rytteren." }));
    return tom;
  }
  const adelIdx = data.adelById.has(id) ? data.adelById.get(id) : null;
  const navnSett = [];
  for (const i of idxs) {
    const n = data.navn[data.navnI[i]];
    if (n && !navnSett.includes(n)) navnSett.push(n);
  }
  const primar = adelIdx != null ? data.navn[data.adel.navnI[adelIdx]] : navnSett[0];
  const andre = navnSett.filter((n) => n !== primar);
  const antall = adelIdx != null ? data.adel.antall[adelIdx] : 0;
  const plassAdel = adelIdx != null ? data.adel.plass[adelIdx] : null;
  let klubbNavn = adelIdx != null ? data.klubb[data.adel.klubbI[adelIdx]] : "";
  if (!klubbNavn) {
    for (const i of idxs) {
      const c = data.klubb[data.klubbI[i]];
      if (c) {
        klubbNavn = c;
        break;
      }
    }
  }

  const rot = el("div");
  rot.append(el("h1", { class: "sr", text: primar }));
  const hode = el("div", { class: "rytter-hode" });
  if (antall > 0) {
    const bib = el("div", { class: "bib" });
    bib.append(el("small", { text: "Adel" }), document.createTextNode(String(antall)));
    hode.append(bib);
  }
  const tekst = el("div");
  const tittel = el("p", { class: "rytter-navn", text: primar });
  tekst.append(tittel);
  if (klubbNavn) tekst.append(el("p", { class: "rytter-meta", text: klubbNavn }));
  if (antall > 0) {
    const linje = el("p", { class: "rytter-meta" });
    linje.append(document.createTextNode(tall(antall) + (antall === 1 ? " fullføring i adelskalenderen" : " fullføringer i adelskalenderen")));
    if (plassAdel) linje.append(document.createTextNode(", plass " + tall(plassAdel)));
    const m = medalje(antall);
    if (m) {
      linje.append(document.createTextNode(" "));
      linje.append(m);
    }
    tekst.append(linje);
  }
  tekst.append(rytterFakta(id, idxs));
  if (andre.length) tekst.append(el("p", { class: "rytter-meta", text: "Andre navn i listene: " + andre.join(", ") }));
  hode.append(tekst);
  rot.append(hode);

  rot.append(el("h2", { text: "Alle starter" }));
  const kolonner = [
    { tittel: "År", klasse: "tallcelle", celle: (i) => el("a", { href: startHref(i), text: String(data.aar[i]) }) },
    { tittel: "Løype", celle: (i) => loypeNavn(data.loype[i]) },
    { tittel: "Klasse", celle: (i) => data.klasse[data.klasseI[i]] },
    { tittel: "Klubb", celle: (i) => data.klubb[data.klubbI[i]] },
    { tittel: "Plass", klasse: "plass", celle: (i) => (data.plass[i] ? String(data.plass[i]) : "") },
    { tittel: "Tid", klasse: "tid", celle: (i) => tidNode(data.tid[i], data.status[i]) },
  ];
  rot.append(resultatVisning(idxs, kolonner, kortRytter, false, startHref));
  const lenker = el("p", { class: "linje-lenker" });
  lenker.append(el("a", { href: "#/sok?q=" + encodeURIComponent(primar), text: "Søk på navnet" }));
  if (antall >= 5) lenker.append(el("a", { href: "#/adel?q=" + encodeURIComponent(primar), text: "Finn i adelskalenderen" }));
  rot.append(lenker);
  return rot;
}

function startHref(i) {
  const loype = meta.loyper[data.loype[i]];
  return "#/aar/" + data.aar[i] + "/" + (loype ? loype.id : "hoved");
}

function erEgersund(loypeI) {
  const loype = meta.loyper[loypeI];
  return loype && (loype.id === "hoved" || loype.id === "cx");
}

function rytterFakta(id, idxs) {
  const seire = [];
  for (const a of meta.aar) {
    if (a.avlyst) continue;
    const hoved = (a.loyper || []).find((l) => l.id === "hoved");
    if (!hoved) continue;
    const vinnere = (hoved.herrer || []).concat(hoved.damer || []);
    if (vinnere.some((v) => v.id === id)) seire.push(a.aar);
  }
  const medTid = idxs.filter((i) => data.status[i] === STATUS_FULL && data.tid[i] > 0);
  const egersund = medTid.filter((i) => erEgersund(data.loype[i]));
  const faktaboks = el("div", { class: "rytter-fakta" });

  const seierFelt = el("div");
  seierFelt.append(el("span", { text: "Seiere" }), el("strong", { text: String(seire.length) }));
  faktaboks.append(seierFelt);

  const raskPool = egersund.length ? egersund : medTid;
  if (raskPool.length) {
    let best = raskPool[0];
    for (const i of raskPool) if (data.tid[i] < data.tid[best]) best = i;
    let tekst = data.aar[best] + ", " + tidTekst(data.tid[best], STATUS_FULL);
    if (!egersund.length) tekst += ", " + loypeNavn(data.loype[best]);
    const felt = el("div");
    felt.append(el("span", { text: "Raskeste år" }), el("strong", { text: tekst }));
    faktaboks.append(felt);
  }

  if (medTid.length) {
    let sum = 0;
    for (const i of medTid) sum += data.tid[i];
    const snitt = tidTekst(Math.round(sum / medTid.length), STATUS_FULL);
    const felt = el("div");
    felt.append(el("span", { text: "Snittid totalt" }), el("strong", { text: snitt }));
    faktaboks.append(felt);
  }
  return faktaboks;
}

function kortRytter(i) {
  const href = startHref(i);
  const metaP = el("p", { class: "kort-meta" });
  metaP.append(el("a", { href: href, text: String(data.aar[i]) }));
  const resten = [loypeNavn(data.loype[i]), data.klasse[data.klasseI[i]]].filter(Boolean).join(", ");
  if (resten) metaP.append(document.createTextNode(", " + resten));
  const klubb = data.klubb[data.klubbI[i]];
  const art = kortRamme(i, false, [
    el("p", { class: "kort-navn", text: data.navn[data.navnI[i]] }),
    klubb ? el("p", { class: "kort-klubb", text: klubb }) : null,
    metaP,
  ]);
  art.classList.add("klikkbar");
  art.addEventListener("click", (ev) => {
    if (ev.target.closest("a")) return;
    location.hash = href;
  });
  return art;
}

/* ---------- Adelskalender ---------- */

const ADEL_NIVAA = [
  { id: "20", tittel: "20 år eller mer", fra: 20 },
  { id: "10", tittel: "10 til 19 år", fra: 10 },
  { id: "5", tittel: "5 til 9 år", fra: 5 },
];

function adelSideTall(verdi) {
  const n = Number(verdi || "1") || 1;
  return n > 0 ? n : 1;
}

function adelFraParams(params) {
  return {
    q: params.get("q") || "",
    side: {
      "20": adelSideTall(params.get("s20")),
      "10": adelSideTall(params.get("s10")),
      "5": adelSideTall(params.get("s5")),
    },
  };
}

function adelHash(f) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.side["20"] > 1) p.set("s20", String(f.side["20"]));
  if (f.side["10"] > 1) p.set("s10", String(f.side["10"]));
  if (f.side["5"] > 1) p.set("s5", String(f.side["5"]));
  const q = p.toString();
  return "/adel" + (q ? "?" + q : "");
}

function tomAdelSide() {
  return { "20": 1, "10": 1, "5": 1 };
}

function visAdel(rot, r, gen) {
  settTittel("Adelskalender");
  const filter = adelFraParams(r.params);
  const seksjon = el("section");
  seksjon.append(el("h1", { text: "Adelskalender" }));
  const form = el("form", { class: "sokelinje", role: "search" });
  const input = el("input", {
    type: "search",
    name: "q",
    value: filter.q,
    placeholder: "Søk på navn eller klubb",
    "aria-label": "Søk på navn eller klubb",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
  });
  form.append(input, el("button", { type: "submit", text: "Søk" }));
  const legende = el("p", { class: "legende" });
  legende.append(medalje(10), " 10 år", medalje(20), " 20 år");
  const boks = el("div");
  seksjon.append(form, legende, boks);
  rot.append(seksjon);

  function oppdater(f) {
    history.replaceState(null, "", "#" + adelHash(f));
    fyllAdel(boks, f, gen);
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    oppdater({ q: input.value.trim(), side: tomAdelSide() });
  });
  form.addEventListener("input", () => {
    clearTimeout(sokTimer);
    sokTimer = setTimeout(() => {
      oppdater({ q: input.value.trim(), side: tomAdelSide() });
    }, 180);
  });
  fyllAdel(boks, filter, gen);
}

let adelToken = 0;

function fyllAdel(boks, filter, gen) {
  const token = ++adelToken;
  medData(boks, gen, () => {
    if (token !== adelToken || gen !== visGen) return;
    tegnAdel(boks, filter);
  });
}

function hentAdel(filter) {
  const tokens = sokTokens(filter.q || "");
  const nokkel = tokens.join(" ");
  if (adelCache.nokkel === nokkel && adelCache.hits) return adelCache.hits;
  const hits = [];
  for (let i = 0; i < data.adel.id.length; i++) {
    if (data.adel.antall[i] < 5) break;
    if (tokens.length) {
      const id = data.adel.id[i];
      const navn = data.rytterOrd.get(id) || data.navnOrd[data.adel.navnI[i]];
      const klubb = data.klubbOrd[data.adel.klubbI[i]];
      if (!passerOrd(navn, klubb, tokens)) continue;
    }
    hits.push(i);
  }
  adelCache = { nokkel, hits };
  return hits;
}

function grupperAdel(hits) {
  const grupper = { "20": [], "10": [], "5": [] };
  for (const i of hits) {
    const n = data.adel.antall[i];
    if (n >= 20) grupper["20"].push(i);
    else if (n >= 10) grupper["10"].push(i);
    else grupper["5"].push(i);
  }
  return grupper;
}

function tegnAdel(boks, filter) {
  const hits = hentAdel(filter);
  const grupper = grupperAdel(hits);
  boks.replaceChildren();
  if (!hits.length) {
    boks.append(el("p", { class: "tom", text: "Ingen treff i adelskalenderen." }));
    meldHoyde();
    return;
  }
  const hopp = el("div", { class: "adel-hopp" });
  for (const nivaa of ADEL_NIVAA) {
    const antall = grupper[nivaa.id].length;
    const a = el("button", { type: "button" });
    a.addEventListener("click", () => {
      document.getElementById("adel-" + nivaa.id)?.scrollIntoView({ block: "start" });
    });
    a.append(el("strong", { text: nivaa.tittel }), el("span", { text: tall(antall) + (antall === 1 ? " rytter" : " ryttere") }));
    hopp.append(a);
  }
  boks.append(hopp);
  const kolonner = [
    { tittel: "Plass", klasse: "plass", celle: (i) => String(data.adel.plass[i]) },
    { tittel: "Navn", celle: (i) => navnLenke(data.adel.id[i], data.navn[data.adel.navnI[i]]) },
    { tittel: "Klubb", celle: (i) => data.klubb[data.adel.klubbI[i]] },
    { tittel: "År", klasse: "tallcelle", celle: (i) => String(data.adel.antall[i]) },
    { tittel: "Medalje", celle: (i) => medalje(data.adel.antall[i]) || "" },
  ];
  for (const nivaa of ADEL_NIVAA) {
    const liste = grupper[nivaa.id];
    const del = el("section", { class: "adel-del", id: "adel-" + nivaa.id });
    const hode = el("h2");
    hode.append(document.createTextNode(nivaa.tittel + " "), el("span", { class: "adel-antall", text: "(" + tall(liste.length) + ")" }));
    del.append(hode);
    if (!liste.length) {
      del.append(el("p", { class: "tom", text: "Ingen treff i denne gruppen." }));
      boks.append(del);
      continue;
    }
    const info = sideUt(liste.length, filter.side[nivaa.id]);
    const rader = liste.slice(info.start, info.start + SIDE);
    const gaa = (side) => {
      const neste = { q: filter.q, side: Object.assign({}, filter.side, { [nivaa.id]: side }) };
      history.replaceState(null, "", "#" + adelHash(neste));
      tegnAdel(boks, neste);
      document.getElementById("adel-" + nivaa.id)?.scrollIntoView({ block: "nearest" });
    };
    del.append(pager(info, liste.length, gaa), resultatVisning(rader, kolonner, kortAdel, false));
    if (info.sider > 1) del.append(pager(info, liste.length, gaa));
    boks.append(del);
  }
  meldHoyde();
}

function kortAdel(i) {
  const art = el("article", { class: "kort" });
  const topp = el("div", { class: "kort-topp" });
  const hoyre = el("span", { class: "tid" });
  hoyre.append(document.createTextNode(String(data.adel.antall[i])));
  const m = medalje(data.adel.antall[i]);
  if (m) {
    hoyre.append(document.createTextNode(" "));
    hoyre.append(m);
  }
  topp.append(el("span", { class: "kort-plass", text: String(data.adel.plass[i]) }), hoyre);
  art.append(topp);
  art.append(navnLenke(data.adel.id[i], data.navn[data.adel.navnI[i]], "kort-navn"));
  const klubb = data.klubb[data.adel.klubbI[i]];
  if (klubb) art.append(el("p", { class: "kort-klubb", text: klubb }));
  art.append(el("p", { class: "kort-meta", text: data.adel.antall[i] + " år" }));
  return art;
}

/* Skjul h1 som bare finnes for skjermleser, navnet vises i rytterhodet. */
const stil = document.createElement("style");
stil.textContent = ".sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}";
document.head.append(stil);

start();
