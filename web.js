/* Mesa Forjada · versão web
   Login com nome e senha (Supabase) e uma ponte que entrega ao app o mesmo
   formato de db / room / user que ele usa dentro do Claude. */
(function () {
  "use strict";
  window.MF_WEB = true;
  const CFG = window.MF_CONFIG || {};
  const KEY = "mf-web-sessao";
  const configured = CFG.url && CFG.anonKey && !/SEU-PROJETO|COLE-AQUI/.test(CFG.url + CFG.anonKey);
  const sb = configured && window.supabase ? window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

  let S = null;                      // {token,id,nome,mestre,convite}
  let resolveReady;
  const ready = new Promise(r => (resolveReady = r));

  const ERR = {
    nome_invalido: "Use de 3 a 20 letras, números, espaço, ponto ou traço no nome.",
    senha_curta: "A senha precisa ter pelo menos 6 caracteres.",
    convite_errado: "Código de convite errado. Peça o código ao mestre.",
    nome_em_uso: "Esse nome já tem conta. Escolha outro ou clique em Entrar.",
    login_invalido: "Nome ou senha incorretos.",
    sessao_expirada: "Sua sessão expirou. Entre de novo.",
    so_mestre: "Só o mestre pode fazer isso (ou é a ficha de outra pessoa).",
    convite_curto: "O código precisa ter pelo menos 4 caracteres."
  };
  const errText = e => { const m = String((e && e.message) || e || ""); const k = Object.keys(ERR).find(x => m.includes(x)); return k ? ERR[k] : "Não deu para falar com o servidor. Confira sua internet e tente de novo."; };

  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) {
      if (String(error.message).includes("sessao_expirada") && S) { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }
      throw new Error(error.message);
    }
    return data;
  }

  /* ---------- sala em tempo real (Supabase Realtime) ---------- */
  const peer = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const subs = {}, docL = {}, peerL = [], refT = {}, lastSig = {}, colL = {}, colSig = {}, colT = {};
  let ch = null, myP = {}, subscribed = false;

  function peersList() {
    const out = [];
    if (ch) Object.entries(ch.presenceState()).forEach(([k, arr]) => {
      const p = arr[arr.length - 1] || {};
      out.push({ peer: k, by: typeof p.by === "string" ? p.by : null, presence: p.p && typeof p.p === "object" ? p.p : {}, isMe: k === peer, kind: "viewer", guest: false });
    });
    if (!out.some(p => p.isMe)) out.unshift({ peer, by: S.id, presence: myP, isMe: true, kind: "viewer", guest: false });
    return out;
  }
  function firePeers() { const list = peersList(); peerL.forEach(f => { try { f({ peers: list, joined: [], left: [], updated: [] }); } catch (e) { console.error(e); } }); }
  function track() { if (ch && subscribed) ch.track({ by: S.id, p: myP }).catch(() => {}); }

  function connect() {
    ch = sb.channel("mesa-forjada", { config: { broadcast: { self: false }, presence: { key: peer } } });
    ch.on("broadcast", { event: "msg" }, ({ payload }) => {
      const m = payload || {};
      if (typeof m.topic !== "string") return;
      (subs[m.topic] || []).forEach(f => { try { f({ topic: m.topic, data: m.data, by: m.by, peer: m.peer, isMe: false, sameTab: false, kind: "viewer", guest: false }); } catch (e) { console.error(e); } });
    });
    ch.on("broadcast", { event: "doc" }, ({ payload }) => { const p = payload && payload.path; if (typeof p !== "string") return; if (docL[p]) refetch(p); const col = p.split("/")[0]; if (colL[col]) refetchCol(col); });
    ch.on("presence", { event: "sync" }, firePeers);
    ch.subscribe(st => {
      if (st === "SUBSCRIBED") { subscribed = true; track(); Object.keys(docL).forEach(refetch); Object.keys(colL).forEach(refetchCol); }
      else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") subscribed = false;
    });
    // rede de segurança: mensagens podem se perder, então relê o estado de tempos em tempos
    setInterval(() => { if (document.visibilityState === "visible") { Object.keys(docL).forEach(refetch); Object.keys(colL).forEach(refetchCol); } }, 15000);
  }

  const snap = d => ({ exists: d !== null && d !== undefined, data: () => (d === null ? undefined : d), metadata: { fromCache: false } });
  function refetch(path) {
    clearTimeout(refT[path]);
    refT[path] = setTimeout(async () => {
      let d; try { d = await rpc("mf_get", { p_token: S.token, p_path: path }); } catch (e) { (docL[path] || []).forEach(l => l.err && l.err(e)); return; }
      const sig = JSON.stringify(d === undefined ? null : d);
      if (sig === lastSig[path]) return; // só avisa o app quando o documento mudou de verdade
      lastSig[path] = sig;
      (docL[path] || []).forEach(l => { try { l.fn(snap(d)); } catch (e) { console.error(e); } });
    }, 120);
  }

  const colSnap = obj => { const docs = Object.entries(obj || {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, d]) => ({ id, exists: true, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } })); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }; };
  function refetchCol(col) {
    clearTimeout(colT[col]);
    colT[col] = setTimeout(async () => {
      let d; try { d = await rpc("mf_list", { p_token: S.token, p_prefix: col }); } catch (e) { (colL[col] || []).forEach(l => l.err && l.err(e)); return; }
      const sig = JSON.stringify(d || {}); if (sig === colSig[col]) return; colSig[col] = sig;
      (colL[col] || []).forEach(l => { try { l.fn(colSnap(d)); } catch (e) { console.error(e); } });
    }, 150);
  }
  const db = {
    doc: path => ({
      get: async () => snap(await rpc("mf_get", { p_token: S.token, p_path: path })),
      set: async data => {
        await rpc("mf_set", { p_token: S.token, p_path: path, p_data: data });
        lastSig[path] = JSON.stringify(data);
        (docL[path] || []).forEach(l => { try { l.fn(snap(data)); } catch (e) {} });
        if (ch) ch.send({ type: "broadcast", event: "doc", payload: { path } }).catch(() => {});
        const col = path.split("/")[0]; if (colL[col]) refetchCol(col);
      },
      onSnapshot: (fn, err) => {
        const l = { fn, err }; (docL[path] || (docL[path] = [])).push(l); delete lastSig[path]; refetch(path);
        return () => { docL[path] = (docL[path] || []).filter(x => x !== l); };
      }
    }),
    collection: path => ({
      get: async () => colSnap(await rpc("mf_list", { p_token: S.token, p_prefix: path })),
      onSnapshot: (fn, err) => { const l = { fn, err }; (colL[path] || (colL[path] = [])).push(l); delete colSig[path]; refetchCol(path); return () => { colL[path] = (colL[path] || []).filter(x => x !== l); }; }
    })
  };

  const room = {
    emit: async (topic, data) => {
      (subs[topic] || []).forEach(f => { try { f({ topic, data, by: S.id, peer, isMe: true, sameTab: true, kind: "viewer", guest: false }); } catch (e) {} });
      const r = await ch.send({ type: "broadcast", event: "msg", payload: { topic, data, by: S.id, peer } });
      if (r === "error") throw Object.assign(new Error("send_failed"), { code: "unavailable" });
    },
    on: (topic, fn) => { (subs[topic] || (subs[topic] = [])).push(fn); return () => { subs[topic] = subs[topic].filter(x => x !== fn); }; },
    presence: async p => { Object.assign(myP, p || {}); track(); firePeers(); },
    onPeers: fn => { peerL.push(fn); setTimeout(firePeers, 30); return () => { const i = peerL.indexOf(fn); if (i >= 0) peerL.splice(i, 1); }; },
    peers: () => peersList()
  };

  /* ---------- pessoas ---------- */
  const COLORS = ["#d6402a", "#3fd0c0", "#ffb347", "#8f7bff", "#3fe08a", "#ff3fd0", "#38e1ff", "#e0c341"];
  const colorOf = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
  const avCache = {};
  function avatar(name, id) {
    const k = id + "|" + name; if (avCache[k]) return avCache[k];
    const c = document.createElement("canvas"); c.width = c.height = 96; const g = c.getContext("2d");
    g.fillStyle = colorOf(id); g.beginPath(); g.arc(48, 48, 48, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff"; g.font = "bold 44px Georgia,serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText((name || "?").trim().charAt(0).toUpperCase(), 48, 52);
    return (avCache[k] = c.toDataURL("image/png"));
  }
  const nameCache = {};
  const profile = (id, name) => ({ id, name: name || "", avatarUrl: avatar(name, id), color: colorOf(id), email: null, isMe: !!S && id === S.id, guest: false, roles: null });
  const user = {
    id: async () => S.id,
    isOwner: async () => !!S.mestre,
    canEdit: async () => !!S.mestre,
    can: async n => (n === "data.write" ? !!S.mestre : false),
    name: async () => S.nome,
    avatarUrl: async () => avatar(S.nome, S.id),
    email: async () => null,
    me: async () => ({ id: S.id, name: S.nome, avatarUrl: avatar(S.nome, S.id), color: colorOf(S.id), email: null, isOwner: !!S.mestre, canEdit: !!S.mestre }),
    profiles: async ids => {
      const list = [...new Set([].concat(ids || []).filter(x => typeof x === "string"))];
      const need = list.filter(i => !(i in nameCache) && /^[0-9a-f-]{36}$/i.test(i));
      if (need.length) { try { const r = await rpc("mf_profiles", { p_token: S.token, p_ids: need }); need.forEach(i => (nameCache[i] = (r && r[i]) || "")); } catch (e) {} }
      return Object.fromEntries(list.map(i => [i, profile(i, nameCache[i] || "")]));
    },
    search: async () => []
  };

  window.claude = { use: async n => { await ready; return n === "db" ? db : n === "room" ? room : n === "user" ? user : null; } };

  /* ---------- tela de login ---------- */
  const CSS = `
  #mfLogin{position:fixed;inset:0;z-index:40;overflow:auto;color:#ece4d2;background:linear-gradient(90deg,rgba(7,11,10,.96) 0,rgba(7,11,10,.55) 480px,rgba(7,11,10,.08) 62%,rgba(7,11,10,.35)),linear-gradient(0deg,rgba(7,11,10,.8),rgba(7,11,10,0) 34%),url(mapa/mundo.webp) center/cover #070b0a;font:16px/1.45 "Alegreya Sans",system-ui,sans-serif}
  #mfLogin .box{width:min(460px,100%);min-height:100%;box-sizing:border-box;padding:44px 36px 28px;display:flex;flex-direction:column;justify-content:center;gap:16px;background:linear-gradient(180deg,rgba(10,19,16,.97),rgba(10,19,16,.93));border-right:1px solid rgba(201,162,74,.28);box-shadow:24px 0 60px rgba(0,0,0,.35)}
  #mfLogin h1{display:flex;align-items:center;gap:12px;margin:0;font:700 clamp(38px,4.4vw,50px)/1 "Alegreya SC",Georgia,serif;color:#ece4d2}
  #mfLogin h1 svg{width:36px;height:36px;flex:none;color:#c9a24a}
  #mfLogin .mf-sub{margin:0 0 8px;color:#cfc6b2;font-size:17px;max-width:36ch}
  #mfLogin .tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:rgba(0,0,0,.3);padding:4px;border-radius:12px;border:1px solid rgba(236,228,210,.12)}
  #mfLogin .tabs button{min-height:40px;border:1px solid transparent;border-radius:9px;background:transparent;color:#cfc6b2;font:inherit;font-weight:700;cursor:pointer}
  #mfLogin .tabs button[aria-selected=true]{background:rgba(201,162,74,.16);border-color:rgba(201,162,74,.6);color:#ece4d2}
  #mfLogin label{display:grid;gap:4px;font-size:14px;color:#9fab9f}
  #mfLogin input{min-height:48px;border-radius:10px;border:1px solid rgba(236,228,210,.18);background:rgba(0,0,0,.35);color:#ece4d2;font:inherit;font-size:17px;padding:0 12px}
  #mfLogin input:hover{border-color:rgba(201,162,74,.6)}
  #mfLogin input:focus-visible,#mfLogin button:focus-visible{outline:3px solid #c9a24a;outline-offset:2px}
  #mfLogin .go{min-height:54px;margin-top:4px;border:0;border-radius:12px;background:#d6402a;color:#fff;font:inherit;font-weight:700;font-size:18px;cursor:pointer;box-shadow:0 8px 24px rgba(214,64,42,.28)}
  #mfLogin .go:hover{background:#c13620}
  #mfLogin .go[disabled]{opacity:.6;cursor:wait}
  #mfLogin .err{margin:0;color:#ff9b8a;font-size:15px;min-height:1.2em}
  #mfLogin .note{margin:0;padding-top:14px;border-top:1px solid rgba(201,162,74,.28);color:#9fab9f;font-size:14px}
  #mfLogin .show{display:flex;gap:9px;align-items:center;font-size:15px;color:#cfc6b2}#mfLogin .show input{min-height:0;width:18px;height:18px;margin:0;accent-color:#d6402a}
  @media (max-width:900px){#mfLogin{background:linear-gradient(180deg,rgba(7,11,10,.25),rgba(7,11,10,.92) 260px),url(mapa/mundo.webp) center top/cover #070b0a}#mfLogin .box{width:100%;min-height:0;margin-top:150px;padding:28px 20px 24px;border-right:0;border-top:1px solid rgba(201,162,74,.28);border-radius:18px 18px 0 0;justify-content:flex-start}}`;

  function buildLogin(msg) {
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const w = document.createElement("div"); w.id = "mfLogin"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "mfT");
    w.innerHTML = `<form class="box" novalidate>
      <div><h1 id="mfT"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 7l5 8H7z"/><path d="M12 2v5M3 7l4 8M21 7l-4 8M3 17l4-2M21 17l-4-2M7 15l5 7 5-7"/></svg>Mesa Forjada</h1></div><p class="mf-sub">Nova Varnhold e Vexon City. Entre com seu nome para pegar seu lugar na mesa.</p>
      <div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-m="in">Entrar</button><button type="button" role="tab" aria-selected="false" data-m="up">Criar conta</button></div>
      <label>Nome<input id="mfNome" autocomplete="username" maxlength="20" required></label>
      <label>Senha<input id="mfSenha" type="password" autocomplete="current-password" maxlength="72" required></label>
      <label class="show"><input type="checkbox" id="mfVer"> Mostrar senha</label>
      <label id="mfConvWrap" hidden>Código de convite<input id="mfConv" autocomplete="off" maxlength="40" placeholder="Peça ao mestre"></label>
      <button class="go" id="mfGo">Entrar</button>
      <p class="err" id="mfErr" role="alert"></p>
      <p class="note" id="mfNote">Não precisa de conta do Claude. Seu nome e senha valem só para esta mesa.</p>
    </form>`;
    document.body.appendChild(w);
    const $ = id => w.querySelector("#" + id);
    let mode = "in";
    function setMode(m) {
      mode = m;
      w.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.m === m)));
      $("mfConvWrap").hidden = m !== "up"; $("mfGo").textContent = m === "up" ? "Criar conta e entrar" : "Entrar";
      $("mfSenha").autocomplete = m === "up" ? "new-password" : "current-password";
      $("mfNote").textContent = m === "up" ? "A primeira pessoa a criar conta vira o mestre da mesa. A senha fica guardada só como código embaralhado." : "Não precisa de conta do Claude. Seu nome e senha valem só para esta mesa.";
      $("mfErr").textContent = "";
    }
    w.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => { setMode(b.dataset.m); $("mfNome").focus(); }));
    $("mfVer").addEventListener("change", e => ($("mfSenha").type = e.target.checked ? "text" : "password"));
    if (msg) $("mfErr").textContent = msg;
    w.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault();
      if (!sb) { $("mfErr").textContent = "A mesa ainda não foi configurada: preencha o arquivo config.js (veja o LEIA-ME)."; return; }
      const nome = $("mfNome").value.trim(), senha = $("mfSenha").value;
      if (nome.length < 3) { $("mfErr").textContent = ERR.nome_invalido; $("mfNome").focus(); return; }
      if (senha.length < 6) { $("mfErr").textContent = ERR.senha_curta; $("mfSenha").focus(); return; }
      $("mfGo").disabled = true; $("mfErr").textContent = "";
      try {
        const r = mode === "up" ? await rpc("mf_register", { p_nome: nome, p_senha: senha, p_convite: $("mfConv").value.trim() }) : await rpc("mf_login", { p_nome: nome, p_senha: senha });
        start(r); w.remove();
      } catch (err) { $("mfErr").textContent = errText(err); $("mfGo").disabled = false; }
    });
    setTimeout(() => $("mfNome").focus(), 50);
  }

  function addLogout() {
    const out = async () => { try { await rpc("mf_logout", { p_token: S.token }); } catch (e) {} try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); };
    const mk = (cls, txt) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = txt; b.addEventListener("click", out); return b; };
    const bar = document.querySelector("header .hbar"); if (bar) bar.appendChild(mk("btn", "Sair (" + S.nome + ")"));
    const foot = document.querySelector("#lobby .lb-wrap > .lb-foot"); if (foot) { const b = mk("btn", "Sair da conta"); b.style.cssText = "min-height:36px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.25);color:#efe9dc;border-radius:10px;padding:0 12px;cursor:pointer"; foot.appendChild(b); }
  }

  function start(r) {
    S = { token: r.token, id: r.id, nome: r.nome, mestre: !!r.mestre, convite: r.convite || null };
    nameCache[S.id] = S.nome;
    window.MF_CONVITE = S.convite || "";
    try { localStorage.setItem(KEY, S.token); } catch (e) {}
    connect(); addLogout(); resolveReady();
  }

  async function boot() {
    if (!sb) { buildLogin(configured ? "Não deu para carregar o Supabase. Confira sua internet." : ""); return; }
    let tok = null; try { tok = localStorage.getItem(KEY); } catch (e) {}
    if (tok) { try { start(await rpc("mf_me", { p_token: tok })); return; } catch (e) { try { localStorage.removeItem(KEY); } catch (er) {} } }
    buildLogin();
  }
  /* instalar como app no PC (Chrome / Edge) */
  let installEvt = null;
  const standalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); installEvt = e;
    const b = document.getElementById("instApp"); if (!b || standalone()) return;
    b.hidden = false; b.textContent = "Instalar no PC";
    b.onclick = async () => { if (!installEvt) return; installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); installEvt = null; b.hidden = true; if (r && r.outcome !== "accepted") b.hidden = false; };
  });
  window.addEventListener("appinstalled", () => { const b = document.getElementById("instApp"); if (b) b.hidden = true; });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
