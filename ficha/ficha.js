/* Mesa Forjada · Ficha de personagem (sistema d20 do Livro do Jogador Vexon)
   Cada jogador cria e usa a própria ficha. O mestre vê e ajusta a de todos.
   Fala com a mesa por window.MFBridge e lê as regras de window.VEXON. */
(function () {
  "use strict";
  const V = window.VEXON;
  if (!V) return;
  const B = () => window.MFBridge || {};
  const AT = ["FOR", "DES", "CON", "INT", "SAB", "CAR"];
  const ATN = { FOR: "Força", DES: "Destreza", CON: "Constituição", INT: "Inteligência", SAB: "Sabedoria", CAR: "Carisma" };
  const CL = Object.fromEntries(V.classes.map(c => [c.id, c]));
  const SK = V.skills;
  const mod = v => Math.floor((v - 10) / 2);
  const sg = n => (n >= 0 ? "+" : "") + n;
  const prof = l => (l >= 9 ? 4 : l >= 5 ? 3 : 2);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const PB = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
  const PADRAO = [15, 14, 13, 12, 10, 8];
  const LOCAL_KEY = "mf-ficha-local";

  /* ---------------- modelo ---------------- */
  function nova() {
    return { v: 1, criando: true, passo: 0, nome: "", conceito: "", retrato: "", classe: null, sub: null, nivel: 1,
      metodo: "padrao", base: { FOR: 10, DES: 10, CON: 10, INT: 10, SAB: 10, CAR: 10 }, rolagem: null, mutacao: "FOR", vexOrd: ["Atletismo", "Acrobacia", "Percepção"],
      inc: {}, pv: null, pvTemp: 0, pvMaxAjuste: 0, caAjuste: 0, rec: 0, slotsUsados: [0, 0, 0, 0, 0], mare: "Enchente", morte: { s: 0, f: 0 }, cond: [],
      vc: null, inv: [], magias: [], extras: [], skx: {}, hist: { aparencia: "", personalidade: "", passado: "", motivo: "", objetivo: "", laco: "", segredo: "", bordao: "" }, notas: "", at: 0 };
  }
  function calc(f) {
    const c = CL[f.classe] || null, lv = clamp(f.nivel, 1, 10), P = (f.profx != null && f.profx !== "") ? +f.profx : prof(lv);
    const A = {};
    AT.forEach(k => {
      let v = +f.base[k] || 10;
      if (c && c.bonus && c.bonus[k]) v += c.bonus[k];
      if (c && c.mutacao && f.mutacao === k) v += 1;
      v += +(f.inc && f.inc[k]) || 0;
      A[k] = Math.min(20, v);
    });
    const M = {}; AT.forEach(k => (M[k] = mod(A[k]) + (+(f.modx && f.modx[k]) || 0)));
    const dv = c ? c.dv : 8;
    let pvMax = dv + M.CON;
    for (let i = 2; i <= lv; i++) pvMax += Math.max(1, Math.floor(dv / 2) + 1 + M.CON);
    pvMax = Math.max(1, pvMax + (+f.pvMaxAjuste || 0));
    const sub = c && f.sub != null ? c.subs[f.sub] : null;
    // CA: a melhor entre armadura vestida, armadura natural e 10 + DES
    const arm = f.inv.find(i => i.tipo === "armadura" && i.equip);
    const esc_ = f.inv.find(i => i.tipo === "escudo" && i.equip);
    const opts = [{ v: 10 + M.DES, n: "Sem armadura (10 + DES)" }];
    if (arm) opts.push({ v: (arm.ca || 10) + Math.min(M.DES, arm.dexMax == null ? 99 : arm.dexMax), n: arm.n });
    const nat = (sub && sub.caNat && lv >= 3) ? sub.caNat : (c && c.caNat);
    if (nat) opts.push({ v: nat.base + nat.attrs.reduce((s, a) => s + M[a], 0), n: nat.nome });
    opts.sort((a, b) => b.v - a.v);
    let ca = opts[0].v + (esc_ ? 2 : 0) + (+f.caAjuste || 0);
    if (c && c.id === "mar" && f.mare === "Vazante") ca += 2;
    const skills = {};
    SK.forEach(([n, a]) => {
      let b = M[a] + ((c && c.skills && c.skills[n]) || 0) + (+(f.skx && f.skx[n]) || 0);
      if (c && c.mutacao) { const i = f.vexOrd.indexOf(n); if (i >= 0) b += [3, 2, 1][i]; }
      if (f.skset && f.skset[n] != null) b = +f.skset[n];
      skills[n] = b;
    });
    let recMax = 0, recNome = "", recTipo = c ? c.rec.tipo : "";
    if (c) {
      const r = c.rec; recNome = r.nome;
      if (r.tipo === "pool") recMax = lv >= (r.desde || 1) ? lv : 0;
      else if (r.tipo === "calor") recMax = r.max;
      else if (r.tipo === "cargas") recMax = r.max;
    }
    const slotsMax = 5 + M.FOR;
    const slotsUsed = f.inv.reduce((s, i) => s + (i.equip && (i.tipo === "armadura") ? 0 : (+i.slots || 0) * Math.max(1, +i.qtd || 1)), 0);
    const conj = c && c.conj ? { attr: c.conj.attr, cd: (f.cdx != null && f.cdx !== "") ? +f.cdx : 8 + P + M[c.conj.attr], atk: P + M[c.conj.attr] } : null;
    const incDisp = (lv >= 4 ? 2 : 0) + (lv >= 8 ? 2 : 0) - AT.reduce((s, k) => s + (+(f.inc && f.inc[k]) || 0), 0);
    return { c, sub, lv, P, A, M, pvMax, ca, caFonte: f.caNota ? String(f.caNota) : opts[0].n + (esc_ ? " + escudo" : ""), ini: M.DES, skills, recMax, recNome, recTipo, slotsMax, slotsUsed, conj, incDisp, desl: 9 };
  }
  function ataque(f, k, it) {
    const usaDes = it.dist || it.acu;
    const m = usaDes ? Math.max(k.M.DES, it.dist ? k.M.DES : k.M.FOR) : k.M.FOR;
    return { atk: k.P + m, dmg: it.dano || "1d4", m };
  }

  /* ---------------- armazenamento ---------------- */
  let me = null;        // minha ficha
  let meLoaded = false;
  let sub = null;       // assinatura da minha ficha
  let allSub = null;    // assinatura do mestre (todas)
  let all = {};         // id -> ficha (mestre)
  let regras = { nivel: 1, vc: 2000, metodos: ["padrao", "pontos", "rolagem"] };
  let prontas = [];
  let saveT = null, saving = false, pendente = false;
  const myPath = () => "fichas/" + (B().myId && B().myId());
  const online = () => !!(B().online && B().online() && B().db && B().db() && B().myId && B().myId());

  function loadLocal() { try { const s = localStorage.getItem(LOCAL_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function saveLocal(f) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(f)); } catch (e) {} }
  function norm(f) { const n = nova(); const o = Object.assign(n, f || {}); o.base = Object.assign(nova().base, o.base || {}); o.hist = Object.assign(nova().hist, o.hist || {}); o.inv = Array.isArray(o.inv) ? o.inv : []; o.magias = Array.isArray(o.magias) ? o.magias : []; o.extras = Array.isArray(o.extras) ? o.extras : []; o.morte = o.morte || { s: 0, f: 0 }; o.cond = Array.isArray(o.cond) ? o.cond : []; o.slotsUsados = Array.isArray(o.slotsUsados) ? o.slotsUsados : [0, 0, 0, 0, 0]; return o; }

  function persist(f, path) {
    f.at = Date.now();
    if (!online()) { if (!path) saveLocal(f); return; }
    const p = path || myPath();
    if (path) { B().db().doc(p).set(JSON.parse(JSON.stringify(f))).catch(err => toast("Não deu para salvar: " + ((err && err.message) || err))); return; }
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      if (saving) { pendente = true; return; }
      saving = true;
      try { await B().db().doc(p).set(JSON.parse(JSON.stringify(f))); setSaved(true); }
      catch (err) { setSaved(false, (err && err.code === "invalid_argument") ? "Sua conta não pode salvar fichas nesta mesa (peça ao mestre permissão de Contribuidor)." : "Não deu para salvar agora. Tentando de novo…"); }
      saving = false;
      if (pendente) { pendente = false; persist(me); }
    }, 500);
  }
  function setSaved(ok, msg) { const el = document.getElementById("fxSaved"); if (el) { el.textContent = ok ? "Salvo" : msg; el.className = "fx-saved" + (ok ? "" : " err"); } }

  function init() {
    if (sub) { try { sub(); } catch (e) {} sub = null; }
    if (allSub) { try { allSub(); } catch (e) {} allSub = null; }
    me = null; meLoaded = false; all = {};
    if (online()) {
      sub = B().db().doc(myPath()).onSnapshot(s => {
        if (s.exists) { const inc = norm(s.data()); if (!me || (inc.at || 0) > (me.at || 0)) { me = inc; if (isOpen() && !editing()) render(); } }
        meLoaded = true; lobby();
      }, () => { meLoaded = true; lobby(); });
      B().db().doc("mesa/pregens").onSnapshot(s => { prontas = s.exists && Array.isArray((s.data() || {}).list) ? s.data().list : []; if (isOpen()) render(); lobby(); }, () => {});
      B().db().doc("mesa/criacao").onSnapshot(s => { if (s.exists) regras = Object.assign(regras, s.data() || {}); if (isOpen()) render(); }, () => {});
      if (B().isGM && B().isGM()) {
        allSub = B().db().collection("fichas").onSnapshot(q => {
          all = {}; q.docs.forEach(d => { if (d.exists) all[d.id] = norm(d.data()); });
          if (isOpen() && viewMode === "gm") render(); lobby();
        }, () => {});
      }
    } else { me = loadLocal() ? norm(loadLocal()) : null; meLoaded = true; }
    lobby();
  }

  /* ---------------- interface ---------------- */
  let view = null, viewMode = "me", gmSel = null, tab = "ficha"; const openCats = new Set();
  const isOpen = () => view && view.classList.contains("on");
  const editing = () => { const a = document.activeElement; return a && view && view.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
  function ensureView() {
    if (view) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    view = document.createElement("div"); view.id = "fxView"; view.className = "fxv"; view.setAttribute("role", "dialog"); view.setAttribute("aria-modal", "true"); view.setAttribute("aria-label", "Ficha de personagem");
    view.innerHTML = `<div class="fx-bar"><b id="fxTitle">Ficha</b><span id="fxSaved" class="fx-saved"></span><button class="fx-btn" id="fxClose">Voltar à mesa</button></div><div class="fx-body" id="fxBody"></div><div class="fx-toast" id="fxToast" role="status" aria-live="polite"></div>`;
    document.body.appendChild(view);
    view.querySelector("#fxClose").addEventListener("click", close);
    view.addEventListener("keydown", e => { if (e.key === "Escape" && !editing()) close(); });
    view.addEventListener("click", onClick);
    view.addEventListener("input", onInput);
    view.addEventListener("change", onChange);
    view.addEventListener("toggle", e => { const d = e.target; if (d.matches && d.matches("details.fx-shop")) { if (d.open) openCats.add(d.dataset.cat); else openCats.delete(d.dataset.cat); } }, true);
  }
  function open(mode) {
    ensureView(); viewMode = mode || ((B().isGM && B().isGM() && online()) ? "gm" : "me");
    if (viewMode === "me" && !me && meLoaded) me = nova();
    view.classList.add("on"); render(); setTimeout(() => { const b = view.querySelector(".fx-body button, .fx-body input"); if (b) b.focus(); }, 40);
  }
  function close() { if (!view) return; view.classList.remove("on"); if (backToLobby && window.MFBridge && MFBridge.showLobby) MFBridge.showLobby(); backToLobby = false; }
  let backToLobby = false;

  function cur() { return viewMode === "gm" && gmSel ? all[gmSel] : me; }
  function commit() {
    if (viewMode === "gm" && gmSel) persist(all[gmSel], "fichas/" + gmSel);
    else persist(me);
    syncToken();
  }
  function syncToken() {
    const f = cur(); if (!f || f.criando || !B().setHP) return;
    const k = calc(f);
    if (viewMode === "gm") { if (B().setHPFor) B().setHPFor(gmSel, f.pv, k.pvMax); }
    else B().setHP(f.pv, k.pvMax);
  }

  let rendering = false, again = false;
  function render() {
    if (!view) return;
    if (rendering) { again = true; return; }
    rendering = true;
    try { renderNow(); } finally { rendering = false; }
    if (again) { again = false; setTimeout(render, 0); }
  }
  function renderNow() {
    const body = view.querySelector("#fxBody");
    if (viewMode === "gm") {
      view.querySelector("#fxTitle").textContent = "Fichas do grupo";
      if (gmSel && all[gmSel]) { body.innerHTML = gmHeader() + sheet(all[gmSel], true); }
      else body.innerHTML = gmList();
      return;
    }
    if (!me) { body.innerHTML = `<div class="fx-empty">Carregando sua ficha…</div>`; return; }
    if (me.criando) { view.querySelector("#fxTitle").textContent = "Criar personagem"; body.innerHTML = wizard(me); return; }
    view.querySelector("#fxTitle").textContent = "Minha ficha";
    body.innerHTML = sheet(me, false);
  }

  /* ---------------- mestre ---------------- */
  function gmList() {
    const ids = Object.keys(all);
    const names = (B().nameOf ? id => B().nameOf(id) : () => "");
    const cards = ids.map(id => {
      const f = all[id], k = calc(f);
      const status = f.criando ? `<span class="fx-tag warn">Criando · passo ${(+f.passo || 0) + 1} de ${STEPS.length}</span>` : `<span class="fx-tag ok">Pronta</span>`;
      return `<button class="fx-card fx-pc" data-gm="${esc(id)}">${f.retrato ? `<img src="${esc(f.retrato)}" alt="">` : `<span class="fx-ph">${esc((f.nome || "?")[0])}</span>`}<span><b>${esc(f.nome || "Sem nome")}</b><small>${esc(names(id) || "Jogador")} · ${k.c ? esc(k.c.n) : "sem arquétipo"} · nível ${k.lv}</small>${status}${f.criando ? "" : `<small>PV ${clamp(f.pv == null ? k.pvMax : f.pv, -99, 999)}/${k.pvMax} · CA ${k.ca}</small>`}</span></button>`;
    }).join("");
    return `<div class="fx-wrap"><section class="fx-sec"><h2>Fichas dos jogadores</h2>
      <p class="fx-note">Cada jogador cria a própria ficha quando entra na sala. Só você e o dono veem cada ficha.</p>
      <div class="fx-grid2">${cards || `<p class="fx-note">Nenhum jogador criou ficha ainda. Quando eles entrarem pelo convite, a ficha aparece aqui.</p>`}</div></section>
      ${prontas.length ? `<section class="fx-sec"><h2>Fichas prontas</h2><p class="fx-note">Os jogadores escolhem uma delas no primeiro passo da criação.</p><div class="fx-grid2">${prontas.map(p => { const k = calc(norm(p)); const quem = Object.keys(all).filter(id => all[id].pronta === (p.pid || p.nome)).map(id => B().nameOf ? B().nameOf(id) : "").filter(Boolean); return `<div class="fx-card fx-pc"><span class="fx-ph">${esc((p.nome || "?")[0])}</span><span><b>${esc(p.nome)}</b><small>${k.c ? esc(k.c.n) : ""} · nível ${k.lv} · PV ${k.pvMax} · CA ${k.ca}</small><small>${quem.length ? "Em uso por " + esc(quem.join(", ")) : "Ainda livre"}</small></span></div>`; }).join("")}</div></section>` : ""}
      <section class="fx-sec"><h2>Regras de criação da campanha</h2>
      <div class="fx-row3"><label class="fx-f">Nível inicial<input type="number" min="1" max="10" data-gmr="nivel" value="${esc(regras.nivel)}"></label>
      <label class="fx-f">VC iniciais<input type="number" min="0" max="100000" step="100" data-gmr="vc" value="${esc(regras.vc)}"></label></div>
      <fieldset class="fx-f"><legend>Métodos de atributo permitidos</legend>${[["padrao", "Valores padrão"], ["pontos", "Compra de pontos"], ["rolagem", "Rolagem 4d6"]].map(([k, n]) => `<label class="fx-chk"><input type="checkbox" data-gmm="${k}" ${regras.metodos.includes(k) ? "checked" : ""}> ${n}</label>`).join("")}</fieldset>
      <p class="fx-note">Valem para quem ainda vai criar a ficha.</p></section></div>`;
  }
  function gmHeader() { return `<div class="fx-gmbar"><button class="fx-btn" data-act="gmBack">‹ Todas as fichas</button><span>Você está vendo a ficha como mestre. O que mudar aqui é salvo na ficha do jogador.</span></div>`; }

  /* ---------------- assistente ---------------- */
  const STEPS = ["Identidade", "Arquétipo", "Atributos", "Nível e caminho", "Equipamento", "História", "Revisão"];
  function wizard(f) {
    const p = clamp(f.passo, 0, STEPS.length - 1);
    const nav = `<ol class="fx-steps">${STEPS.map((s, i) => `<li class="${i === p ? "on" : i < p ? "done" : ""}"><button data-step="${i}" ${i > maxStep(f) ? "disabled" : ""}>${i + 1}. ${s}</button></li>`).join("")}</ol>`;
    const body = [stIdent, stClasse, stAttr, stNivel, stEquip, stHist, stRev][p](f);
    const ok = stepOk(f, p);
    return `<div class="fx-wrap">${nav}<section class="fx-sec">${body}</section>
      <div class="fx-nav">${p > 0 ? `<button class="fx-btn" data-act="prev">‹ Voltar</button>` : "<span></span>"}
      ${p < STEPS.length - 1 ? `<button class="fx-btn main" data-act="next" ${ok === true ? "" : "disabled"}>Próximo ›</button>` : `<button class="fx-btn main" data-act="finish" ${ok === true ? "" : "disabled"}>Concluir ficha</button>`}</div>
      ${ok === true ? "" : `<p class="fx-note right">${esc(ok)}</p>`}</div>`;
  }
  function maxStep(f) { let i = 0; while (i < STEPS.length - 1 && stepOk(f, i) === true) i++; return i; }
  function stepOk(f, p) {
    if (p === 0) return f.nome.trim().length >= 2 ? true : "Dê um nome ao personagem.";
    if (p === 1) return f.classe ? true : "Escolha um arquétipo.";
    if (p === 2) {
      if (f.metodo === "pontos") { const g = AT.reduce((s, k) => s + (PB[f.base[k]] == null ? 99 : PB[f.base[k]]), 0); return g <= 27 ? true : "Você passou dos 27 pontos."; }
      if (f.metodo === "padrao" || f.metodo === "rolagem") {
        const pool = f.metodo === "padrao" ? PADRAO : (f.rolagem || []);
        if (f.metodo === "rolagem" && !f.rolagem) return "Role os atributos.";
        const used = AT.map(k => f.base[k]).slice().sort((a, b) => b - a), pp = pool.slice().sort((a, b) => b - a);
        return JSON.stringify(used) === JSON.stringify(pp) ? true : "Use cada valor uma vez.";
      }
      return true;
    }
    if (p === 3) { const c = CL[f.classe]; return (c && c.subs.length && f.nivel >= 3 && f.sub == null) ? "Escolha o caminho (subclasse) do seu arquétipo." : true; }
    return true;
  }
  function prontasBox() {
    if (!prontas.length) return "";
    return `<div class="fx-detail"><h3>Já tem personagem nesta campanha?</h3><p class="fx-note">O mestre deixou fichas prontas. Escolha a sua para começar com tudo preenchido.</p><div class="fx-grid2">${prontas.map((p, i) => { const k = calc(norm(p)); return `<div class="fx-card fx-pc">${p.retrato ? `<img src="${esc(p.retrato)}" alt="">` : `<span class="fx-ph">${esc((p.nome || "?")[0])}</span>`}<span><b>${esc(p.nome)}</b><small>${k.c ? esc(k.c.n) : ""}${k.sub ? " · " + esc(k.sub.n.split(" (")[0]) : ""} · nível ${k.lv}</small><button class="fx-btn sm main" data-pronta="${i}">Usar esta ficha</button></span></div>`; }).join("")}</div></div>`;
  }
  function stIdent(f) {
    return prontasBox() + `<h2>Quem é o seu personagem?</h2>
      <div class="fx-ident">${portrait(f, true)}
      <div class="fx-col"><label class="fx-f">Nome do personagem<input data-k="nome" maxlength="40" value="${esc(f.nome)}" placeholder="Ex.: Kael Varn"></label>
      <label class="fx-f">Conceito em uma linha<input data-k="conceito" maxlength="90" value="${esc(f.conceito)}" placeholder="Ex.: Ex-segurança da VarnCore que virou ladrão de dados"></label>
      <p class="fx-note">O retrato é opcional. Use uma imagem sua (ela é reduzida antes de salvar).</p></div></div>`;
  }
  function portrait(f, edit) {
    const img = f.retrato ? `<img src="${esc(f.retrato)}" alt="Retrato de ${esc(f.nome)}">` : `<span class="fx-ph big">${esc((f.nome || "?").trim()[0] || "?")}</span>`;
    return `<div class="fx-portrait">${img}${edit ? `<label class="fx-btn sm">Escolher retrato<input type="file" accept="image/*" data-file="retrato" hidden></label>${f.retrato ? `<button class="fx-btn sm" data-act="noPortrait">Remover</button>` : ""}` : ""}</div>`;
  }
  function stClasse(f) {
    const c = CL[f.classe];
    return `<h2>Escolha o arquétipo</h2><p class="fx-note">O arquétipo é a classe do personagem: define vida, perícias, recurso e poderes.</p>
      <div class="fx-classes">${V.classes.map(x => `<button class="fx-card fx-cl ${f.classe === x.id ? "on" : ""}" data-classe="${x.id}" aria-pressed="${f.classe === x.id}"><b>${esc(x.n)}</b><small>${esc(x.papel)}</small><span class="fx-mini">d${x.dv} de vida · ${esc(x.rec.nome)}</span></button>`).join("")}</div>
      ${c ? classDetail(c) : ""}`;
  }
  function classDetail(c) {
    const bon = Object.entries(c.bonus || {}).map(([k, v]) => `${k} +${v}`).join(", ") + (c.mutacao ? " e +1 no atributo da mutação" : "");
    const sk = c.mutacao ? "Atletismo, Acrobacia e Percepção (+3, +2, +1 na ordem que você escolher)" : Object.entries(c.skills).map(([k, v]) => `${k} +${v}`).join(", ");
    return `<div class="fx-detail"><h3>${esc(c.n)}</h3><p>${esc(c.short)}</p>
      <ul class="fx-kv"><li><b>Vida</b> d${c.dv} por nível (nível 1: ${c.dv} + CON)</li><li><b>Bônus de atributo</b> ${esc(bon || "nenhum")}${c.bonusNota ? ` <i>(${esc(c.bonusNota)})</i>` : ""}</li>
      <li><b>Perícias iniciais</b> ${esc(sk)}</li><li><b>Recurso</b> ${esc(c.rec.nome)}</li>${c.caNat ? `<li><b>Armadura natural</b> ${esc(c.caNat.nome)}: CA ${c.caNat.base} + ${c.caNat.attrs.join(" + ")}</li>` : ""}
      ${c.conj ? `<li><b>Magia</b> ${c.conj.tipo === "sintetica" ? "Magia Sintética" : "Magia Ancestral [" + esc(c.conj.tag) + "]"}, usa ${c.conj.attr}</li>` : ""}
      ${c.subs.length ? `<li><b>Caminhos no nível 3</b> ${c.subs.map(s => esc(s.n.split(" (")[0])).join(" · ")}</li>` : ""}</ul>
      <details><summary>Habilidades por nível</summary><ol class="fx-lv">${c.feats.map((fs, i) => `<li><b>${i + 1}º</b> ${fs.map(esc).join(", ")}</li>`).join("")}</ol></details></div>`;
  }
  function stAttr(f) {
    const c = CL[f.classe], k = calc(f);
    const allowed = regras.metodos && regras.metodos.length ? regras.metodos : ["padrao", "pontos", "rolagem"];
    if (!allowed.includes(f.metodo)) f.metodo = allowed[0];
    if (f.metodo === "padrao" && stepOk(f, 2) !== true) AT.forEach((a, i) => (f.base[a] = PADRAO[i]));
    if (f.metodo === "pontos" && AT.some(a => PB[f.base[a]] == null)) AT.forEach(a => (f.base[a] = 8));
    const tabs = `<div class="fx-seg" role="tablist">${[["padrao", "Valores padrão"], ["pontos", "Compra de pontos"], ["rolagem", "Rolagem 4d6"]].filter(([m]) => allowed.includes(m)).map(([m, n]) => `<button role="tab" aria-selected="${f.metodo === m}" data-metodo="${m}">${n}</button>`).join("")}</div>`;
    let ctl = "";
    if (f.metodo === "pontos") {
      const gasto = AT.reduce((s, a) => s + (PB[f.base[a]] || 0), 0);
      ctl = `<p class="fx-note">27 pontos. Cada atributo vai de 8 a 15. Gastos: <b>${gasto}</b> de 27.</p>` + AT.map(a => `<div class="fx-arow"><span>${ATN[a]}</span><button class="fx-btn sm" data-pb="${a}:-1" ${f.base[a] <= 8 ? "disabled" : ""}>−</button><b>${f.base[a]}</b><button class="fx-btn sm" data-pb="${a}:1" ${f.base[a] >= 15 ? "disabled" : ""}>+</button>${final(a)}</div>`).join("");
    } else {
      const pool = f.metodo === "padrao" ? PADRAO : (f.rolagem || []);
      if (f.metodo === "rolagem" && !f.rolagem) ctl = `<p class="fx-note">Role 4d6 seis vezes e descarte o menor dado de cada. A rolagem aparece para a mesa e só pode ser feita uma vez.</p><button class="fx-btn main" data-act="rollAttrs">Rolar atributos</button>`;
      else {
        ctl = `<p class="fx-note">${f.metodo === "padrao" ? "Distribua os valores 15, 14, 13, 12, 10 e 8." : "Sua rolagem: " + pool.join(", ") + ". Distribua os valores."} Cada valor só pode ser usado uma vez.</p>` +
          AT.map(a => `<div class="fx-arow"><span>${ATN[a]}</span><select data-assign="${a}">${pool.map((v, i) => `<option value="${v}" ${+f.base[a] === v ? "selected" : ""}>${v}</option>`).join("")}</select>${final(a)}</div>`).join("");
      }
    }
    function final(a) { const b = (c && c.bonus && c.bonus[a]) || 0, mu = c && c.mutacao && f.mutacao === a ? 1 : 0; return `<span class="fx-final">${b + mu ? `+${b + mu} da classe = ` : "= "}<b>${k.A[a]}</b> (${sg(k.M[a])})</span>`; }
    const mut = c && c.mutacao ? `<div class="fx-detail"><h3>Mutação do Desperto Vex</h3><label class="fx-f">Atributo da mutação (+1)<select data-k="mutacao">${["FOR", "DES", "CAR"].map(a => `<option ${f.mutacao === a ? "selected" : ""} value="${a}">${ATN[a]}</option>`).join("")}</select></label>
      <p class="fx-note">Ordem das perícias (+3, +2, +1):</p>${[0, 1, 2].map(i => `<label class="fx-f inline">${["+3", "+2", "+1"][i]}<select data-vex="${i}">${c.skillsVex.map(s => `<option ${f.vexOrd[i] === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>`).join("")}</div>` : "";
    return `<h2>Atributos</h2>${tabs}<div class="fx-attrs">${ctl}</div>${mut}
      <p class="fx-note">Modificador = (atributo − 10) ÷ 2, arredondado para baixo. Ele entra nos testes, nas perícias e no dano.</p>`;
  }
  function stNivel(f) {
    const c = CL[f.classe];
    return `<h2>Nível e caminho</h2>
      <label class="fx-f inline">Nível inicial<input type="number" min="1" max="10" data-k="nivel" value="${esc(f.nivel)}"></label>
      <p class="fx-note">O mestre sugeriu começar no nível ${esc(regras.nivel)}.</p>
      ${c.subs.length ? (f.nivel >= 3 ? `<h3>Escolha o caminho (subclasse)</h3><div class="fx-grid2">${c.subs.map((s, i) => `<button class="fx-card fx-sub ${f.sub === i ? "on" : ""}" data-sub="${i}" aria-pressed="${f.sub === i}"><b>${esc(s.n)}</b><small>${esc(s.desc)}</small></button>`).join("")}</div>` : `<p class="fx-note">No nível 3 você escolhe um caminho: ${c.subs.map(s => esc(s.n.split(" (")[0])).join(", ")}.</p>`) : `<p class="fx-note">O ${esc(c.n)} não tem subclasses no livro.</p>`}`;
  }
  function stEquip(f) {
    if (f.vc == null) f.vc = +regras.vc || 0;
    const k = calc(f);
    const cats = {};
    V.items.forEach((it, i) => { const c = it.cat || "Outros"; (cats[c] = cats[c] || []).push([it, i]); });
    return `<h2>Equipamento</h2>
      <div class="fx-stat"><div><small>VC disponíveis</small><b>${f.vc.toLocaleString("pt-BR")}</b></div><div><small>Espaços usados</small><b class="${k.slotsUsed > k.slotsMax ? "bad" : ""}">${k.slotsUsed}/${k.slotsMax}</b></div><div><small>CA</small><b>${k.ca}</b></div></div>
      <p class="fx-note">Espaços = 5 + modificador de Força. A armadura vestida não ocupa espaço. Itens sem preço só com o mestre.</p>
      ${invTable(f, true)}
      ${Object.entries(cats).map(([c, list]) => `<details class="fx-shop" data-cat="${esc(c)}" ${openCats.has(c) ? "open" : ""}><summary>${esc(c)}</summary><ul>${list.map(([it, i]) => `<li><span><b>${esc(it.n)}</b><small>${esc(itemInfo(it))}</small></span>${it.vc ? `<button class="fx-btn sm" data-buy="${i}" ${f.vc < it.vc ? "disabled" : ""}>Comprar · ${it.vc.toLocaleString("pt-BR")} VC</button>` : `<span class="fx-mini">Só com o mestre</span>`}</li>`).join("")}</ul></details>`).join("")}`;
  }
  function itemInfo(it) { return [it.dano ? "Dano " + it.dano : "", it.tipo === "armadura" ? "CA " + it.ca + (it.dexMax === 0 ? "" : it.dexMax === 2 ? " + DES (máx. 2)" : " + DES") : "", it.tipo === "escudo" ? "+2 CA" : "", it.alc ? "Alcance " + it.alc : "", it.prop || "", (it.slots != null ? it.slots + (it.slots === 1 ? " espaço" : " espaços") : "")].filter(Boolean).join(" · "); }
  function stHist(f) {
    const camp = (B().mesaNome && B().mesaNome()) || "a campanha";
    const F = (k, l, ph, area) => `<label class="fx-f">${l}${area ? `<textarea data-h="${k}" rows="3" placeholder="${esc(ph)}">${esc(f.hist[k])}</textarea>` : `<input data-h="${k}" value="${esc(f.hist[k])}" placeholder="${esc(ph)}">`}</label>`;
    return `<h2>História e ligação com ${esc(camp)}</h2>
      <div class="fx-grid2">${F("aparencia", "Aparência", "Altura, cicatrizes, implantes, roupas…", 1)}${F("personalidade", "Personalidade", "Como ele age sob pressão?", 1)}</div>
      ${F("passado", "Passado", "De onde veio e o que fez antes da campanha", 1)}
      <div class="fx-grid2">${F("motivo", "Por que está nesta campanha?", "O que o trouxe até aqui", 1)}${F("objetivo", "O que quer conquistar?", "Liberdade, vingança, dinheiro, alguém…", 1)}</div>
      <div class="fx-grid2">${F("laco", "Um laço", "Alguém do grupo ou da cidade que importa", 0)}${F("bordao", "Bordão", "Uma frase que ele sempre diz", 0)}</div>
      ${F("segredo", "Um segredo (só você e o mestre veem)", "Algo que o grupo não sabe", 1)}`;
  }
  function stRev(f) {
    const k = calc(f);
    return `<h2>Revisão</h2><div class="fx-ident">${portrait(f, false)}<div class="fx-col"><h3>${esc(f.nome)}</h3><p>${esc(k.c.n)}${k.sub ? " · " + esc(k.sub.n.split(" (")[0]) : ""} · nível ${k.lv}</p><p class="fx-note">${esc(f.conceito)}</p></div></div>
      <div class="fx-stat"><div><small>PV</small><b>${k.pvMax}</b></div><div><small>CA</small><b>${k.ca}</b></div><div><small>Iniciativa</small><b>${sg(k.ini)}</b></div><div><small>Proficiência</small><b>+${k.P}</b></div>${k.recTipo === "pool" && k.recMax ? `<div><small>${esc(k.c.rec.sigla || k.recNome)}</small><b>${k.recMax}</b></div>` : ""}</div>
      <div class="fx-attrgrid">${AT.map(a => `<div><small>${a}</small><b>${k.A[a]}</b><span>${sg(k.M[a])}</span></div>`).join("")}</div>
      <p class="fx-note">Depois de concluir, você ainda pode ajustar tudo na ficha. O mestre vê a ficha completa.</p>`;
  }

  /* ---------------- ficha jogável ---------------- */
  const TABS = [["ficha", "Ficha"], ["hab", "Habilidades"], ["inv", "Inventário"], ["mag", "Magias"], ["pers", "Personagem"], ["regras", "Regras"]];
  function sheet(f, gm) {
    const k = calc(f);
    if (f.pv == null) f.pv = k.pvMax;
    const tabs = TABS.filter(([t]) => t !== "mag" || k.conj);
    if (!tabs.find(([t]) => t === tab)) tab = "ficha";
    const head = `<div class="fx-head">${portrait(f, false)}<div><h2>${esc(f.nome)}</h2><p>${esc(k.c ? k.c.n : "")}${k.sub ? " · " + esc(k.sub.n.split(" (")[0]) : ""} · nível <b>${k.lv}</b></p><p class="fx-note">${esc(f.conceito)}</p></div>
      <div class="fx-headbtn"><button class="fx-btn sm" data-act="levelUp" ${k.lv >= 10 ? "disabled" : ""}>Subir de nível</button>${k.lv > 1 ? `<button class="fx-btn sm" data-act="levelDown">Descer nível</button>` : ""}<button class="fx-btn sm" data-act="rest">Descanso longo</button></div></div>`;
    const nav = `<nav class="fx-tabs" role="tablist">${tabs.map(([t, n]) => `<button role="tab" aria-selected="${tab === t}" data-tab="${t}">${n}</button>`).join("")}</nav>`;
    const body = { ficha: tFicha, hab: tHab, inv: tInv, mag: tMag, pers: tPers, regras: tRegras }[tab](f, k, gm);
    return `<div class="fx-wrap">${head}${nav}<div class="fx-tab">${body}</div></div>`;
  }
  function tFicha(f, k) {
    const pv = clamp(f.pv, -999, 999);
    const morte = pv <= 0 ? `<div class="fx-death"><b>Testes contra a morte</b><span>Sucessos ${[0, 1, 2].map(i => `<button class="fx-pip ${f.morte.s > i ? "on ok" : ""}" data-ds="${i + 1}" aria-label="Sucesso ${i + 1}"></button>`).join("")}</span><span>Falhas ${[0, 1, 2].map(i => `<button class="fx-pip ${f.morte.f > i ? "on bad" : ""}" data-df="${i + 1}" aria-label="Falha ${i + 1}"></button>`).join("")}</span><button class="fx-btn sm" data-act="deathRoll">Rolar d20</button></div>` : "";
    return `<div class="fx-top">
      <div class="fx-pv"><small>Pontos de Vida</small><div class="fx-pvn"><button class="fx-btn sm" data-pvd="-1" aria-label="Menos 1 PV">−</button><b>${pv}</b><span>/ ${k.pvMax}</span><button class="fx-btn sm" data-pvd="1" aria-label="Mais 1 PV">+</button></div>
        <div class="fx-bar2"><i style="width:${Math.max(0, Math.min(100, pv / k.pvMax * 100))}%"></i></div>
        <div class="fx-row"><input type="number" min="0" id="fxDmg" placeholder="Valor" aria-label="Valor de dano ou cura"><button class="fx-btn sm" data-act="dmg">Dano</button><button class="fx-btn sm" data-act="heal">Cura</button></div>
        <label class="fx-f inline">PV temporários<input type="number" min="0" data-k="pvTemp" value="${esc(f.pvTemp || 0)}"></label></div>
      <div class="fx-stat"><div><small>CA</small><b>${k.ca}</b><span class="fx-mini">${esc(k.caFonte)}</span></div>
        <div><small>Iniciativa</small><button class="fx-roll" data-roll="d20${sg(k.ini)}|Iniciativa"><b>${sg(k.ini)}</b></button></div>
        <div><small>Deslocamento</small><b>9 m</b></div><div><small>Proficiência</small><b>+${k.P}</b></div>
        <div><small>Espaços</small><b class="${k.slotsUsed > k.slotsMax ? "bad" : ""}">${k.slotsUsed}/${k.slotsMax}</b></div></div></div>
      ${morte}${recurso(f, k)}
      ${(f.profx != null || f.cdx != null || f.skset) ? `<p class="fx-note">Esta ficha usa valores definidos pelo mestre${f.profx != null ? " (proficiência +" + esc(f.profx) + ")" : ""}.</p>` : ""}
      <h3>Atributos e testes de resistência</h3><p class="fx-note">Clique para rolar d20 + modificador. Todos na mesa veem o resultado.</p>
      <div class="fx-attrgrid">${AT.map(a => `<button class="fx-roll" data-roll="d20${sg(k.M[a])}|Teste de ${ATN[a]}"><small>${ATN[a]}</small><b>${k.A[a]}</b><span>${sg(k.M[a])}</span></button>`).join("")}</div>
      ${k.incDisp > 0 ? `<div class="fx-detail"><b>Otimização de Atributos: ${k.incDisp} ponto(s) para distribuir</b><div class="fx-row">${AT.map(a => `<button class="fx-btn sm" data-inc="${a}" ${k.A[a] >= 20 ? "disabled" : ""}>+1 ${a}</button>`).join("")}</div></div>` : ""}
      <h3>Perícias</h3><div class="fx-skills">${SK.map(([n, a]) => { const fixo = (f.skset && f.skset[n] != null) || (k.c && k.c.skills && k.c.skills[n]) || (k.c && k.c.mutacao && f.vexOrd.indexOf(n) >= 0); return `<button class="fx-roll fx-sk ${fixo ? "p" : ""}" data-roll="d20${sg(k.skills[n])}|${n}"><span>${n} <small>${a}</small></span><b>${sg(k.skills[n])}</b></button>`; }).join("")}</div>
      <h3>Ataques</h3>${ataques(f, k)}
      <h3>Condições</h3><div class="fx-row wrap">${V.conds.map(c => `<button class="fx-chip ${f.cond.includes(c.n) ? "on" : ""}" data-cond="${esc(c.n)}" title="${esc(c.t.join(" "))}" aria-pressed="${f.cond.includes(c.n)}">${esc(c.n)}</button>`).join("")}</div>`;
  }
  function recurso(f, k) {
    const c = k.c; if (!c) return "";
    const r = c.rec;
    if (r.tipo === "pool") {
      if (!k.recMax) return `<div class="fx-res"><b>${esc(r.nome)}</b><span class="fx-note">Libera no nível ${r.desde}.</span></div>`;
      const cur = clamp(f.rec, 0, k.recMax);
      return `<div class="fx-res"><b>${esc(r.nome)} (${esc(r.sigla)})</b><span class="fx-pips">${Array.from({ length: k.recMax }, (_, i) => `<button class="fx-pip ${i < cur ? "on" : ""}" data-rec="${i + 1}" aria-label="${i + 1} ${esc(r.sigla)}"></button>`).join("")}</span><span>${cur}/${k.recMax}</span><button class="fx-btn sm" data-recd="-1">Gastar 1</button><button class="fx-btn sm" data-act="recFull">Recuperar</button></div>`;
    }
    if (r.tipo === "calor") {
      const cur = clamp(f.rec, 0, 10), z = cur >= 10 ? "Derretimento" : cur >= 8 ? "Zona Crítica" : cur >= 4 ? "Sobreaquecimento" : "Estável";
      return `<div class="fx-res calor"><b>Medidor de Calor</b><span class="fx-heat">${Array.from({ length: 10 }, (_, i) => `<button class="fx-pip ${i < cur ? "on h" + (i >= 7 ? 3 : i >= 3 ? 2 : 1) : ""}" data-rec="${i + 1}" aria-label="Calor ${i + 1}"></button>`).join("")}</span><span><b>${cur}</b> · ${z}</span><button class="fx-btn sm" data-recd="1">+1</button><button class="fx-btn sm" data-recd="-1">−1</button><button class="fx-btn sm" data-act="recZero">Zerar</button></div>`;
    }
    if (r.tipo === "cargas") { const cur = clamp(f.rec, 0, 5); return `<div class="fx-res"><b>Cargas de Sacrifício</b><span class="fx-pips">${Array.from({ length: 5 }, (_, i) => `<button class="fx-pip ${i < cur ? "on" : ""}" data-rec="${i + 1}"></button>`).join("")}</span><span>${cur}/5 · deslocamento ${9 - cur} m · +${cur * 2} de dano corpo-a-corpo</span><button class="fx-btn sm" data-act="recZero">Descarregar</button></div>`; }
    if (r.tipo === "mare") return `<div class="fx-res"><b>Ciclo das Marés</b><div class="fx-seg">${["Enchente", "Vazante"].map(m => `<button aria-selected="${f.mare === m}" data-mare="${m}">Maré ${m}</button>`).join("")}</div><span>${f.mare === "Enchente" ? `+3 m de deslocamento, +${r.tab[k.lv - 1]} de dano corpo-a-corpo` : "+2 de CA, inimigos a 4,5 m andam pela metade"}</span><span class="fx-note">Rebentação: ${k.P} usos por descanso curto.</span></div>`;
    if (r.tipo === "dado") return `<div class="fx-res"><b>${esc(r.nome)}</b><button class="fx-roll inline" data-roll="${r.tab[k.lv - 1]}|${esc(r.nome)}">${r.tab[k.lv - 1]}</button></div>`;
    if (r.tipo === "slots") {
      const tr = r.truques[k.lv - 1];
      return `<div class="fx-res"><b>Slots de Memória</b><span>${tr} truques</span>${r.s.map((row, i) => { const mx = row[k.lv - 1]; if (!mx) return ""; const used = clamp(f.slotsUsados[i], 0, mx); return `<span class="fx-slot"><small>${i + 1}º</small>${Array.from({ length: mx }, (_, j) => `<button class="fx-pip ${j < mx - used ? "on" : ""}" data-slot="${i}:${j}" aria-label="Slot de ${i + 1}º nível"></button>`).join("")}</span>`; }).join("")}<button class="fx-btn sm" data-act="slotsFull">Reiniciar</button></div>`;
    }
    return "";
  }
  function ataques(f, k) {
    const ws = f.inv.map((it, i) => [it, i]).filter(([it]) => it.tipo === "arma");
    const extra = [];
    const c = k.c;
    if (c && c.id === "ilusionista") extra.push({ n: "Lâmina de Sombra / Raio Sombrio", atk: k.P + k.M.INT, dmg: "1d8", m: k.M.INT });
    if (c && c.id === "mar" && k.lv >= 2) { const mm = Math.max(k.M.CAR, k.M.FOR), tia = k.sub && /Tiamat/.test(k.sub.n) && k.lv >= 3; extra.push({ n: "Tridente Líquido (18 m)" + (tia ? " + ácido " + k.M.CAR : ""), atk: k.P + mm, dmg: "1d10", m: mm + (tia ? k.M.CAR : 0) }); }
    if (c && c.id === "anomalia") extra.push({ n: "Pulso de Quasiluz (18 m)", atk: k.P + k.M.CAR, dmg: "1d10", m: k.M.CAR });
    const rows = ws.map(([it]) => { const a = ataque(f, k, it); return { n: it.n, atk: a.atk, dmg: a.dmg, m: a.m }; }).concat(extra);
    if (!rows.length) return `<p class="fx-note">Nenhuma arma no inventário.</p>`;
    return `<div class="fx-atks">${rows.map(r => `<div class="fx-atk"><span>${esc(r.n)}</span><button class="fx-roll inline" data-roll="d20${sg(r.atk)}|Ataque: ${esc(r.n)}">Acerto ${sg(r.atk)}</button><button class="fx-roll inline" data-roll="${esc(dmgExpr(r.dmg, r.m))}|Dano: ${esc(r.n)}">Dano ${esc(dmgExpr(r.dmg, r.m))}</button></div>`).join("")}</div>`;
  }
  function dmgExpr(d, m) { const dice = (String(d).match(/\d+d\d+/g) || ["1d4"]).join("+"); return dice + (m ? sg(m) : ""); }
  function featCards(groups, lv, label) {
    return groups.map(g => {
      const locked = g.lv && g.lv > lv;
      const first = g.ps[0] || "";
      return `<article class="fx-feat ${locked ? "lock" : ""}">${g.lv ? `<span class="fx-lvtag">Nível ${g.lv}${locked ? " · bloqueado" : ""}</span>` : (label ? `<span class="fx-lvtag">${esc(label)}</span>` : "")}${g.ps.map((p, i) => `<p class="${i ? "sub" : ""}">${esc(p)}</p>`).join("")}</article>`;
    }).join("");
  }
  function tHab(f, k) {
    const c = k.c; if (!c) return "";
    const base = c.base.filter(g => g.lv);
    const subTxt = k.sub ? `<h3>${esc(k.sub.n)}</h3><p class="fx-note">${esc(k.sub.desc)}</p>${featCards(k.sub.g, k.lv)}` : (c.subs.length ? `<p class="fx-note">${k.lv >= 3 ? "Escolha seu caminho:" : "No nível 3 você escolhe um caminho."}</p>${k.lv >= 3 ? `<div class="fx-grid2">${c.subs.map((s, i) => `<button class="fx-card fx-sub" data-sub="${i}"><b>${esc(s.n)}</b><small>${esc(s.desc)}</small></button>`).join("")}</div>` : ""}` : "");
    const despOn = c.desp && k.lv >= c.desp;
    const desp = (k.sub && k.sub.desp && k.sub.desp.length) ? k.sub.desp : c.despTxt;
    const despHtml = desp && desp.length ? `<h3>O Despertar ${despOn ? "" : `<span class="fx-tag">libera no nível ${c.desp}</span>`}</h3><article class="fx-feat ${despOn ? "" : "lock"}">${desp.map((p, i) => `<p class="${i ? "sub" : ""}">${esc(p)}</p>`).join("")}</article>` : "";
    return `<h3>${esc(c.n)}</h3>${featCards(base, k.lv)}${subTxt}${despHtml}
      <h3>Habilidades extras, talentos e implantes</h3><p class="fx-note">Coisas que o mestre liberou, aprimoramentos cibernéticos ou regras da casa.</p>
      ${f.extras.map((x, i) => `<div class="fx-extra"><input data-ex="${i}:n" value="${esc(x.n)}" placeholder="Nome" aria-label="Nome da habilidade"><textarea data-ex="${i}:t" rows="2" placeholder="O que faz" aria-label="Descrição">${esc(x.t)}</textarea><button class="fx-btn sm" data-exdel="${i}">Remover</button></div>`).join("")}
      <button class="fx-btn sm" data-act="exAdd">Adicionar habilidade</button>`;
  }
  function invTable(f, buying) {
    const k = calc(f);
    if (!f.inv.length) return `<p class="fx-note">Inventário vazio.</p>`;
    return `<table class="fx-inv"><thead><tr><th>Item</th><th>Qtd.</th><th>Espaços</th><th>Equipado</th><th></th></tr></thead><tbody>${f.inv.map((it, i) => `<tr><td><b>${esc(it.n)}</b><small>${esc(itemInfo(it))}</small>${it.nota != null ? `<input class="fx-in" data-inv="${i}:nota" value="${esc(it.nota)}" placeholder="Anotação" aria-label="Anotação do item">` : ""}</td>
      <td><input type="number" min="1" max="99" data-inv="${i}:qtd" value="${esc(it.qtd || 1)}" aria-label="Quantidade"></td><td>${it.equip && it.tipo === "armadura" ? 0 : (+it.slots || 0) * Math.max(1, +it.qtd || 1)}</td>
      <td>${it.tipo === "armadura" || it.tipo === "escudo" ? `<input type="checkbox" data-inv="${i}:equip" ${it.equip ? "checked" : ""} aria-label="Equipado">` : "—"}</td>
      <td><button class="fx-btn sm" data-invdel="${i}">${buying && it.vc && it.comprado ? "Devolver" : "Remover"}</button></td></tr>`).join("")}</tbody></table>${k.slotsUsed > k.slotsMax ? `<p class="fx-warn">Sobrecarga: deslocamento pela metade e Desvantagem em testes de Destreza e Força.</p>` : ""}`;
  }
  function tInv(f, k) {
    return `<div class="fx-stat"><div><small>VC</small><b>${(+f.vc || 0).toLocaleString("pt-BR")}</b></div><div><small>Espaços</small><b class="${k.slotsUsed > k.slotsMax ? "bad" : ""}">${k.slotsUsed}/${k.slotsMax}</b></div></div>
      <div class="fx-row"><input type="number" id="fxVc" placeholder="VC" aria-label="Valor em VC"><button class="fx-btn sm" data-act="vcAdd">Ganhar VC</button><button class="fx-btn sm" data-act="vcSub">Gastar VC</button></div>
      ${invTable(f, false)}
      <h3>Adicionar item</h3><div class="fx-row wrap"><select id="fxItemSel" aria-label="Item do livro">${V.items.map((it, i) => `<option value="${i}">${esc(it.n)}</option>`).join("")}</select><button class="fx-btn sm" data-act="itemAdd">Adicionar do livro</button></div>
      <div class="fx-row wrap"><input id="fxItemN" placeholder="Item livre (ex.: Relíquia Ômega)" aria-label="Nome do item livre"><input id="fxItemS" type="number" min="0" max="5" value="1" aria-label="Espaços" style="width:70px"><button class="fx-btn sm" data-act="itemFree">Adicionar item livre</button></div>`;
  }
  function tMag(f, k) {
    if (!k.conj) return "";
    const tag = k.c.conj.tag, list = V.spells.filter(s => s.tag === tag).map(s => (f.magiasTxt && f.magiasTxt[s.n]) ? Object.assign({}, s, f.magiasTxt[s.n]) : s);
    const known = list.filter(s => f.magias.includes(s.n)), rest = list.filter(s => !f.magias.includes(s.n));
    const card = (s, kn) => `<article class="fx-feat"><span class="fx-lvtag">Nível ${s.lv}${s.tempo ? " · " + esc(s.tempo) : ""}${s.alc ? " · " + esc(s.alc) : ""}</span><p><b>${esc(s.n)}</b></p><p class="sub">${esc(s.ef)}</p><div class="fx-row">${kn ? `<button class="fx-btn sm" data-cast="${esc(s.n)}">Conjurar</button><button class="fx-btn sm" data-forget="${esc(s.n)}">Esquecer</button>` : `<button class="fx-btn sm" data-learn="${esc(s.n)}">Aprender</button>`}</div></article>`;
    return `<div class="fx-stat"><div><small>CD das magias</small><b>${k.conj.cd}</b></div><div><small>Ataque mágico</small><button class="fx-roll" data-roll="d20${sg(k.conj.atk)}|Ataque mágico"><b>${sg(k.conj.atk)}</b></button></div><div><small>Atributo</small><b>${k.conj.attr}</b></div></div>
      <p class="fx-note">${k.c.conj.tipo === "sintetica" ? "Conjurar gasta um Slot de Memória do nível da magia." : "Conjurar gasta Pontos (" + esc(k.c.rec.sigla) + ") iguais ao nível da magia."}</p>
      <h3>Magias que você conhece</h3>${known.map(s => card(s, true)).join("") || `<p class="fx-note">Nenhuma ainda. Aprenda da lista abaixo, com o aval do mestre.</p>`}
      <details><summary>Lista do livro (${list.length})</summary>${rest.map(s => card(s, false)).join("")}</details>`;
  }
  function tPers(f) {
    const F = (k, l, area) => `<label class="fx-f">${l}${area ? `<textarea data-h="${k}" rows="3">${esc(f.hist[k])}</textarea>` : `<input data-h="${k}" value="${esc(f.hist[k])}">`}</label>`;
    return `<div class="fx-ident">${portrait(f, true)}<div class="fx-col"><label class="fx-f">Nome<input data-k="nome" maxlength="40" value="${esc(f.nome)}"></label><label class="fx-f">Conceito<input data-k="conceito" maxlength="90" value="${esc(f.conceito)}"></label></div></div>
      <div class="fx-grid2">${F("aparencia", "Aparência", 1)}${F("personalidade", "Personalidade", 1)}</div>${F("passado", "Passado", 1)}
      <div class="fx-grid2">${F("motivo", "Por que está na campanha", 1)}${F("objetivo", "O que quer conquistar", 1)}</div>
      <div class="fx-grid2">${F("laco", "Laço", 0)}${F("bordao", "Bordão", 0)}</div>${F("segredo", "Segredo (só você e o mestre)", 1)}
      <label class="fx-f">Anotações da campanha<textarea data-k="notas" rows="6" placeholder="Pistas, nomes, dívidas…">${esc(f.notas)}</textarea></label>`;
  }
  function tRegras(f, k) {
    const c = k.c;
    return `<details open><summary>Regras básicas</summary><ul class="fx-kv"><li><b>Teste</b> d20 + modificador do atributo (+ bônus da perícia). Igual ou maior que a CD passa.</li><li><b>Perícias</b> modificador + bônus fixo do arquétipo (+3/+2/+1), regra da mesa.</li><li><b>CD de magia</b> 8 + proficiência + atributo de conjuração.</li><li><b>Iniciativa</b> d20 + DES. No turno: ação, ação bônus, movimento (9 m) e uma reação por rodada.</li><li><b>0 PV</b> testes contra a morte com d20 puro: 10+ sucesso, 9− falha, 1 conta duas falhas, 20 volta com 1 PV.</li><li><b>Espaços</b> 5 + FOR. Acima disso, Sobrecarga.</li></ul></details>
      <details><summary>Condições</summary>${V.conds.map(x => `<p><b>${esc(x.n)}.</b> ${esc(x.t.join(" "))}</p>`).join("")}</details>
      ${c ? `<details><summary>Texto completo: ${esc(c.n)}</summary>${c.base.concat(c.subs.flatMap(s => [{ ps: [s.n, s.desc] }].concat(s.g))).map(g => g.ps.map(p => `<p>${esc(p)}</p>`).join("")).join("")}${(c.despTxt || []).map(p => `<p>${esc(p)}</p>`).join("")}</details>` : ""}`;
  }

  /* ---------------- rolagens ---------------- */
  function rollExpr(expr, label) {
    const f = cur();
    const m = String(expr).replace(/\s/g, "").match(/[+-]?[^+-]+/g) || [];
    let total = 0, rolls = [], sides = 20, det = [];
    m.forEach(t => {
      const s = t[0] === "-" ? -1 : 1, b = t.replace(/^[+-]/, "");
      if (b.includes("d")) { let [n, d] = b.split("d"); n = clamp(n || 1, 1, 20); d = clamp(d, 2, 100); sides = d; const rs = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * d)); rolls = rolls.concat(rs); total += s * rs.reduce((a, c) => a + c, 0); det.push(n + "d" + d + "[" + rs.join(",") + "]"); }
      else { total += s * (+b || 0); det.push(String(s * (+b || 0))); }
    });
    const cls = sides === 20 && rolls.length === 1 ? (rolls[0] === 20 ? "crit" : rolls[0] === 1 ? "fail" : "") : "";
    const name = (f && f.nome ? f.nome + " · " : "") + label;
    if (B().roll) B().roll(name, rolls.slice(0, 10), total, [4, 6, 8, 10, 12, 20, 100].includes(sides) ? sides : 20, cls);
    toast(`<b>${total}</b><span>${esc(label)}${cls === "crit" ? " · Crítico!" : cls === "fail" ? " · Falha crítica" : ""}<br><small>${esc(det.join(" "))}</small></span>`, true);
    return { total, rolls };
  }
  let toastT = null;
  function toast(html, isHtml) { const el = view && view.querySelector("#fxToast"); if (!el) return; if (isHtml) el.innerHTML = html; else el.textContent = html; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 4500); }

  /* ---------------- eventos ---------------- */
  function onClick(e) {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    const d = b.dataset, f = cur();
    if (d.gm) { gmSel = d.gm; tab = "ficha"; render(); return; }
    if (d.act === "gmBack") { gmSel = null; render(); return; }
    if (d.tab) { tab = d.tab; render(); return; }
    if (d.roll) { const [ex, lb] = d.roll.split("|"); rollExpr(ex, lb || ex); return; }
    if (!f) return;
    if (d.step != null) { f.passo = +d.step; commit(); render(); return; }
    if (d.act === "prev") { f.passo = Math.max(0, f.passo - 1); commit(); render(); return; }
    if (d.act === "next") { f.passo = Math.min(STEPS.length - 1, f.passo + 1); if (f.passo === 4 && f.vc == null) f.vc = +regras.vc || 0; commit(); render(); view.querySelector(".fx-body").scrollTop = 0; return; }
    if (d.act === "finish") { f.criando = false; f.pv = calc(f).pvMax; f.rec = calc(f).recTipo === "pool" ? calc(f).recMax : 0; tab = "ficha"; commit(); render(); toast("Ficha concluída. Boa sorte em Nova Varnhold!"); lobby(); return; }
    if (d.pronta != null) { const p = prontas[+d.pronta]; if (!p) return; const n = norm(JSON.parse(JSON.stringify(p))); n.criando = false; n.pronta = p.pid || p.nome; me = n; tab = "ficha"; commit(); render(); toast("Ficha de " + n.nome + " pronta para jogar."); lobby(); return; }
    if (d.classe) { if (f.classe !== d.classe) { f.classe = d.classe; f.sub = null; } commit(); render(); return; }
    if (d.sub != null) { f.sub = +d.sub; commit(); render(); return; }
    if (d.metodo) { f.metodo = d.metodo; if (d.metodo === "pontos") AT.forEach(a => (f.base[a] = 8)); else if (d.metodo === "padrao") AT.forEach((a, i) => (f.base[a] = PADRAO[i])); else if (f.rolagem) AT.forEach((a, i) => (f.base[a] = f.rolagem[i])); commit(); render(); return; }
    if (d.pb) { const [a, dd] = d.pb.split(":"); const nv = clamp(f.base[a] + +dd, 8, 15); const g = AT.reduce((s, x) => s + PB[x === a ? nv : f.base[x]], 0); if (g <= 27) f.base[a] = nv; commit(); render(); return; }
    if (d.act === "rollAttrs") { if (f.rolagem) return; const vals = AT.map(() => { const r = [1, 2, 3, 4].map(() => 1 + Math.floor(Math.random() * 6)).sort((x, y) => y - x); return r[0] + r[1] + r[2]; }); f.rolagem = vals; AT.forEach((a, i) => (f.base[a] = vals[i])); if (B().roll) B().roll((f.nome || "Ficha") + " · atributos 4d6", vals, vals.reduce((x, y) => x + y, 0), 6, ""); commit(); render(); return; }
    if (d.buy != null) { const it = V.items[+d.buy]; if (!it || !it.vc || f.vc < it.vc) return; f.vc -= it.vc; f.inv.push(Object.assign({ id: uid(), qtd: 1, comprado: 1, equip: false }, it)); const k = calc(f); if (it.tipo === "armadura" && !f.inv.some(x => x.tipo === "armadura" && x.equip && x !== f.inv[f.inv.length - 1])) f.inv[f.inv.length - 1].equip = true; if (it.tipo === "escudo") f.inv[f.inv.length - 1].equip = true; commit(); render(); return; }
    if (d.invdel != null) { const it = f.inv[+d.invdel]; if (f.criando && it && it.comprado && it.vc) f.vc += it.vc * Math.max(1, +it.qtd || 1); f.inv.splice(+d.invdel, 1); commit(); render(); return; }
    if (d.act === "noPortrait") { f.retrato = ""; commit(); render(); return; }
    // ficha
    if (d.pvd) { f.pv = clamp((+f.pv) + +d.pvd, -99, calc(f).pvMax); if (f.pv > 0) f.morte = { s: 0, f: 0 }; commit(); render(); return; }
    if (d.act === "dmg" || d.act === "heal") { const v = clamp(view.querySelector("#fxDmg").value, 0, 999); if (!v) return; const k = calc(f); if (d.act === "dmg") { let r = v; const t = +f.pvTemp || 0; if (t) { const u = Math.min(t, r); f.pvTemp = t - u; r -= u; } f.pv = clamp(f.pv - r, -99, k.pvMax); if (k.c && k.c.rec.tipo === "cargas") f.rec = clamp((+f.rec || 0) + 1, 0, 5); } else { f.pv = clamp(Math.max(0, f.pv) + v, -99, k.pvMax); f.morte = { s: 0, f: 0 }; } commit(); render(); return; }
    if (d.ds) { f.morte.s = f.morte.s >= +d.ds ? +d.ds - 1 : +d.ds; commit(); render(); return; }
    if (d.df) { f.morte.f = f.morte.f >= +d.df ? +d.df - 1 : +d.df; commit(); render(); return; }
    if (d.act === "deathRoll") { const r = rollExpr("1d20", "Teste contra a morte"); const v = r.rolls[0]; if (v === 20) { f.pv = 1; f.morte = { s: 0, f: 0 }; } else if (v === 1) f.morte.f = Math.min(3, f.morte.f + 2); else if (v >= 10) f.morte.s = Math.min(3, f.morte.s + 1); else f.morte.f = Math.min(3, f.morte.f + 1); commit(); render(); return; }
    if (d.rec) { const v = +d.rec; f.rec = (+f.rec === v) ? v - 1 : v; commit(); render(); return; }
    if (d.recd) { const k = calc(f); f.rec = clamp((+f.rec || 0) + +d.recd, 0, k.recTipo === "calor" ? 10 : k.recMax || 5); commit(); render(); return; }
    if (d.act === "recFull") { f.rec = calc(f).recMax; commit(); render(); return; }
    if (d.act === "recZero") { f.rec = 0; commit(); render(); return; }
    if (d.mare) { f.mare = d.mare; commit(); render(); return; }
    if (d.slot) { const [i, j] = d.slot.split(":").map(Number); const mx = calc(f).c.rec.s[i][calc(f).lv - 1]; const used = clamp(f.slotsUsados[i], 0, mx); f.slotsUsados[i] = j < mx - used ? used + 1 : Math.max(0, used - 1); commit(); render(); return; }
    if (d.act === "slotsFull") { f.slotsUsados = [0, 0, 0, 0, 0]; commit(); render(); return; }
    if (d.act === "rest") { const k = calc(f); f.pv = k.pvMax; f.pvTemp = 0; f.morte = { s: 0, f: 0 }; f.slotsUsados = [0, 0, 0, 0, 0]; if (k.recTipo === "pool") f.rec = k.recMax; else f.rec = 0; commit(); render(); toast("Descanso longo: PV e recursos recuperados."); return; }
    if (d.act === "levelUp" || d.act === "levelDown") { const k0 = calc(f); f.nivel = clamp(f.nivel + (d.act === "levelUp" ? 1 : -1), 1, 10); const k1 = calc(f); f.pv = clamp((+f.pv) + (k1.pvMax - k0.pvMax), -99, k1.pvMax); if (k1.recTipo === "pool") f.rec = k1.recMax; if (k1.incDisp < 0) { /* remove excesso */ for (const a of AT.slice().reverse()) { while (k1.incDisp < 0 && (f.inc[a] || 0) > 0) { f.inc[a]--; k1.incDisp++; } } } commit(); render(); toast(d.act === "levelUp" ? `Nível ${f.nivel}! Veja as novas habilidades.` : `Nível ${f.nivel}.`); return; }
    if (d.inc) { if (calc(f).incDisp <= 0) return; f.inc[d.inc] = (f.inc[d.inc] || 0) + 1; commit(); render(); return; }
    if (d.cond) { const i = f.cond.indexOf(d.cond); if (i >= 0) f.cond.splice(i, 1); else f.cond.push(d.cond); commit(); render(); return; }
    if (d.act === "exAdd") { f.extras.push({ n: "", t: "" }); commit(); render(); return; }
    if (d.exdel != null) { f.extras.splice(+d.exdel, 1); commit(); render(); return; }
    if (d.act === "vcAdd" || d.act === "vcSub") { const v = clamp(view.querySelector("#fxVc").value, 0, 10000000); f.vc = Math.max(0, (+f.vc || 0) + (d.act === "vcAdd" ? v : -v)); commit(); render(); return; }
    if (d.act === "itemAdd") { const it = V.items[+view.querySelector("#fxItemSel").value]; if (it) f.inv.push(Object.assign({ id: uid(), qtd: 1, equip: false, nota: "" }, it)); commit(); render(); return; }
    if (d.act === "itemFree") { const n = view.querySelector("#fxItemN").value.trim().slice(0, 60); if (!n) return; f.inv.push({ id: uid(), n, tipo: "outro", slots: clamp(view.querySelector("#fxItemS").value, 0, 5), qtd: 1, nota: "" }); commit(); render(); return; }
    if (d.learn) { if (!f.magias.includes(d.learn)) f.magias.push(d.learn); commit(); render(); return; }
    if (d.forget) { f.magias = f.magias.filter(x => x !== d.forget); commit(); render(); return; }
    if (d.cast) { const s0 = V.spells.find(x => x.n === d.cast); const s = s0 && f.magiasTxt && f.magiasTxt[s0.n] ? Object.assign({}, s0, f.magiasTxt[s0.n]) : s0; const k = calc(f); if (!s) return; if (k.c.conj.tipo === "sintetica") { const i = s.lv - 1, mx = k.c.rec.s[i] ? k.c.rec.s[i][k.lv - 1] : 0; if ((f.slotsUsados[i] || 0) >= mx) { toast("Sem Slots de " + s.lv + "º nível."); return; } f.slotsUsados[i] = (f.slotsUsados[i] || 0) + 1; } else { if ((+f.rec || 0) < s.lv) { toast("Pontos insuficientes."); return; } f.rec = (+f.rec || 0) - s.lv; } if (B().roll) B().roll(f.nome + " conjura " + s.n, [], 0, 20, ""); commit(); render(); toast("Conjurou " + s.n + ". CD " + k.conj.cd + "."); return; }
  }
  let inT = null;
  function onInput(e) {
    const t = e.target, f = cur(); if (!f) return; const d = t.dataset;
    if (d.k) { let v = t.value; if (t.type === "number") v = d.k === "nivel" ? clamp(v, 1, 10) : clamp(v, 0, 9999); f[d.k] = v; }
    else if (d.h) f.hist[d.h] = t.value.slice(0, 2000);
    else if (d.ex) { const [i, key] = d.ex.split(":"); if (f.extras[+i]) f.extras[+i][key] = t.value.slice(0, 1000); }
    else if (d.inv) { const [i, key] = d.inv.split(":"); const it = f.inv[+i]; if (!it) return; if (key === "qtd") it.qtd = clamp(t.value, 1, 99); else if (key === "nota") it.nota = t.value.slice(0, 120); else return; }
    else if (d.gmr) { regras[d.gmr] = clamp(t.value, d.gmr === "nivel" ? 1 : 0, d.gmr === "nivel" ? 10 : 100000); clearTimeout(inT); inT = setTimeout(saveRegras, 600); return; }
    else return;
    clearTimeout(inT); inT = setTimeout(() => { commit(); if (f.criando && viewMode === "me") refreshSoft(); }, 450);
  }
  function refreshSoft() { const nav = view.querySelector(".fx-nav"); if (nav && me && me.criando && viewMode === "me") { const a = document.activeElement, id = a && (a.dataset.k || a.dataset.h); render(); if (id) { const el = view.querySelector(`[data-k="${id}"],[data-h="${id}"]`); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } } } }
  function onChange(e) {
    const t = e.target, f = cur(); const d = t.dataset;
    if (d.gmm) { const s = new Set(regras.metodos); if (t.checked) s.add(d.gmm); else s.delete(d.gmm); regras.metodos = [...s]; saveRegras(); return; }
    if (!f) return;
    if (d.file) { const file = t.files && t.files[0]; if (!file) return; shrink(file).then(url => { f.retrato = url; commit(); render(); }).catch(() => toast("Não deu para ler essa imagem.")); return; }
    if (d.assign) { const a = d.assign, v = +t.value; const other = AT.find(x => x !== a && +f.base[x] === v); if (other) f.base[other] = f.base[a]; f.base[a] = v; commit(); render(); return; }
    if (d.k === "mutacao") { f.mutacao = t.value; commit(); render(); return; }
    if (d.vex != null) { const i = +d.vex, v = t.value, j = f.vexOrd.indexOf(v); if (j >= 0) f.vexOrd[j] = f.vexOrd[i]; f.vexOrd[i] = v; commit(); render(); return; }
    if (d.inv) { const [i, key] = d.inv.split(":"); const it = f.inv[+i]; if (it && key === "equip") { if (t.checked && it.tipo === "armadura") f.inv.forEach(x => { if (x.tipo === "armadura") x.equip = false; }); it.equip = t.checked; commit(); render(); } return; }
    if (d.k === "nivel" || d.k === "pvTemp") { commit(); render(); }
  }
  function saveRegras() { if (online() && B().isGM && B().isGM()) B().db().doc("mesa/criacao").set({ nivel: regras.nivel, vc: regras.vc, metodos: regras.metodos }).catch(() => {}); }
  function shrink(file) {
    return new Promise((res, rej) => {
      const r = new FileReader(); r.onerror = rej;
      r.onload = () => { const img = new Image(); img.onerror = rej; img.onload = () => { const S = 320, sc = Math.min(1, S / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", 0.8)); }; img.src = r.result; };
      r.readAsDataURL(file);
    });
  }

  /* ---------------- menu de entrada ---------------- */
  function lobby() {
    const gm = B().isGM && B().isGM();
    const box = document.getElementById(gm && online() ? "lbFichaGM" : "lbFicha"); if (!box) return;
    box.innerHTML = "";
    const p = document.createElement("p"), btn = document.createElement("button");
    btn.className = "btn"; p.className = "note";
    if (gm && online()) {
      const n = Object.keys(all).length, prontas = Object.values(all).filter(f => !f.criando).length;
      p.textContent = n ? `${prontas} de ${n} ficha(s) prontas.` : "Nenhum jogador criou ficha ainda.";
      btn.textContent = "Fichas do grupo"; btn.onclick = () => { backToLobby = true; if (window.MFBridge && MFBridge.hideLobby) MFBridge.hideLobby(); open("gm"); };
    } else {
      if (!meLoaded) { p.textContent = "Carregando sua ficha…"; box.append(p); return; }
      if (!me || me.criando) { p.textContent = me ? `Sua ficha está no passo ${(+me.passo || 0) + 1} de ${STEPS.length}.` : "Crie sua ficha de personagem para a campanha."; btn.textContent = me ? "Continuar minha ficha" : "Criar minha ficha"; btn.className = "btn main"; }
      else { const k = calc(me); p.textContent = `${me.nome} · ${k.c ? k.c.n : ""} · nível ${k.lv} · PV ${me.pv == null ? k.pvMax : me.pv}/${k.pvMax}`; btn.textContent = "Abrir minha ficha"; }
      btn.onclick = () => { backToLobby = true; if (window.MFBridge && MFBridge.hideLobby) MFBridge.hideLobby(); open("me"); };
    }
    box.append(p, btn);
  }

  const CSS = `
  .fxv{position:fixed;inset:0;z-index:26;display:none;flex-direction:column;background:#0b100e;color:#e9e4d6;font:16px/1.5 "Alegreya Sans",system-ui,sans-serif}
  .fxv.on{display:flex}
  .fx-bar{display:flex;align-items:center;gap:12px;padding:8px 14px;background:#121a17;border-bottom:1px solid rgba(255,255,255,.12)}
  .fx-bar b{font:700 18px "Alegreya SC",serif;flex:1}
  .fx-saved{font-size:13px;color:#7fd8a7}.fx-saved.err{color:#ff9b8a}
  .fx-body{flex:1;overflow:auto}
  .fx-wrap{max-width:1100px;margin:0 auto;padding:18px 16px 60px;display:grid;gap:16px}
  .fx-sec{background:#131c18;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:18px;display:grid;gap:12px}
  .fxv h2{margin:0;font:700 24px/1.2 "Alegreya SC",serif;color:#fff}.fxv h3{margin:6px 0 0;font:700 18px "Alegreya SC",serif;color:#ffd38a}
  .fx-note{margin:0;color:#a9b3ab;font-size:14px}.fx-note.right{text-align:right}
  .fx-btn{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.07);color:#e9e4d6;font:inherit;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
  .fx-btn:hover:not([disabled]){border-color:#3fd0c0}.fx-btn[disabled]{opacity:.45;cursor:default}
  .fx-btn.main{background:#d6402a;border-color:#d6402a;color:#fff}.fx-btn.sm{min-height:34px;padding:0 10px;font-size:14px}
  .fxv button:focus-visible,.fxv input:focus-visible,.fxv select:focus-visible,.fxv textarea:focus-visible,.fxv summary:focus-visible{outline:3px solid #3fd0c0;outline-offset:2px}
  .fxv input,.fxv select,.fxv textarea{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.2);border-radius:8px;color:#fff;font:inherit;padding:8px 10px;min-height:40px}
  .fx-f{display:grid;gap:4px;font-size:14px;color:#cfc8b8;border:0;padding:0;margin:0}.fx-f.inline{display:inline-grid;margin-right:12px}.fx-f legend{margin-bottom:6px}
  .fx-chk{display:inline-flex;gap:6px;align-items:center;margin-right:14px;color:#e9e4d6}.fx-chk input{min-height:0;width:18px;height:18px}
  .fx-grid2{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}.fx-row3{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(160px,220px))}
  .fx-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.fx-row.wrap{flex-wrap:wrap}
  .fx-steps{list-style:none;margin:0;padding:0;display:flex;gap:6px;flex-wrap:wrap}
  .fx-steps button{border:1px solid rgba(255,255,255,.15);background:transparent;color:#a9b3ab;border-radius:99px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer}
  .fx-steps li.on button{background:#d6402a;border-color:#d6402a;color:#fff}.fx-steps li.done button{color:#7fd8a7;border-color:#2c6b4d}.fx-steps button[disabled]{opacity:.4;cursor:default}
  .fx-nav{display:flex;justify-content:space-between;gap:12px}
  .fx-card{all:unset;box-sizing:border-box;cursor:pointer;display:grid;gap:4px;padding:12px;border-radius:12px;border:2px solid rgba(255,255,255,.12);background:rgba(0,0,0,.25)}
  .fx-card:hover,.fx-card:focus-visible{border-color:#3fd0c0}.fx-card.on{border-color:#d6402a;background:rgba(214,64,42,.12)}
  .fx-card b{color:#fff}.fx-card small{color:#a9b3ab;font-size:13px}.fx-mini{font-size:12px;color:#8ea79c}
  .fx-classes{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}
  .fx-detail{background:rgba(63,208,192,.06);border:1px solid rgba(63,208,192,.25);border-radius:12px;padding:14px;display:grid;gap:8px}
  .fx-detail h3{margin:0}.fx-detail p{margin:0}
  .fx-kv{margin:0;padding-left:18px;display:grid;gap:4px}.fx-kv b{color:#fff;margin-right:4px}
  .fx-lv{margin:6px 0 0;padding-left:20px}.fxv details summary{cursor:pointer;color:#ffd38a;font-weight:700}
  .fx-seg{display:inline-flex;background:rgba(0,0,0,.35);padding:4px;border-radius:10px;gap:4px;flex-wrap:wrap}
  .fx-seg button{border:0;background:transparent;color:#cfc8b8;padding:8px 12px;border-radius:8px;font:inherit;font-weight:600;cursor:pointer}
  .fx-seg button[aria-selected=true]{background:#d6402a;color:#fff}
  .fx-attrs{display:grid;gap:8px}.fx-arow{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.fx-arow>span:first-child{width:120px}
  .fx-arow>b{width:28px;text-align:center;font-size:18px}.fx-final{color:#a9b3ab;font-size:14px}.fx-final b{color:#fff}
  .fx-ident{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}.fx-col{flex:1;min-width:240px;display:grid;gap:10px}
  .fx-portrait{display:grid;gap:8px;justify-items:center}.fx-portrait img{width:140px;height:170px;object-fit:cover;border-radius:12px;border:2px solid #3fd0c0}
  .fx-ph{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:#26413a;font:700 22px "Alegreya SC",serif;color:#fff}.fx-ph.big{width:140px;height:170px;border-radius:12px;font-size:56px}
  .fx-stat{display:flex;gap:10px;flex-wrap:wrap}.fx-stat>div{background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:8px 14px;min-width:100px;display:grid;gap:2px}
  .fx-stat small{color:#a9b3ab;font-size:12px;text-transform:uppercase;letter-spacing:.06em}.fx-stat b{font-size:24px;color:#fff;line-height:1.1}.fx-stat .bad,.bad{color:#ff8a7a!important}
  .fx-attrgrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
  .fx-attrgrid>*{display:grid;justify-items:center;gap:0;padding:10px 4px;border-radius:12px;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.12);color:#e9e4d6;font:inherit}
  .fx-attrgrid small{font-size:12px;color:#a9b3ab}.fx-attrgrid b{font-size:26px;color:#fff}.fx-attrgrid span{color:#3fd0c0;font-weight:700}
  .fx-roll{cursor:pointer;border:1px solid rgba(63,208,192,.35)!important}.fx-roll:hover{background:rgba(63,208,192,.12)!important}
  .fx-roll.inline{background:rgba(63,208,192,.1);color:#bff3ec;border-radius:8px;padding:4px 10px;font:inherit;font-weight:700;min-height:34px}
  .fx-stat .fx-roll{background:none;border:0!important;padding:0;color:#fff;text-align:left}
  .fx-head{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.fx-head .fx-portrait img,.fx-head .fx-ph.big{width:96px;height:116px;font-size:40px}
  .fx-head>div:nth-child(2){flex:1;min-width:220px}.fx-head h2{font-size:28px}.fx-head p{margin:2px 0}.fx-headbtn{display:flex;gap:8px;flex-wrap:wrap}
  .fx-tabs{display:flex;gap:4px;border-bottom:1px solid rgba(255,255,255,.12);flex-wrap:wrap}
  .fx-tabs button{border:0;background:transparent;color:#a9b3ab;padding:10px 14px;font:inherit;font-weight:700;cursor:pointer;border-bottom:3px solid transparent}
  .fx-tabs button[aria-selected=true]{color:#fff;border-bottom-color:#d6402a}
  .fx-tab{display:grid;gap:14px}
  .fx-top{display:grid;gap:12px;grid-template-columns:minmax(260px,340px) 1fr;align-items:start}
  .fx-pv{background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:12px;display:grid;gap:8px}
  .fx-pv small{color:#a9b3ab;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
  .fx-pvn{display:flex;align-items:center;gap:10px}.fx-pvn b{font-size:40px;color:#fff;line-height:1}.fx-pvn span{color:#a9b3ab;font-size:20px}
  .fx-bar2{height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}.fx-bar2 i{display:block;height:100%;background:linear-gradient(90deg,#d6402a,#ffb347,#3fe08a)}
  .fx-pv input{width:90px}
  .fx-res{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:rgba(214,64,42,.07);border:1px solid rgba(214,64,42,.3);border-radius:12px;padding:10px 12px}
  .fx-pips,.fx-heat{display:inline-flex;gap:4px;flex-wrap:wrap}.fx-slot{display:inline-flex;gap:3px;align-items:center;margin-right:6px}
  .fx-pip{width:20px;height:20px;border-radius:50%;border:2px solid #3fd0c0;background:transparent;cursor:pointer;padding:0}
  .fx-pip.on{background:#3fd0c0}.fx-pip.on.ok{background:#3fe08a;border-color:#3fe08a}.fx-pip.bad,.fx-pip.on.bad{background:#ff6a5a;border-color:#ff6a5a}
  .fx-heat .fx-pip{border-radius:4px;border-color:#7a4a2a}.fx-pip.h1{background:#e0a040}.fx-pip.h2{background:#ff6a2a}.fx-pip.h3{background:#ff2a2a}
  .fx-death{display:flex;gap:14px;align-items:center;flex-wrap:wrap;background:rgba(255,40,40,.1);border:1px solid #ff6a5a;border-radius:12px;padding:10px 12px}.fx-death span{display:inline-flex;gap:4px;align-items:center}
  .fx-skills{display:grid;gap:6px;grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}
  .fx-sk{display:flex!important;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:10px;background:rgba(0,0,0,.25);color:#e9e4d6;font:inherit}
  .fx-sk small{color:#8ea79c}.fx-sk b{color:#fff;font-size:18px}.fx-sk.p{background:rgba(63,208,192,.1)}
  .fx-atks{display:grid;gap:6px}.fx-atk{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:rgba(0,0,0,.25);padding:8px 12px;border-radius:10px}.fx-atk>span{flex:1;min-width:180px}
  .fx-chip{border:1px solid rgba(255,255,255,.25);background:transparent;color:#cfc8b8;border-radius:99px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer}.fx-chip.on{background:#7a2a8a;border-color:#b26bff;color:#fff}
  .fx-feat{background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:12px;display:grid;gap:6px}.fx-feat p{margin:0}.fx-feat p.sub{color:#cfc8b8;font-size:15px}
  .fx-feat.lock{opacity:.5}.fx-lvtag,.fx-tag{display:inline-block;font-size:12px;font-weight:700;color:#0b100e;background:#ffd38a;border-radius:99px;padding:2px 10px;width:max-content}
  .fx-tag.ok{background:#3fe08a}.fx-tag.warn{background:#ffb347}
  .fx-extra{display:grid;gap:6px;grid-template-columns:1fr 2fr auto;align-items:start}
  .fx-inv{width:100%;border-collapse:collapse}.fx-inv th,.fx-inv td{text-align:left;padding:8px;border-bottom:1px solid rgba(255,255,255,.08);vertical-align:top}
  .fx-inv td small{display:block;color:#8ea79c;font-size:12px}.fx-inv input[type=number]{width:70px}.fx-inv input[type=checkbox]{width:20px;height:20px;min-height:0}.fx-in{margin-top:4px;width:100%;min-height:32px!important;font-size:13px!important}
  .fx-warn{color:#ff9b8a;margin:0}
  .fx-shop ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}.fx-shop li{display:flex;gap:10px;justify-content:space-between;align-items:center;background:rgba(0,0,0,.2);padding:8px 10px;border-radius:10px}
  .fx-shop li span{display:grid}.fx-shop small{color:#8ea79c;font-size:12px}
  .fx-pc{grid-template-columns:auto 1fr;align-items:center;gap:12px}.fx-pc img{width:56px;height:68px;object-fit:cover;border-radius:8px}.fx-pc span{display:grid;gap:2px}
  .fx-gmbar{max-width:1100px;margin:12px auto 0;padding:0 16px;display:flex;gap:12px;align-items:center;color:#ffd38a;font-size:14px;flex-wrap:wrap}
  .fx-empty{padding:40px;text-align:center;color:#a9b3ab}
  .fx-toast{position:fixed;right:16px;bottom:16px;z-index:30;display:flex;gap:12px;align-items:center;background:#16221d;border:2px solid #3fd0c0;border-radius:12px;padding:10px 16px;max-width:min(92vw,380px);opacity:0;transform:translateY(10px);transition:.2s;pointer-events:none}
  .fx-toast.on{opacity:1;transform:none}.fx-toast b{font:700 34px "Alegreya SC",serif;color:#ffd38a}.fx-toast small{color:#a9b3ab}
  @media(max-width:760px){.fx-top{grid-template-columns:1fr}.fx-attrgrid{grid-template-columns:repeat(3,minmax(0,1fr))}.fx-extra{grid-template-columns:1fr}}`;

  window.FICHA = { init, open, lobby, status: () => ({ me, all }) };
})();
