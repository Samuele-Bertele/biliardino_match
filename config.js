/* =====================================================================
   BILIARDINO TRACKER — config.js

   Compila questi tre valori per sincronizzare pc e telefono.
   Lasciali vuoti e l'app funziona lo stesso, ma solo su questo dispositivo.

   Dove trovare i valori: Supabase → il tuo progetto → Settings → API.
   Istruzioni complete in README.md.
   ===================================================================== */

window.BILIARDINO_CONFIG = {
  // Esempio: "https://abcdefgh.supabase.co"
  supabaseUrl: "",

  // La chiave "anon public". Finisce nel codice della pagina: è normale,
  // è pensata per stare lì. Non usare mai la chiave "service_role".
  supabaseAnonKey: "",

  // Il nome della stanza. Tutti i dispositivi con la stessa stanza
  // vedono le stesse partite. Cambialo se vuoi due tornei separati.
  room: "casa",
};
