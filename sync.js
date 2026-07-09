/* =====================================================================
   BILIARDINO TRACKER — sync.js

   Tiene allineati i dispositivi. Tre regole che spiegano tutto il file:

   1. Il server è la verità. Ogni cambiamento remoto fa scaricare di nuovo
      l'elenco completo delle partite. Sono poche centinaia di righe: costa
      niente ed elimina un'intera categoria di bug di merge.

   2. Le modifiche locali sono ottimistiche. Compaiono subito sullo schermo
      e finiscono in una coda ("outbox") salvata su questo dispositivo.
      Se salta la rete restano lì e partono da sole quando torna.

   3. Non si scarica mai con la coda piena. Altrimenti il server cancellerebbe
      le partite appena inserite che non ha ancora ricevuto.

   Senza credenziali in config.js tutto questo resta spento e l'app lavora
   in locale come prima.
   ===================================================================== */

window.BiliardinoSync = (() => {
  "use strict";

  const OUTBOX_KEY = "biliardino-outbox-v1";
  const POLL_MS = 20000;   // rete di sicurezza se il websocket cade
  const CHUNK = 400;       // righe per singola insert

  const cfg = window.BILIARDINO_CONFIG || {};
  const room = cfg.room || "casa";
  const enabled = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);

  let sb = null;
  let hooks = {};
  let online = navigator.onLine;
  let flushing = false;
  let pullTimer = null;
  let connected = false;

  /* ---------------------------- Coda offline ---------------------------- */

  const loadOutbox = () => {
    try { return JSON.parse(localStorage.getItem(OUTBOX_KEY)) || []; } catch { return []; }
  };
  const saveOutbox = () => {
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox)); } catch { /* niente storage: la coda vive in memoria */ }
  };
  let outbox = loadOutbox();

  /* ---------------------------- Stato mostrato all'utente ---------------------------- */

  function status() {
    if (!enabled) return { kind: "local", pending: 0 };
    if (!online) return { kind: "offline", pending: outbox.length };
    if (outbox.length || flushing) return { kind: "syncing", pending: outbox.length };
    if (!connected) return { kind: "connecting", pending: 0 };
    return { kind: "synced", pending: 0 };
  }
  const emit = () => hooks.onStatus && hooks.onStatus(status());

  /* ---------------------------- Lettura ---------------------------- */

  async function pull() {
    if (!enabled || !online) return;
    if (outbox.length || flushing) return; // regola 3
    const { data, error } = await sb
      .from("matches")
      .select("id,winner,loser,ts")
      .eq("room", room)
      .order("ts", { ascending: true });
    if (error || !data) return;
    hooks.onRemote &&
      hooks.onRemote(data.map((r) => ({ id: r.id, winner: r.winner, loser: r.loser, ts: Number(r.ts) })));
  }

  function schedulePull(delay = 200) {
    clearTimeout(pullTimer);
    pullTimer = setTimeout(pull, delay);
  }

  /* ---------------------------- Scrittura ---------------------------- */

  const chunks = (arr, size) => {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  };

  async function runOp(op) {
    if (op.type === "insert") {
      for (const part of chunks(op.rows, CHUNK)) {
        const rows = part.map((r) => ({ id: r.id, winner: r.winner, loser: r.loser, ts: r.ts, room }));
        const { error } = await sb.from("matches").insert(rows);
        if (error) throw error;
      }
    } else if (op.type === "delete") {
      for (const part of chunks(op.ids, CHUNK)) {
        const { error } = await sb.from("matches").delete().in("id", part);
        if (error) throw error;
      }
    } else if (op.type === "clear") {
      const { error } = await sb.from("matches").delete().eq("room", room);
      if (error) throw error;
    }
  }

  async function flush() {
    if (!enabled || !online || flushing || !outbox.length) return;
    flushing = true;
    emit();
    try {
      while (outbox.length) {
        await runOp(outbox[0]);
        outbox.shift();
        saveOutbox();
      }
    } catch {
      /* La coda resta intatta: si riprova al prossimo evento o al polling. */
    } finally {
      flushing = false;
      emit();
    }
    if (!outbox.length) await pull();
  }

  /** Accoda un'operazione e prova subito a mandarla. */
  function push(op) {
    if (!enabled) return;
    outbox.push(op);
    saveOutbox();
    emit();
    flush();
  }

  /* ---------------------------- Avvio ---------------------------- */

  function init(h) {
    hooks = h || {};
    if (!enabled) { emit(); return; }

    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 5 } },
    });

    sb.channel(`matches-${room}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches", filter: `room=eq.${room}` },
        () => schedulePull(150)
      )
      .subscribe((s) => {
        connected = s === "SUBSCRIBED";
        emit();
        if (connected) { flush(); schedulePull(0); }
      });

    window.addEventListener("online", () => { online = true; emit(); flush(); schedulePull(0); });
    window.addEventListener("offline", () => { online = false; emit(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { flush(); schedulePull(0); } });
    setInterval(() => { flush(); schedulePull(0); }, POLL_MS);

    emit();
    flush();
    pull();
  }

  return { init, push, pull, status, enabled, room };
})();
