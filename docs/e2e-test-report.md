# Report Integrazione End-to-End Multi-Ambiente (Passo 3)

**Responsabile:** Gabriel Ignat (End-to-End Integration & Deployment Lead)  
**Data:** 04/11/2026 · **Aggiornato:** 10/12/2026 (aggiunto il login nel test)

## 1. Esecuzione con la stessa immagine nei due ambienti

L'immagine container `localhost:32000/emergency-operations-backend:1.0.0` viene eseguita senza alcuna modifica al codice sorgente iniettando alternativamente i file di configurazione `config/dev.env` e `config/test.env` (in `docker-compose.yml` il file si sceglie con la variabile `ENV_FILE`, default `config/dev.env`).

### Avvio in ambiente DEV (`config/dev.env`, porta 3000)
```bash
ENV_FILE=config/dev.env PORT=3000 docker compose up -d
node tests/e2e-multi-env.js
```

### Avvio in ambiente TEST (`config/test.env`, porta 3000)
```bash
docker compose down
ENV_FILE=config/test.env PORT=3000 docker compose up -d
node tests/e2e-multi-env.js
```

I due ambienti si distinguono per `NODE_ENV` (`development` / `test`) e per `JWT_SECRET`; la risposta di `/health` riporta l'ambiente attivo. La diagnosi del guasto in TEST (porta 8080 contro 3000) è in `docs/configuration.md`.

## 2. Cosa controlla lo script `tests/e2e-multi-env.js`

| Passo | Chiamata | Messaggio stampato se va bene |
|---|---|---|
| 1 | `GET /` | `[OK] 1. Frontend statico servito correttamente (HTTP 200)` |
| 2 | `GET /health` | `[OK] 2. Backend -> Database connesso (env: …, CORS: …)` |
| 2b | `POST /api/auth/login` come `admin` | `[OK] 2b. Login riuscito, token JWT ricevuto` |
| 3 | `POST /segnalazioni` con il token | `[OK] 3. Creazione segnalazione su DB riuscita (ID: …)` |
| 4 | `GET /segnalazioni` con il token | `[OK] 4. Lettura segnalazioni da DB riuscita (Totale record: …)` |
| 5 | `PATCH /segnalazioni/:id/stato` con il token | `[OK] 5. Aggiornamento stato segnalazione ID … completato` |

Alla fine stampa `=== TUTTI I TEST END-TO-END SONO PASSATI CON SUCCESSO ===`; se un passo fallisce, lo script si ferma con un errore. Il passo 2b è stato aggiunto quando le rotte di `/segnalazioni` sono diventate protette dal login (PR #65).

---

# Report di Test API - Segnalazioni (Passo 4)
**Ruolo:** AI Test Engineer (Ignat)

## 1. Esecuzione Test
La suite di test per la feature "Segnalazioni" è stata generata tramite AI (usando Jest e Supertest) ed eseguita con successo. Tutti i test implementati sono passati (6/6).

## 2. Tabella dei Test (Tenuti vs Scartati)

### ✅ Test Tenuti (Implementati nel codice)
| Nome del Test | Categoria | Motivazione |
| :--- | :--- | :--- |
| **Creazione segnalazione valida (HTTP 201)** | Happy Path | Verifica il core business logic dell'inserimento dei dati obbligatori nel DB. |
| **Recupero lista segnalazioni (HTTP 200)** | Happy Path | Conferma che l'endpoint di lettura generale risponda correttamente e restituisca un array. |
| **Avanzamento stato valido (ricevuta -> valutata)** | Happy Path | Assicura che la macchina a stati definita nel backend accetti le transizioni consentite. |
| **Creazione senza campi obbligatori (HTTP 400)** | Caso Negativo | Previene crash del database e garantisce che l'API restituisca un errore strutturato se il body è incompleto. |
| **Transizione stato non consentita (HTTP 400)** | Caso Negativo | Verifica la solidità del validatore interno, impedendo salti di stato anomali (es. `ricevuta` -> `risolta`). |
| **Ricerca segnalazione inesistente (HTTP 404)** | Edge Case | Gestisce correttamente le richieste verso risorse non presenti nel database, evitando errori 500. |

### ❌ Test Scartati (Non implementati)
| Nome del Test | Categoria | Motivazione |
| :--- | :--- | :--- |
| **Iniezione SQL nei parametri (SQL Injection)** | Sicurezza | Scartato. La libreria `pg` unita all'uso esclusivo di parametri posizionali (`$1, $2`) nel modulo `db.js` rende i test di SQL injection ridondanti a questo livello, in quanto sanitizzati nativamente dal driver. |
| **Test di carico / Stress Test (es. 10k req/sec)** | Stress | Scartato. Fuori scopo per una suite di test di integrazione dell'API tramite Supertest. Richiederebbe strumenti esterni (es. k6, JMeter) e appesantirebbe inutilmente la pipeline. |
| **Autenticazione / Autorizzazione utente** | Security | **Scartato nella prima bozza**, perché il sistema JWT non era ancora implementato e l'analisi poteva usare solo il codice disponibile in quel momento. L'attuale login e il relativo RBAC sono documentati in `docs/autenticazione-permessi.md`. |

> **Nota storica (aggiornamento 10/12/2026):** questa suite è la bozza originale in Jest/Supertest, conservata nel repository come `tests/tests/segnalazioni.test.js`. Non fa parte dello script `npm test` né delle suite Node attualmente mantenute; inoltre usa chiamate e dati anteriori all'introduzione dell'autenticazione JWT. Il limite sull'`id_utente` passato nel body è stato risolto: l'identità viene ora presa dal token. Le suite attuali sono descritte in `docs/test-plan.md`.
