# Security Review & QA Audit — Emergency Operations

| Campo | Dettaglio |
| :--- | :--- |
| **Progetto** | Emergency Operations — Territorio Sicuro Consorzio |
| **Team** | Team 3 |
| **Ruoli coinvolti** | Persona 1 (Frontend & UI Security) · Persona 2 (Backend Auth & RBAC) · Persona 3 (Infra, Secret & Architettura) · Persona 4 (QA & Security Review) |
| **Data** | 30/11/2026 |
| **Versione** | v1.1 |

---

## 1. Checklist di Sicurezza (7 Voci)

| # | Controllo di Sicurezza | Esito | Evidenze e Riscontri nel Repository |
| :- | :--- | :---: | :--- |
| **1** | **Autenticazione e gestione token JWT** | **OK** | `POST /api/auth/login` (`src/auth.js`) verifica le credenziali su PostgreSQL usando `bcryptjs` (con `HASH_FITTIZIO` anti-timing enumeration), valida il tipo stringa degli input e firma un JWT `HS256` con scadenza (`JWT_EXPIRES_IN`, default `24h`). Il middleware `autentica` (`src/middleware/auth.js`) restituisce `401 Unauthorized` su header `Authorization: Bearer` assente, malformato o scaduto. *Nota client:* `public/app.js` salva il token in `localStorage` (`eo_auth_session`) e lo allega automaticamente tramite `apiFetch()`. |
| **2** | **Autorizzazione RBAC e isolamento dati (Scope)** | **OK** | Il middleware `autorizza(...ruoliAmmessi)` (`src/middleware/auth.js`) applica i 5 ruoli (`segnalatore`, `operatore_centrale`, `squadra`, `responsabile`, `amministratore`) restituendo `403 Forbidden` se non autorizzati. `filtroVisibilita()` e `verificaAccessoSegnalazione()` (`src/segnalazioni.js`) limitano il `segnalatore` alle sole segnalazioni create (`s.id_utente = $1`) e la `squadra` ai soli interventi assegnati personalmente o alla propria squadra, estendendo il blocco `403` anche a note e storico (`C6`). `id_utente` viene sempre estratto da `req.utente.id` e mai dal body. |
| **3** | **Validazione input e integrità macchina a stati** | **OK** | `PATCH /segnalazioni/:id/stato` valida la sequenza lineare `ricevuta → valutata → assegnata → in_intervento → risolta → chiusa` con transazione `BEGIN ... FOR UPDATE` e `ROLLBACK` su errore (`400 Bad Request`). Aggiunti controlli applicativi espliciti su `POST /api/auth/login` (`username` e `password` stringhe non vuote), `POST /segnalazioni` (`titolo` stringa non vuota, `id_area` intero positivo) e `POST /:id/note` (`testo` stringa non vuota), risolvendo `C3` e `C4`. |
| **4** | **Audit segreti in codice, configurazioni e Git** | **Attenzione** (`C1`) | Nessuna password applicativa hardcoded in `src/auth.js` nello stato attuale. Tuttavia, `.gitignore` include l'eccezione `!config/dev.env` e `!config/test.env`, che espongono nel repository `POSTGRES_PASSWORD=lab123` e i valori `JWT_SECRET` di sviluppo/test. Inoltre `db/schema.sql` documenta in chiaro la password degli utenti di test (`Password123!`). |
| **5** | **Configurazioni Docker/K8s e dipendenze (`npm audit`)** | **OK** (con note) | `dockerfile` utilizza `node:22-alpine`, installa solo dipendenze di produzione (`npm ci --omit=dev`) ed esegue il processo con utente non privilegiato (`USER node`). `k8s/secret-example.yaml` contiene solo segnaposto (`cambiami-in-produzione`). `src/server.js` blocca l'avvio (*fail-fast*, exit code `1`) se manca una delle variabili `REQUIRED_ENV`. *Nota:* eseguire `npm audit --audit-level=moderate` sul `package-lock.json` locale per verificare eventuali advisory sulle dipendenze (`express@^5.3.0`, `pg@^8.23.1`, `jsonwebtoken@^9.0.2`, `bcryptjs@^3.0.2`). |
| **6** | **Protezione XSS lato client, UI Security e fuga di dati sensibili** | **OK** | In `public/app.js` è definita la funzione `escapeHtml()`, applicata a tutti i campi dinamici renderizzati nelle tabelle e nei menu (`titolo`, `descrizione`, `indirizzo`, `priorita`, `stato`, `squadra_assegnata`, `utente_assegnato`, `username`, `email`, `ruolo`). I form riservati (`#card-nuova-segnalazione`, `#card-gestione-utenti`) sono nascosti di default (`.hidden`) e mostrati solo ai ruoli autorizzati; `apiFetch()` gestisce centralmente `401` e `403` (`C7`). Lato backend, `password_hash` non viene mai incluso nei payload JWT né nelle risposte JSON (`/api/auth/login`, `/utenti`) ed è stato disabilitato `X-Powered-By`. |
| **7** | **Gestione errori HTTP, logging e suite di test** | **OK** (con note `C5`) | `gestisciErrore()` in `src/segnalazioni.js` mappa i codici PostgreSQL (`23514`, `23503`, `23502`, `22P02` → `400`) evitando di esporre messaggi interni del DB. Aggiunto middleware globale di gestione errori JSON in `src/server.js` per intercettare JSON malformati (`400`) ed eccezioni impreviste (`500`) senza esporre stack trace (`C2`), ed eliminate le route duplicate in `src/segnalazioni.js` (`C3`). Resta aperto l'allineamento dello script `npm test` in `package.json` (`C5`). |

---

## 2. Esito Audit Infrastrutturale e Segreti (Persona 3 · Voci #4 e #5)

- **File di ambiente e `.gitignore`:**
  - `.env` e `.env.local` sono correttamente esclusi dal tracciamento Git.
  - `config/dev.env` e `config/test.env` sono tracciati per scelta progettuale (documentata in `docs/configuration.md`), ma contengono `POSTGRES_PASSWORD=lab123` e chiavi `JWT_SECRET` fisse. In ambienti condivisi o di staging/produzione occorre assicurarsi che non vengano mai riutilizzati.
- **Container e Kubernetes (`dockerfile`, `docker-compose.yml`, `k8s/`):**
  - Immagine applicativa eseguita senza privilegi di root (`USER node`).
  - `k8s/deployment-backend.yaml` e `k8s/deployment-db.yaml` separano correttamente configurazioni non sensibili (`ConfigMap` `backend-config`) e credenziali (`Secret` `backend-secret`).
  - **Nota configurazione K8s:** `k8s/configmap.yaml`, `k8s/configmap-dev.yaml` e `k8s/configmap-test.yaml` condividono lo stesso `metadata.name: backend-config` senza `namespace` esplicito; applicarli sullo stesso cluster/namespace sovrascrive l'ambiente precedente.
  - **Nota DB K8s:** `k8s/deployment-db.yaml` non monta ancora un `PersistentVolumeClaim` né lo script `db/schema.sql`.
- **Verifica manuale consigliata da terminale (Persona 3 & Persona 4):**
  ```bash
  git log -p -S "password" --all
  git log -p -S "secret" --all
  npm audit --audit-level=moderate
  ```

---

## 3. Criticità Rilevate e Correzioni Applicate

### C1 — Credenziali di laboratorio e JWT secret tracciati in `config/dev.env` e `config/test.env`
- **Severità:** Media
- **Ambito:** Infrastruttura & Configurazione (Persona 3 · Voce #4)
- **Dove:** `.gitignore` (righe 8–9), `config/dev.env` (righe 6, 9), `config/test.env` (righe 6, 10)
- **Descrizione:** L'eccezione `!config/dev.env` e `!config/test.env` nel `.gitignore` espone nella repository Git la password del database (`lab123`) e le chiavi `JWT_SECRET` di sviluppo e test. Se un ambiente di pre-produzione usasse quei file senza override, i token JWT potrebbero essere forgiati.
- **Rimedio proposto:** Rimuovere `POSTGRES_PASSWORD` e `JWT_SECRET` dai file tracciati `config/*.env` (o sostituirli con segnaposto) ed esternalizzare i valori sensibili esclusivamente nel file locale `.env` non tracciato e nei `Secret` di Kubernetes.
- **Corretta:** No *(documentata come eccezione per ambiente di test)*

---

### C2 — Assenza di middleware globale di gestione errori JSON in Express
- **Severità:** Media
- **Ambito:** Backend & API Security (Persona 2 & Persona 4 · Voce #3 / #7)
- **Dove:** `src/server.js` (righe 15–62)
- **Descrizione:** `src/server.js` registrava `app.use(express.json())` senza un middleware finale `(err, req, res, next)`. Inviando un payload JSON sintatticamente malformato (es. `{"stato": ` con header `Content-Type: application/json`) o in caso di eccezione imprevista fuori dai blocchi `try/catch`, Express restituiva la risposta HTML predefinita (con dettagli tecnici/stack trace) invece di un errore JSON pulito.
- **Rimedio applicato:** Aggiunto in fondo alle rotte di `src/server.js` un error handler centralizzato che intercetta `err.type === 'entity.parse.failed'` / `SyntaxError` restituendo `400 { errore: 'JSON non valido nel corpo della richiesta' }` e logga lato server gli altri errori restituendo `500 { errore: 'Errore interno del server' }`. Disabilitato inoltre l'header `X-Powered-By` (`app.disable('x-powered-by')`) e fissato un limite massimo al body JSON (`100kb`).
- **Corretta:** **Sì**

---

### C3 — Route duplicate e query con colonna inesistente in `src/segnalazioni.js`
- **Severità:** Media
- **Ambito:** Backend & Manutenibilità (Persona 2 & Persona 4 · Voce #3 / #7)
- **Dove:** `src/segnalazioni.js` (vecchie righe 420–606, duplicate rispetto alle righe 250–294)
- **Descrizione:** In fondo a `src/segnalazioni.js` erano rimaste due definizioni duplicate di `POST /:id/note` e `GET /:id/note` (residue di un merge precedente). Sebbene Express eseguisse le prime dichiarate, le definizioni duplicate leggevano `req.body.id_utente` invece del token JWT e interrogavano la colonna inesistente `n.data_creazione` (che causava un errore SQL `42703` / `500` se raggiunte).
- **Rimedio applicato:** Eliminati completamente i blocchi duplicati in fondo a `src/segnalazioni.js`, mantenendo esclusivamente gli endpoint protetti che estraggono l'autore dal token JWT (`req.utente.id`).
- **Corretta:** **Sì**

---

### C4 — Validazione input applicativa incompleta su login, segnalazioni e note
- **Severità:** Bassa / Media
- **Ambito:** Validazione Input (Persona 1, Persona 2 & Persona 4 · Voce #3)
- **Dove:** `src/auth.js`, `src/segnalazioni.js`, `public/app.js`
- **Descrizione:** In `POST /segnalazioni` veniva verificata solo la presenza truthy di `titolo` e `id_area` (`if (!titolo || !id_area)`). Valori come `titolo` composto da soli spazi (`"   "`), tipi non stringa (`123` o oggetti JSON), o `id_area` non numerici venivano demandati interamente ai vincoli del database PostgreSQL. Analoga mancanza di controlli stretti su tipo stringa era presente in `POST /api/auth/login` e nel form di login lato client.
- **Rimedio applicato:** Validati esplicitamente tipo e formato di `titolo` (`typeof titolo === 'string' && titolo.trim().length > 0`) e `id_area` (`Number.isInteger(idAreaNum) && idAreaNum > 0`) prima di eseguire la `INSERT` in `src/segnalazioni.js`, applicato il controllo `typeof ... === 'string'` su `username`, `password` (`src/auth.js`) e `testo` (`POST /:id/note`), e aggiunta la validazione preventiva dei campi vuoti in `handleLoginSubmit()` (`public/app.js`).
- **Corretta:** **Sì**

---

### C5 — CORS aperto (`*`) nei file di ambiente e disallineamento script `npm test`
- **Severità:** Bassa
- **Ambito:** Configurazione & QA (Persona 3 & Persona 4 · Voce #5 / #7)
- **Dove:** `config/dev.env` (riga 7), `config/test.env` (riga 7), `package.json` (riga 12)
- **Descrizione:**
  1. `CORS_ORIGIN=*` è impostato sia in `dev.env` che in `test.env` (e come fallback in `src/server.js`), permettendo richieste cross-origin da qualsiasi dominio.
  2. In `package.json` lo script `"test": "node --test tests/*.test.js"` non trova alcun file perché i test con runner nativo Node si trovano in `tests/unit/*.test.js` e `tests/integration/*.test.js` (mentre `tests/tests/segnalazioni.test.js` usa la sintassi Jest).
- **Rimedio proposto:** Restringere `CORS_ORIGIN` all'origine esplicita del frontend in `test.env` e aggiornare `"test"` in `package.json` a `"node --test tests/unit/*.test.js tests/integration/*.test.js"`.
- **Corretta:** No *(in attesa di allineamento configurazione)*

---

### C6 — Mancato controllo di visibilità (IDOR / 403) su note e storico di una segnalazione
- **Severità:** Alta
- **Ambito:** Backend Auth & RBAC (Persona 2 · Voce #2)
- **Dove:** `src/segnalazioni.js` (`GET /:id`, `GET /:id/note`, `POST /:id/note`, `GET /:id/storico`)
- **Descrizione:** Mentre `GET /segnalazioni/:id` verificava `filtroVisibilita()`, gli endpoint delle note e dello storico non controllavano se l'utente autenticato avesse effettivamente accesso a quella specifica segnalazione. Un utente con ruolo `segnalatore` o `squadra` poteva quindi leggere o aggiungere note e consultare lo storico di segnalazioni altrui cambiando semplicemente l'ID nell'URL (vulnerabilità IDOR).
- **Rimedio applicato:** Estratta la funzione condivisa `verificaAccessoSegnalazione(idSegnalazione, req.utente)` che verifica prima l'esistenza del record (`404`) e poi l'appartenenza allo scope del ruolo (`403 Forbidden`), applicandola in modo uniforme a `GET /:id`, `GET /:id/note`, `POST /:id/note` e `GET /:id/storico`.
- **Corretta:** **Sì**

---

### C7 — Protezione UI basata sui ruoli e gestione centralizzata degli errori `401`/`403` lato client
- **Severità:** Media
- **Ambito:** Frontend & UI Security (Persona 1 · Voce #1 / #2 / #6)
- **Dove:** `public/index.html`, `public/app.js` (`AuthManager.render()`, `apiFetch()`)
- **Descrizione:** Esporre form operativi (creazione segnalazioni, gestione utenti) a utenti ospiti o non abilitati induce tentativi non autorizzati e confonde l'operatività; inoltre ogni chiamata `fetch` rischiava di gestire in modo incoerente la scadenza del token (`401`) o il diniego RBAC (`403`).
- **Rimedio applicato:** Impostata la classe `hidden` di default su `#card-nuova-segnalazione` e `#card-gestione-utenti` in `public/index.html`, abilitandole dinamicamente in `AuthManager.render()` solo per i ruoli autorizzati (`ROLE_PERMISSIONS`). Centralizzata in `apiFetch()` l'iniezione dell'header `Authorization: Bearer` e l'intercettazione automatica degli stati `401` (pulizia sessione e apertura modale di login) e `403` (visualizzazione banner di avviso `#rbac-alert`).
- **Corretta:** **Sì**

---

## 4. Riepilogo Difese Applicative (Persona 1 e Persona 2)

### 4.1 Frontend & UI Security (Persona 1 — `public/index.html`, `public/app.js`)
- **Visibilità condizionale dei componenti:** gli utenti ospiti vedono solo la vista informativa e il pulsante di accesso; il form di inserimento segnalazioni è visibile esclusivamente a `segnalatore`, `operatore_centrale` e `amministratore`, mentre l'area utenti è riservata ad `amministratore`.
- **Gestione centralizzata errori HTTP (`apiFetch`):** tutte le chiamate alle API passano da `apiFetch()`, che gestisce in un unico punto la scadenza della sessione (`401 Unauthorized`) e i blocchi di permesso (`403 Forbidden`).
- **Protezione XSS e dati sensibili:** tutti i campi testuali provenienti dal backend vengono sanitizzati tramite `escapeHtml()` prima del rendering nel DOM; nessuna password o hash viene mai memorizzato o mostrato nel client. *(Nota residua: il token JWT è salvato in `localStorage` sotto `eo_auth_session`).*

### 4.2 Backend Auth, RBAC & Data Isolation (Persona 2 — `src/auth.js`, `src/segnalazioni.js`, `src/server.js`)
- **Accesso senza token (`401`):** tutte le rotte sotto `/segnalazioni` (eccetto `GET /segnalazioni/stati`), `/utenti`, `/squadre` e `/api/auth/me` sono protette dal middleware `autentica` e restituiscono `401` se il token manca o non è valido.
- **Accesso con ruoli non autorizzati o fuori scope (`403`):** le restrizioni RBAC su creazione segnalazioni, cambio stato (`STATI_PER_RUOLO`), assegnazione (`POST /:id/assegna`) e gestione utenti (`/utenti`) sono applicate lato server. Anche passando un `id_utente` arbitrario nel body di `POST /segnalazioni` o `POST /:id/note`, il backend lo ignora e utilizza `req.utente.id` dal token JWT verificato; inoltre `verificaAccessoSegnalazione()` impedisce l'accesso trasversale (`403`) a note e storico di segnalazioni altrui.

---

## 5. Registro Verifiche Pratiche e Test di Regressione

Per verificare tutte le protezioni implementate (Persona 1, 2, 3 e 4) con il server avviato:

```bash
# 1. Tentativo accesso senza token -> atteso 401 Unauthorized
curl -i http://localhost:3000/segnalazioni

# 2. Tentativo accesso risorsa admin con ruolo segnalatore -> atteso 403 Forbidden
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"aneri","password":"Password123!"}' | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).token)")
curl -i -H "Authorization: Bearer $TOKEN" http://localhost:3000/utenti

# 3. Tentativo IDOR su note di una segnalazione non propria -> atteso 403 Forbidden
curl -i -H "Authorization: Bearer $TOKEN" http://localhost:3000/segnalazioni/1/note

# 4. Invio input non valido (titolo vuoto / id_area non intero) -> atteso 400 Bad Request
curl -i -X POST http://localhost:3000/segnalazioni \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"titolo":"   ","id_area":"abc"}'

# 5. Invio JSON malformato -> atteso 400 Bad Request (risposta JSON pulita, no stack trace)
curl -i -X POST http://localhost:3000/segnalazioni \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"titolo": '

# 6. Esecuzione suite completa dei test Node
node --test tests/unit/*.test.js tests/integration/*.test.js
```

| Criticità | Ambito | Stato | Esito verifica |
| :--- | :--- | :---: | :--- |
| **C1** (Segreti in `config/*.env`) | Persona 3 | Aperta | Eccezione di laboratorio documentata |
| **C2** (Error handler JSON globale) | Persona 2 / 4 | **Corretta** | JSON malformato restituisce `400` JSON pulito, no stack trace |
| **C3** (Route note duplicate in `src/segnalazioni.js`) | Persona 2 / 4 | **Corretta** | Rimosse definizioni duplicate non protette |
| **C4** (Validazione input `auth.js`, `segnalazioni.js`, `app.js`) | Persona 1 / 2 / 4 | **Corretta** | Controlli stretti su stringhe non vuote e `id_area` intero positivo |
| **C5** (`CORS_ORIGIN` & script `npm test`) | Persona 3 / 4 | Aperta | Da allineare in configurazione |
| **C6** (IDOR/403 su note e storico in `src/segnalazioni.js`) | Persona 2 | **Corretta** | `verificaAccessoSegnalazione()` restituisce `403` fuori scope |
| **C7** (Visibilità UI per ruolo e `apiFetch` `401`/`403`) | Persona 1 | **Corretta** | Form nascosti di default e gestione centralizzata `401`/`403` |