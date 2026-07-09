/* =====================================================================
   BILIARDINO TRACKER — config.js

   Compila questi tre valori per sincronizzare pc e telefono.
   Lasciali vuoti e l'app funziona lo stesso, ma solo su questo dispositivo.

   Dove trovare i valori: Supabase → il tuo progetto → Settings → API.
   Istruzioni complete in README.md.
   ===================================================================== */

window.BILIARDINO_CONFIG = {
  // Esempio: "https://abcdefgh.supabase.co"
  supabaseUrl: "https://ywslxlgqudpqmqewxfzb.supabase.co",

  // La chiave "anon public". Finisce nel codice della pagina: è normale,
  // è pensata per stare lì. Non usare mai la chiave "service_role".
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl3c2x4bGdxdWRwcW1xZXd4ZnpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1NjA0MDgsImV4cCI6MjA5OTEzNjQwOH0.Cj3DE-EGCKBrBJ5nDhGjQzFer73sb8qGLf3rKeH4ZXM",

  // Il nome della stanza. Tutti i dispositivi con la stessa stanza
  // vedono le stesse partite. Cambialo se vuoi due tornei separati.
  room: "casa",
};
