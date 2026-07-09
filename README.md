# Biliardino Tracker

Classifica, badge e statistiche per le partite a biliardino fra Samuele, Bruno, Stefano e Manuel.

Sito statico: HTML, CSS e JavaScript vanilla. Nessuna build, nessun server da far girare.

---

## Farlo funzionare subito

Apri `index.html` nel browser. Funziona, ma le partite restano su quel dispositivo.

## Farlo funzionare su pc e telefono

Servono cinque minuti e un account Supabase gratuito.

**1. Crea il progetto**
Vai su supabase.com, crea un progetto. Scegli la regione più vicina (Frankfurt).

**2. Crea la tabella**
Nel progetto: `SQL Editor` → `New query` → incolla il contenuto di `supabase-schema.sql` → `Run`.

**3. Copia le credenziali**
`Project Settings` → `API`. Ti servono:
- **Project URL** (tipo `https://abcdefgh.supabase.co`)
- **anon public** key

La chiave `anon` finisce nel codice della pagina, ed è normale: è progettata per essere pubblica. Non copiare mai la chiave `service_role`.

**4. Compila `config.js`**

```js
window.BILIARDINO_CONFIG = {
  supabaseUrl: "https://abcdefgh.supabase.co",
  supabaseAnonKey: "eyJhbGciOi...",
  room: "casa",
};
```

**5. Metti il sito online**
Trascina la cartella su Netlify Drop, oppure `vercel deploy`, oppure GitHub Pages. Serve un URL raggiungibile dal telefono.

Apri lo stesso indirizzo sul pc e sul telefono. In alto a destra deve comparire **Sincronizzato**. Registra una vittoria da una parte: compare dall'altra senza ricaricare.

---

## Come funziona la sincronizzazione

Nel database vive solo l'elenco delle partite. Vittorie, sconfitte, serie, badge e classifica vengono ricalcolati dai dispositivi a partire da quell'elenco.

Questo risolve gratis il problema più fastidioso della sincronizzazione. Se salvassimo i contatori, due dispositivi che scrivono insieme si sovrascriverebbero: uno dei due incrementi sparirebbe. Salvando invece le partite come righe separate, ognuna con il proprio `id`, ogni dispositivo aggiunge la sua riga e nessuno cancella quella dell'altro.

Tre regole nel codice (`sync.js`):

1. **Il server ha ragione.** Ogni notifica realtime fa riscaricare l'elenco completo.
2. **Le modifiche locali compaiono subito** e finiscono in una coda salvata sul dispositivo. Se registri una vittoria in cantina senza campo, resta in coda e parte da sola appena torni online.
3. **Non si scarica mai con la coda piena**, altrimenti il server cancellerebbe le partite che non ha ancora ricevuto.

L'indicatore in alto dice sempre a che punto siamo: *Sincronizzato*, *Invio in corso · 3 in attesa*, *Offline*.

---

## Stanze

`room` in `config.js` separa i dati. Stessa stanza su due dispositivi = stesse partite. Stanza diversa = torneo diverso, stesso database.

## Attenzione

`Azzera le statistiche` cancella le partite **su tutti i dispositivi collegati**, non solo su quello che preme il pulsante. Stessa cosa per l'import di un JSON: sostituisce ovunque. Esporta prima.

---

## File

| File | Cosa fa |
|---|---|
| `index.html` | Struttura |
| `style.css` | Tema, animazioni, responsive |
| `script.js` | Statistiche, badge, classifica, grafici |
| `sync.js` | Coda offline e realtime |
| `config.js` | Credenziali e nome stanza |
| `supabase-schema.sql` | Tabella e policy |
