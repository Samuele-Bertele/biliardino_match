/* =====================================================================
   BILIARDINO TRACKER — script.js
   Vanilla JS. Nessun framework.

   Idea chiave: nel salvataggio vive SOLO l'elenco delle partite.
   Vittorie, sconfitte, serie, badge e classifica vengono ricalcolati
   ogni volta da quell'elenco. Un'unica fonte di verità, zero disallineamenti.
   ===================================================================== */

(() => {
  "use strict";

  /* ============================ 1. Costanti ============================ */

  const PLAYERS = ["Samuele", "Bruno", "Stefano", "Manuel"];

  // Numero di maglia: puro colore, ma rende gli omini riconoscibili.
  const SHIRT = { Samuele: "10", Bruno: "7", Stefano: "4", Manuel: "9" };
  const ROLE = { Samuele: "Attacco", Bruno: "Centro", Stefano: "Difesa", Manuel: "Portiere" };

  const STORAGE_KEY = "biliardino-tracker-v1";
  const MIN_MATCHES_FOR_DOMINANCE = 5; // 1-0 non è "Leggenda"

  /** Identificativo stabile di una coppia: nomi ordinati alfabeticamente. */
  const teamId = (a, b) => [a, b].sort().join(" & ");
  const membersOf = (id) => id.split(" & ");

  /** Le 6 coppie possibili con quattro giocatori. */
  const TEAMS = (() => {
    const out = [];
    for (let i = 0; i < PLAYERS.length; i++)
      for (let j = i + 1; j < PLAYERS.length; j++) out.push(teamId(PLAYERS[i], PLAYERS[j]));
    return out.sort();
  })();

  /** L'avversaria di una coppia: gli altri due giocatori. Sempre una sola. */
  const rivalOf = (id) => {
    const inTeam = membersOf(id);
    const rest = PLAYERS.filter((p) => !inTeam.includes(p));
    return teamId(rest[0], rest[1]);
  };

  const TEAM_COLOR = {};
  const PALETTE = ["#e53935", "#1e88e5", "#f5c542", "#43a047", "#8e24aa", "#fb8c00"];
  TEAMS.forEach((t, i) => (TEAM_COLOR[t] = PALETTE[i]));

  /* ---------------------------- Definizione badge ---------------------------- */

  const WIN_BADGES = [
    { id: "w50", icon: "🥉", name: "Bronzo", need: 50, desc: "50 partite vinte" },
    { id: "w100", icon: "🥈", name: "Argento", need: 100, desc: "100 partite vinte" },
    { id: "w250", icon: "🥇", name: "Oro", need: 250, desc: "250 partite vinte" },
    { id: "w500", icon: "💎", name: "Diamante", need: 500, desc: "500 partite vinte" },
    { id: "w1000", icon: "👑", name: "Corona", need: 1000, desc: "1000 partite vinte" },
  ];

  const DOMINANCE_BADGES = [
    { id: "d2", icon: "⚔️", name: "Dominazione", need: 2, desc: "Il doppio delle vittorie degli avversari" },
    { id: "d3", icon: "🔥", name: "Supremazia", need: 3, desc: "Il triplo delle vittorie degli avversari" },
    { id: "d5", icon: "🌟", name: "Leggenda", need: 5, desc: "Cinque volte le vittorie degli avversari" },
    { id: "d10", icon: "🛡️", name: "Impossibili da battere", need: 10, desc: "Dieci volte le vittorie degli avversari" },
  ];

  const STREAK_BADGES = [
    { id: "s3", icon: "⚡", name: "Tripletta", need: 3, desc: "3 vittorie di fila" },
    { id: "s5", icon: "🚀", name: "Cinquina", need: 5, desc: "5 vittorie di fila" },
    { id: "s10", icon: "🌀", name: "Serie infinita", need: 10, desc: "10 vittorie di fila" },
    { id: "s20", icon: "☄️", name: "Imbattibili", need: 20, desc: "20 vittorie di fila" },
  ];

  const ALL_BADGES = [...WIN_BADGES, ...DOMINANCE_BADGES, ...STREAK_BADGES];
  const BADGE_BY_ID = Object.fromEntries(ALL_BADGES.map((b) => [b.id, b]));
  const MAJOR_BADGES = new Set(["w250", "w500", "w1000", "d5", "d10", "s10", "s20"]);
  const TOTAL_BADGES = ALL_BADGES.length * TEAMS.length;

  /* ============================ 2. Salvataggio ============================ */

  /** Identificativo di una partita. Generato sul dispositivo che la crea,
      così la riga sopravvive al viaggio verso il server e al ritorno. */
  const uid = () =>
    crypto.randomUUID
      ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
        });

  const newMatch = (winner, ts) => ({ id: uid(), winner, loser: rivalOf(winner), ts: ts || Date.now() });

  const defaultState = () => ({
    matches: [], // { id, winner, loser, ts }
    settings: { theme: "dark", sound: true },
  });

  let memoryFallback = null; // usato se localStorage non è disponibile

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return normalize(parsed);
    } catch {
      return memoryFallback ? normalize(memoryFallback) : defaultState();
    }
  }

  function save() {
    memoryFallback = state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* modalità privata o storage pieno: si continua in memoria */
    }
  }

  /** Accetta solo partite fra coppie valide e avversarie fra loro. */
  function normalize(data) {
    const base = defaultState();
    if (!data || typeof data !== "object") return base;

    const matches = Array.isArray(data.matches) ? data.matches : [];
    base.matches = matches
      .filter((m) => m && TEAMS.includes(m.winner) && TEAMS.includes(m.loser) && rivalOf(m.winner) === m.loser)
      .map((m) => ({ id: m.id || uid(), winner: m.winner, loser: m.loser, ts: Number(m.ts) || Date.now() }))
      .sort((a, b) => a.ts - b.ts);

    if (data.settings) {
      base.settings.theme = data.settings.theme === "light" ? "light" : "dark";
      base.settings.sound = data.settings.sound !== false;
    }
    return base;
  }

  let state = load();

  /* ============================ 3. Statistiche ============================ */

  /**
   * Ricalcola tutto dall'elenco partite.
   * Nota: una coppia può incontrare solo la propria avversaria, quindi
   * le sue vittorie coincidono con gli scontri diretti vinti.
   */
  function computeStats() {
    const stats = {};
    TEAMS.forEach((t) => {
      stats[t] = { id: t, wins: 0, losses: 0, matches: 0, streak: 0, bestStreak: 0, lastWin: null, badges: [] };
    });

    for (const m of state.matches) {
      const w = stats[m.winner];
      const l = stats[m.loser];
      w.wins++; w.matches++; w.streak++; w.lastWin = m.ts;
      if (w.streak > w.bestStreak) w.bestStreak = w.streak;
      l.losses++; l.matches++; l.streak = 0;
    }

    TEAMS.forEach((t) => {
      const s = stats[t];
      s.rate = s.matches ? (s.wins / s.matches) * 100 : 0;
      s.badges = badgesFor(s);
    });

    return stats;
  }

  function badgesFor(s) {
    const out = [];
    WIN_BADGES.forEach((b) => s.wins >= b.need && out.push(b.id));

    // Dominio: rapporto fra le proprie vittorie e quelle dell'avversaria.
    // Le sconfitte di una coppia sono esattamente le vittorie dell'avversaria.
    if (s.matches >= MIN_MATCHES_FOR_DOMINANCE && s.wins > 0) {
      const ratio = s.losses === 0 ? Infinity : s.wins / s.losses;
      DOMINANCE_BADGES.forEach((b) => ratio >= b.need && out.push(b.id));
    }

    STREAK_BADGES.forEach((b) => s.bestStreak >= b.need && out.push(b.id));
    return out;
  }

  /** Il prossimo traguardo di vittorie per una coppia (per la barra di progresso). */
  function nextWinBadge(wins) {
    const next = WIN_BADGES.find((b) => wins < b.need);
    if (!next) return null;
    const prev = [...WIN_BADGES].reverse().find((b) => wins >= b.need);
    const from = prev ? prev.need : 0;
    return { badge: next, pct: ((wins - from) / (next.need - from)) * 100 };
  }

  function ranked(stats) {
    return [...TEAMS]
      .map((t) => stats[t])
      .sort((a, b) => b.wins - a.wins || b.rate - a.rate || a.matches - b.matches || a.id.localeCompare(b.id));
  }

  /* ============================ 4. Utility DOM ============================ */

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const fmtDate = (ts) =>
    new Date(ts).toLocaleDateString("it-IT", { day: "2-digit", month: "short" });
  const fmtDateTime = (ts) =>
    new Date(ts).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  function relTime(ts) {
    const diff = Date.now() - ts;
    const min = Math.round(diff / 60000);
    if (min < 1) return "adesso";
    if (min < 60) return `${min} min fa`;
    const h = Math.round(min / 60);
    if (h < 24) return `${h} h fa`;
    const d = Math.round(h / 24);
    return d === 1 ? "ieri" : `${d} giorni fa`;
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  /** Conteggio animato da 0 al valore finale. */
  function countUp(el, target, suffix = "") {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0) { el.textContent = target + suffix; return; }
    const start = performance.now();
    const dur = 800;
    const step = (now) => {
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ============================ 5. Suoni ============================ */

  const Sound = {
    ctx: null,
    on: () => state.settings.sound,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    },
    tone(freq, dur = 0.12, type = "sine", gain = 0.05, delay = 0) {
      if (!this.on()) return;
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },
    click() { this.tone(520, 0.05, "triangle", 0.03); },
    goal() {
      this.tone(300, 0.14, "sawtooth", 0.04);
      this.tone(600, 0.16, "square", 0.03, 0.06);
      this.tone(900, 0.24, "sine", 0.05, 0.13);
    },
    badge() {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, "sine", 0.05, i * 0.09));
    },
  };

  /* ============================ 6. Coriandoli ============================ */

  const Confetti = {
    canvas: $("#confetti-canvas"),
    pieces: [],
    running: false,
    resize() {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    },
    burst(count = 140, colors = ["#e53935", "#1e88e5", "#f5c542", "#ffffff", "#1b5e20"]) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      this.resize();
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.42;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 9;
        this.pieces.push({
          x: cx, y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3,
          size: 5 + Math.random() * 7,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.3,
          color: colors[(Math.random() * colors.length) | 0],
          life: 1,
        });
      }
      if (!this.running) { this.running = true; requestAnimationFrame(() => this.frame()); }
    },
    frame() {
      const ctx = this.canvas.getContext("2d");
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.pieces = this.pieces.filter((p) => p.life > 0);
      for (const p of this.pieces) {
        p.vy += 0.22;         // gravità
        p.vx *= 0.992;        // attrito
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;
        p.life -= 0.008;
        ctx.save();
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
        ctx.restore();
      }
      if (this.pieces.length) requestAnimationFrame(() => this.frame());
      else { this.running = false; ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }
    },
  };
  window.addEventListener("resize", () => Confetti.resize());
  Confetti.resize();

  /* ============================ 7. Toast e modali ============================ */

  function toast(text, icon = "fa-circle-check") {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<i class="fa-solid ${icon}"></i><span>${text}</span>`;
    $("#toasts").appendChild(el);
    setTimeout(() => {
      el.classList.add("is-out");
      el.addEventListener("animationend", () => el.remove());
    }, 3200);
  }

  const openModal = (id) => ($(id).hidden = false);
  const closeModal = (id) => ($(id).hidden = true);

  $$("[data-close]").forEach((btn) =>
    btn.addEventListener("click", () => {
      btn.closest(".modal").hidden = true;
      Sound.click();
      badgeQueue.length ? showNextBadge() : null;
    })
  );

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $$(".modal").forEach((m) => (m.hidden = true));
  });

  /* -------- Coda dei badge: se se ne sbloccano più d'uno, si mostrano in fila -------- */
  let badgeQueue = [];

  function showNextBadge() {
    const item = badgeQueue.shift();
    if (!item) return;
    const b = BADGE_BY_ID[item.badgeId];
    $("#badge-hero-icon").textContent = b.icon;
    $("#badge-hero-name").textContent = b.name;
    $("#badge-hero-desc").textContent = b.desc;
    $("#badge-hero-team").textContent = item.team;
    $("#badge-next").textContent = badgeQueue.length ? "Prossimo badge" : "Continua";
    openModal("#modal-badge");
    Sound.badge();
    Confetti.burst(MAJOR_BADGES.has(b.id) ? 220 : 120, ["#f5c542", "#b98b12", "#ffffff", TEAM_COLOR[item.team]]);
  }

  /* ============================ 8. Selezione squadre ============================ */

  let picked = [];

  function renderRod() {
    const rod = $("#rod");
    const autoTeam = picked.length === 2 ? rivalOf(teamId(picked[0], picked[1])) : null;
    const autoPlayers = autoTeam ? membersOf(autoTeam) : [];

    rod.innerHTML = PLAYERS.map((p) => {
      const isPicked = picked.includes(p);
      const isAuto = autoPlayers.includes(p);
      const cls = isPicked ? "is-picked" : isAuto ? "is-auto" : "";
      const locked = picked.length === 2 && !isPicked;
      return `
        <button class="pawn ${cls}" data-player="${p}" ${locked ? "disabled" : ""}
                aria-pressed="${isPicked}">
          <span class="pawn__figure">${SHIRT[p]}</span>
          <span class="pawn__name">${p}</span>
          <span class="pawn__role">${isPicked ? "Rossa" : isAuto ? "Blu" : ROLE[p]}</span>
        </button>`;
    }).join("");

    rod.querySelectorAll(".pawn").forEach((el) =>
      el.addEventListener("click", () => togglePlayer(el.dataset.player))
    );

    $("#clear-selection").hidden = picked.length === 0;
    renderMatchup();
  }

  function togglePlayer(p) {
    Sound.click();
    if (picked.includes(p)) picked = picked.filter((x) => x !== p);
    else if (picked.length < 2) picked.push(p);
    renderRod();
  }

  function renderMatchup() {
    const box = $("#matchup");
    if (picked.length !== 2) { box.hidden = true; $("#bulk-card").hidden = true; return; }

    const red = teamId(picked[0], picked[1]);
    const blue = rivalOf(red);
    const stats = computeStats();

    box.hidden = false;
    $("#bulk-card").hidden = false;
    $("#bulk-red-tag").textContent = red;
    $("#bulk-blue-tag").textContent = blue;
    updateBulkPreview();
    $("#red-names").textContent = red;
    $("#blue-names").textContent = blue;
    $("#red-record").textContent = `${stats[red].wins} vinte · ${stats[red].losses} perse`;
    $("#blue-record").textContent = `${stats[blue].wins} vinte · ${stats[blue].losses} perse`;
    $("#win-red").dataset.team = red;
    $("#win-blue").dataset.team = blue;
  }

  $("#clear-selection").addEventListener("click", () => {
    picked = [];
    Sound.click();
    renderRod();
  });

  /* ============================ 9. Registrare una vittoria ============================ */

  /** Confronta i badge prima e dopo una modifica e riempie la coda di quelli nuovi. */
  function queueNewBadges(before, after) {
    badgeQueue = [];
    TEAMS.forEach((t) => {
      after[t].badges
        .filter((b) => !before[t].badges.includes(b))
        .forEach((b) => badgeQueue.push({ team: t, badgeId: b }));
    });
    return badgeQueue.length;
  }

  function recordWin(winner, colorName) {
    const before = computeStats();
    const m = newMatch(winner);
    state.matches.push(m);
    save();
    Sync.push({ type: "insert", rows: [m] });

    const found = queueNewBadges(before, computeStats());

    goalFlash(winner, colorName);
    Sound.goal();
    renderAll();

    if (found) setTimeout(showNextBadge, 1150);
    else toast(`Vittoria registrata: ${winner}`, "fa-futbol");
  }

  function goalFlash(team, colorName) {
    const el = $("#goal-flash");
    $("#goal-flash-team").textContent = team;
    el.classList.remove("is-on", "goal-flash--red", "goal-flash--blue");
    void el.offsetWidth; // forza il restart dell'animazione
    el.classList.add("is-on", `goal-flash--${colorName}`);
    el.addEventListener("animationend", () => el.classList.remove("is-on"), { once: true });
  }

  ["#win-red", "#win-blue"].forEach((sel) => {
    const btn = $(sel);
    btn.addEventListener("click", () => recordWin(btn.dataset.team, sel === "#win-red" ? "red" : "blue"));
    btn.addEventListener("pointermove", (e) => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty("--x", `${((e.clientX - r.left) / r.width) * 100}%`);
      btn.style.setProperty("--y", `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  });

  /* ============================ 9b. Punteggio già giocato ============================ */

  const bulkRed = $("#bulk-red");
  const bulkBlue = $("#bulk-blue");
  const readBulk = (el) => Math.max(0, Math.min(999, Math.floor(Number(el.value) || 0)));
  const bulkMode = () => document.querySelector('input[name="bulk-mode"]:checked').value;

  /**
   * Distribuisce le vittorie in ordine alternato invece di metterle tutte in fila.
   * Un 60-70 diventa una sequenza credibile, non 60 vittorie di fila seguite da 70:
   * altrimenti i badge "serie" verrebbero regalati da un semplice inserimento.
   */
  function interleave(redWins, blueWins, redId, blueId) {
    const seq = [];
    let r = 0, b = 0;
    while (r < redWins || b < blueWins) {
      const takeRed = b >= blueWins || (r < redWins && redWins - r >= blueWins - b);
      if (takeRed) { seq.push(redId); r++; } else { seq.push(blueId); b++; }
    }
    return seq;
  }

  function updateBulkPreview() {
    if (picked.length !== 2) return;
    const red = teamId(picked[0], picked[1]);
    const blue = rivalOf(red);
    const r = readBulk(bulkRed);
    const b = readBulk(bulkBlue);
    const el = $("#bulk-preview");
    const btn = $("#bulk-apply");

    if (r + b === 0) {
      el.textContent = "Inserisci almeno una vittoria.";
      btn.disabled = true;
      btn.style.opacity = "0.5";
      return;
    }
    btn.disabled = false;
    btn.style.opacity = "1";

    const stats = computeStats();
    if (bulkMode() === "add") {
      el.textContent = `Aggiunge ${plural(r, "vittoria", "vittorie")} a ${red} e ${plural(b, "vittoria", "vittorie")} a ${blue}. Nuovo totale: ${stats[red].wins + r}–${stats[blue].wins + b}.`;
    } else {
      const old = stats[red].matches;
      el.textContent = `Sostituisce ${plural(old, "partita", "partite")} già registrate fra queste due coppie con il punteggio ${r}–${b}.`;
    }
  }

  function applyBulk() {
    if (picked.length !== 2) return;
    const red = teamId(picked[0], picked[1]);
    const blue = rivalOf(red);
    const r = readBulk(bulkRed);
    const b = readBulk(bulkBlue);
    if (r + b === 0) return;

    const before = computeStats();

    if (bulkMode() === "set") {
      // Via tutte le partite di questa sfida: restano quelle delle altre coppie.
      const doomed = state.matches.filter((m) => m.winner === red || m.winner === blue);
      if (doomed.length) {
        state.matches = state.matches.filter((m) => m.winner !== red && m.winner !== blue);
        Sync.push({ type: "delete", ids: doomed.map((m) => m.id) });
      }
    }

    // Le partite inserite finiscono prima di adesso, distanziate di mezzo minuto.
    const seq = interleave(r, b, red, blue);
    const end = Date.now();
    const rows = seq.map((winner, i) => newMatch(winner, end - (seq.length - i) * 30000));
    state.matches.push(...rows);
    state.matches.sort((a, b2) => a.ts - b2.ts);
    save();
    Sync.push({ type: "insert", rows });

    const found = queueNewBadges(before, computeStats());

    bulkRed.value = 0;
    bulkBlue.value = 0;
    Sound.goal();
    renderAll();

    if (found) setTimeout(showNextBadge, 600);
    else toast(`Punteggio registrato: ${r}–${b}`, "fa-list-ol");
  }

  [bulkRed, bulkBlue].forEach((el) => el.addEventListener("input", updateBulkPreview));
  $$('input[name="bulk-mode"]').forEach((el) => el.addEventListener("change", () => { Sound.click(); updateBulkPreview(); }));
  $("#bulk-apply").addEventListener("click", applyBulk);

  /* ---- Annulla l'ultima partita ---- */
  $("#undo").addEventListener("click", () => {
    const last = state.matches.pop();
    if (!last) return;
    save();
    Sync.push({ type: "delete", ids: [last.id] });
    Sound.click();
    renderAll();
    toast(`Annullata: vittoria di ${last.winner}`, "fa-rotate-left");
  });

  /* ============================ 10. Dashboard ============================ */

  function renderDashboard(stats) {
    const total = state.matches.length;
    const list = ranked(stats);
    const played = list.filter((s) => s.matches > 0);

    countUp($("#hero-matches"), total);
    $("#topbar-sub").textContent = total
      ? `${plural(total, "partita giocata", "partite giocate")}`
      : "Nessuna partita registrata";

    $("#hero-caption").textContent = total
      ? "Ogni vittoria aggiorna classifica, serie e badge."
      : "Crea due squadre e registra la prima vittoria.";

    // Squadra in testa + progresso verso il prossimo traguardo
    const leader = played[0];
    const heroLeader = $("#hero-leader");
    if (leader) {
      heroLeader.hidden = false;
      $("#hero-leader-name").textContent = leader.id;
      const next = nextWinBadge(leader.wins);
      $("#hero-progress-bar").style.width = next ? `${Math.max(next.pct, 2)}%` : "100%";
      $("#hero-progress-label").textContent = next
        ? `${next.badge.need - leader.wins} vittorie a ${next.badge.icon} ${next.badge.name}`
        : "Tutti i traguardi di vittorie raggiunti";
    } else {
      heroLeader.hidden = true;
    }

    // Card statistiche
    $("#stat-best").textContent = leader ? leader.id : "—";
    $("#stat-best-meta").textContent = leader
      ? `${plural(leader.wins, "vittoria", "vittorie")}`
      : "Nessuna vittoria";

    const byRate = [...played].sort((a, b) => b.rate - a.rate || b.wins - a.wins)[0];
    $("#stat-rate").textContent = byRate ? `${byRate.rate.toFixed(0)}%` : "—";
    $("#stat-rate-meta").textContent = byRate ? byRate.id : "Nessuna vittoria";

    const last = state.matches[state.matches.length - 1];
    $("#stat-last").textContent = last ? last.winner : "—";
    $("#stat-last-meta").textContent = last ? `Vinta ${relTime(last.ts)}` : "Nessuna partita";

    const unlocked = TEAMS.reduce((n, t) => n + stats[t].badges.length, 0);
    countUp($("#stat-badges"), unlocked);
    $("#stat-badges-total").textContent = TOTAL_BADGES;

    $("#foot-count").textContent = `${plural(total, "partita", "partite")} · ${plural(unlocked, "badge", "badge")}`;

    renderBadgeWall(stats);
  }

  function renderBadgeWall(stats) {
    const wall = $("#badge-wall");
    const list = ranked(stats).filter((s) => s.matches > 0);

    if (!list.length) {
      wall.innerHTML = `<p class="empty">Nessun badge ancora. Il primo traguardo arriva a 3 vittorie di fila.</p>`;
      return;
    }

    wall.innerHTML = list
      .map((s) => {
        const chips = ALL_BADGES.map((b) => {
          const has = s.badges.includes(b.id);
          return `<span class="badge-chip ${has ? "" : "is-locked"}" title="${b.name} — ${b.desc}">
                    <span class="badge-chip__icon">${b.icon}</span><span>${b.name}</span>
                  </span>`;
        }).join("");
        return `
          <div class="badge-group">
            <p class="badge-group__title">
              <span class="row__chip" style="background:${TEAM_COLOR[s.id]}"></span>
              ${s.id}
              <span class="badge-group__count">${s.badges.length}/${ALL_BADGES.length}</span>
            </p>
            <div class="badge-list">${chips}</div>
          </div>`;
      })
      .join("");
  }

  /* ============================ 11. Classifica (con FLIP) ============================ */

  const filters = { search: "", sort: "wins", onlyPlayed: false };

  function sortedForTable(stats) {
    const base = ranked(stats); // definisce la posizione ufficiale
    const positions = new Map(base.map((s, i) => [s.id, i + 1]));

    let rows = base.map((s) => ({ ...s, pos: positions.get(s.id) }));

    if (filters.onlyPlayed) rows = rows.filter((r) => r.matches > 0);
    if (filters.search) {
      const q = filters.search.toLowerCase();
      rows = rows.filter((r) => r.id.toLowerCase().includes(q));
    }

    const sorters = {
      wins: (a, b) => b.wins - a.wins || b.rate - a.rate,
      rate: (a, b) => b.rate - a.rate || b.wins - a.wins,
      matches: (a, b) => b.matches - a.matches || b.wins - a.wins,
      streak: (a, b) => b.bestStreak - a.bestStreak || b.wins - a.wins,
      badges: (a, b) => b.badges.length - a.badges.length || b.wins - a.wins,
    };
    rows.sort(sorters[filters.sort]);
    return rows;
  }

  function renderRanking(stats) {
    const container = $("#rows");
    const rows = sortedForTable(stats);

    // FLIP passo 1: memorizzo dove si trova ogni riga adesso.
    const firstRects = new Map();
    container.querySelectorAll(".row").forEach((el) => firstRects.set(el.dataset.team, el.getBoundingClientRect().top));

    $("#ranking-empty").hidden = rows.length > 0;

    container.innerHTML = rows
      .map((s) => {
        const badges = s.badges.length
          ? s.badges.map((b) => `<span class="pill" title="${BADGE_BY_ID[b].name}">${BADGE_BY_ID[b].icon}</span>`).join("")
          : `<span class="none">—</span>`;
        const streak = s.streak >= 2 ? `${s.streak} di fila` : s.bestStreak ? `record ${s.bestStreak}` : "nessuna serie";
        const lead = s.pos === 1 && s.wins > 0 ? "row--leader" : "";
        const dim = s.matches === 0 ? "row--dim" : "";
        return `
          <div class="row ${lead} ${dim}" data-team="${s.id}" role="row">
            <span class="row__pos">${s.pos}</span>
            <div class="row__team">
              <span class="row__chip" style="background:${TEAM_COLOR[s.id]}"></span>
              <div style="min-width:0">
                <div class="row__names">${s.id}</div>
                <div class="row__streak">${streak}${s.lastWin ? ` · ultima ${fmtDate(s.lastWin)}` : ""}</div>
              </div>
            </div>
            <span class="row__num row__num--w">${s.wins}</span>
            <span class="row__num">${s.losses}</span>
            <div class="row__rate">
              <span>${s.rate.toFixed(0)}%</span>
              <div class="rate-bar"><i style="width:${s.rate}%;background:${TEAM_COLOR[s.id]}"></i></div>
            </div>
            <div class="row__badges">${badges}</div>
          </div>`;
      })
      .join("");

    // FLIP passo 2: le righe che hanno cambiato posizione scivolano al nuovo posto.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    container.querySelectorAll(".row").forEach((el) => {
      const prevTop = firstRects.get(el.dataset.team);
      if (prevTop === undefined) return;
      const delta = prevTop - el.getBoundingClientRect().top;
      if (Math.abs(delta) < 1) return;
      el.classList.add("is-moving");
      el.animate(
        [{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }],
        { duration: 520, easing: "cubic-bezier(0.22,1,0.36,1)" }
      ).onfinish = () => el.classList.remove("is-moving");
    });
  }

  $("#search").addEventListener("input", (e) => {
    filters.search = e.target.value.trim();
    renderRanking(computeStats());
  });
  $("#sort").addEventListener("change", (e) => {
    filters.sort = e.target.value;
    renderRanking(computeStats());
  });
  $("#only-played").addEventListener("change", (e) => {
    filters.onlyPlayed = e.target.checked;
    renderRanking(computeStats());
  });

  /* ============================ 12. Ultime partite ============================ */

  function renderFeed() {
    const feed = $("#feed");
    const last = [...state.matches].reverse().slice(0, 10);
    $("#undo").hidden = state.matches.length === 0;
    if (!last.length) {
      feed.innerHTML = `<p class="empty">Le partite compaiono qui appena registri la prima vittoria.</p>`;
      return;
    }
    feed.innerHTML = last
      .map(
        (m) => `<li>
          <span class="dot" style="background:${TEAM_COLOR[m.winner]};box-shadow:0 0 12px ${TEAM_COLOR[m.winner]}"></span>
          <span><strong>${m.winner}</strong> batte ${m.loser}</span>
          <span class="feed__when" title="${fmtDateTime(m.ts)}">${relTime(m.ts)}</span>
        </li>`
      )
      .join("");
  }

  /* ============================ 13. Grafici ============================ */

  const charts = { pie: null, bar: null, line: null };

  function chartTheme() {
    const dark = state.settings.theme === "dark";
    return {
      text: dark ? "#9aa79d" : "#5a6b5f",
      grid: dark ? "rgba(255,255,255,0.07)" : "rgba(12,30,18,0.08)",
      tooltipBg: dark ? "#0b1a10" : "#ffffff",
      tooltipText: dark ? "#eef3ee" : "#0f1c13",
    };
  }

  function renderCharts(stats) {
    const hasData = state.matches.length > 0;
    $$(".chart-card").forEach((c) => c.classList.toggle("is-hidden", !hasData));
    $("#stats-empty").classList.toggle("is-hidden", hasData);
    if (!hasData) return;

    const th = chartTheme();
    Chart.defaults.font.family = "Outfit, system-ui, sans-serif";
    Chart.defaults.color = th.text;

    const played = ranked(stats).filter((s) => s.matches > 0);
    const labels = played.map((s) => s.id);
    const colors = played.map((s) => TEAM_COLOR[s.id]);

    const tooltip = {
      backgroundColor: th.tooltipBg,
      titleColor: th.tooltipText,
      bodyColor: th.tooltipText,
      borderColor: th.grid,
      borderWidth: 1,
      padding: 12,
      cornerRadius: 10,
      displayColors: false,
    };

    /* --- Torta: come sono divise le vittorie --- */
    const pieData = {
      labels,
      datasets: [{
        data: played.map((s) => s.wins),
        backgroundColor: colors,
        borderColor: "transparent",
        borderWidth: 0,
        hoverOffset: 14,
      }],
    };
    if (charts.pie) { charts.pie.data = pieData; charts.pie.options.plugins.tooltip = tooltip; charts.pie.update(); }
    else charts.pie = new Chart($("#chart-pie"), {
      type: "doughnut",
      data: pieData,
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "62%",
        animation: { animateRotate: true, duration: 900, easing: "easeOutQuart" },
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, padding: 14 } }, tooltip },
      },
    });

    /* --- Barre: vinte contro perse --- */
    const barData = {
      labels,
      datasets: [
        { label: "Vinte", data: played.map((s) => s.wins), backgroundColor: "#f5c542", borderRadius: 8, maxBarThickness: 34 },
        { label: "Perse", data: played.map((s) => s.losses), backgroundColor: "rgba(128,128,128,0.35)", borderRadius: 8, maxBarThickness: 34 },
      ],
    };
    if (charts.bar) { charts.bar.data = barData; charts.bar.update(); }
    else charts.bar = new Chart($("#chart-bar"), {
      type: "bar",
      data: barData,
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 900, easing: "easeOutQuart" },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, callback: (v, i) => labels[i].split(" & ")[0] + "…" } },
          y: { beginAtZero: true, grid: { color: th.grid }, ticks: { precision: 0 } },
        },
        plugins: { legend: { labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: { ...tooltip, displayColors: true, callbacks: { title: (i) => labels[i[0].dataIndex] } } },
      },
    });

    /* --- Linea: vittorie accumulate partita dopo partita --- */
    const running = {};
    played.forEach((s) => (running[s.id] = [0]));
    state.matches.forEach((m) => {
      played.forEach((s) => {
        const prev = running[s.id][running[s.id].length - 1];
        running[s.id].push(prev + (m.winner === s.id ? 1 : 0));
      });
    });

    const lineData = {
      labels: state.matches.map((_, i) => i + 1).reduce((acc, n) => (acc.push(n), acc), [0]),
      datasets: played.map((s) => ({
        label: s.id,
        data: running[s.id],
        borderColor: TEAM_COLOR[s.id],
        backgroundColor: TEAM_COLOR[s.id] + "22",
        borderWidth: 2.5,
        tension: 0.35,
        pointRadius: 0,
        pointHoverRadius: 5,
        fill: false,
      })),
    };
    if (charts.line) { charts.line.data = lineData; charts.line.update(); }
    else charts.line = new Chart($("#chart-line"), {
      type: "line",
      data: lineData,
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 1100, easing: "easeOutQuart" },
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { title: { display: true, text: "Partita numero" }, grid: { display: false }, ticks: { maxTicksLimit: 12 } },
          y: { beginAtZero: true, grid: { color: th.grid }, ticks: { precision: 0 } },
        },
        plugins: { legend: { labels: { usePointStyle: true, boxWidth: 8, padding: 14 } }, tooltip: { ...tooltip, displayColors: true } },
      },
    });
  }

  function destroyCharts() {
    Object.keys(charts).forEach((k) => { if (charts[k]) { charts[k].destroy(); charts[k] = null; } });
  }

  /* ============================ 14. Tema e suoni ============================ */

  function applyTheme() {
    const dark = state.settings.theme === "dark";
    document.documentElement.dataset.theme = state.settings.theme;
    $("#theme-toggle").innerHTML = `<i class="fa-solid fa-${dark ? "moon" : "sun"}"></i>`;
    $("#theme-switch").checked = dark;
    destroyCharts();
    renderCharts(computeStats());
  }

  function applySound() {
    const on = state.settings.sound;
    $("#sound-toggle").innerHTML = `<i class="fa-solid fa-volume-${on ? "high" : "xmark"}"></i>`;
    $("#sound-toggle").classList.toggle("is-off", !on);
    $("#sound-toggle").setAttribute("aria-pressed", String(on));
    $("#sound-switch").checked = on;
  }

  function setTheme(theme) { state.settings.theme = theme; save(); applyTheme(); }
  function setSound(on) { state.settings.sound = on; save(); applySound(); if (on) Sound.click(); }

  $("#theme-toggle").addEventListener("click", () => setTheme(state.settings.theme === "dark" ? "light" : "dark"));
  $("#theme-switch").addEventListener("change", (e) => setTheme(e.target.checked ? "dark" : "light"));
  $("#sound-toggle").addEventListener("click", () => setSound(!state.settings.sound));
  $("#sound-switch").addEventListener("change", (e) => setSound(e.target.checked));

  /* ============================ 15. Esporta, importa, azzera ============================ */

  $("#export").addEventListener("click", () => {
    Sound.click();
    const payload = JSON.stringify({ app: "biliardino-tracker", version: 1, ...state }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = URL.createObjectURL(blob);
    a.download = `biliardino-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`Esportate ${plural(state.matches.length, "partita", "partite")}`, "fa-file-arrow-down");
  });

  $("#import-trigger").addEventListener("click", () => { Sound.click(); $("#import").click(); });

  $("#import").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const next = normalize(parsed);
      if (!next.matches.length && !(Array.isArray(parsed.matches) && parsed.matches.length === 0)) {
        throw new Error("nessuna partita valida");
      }
      state = next;
      save();
      Sync.push({ type: "clear" });
      if (state.matches.length) Sync.push({ type: "insert", rows: state.matches });
      applyTheme();
      applySound();
      picked = [];
      renderRod();
      renderAll();
      toast(`Importate ${plural(state.matches.length, "partita", "partite")}`, "fa-file-arrow-up");
    } catch {
      toast("Il file non contiene partite valide. Serve un JSON esportato da qui.", "fa-triangle-exclamation");
    }
    e.target.value = "";
  });

  $("#reset").addEventListener("click", () => {
    Sound.click();
    $("#reset-count").textContent = plural(state.matches.length, "partita", "partite");
    openModal("#modal-reset");
  });

  $("#reset-confirm").addEventListener("click", () => {
    const settings = state.settings;
    state = { ...defaultState(), settings };
    save();
    Sync.push({ type: "clear" });
    picked = [];
    closeModal("#modal-reset");
    destroyCharts();
    renderRod();
    renderAll();
    toast("Statistiche azzerate", "fa-trash-can");
  });

  /* ============================ 16. Navigazione ============================ */

  $$(".tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      Sound.click();
      $$(".tab").forEach((t) => t.classList.toggle("is-active", t === tab));
      $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${tab.dataset.view}`));
      if (tab.dataset.view === "stats") renderCharts(computeStats());
      if (tab.dataset.view === "ranking") renderRanking(computeStats());
      window.scrollTo({ top: 0, behavior: "smooth" });
    })
  );

  /* ============================ 17. Sincronizzazione ============================ */

  const Sync = window.BiliardinoSync || { init() {}, push() {}, enabled: false, room: "casa" };

  const SYNC_LABEL = {
    local: { icon: "fa-mobile-screen", text: "Solo questo dispositivo" },
    connecting: { icon: "fa-circle-notch fa-spin", text: "Connessione…" },
    synced: { icon: "fa-cloud-arrow-up", text: "Sincronizzato" },
    syncing: { icon: "fa-arrows-rotate fa-spin", text: "Invio in corso" },
    offline: { icon: "fa-cloud-slash", text: "Offline" },
  };

  function renderSyncStatus(st) {
    const el = $("#sync");
    const info = SYNC_LABEL[st.kind] || SYNC_LABEL.local;
    const pending = st.pending ? ` · ${st.pending} in attesa` : "";
    el.className = `sync sync--${st.kind}`;
    el.innerHTML = `<i class="fa-solid ${info.icon}"></i><span>${info.text}${pending}</span>`;
    el.title = Sync.enabled ? `Stanza "${Sync.room}"` : "Aggiungi le credenziali in config.js per sincronizzare i dispositivi";

    const detail = $("#sync-detail");
    if (detail) {
      detail.textContent = Sync.enabled
        ? `Stanza "${Sync.room}" · ${info.text.toLowerCase()}${pending}`
        : "Non configurata. Le partite restano su questo dispositivo.";
    }
  }

  /**
   * Arriva un elenco nuovo dal server: sostituisce il nostro.
   * Se nel frattempo un'altra squadra ha sbloccato un badge, lo festeggiamo
   * anche qui — ma non al primo caricamento, o partirebbero venti modali.
   */
  let firstSync = true;

  function onRemote(rows) {
    const before = computeStats();
    state.matches = rows;
    save();
    const after = computeStats();
    renderAll();

    if (!firstSync && !document.hidden && badgeQueue.length === 0) {
      if (queueNewBadges(before, after)) setTimeout(showNextBadge, 300);
    }
    firstSync = false;
  }

  /* ============================ 18. Avvio ============================ */

  function renderAll() {
    const stats = computeStats();
    renderDashboard(stats);
    renderRanking(stats);
    renderFeed();
    renderMatchup();
    if ($("#view-stats").classList.contains("is-active") || charts.pie) renderCharts(stats);
  }

  applyTheme();
  applySound();
  renderRod();
  renderAll();
  Sync.init({ onRemote, onStatus: renderSyncStatus });
})();
