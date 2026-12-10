# Test plan — Emergency Operations

| Progetto | Team / cliente | Data | Versione |
|---|---|---|---|
| Emergency Operations | Team 3 / Territorio Sicuro Consorzio | 10/12/2026 | v1.0 |

## 1. Cosa copre questo piano

La prima versione (v0.1, 11/11/2026) copriva solo le note di intervento e le transizioni di stato.
Dopo il login con JWT, i permessi per ruolo e l'assegnazione dei compiti, il piano copre:

- note di intervento e transizioni di stato (casi originali 1–4);
- login, token JWT e permessi dei 5 ruoli (RBAC);
- assegnazione dei compiti a una squadra o a una persona;
- regressione del bug 500 su `PATCH /segnalazioni/:id/stato` (vedi `bug-report-01.md`);
- percorso completo end-to-end nei due ambienti DEV e TEST (vedi `docs/e2e-test-report.md`).

## 2. Le suite di test

| File | Tipo | N. test | Cosa verifica |
|---|---|---|---|
| `tests/unit/test-note.test.js` | unit | 4 | Validazione del contenuto di una nota (payload valido, utente mancante, testo vuoto, payload nullo) |
| `tests/integration/patch-stato.test.js` | integration | 6 (1 test con 5 sotto-test) | Transizioni di stato sul database reale: ammessa, non ammessa, 404, stato mancante |
| `tests/integration/test-bug-stato.test.js` | integration (regressione) | 1 | Il cambio di stato non restituisce più errore 500 |
| `tests/integration/auth-rbac.test.js` | integration | 20 | Login, token JWT, matrice dei permessi dei 5 ruoli, gestione utenti |
| `tests/integration/assegnazione.test.js` | integration | 13 | Assegnazione a squadra o persona, visibilità, riassegnazione, storico |
| `tests/e2e-multi-env.js` | end-to-end (script) | 5 passi | Frontend, health e database, login, creazione, lettura, cambio di stato |

Totale: **44 test** con `node:test` (4 unit + 40 integration), più lo script end-to-end.

## 3. Matrice requisito → caso di test → esito

| # | Requisito / vincolo | Caso di test | Input / precondizioni | Risultato atteso | Tipo | Esito |
|---|---|---|---|---|---|---|
| 1 | Inserimento nota valido | Happy path - creazione nota | Utente loggato, `testo` valido (l'autore è preso dal token) | 201 Created | integration (`auth-rbac`: tutti e 5 i ruoli) | passa |
| 2 | Testo / utente obbligatorio | Caso negativo - dati mancanti | Utente assente o `testo` vuoto/null | Validazione fallita (nell'API: 400) | unit | passa |
| 3 | Segnalazione esistente | Caso negativo - ID non trovato | `id` di segnalazione inesistente | 404 Not Found | integration (`patch-stato`) | passa |
| 4 | Transizione stato non valida | Caso negativo - stato errato | `ricevuta` → `chiusa` | 400 Bad Request | integration (`patch-stato`) | passa |
| 5 | Stato obbligatorio | Caso negativo - campo mancante | PATCH senza `stato` | 400 Bad Request | integration (`patch-stato`) | passa |
| 6 | Bug 500 corretto | Regressione | PATCH di uno stato ammesso | 200, nessun 500 | integration (`test-bug-stato`) | passa |
| 7 | Login | Credenziali giuste / sbagliate / mancanti | username o email + password | 200 con token; 401 con messaggio generico; 400 | integration (`auth-rbac`) | passa |
| 8 | Accesso protetto | Senza token o token falso | Nessun header `Authorization` o token inventato | 401 | integration (`auth-rbac`) | passa |
| 9 | Permessi per ruolo | Matrice RBAC | Ogni ruolo prova le azioni non sue | 403 per le azioni non permesse | integration (`auth-rbac`) | passa |
| 10 | Visibilità | Segnalatore e squadra | Liste viste da ruoli diversi | Il segnalatore vede le sue, la squadra solo quelle assegnate | integration (`auth-rbac`, `assegnazione`) | passa |
| 11 | Assegnazione | Squadra o persona | Segnalazione `valutata` | 201, stato `assegnata`, scritto nello storico | integration (`assegnazione`) | passa |
| 12 | Regole di assegnazione | Casi negativi | Segnalazione `ricevuta`; squadra e persona insieme; persona senza ruolo squadra; `assegnata` via PATCH | 400 | integration (`assegnazione`) | passa |
| 13 | Chiusura | La squadra non può chiudere | Squadra prova `chiusa` | 403; chiude l'operatore | integration (`assegnazione`) | passa |
| 14 | Funzionamento end-to-end | Percorso completo | Stack avviato con `config/dev.env` o `config/test.env` | 5 passi `[OK]` | e2e | passa |

## 4. Come eseguire i test

I test di integrazione chiamano l'API vera, quindi **backend e database devono essere accesi** (per esempio con `docker compose up -d`).

```bash
# tutti i test (unit + integration), uno alla volta perché usano lo stesso database
node --test --test-concurrency=1 tests/unit/*.test.js tests/integration/*.test.js

# solo una suite
node --test tests/integration/auth-rbac.test.js

# test end-to-end
node tests/e2e-multi-env.js
```

Per provare un altro indirizzo si usa la variabile `TEST_URL` (default `http://localhost:3000`); per lo script end-to-end si usano `PORT` o `BASE_URL`.

## 5. Limiti noti

- **`npm test` non trova i test:** lo script in `package.json` è `node --test tests/*.test.js`, ma i test sono nelle sottocartelle `tests/unit/` e `tests/integration/`. Finché lo script non viene corretto, usare il comando del punto 4 (criticità C5 in `security_review.md`).
- **Vecchio test Jest:** `tests/tests/segnalazioni.test.js` usa Jest e Supertest (in `devDependencies`), non viene eseguito da `node --test` ed è stato scritto prima del login; va rimosso o riscritto con `node:test`.
- **Test unit delle note:** il test unit controlla una copia della funzione di validazione dentro il file di test, non il codice di `src/segnalazioni.js`. Il comportamento reale dell'API sulle note è coperto dai test di integrazione.
- **Non coperti:** filtri di ricerca (RF3), foto, suggerimenti AI (non ancora sviluppati) e test di carico (RNF1).
