# Documentazione API — Emergency Operations

|  |  |
| :---- | :---- |
| **Progetto** | Emergency Operations — Territorio Sicuro Consorzio |
| **Team** | Team 3 |
| **Aggiornato al** | 10/12/2026 (stato di `main` dopo la PR #68) |
| **Versione** | v2.0 |

Questo documento descrive **tutti gli endpoint che il backend espone oggi** (`src/server.js`, `src/auth.js`, `src/segnalazioni.js`, `src/utenti.js`, `src/squadre.js`). Il file `openapi.yaml` contiene per ora solo una parte di questi endpoint (creazione, lettura e cambio stato delle segnalazioni, `/segnalazioni/stati`).

## Regole generali

- Formato: richieste e risposte in **JSON**. Il corpo della richiesta può essere al massimo **100 KB**; un JSON malformato risponde `400 { "errore": "JSON non valido nel corpo della richiesta" }`.
- Base URL in locale: `http://localhost:3000` (lo stesso server serve anche il frontend in `public/`).
- **Autenticazione**: tranne `/health`, `/segnalazioni/stati` e `/api/auth/login`, ogni endpoint richiede l'header
  `Authorization: Bearer <token>`, dove il token si ottiene con il login.
- **Errori**: gli endpoint delle segnalazioni, degli utenti e delle squadre rispondono con `{ "errore": "..." }`; il login risponde con `{ "success": false, "message": "..." }`.

| Codice | Quando |
| :---: | :---- |
| `400` | Dati mancanti o non validi, transizione di stato non ammessa, JSON non valido |
| `401` | Token mancante, non valido o scaduto; oppure credenziali di login sbagliate |
| `403` | Token valido ma il ruolo non ha il permesso, o la segnalazione non è visibile a quell'utente |
| `404` | Segnalazione non trovata |
| `409` | Username o email già registrati (creazione utente) |
| `500` | Errore interno: il messaggio è generico e non espone dettagli del database |

Errori del database tradotti in `400` (funzione `gestisciErrore`): `23514` valore non valido (stato, priorità o canale), `23503` utente, area o categoria inesistente, `23502` campo obbligatorio mancante, `22P02` formato dei dati non valido.

---

## Servizio

### GET /health
Controlla server e database (esegue `SELECT 1`). Pubblico, usato anche dalle probe di Kubernetes.

- `200 OK`
  ```json
  { "server": "ok", "database": "ok", "environment": "development", "corsOrigin": "*" }
  ```
- `500` se il database non risponde: `{ "server": "ok", "database": "non raggiungibile" }`

---

## Autenticazione

### POST /api/auth/login
Pubblico. Si può usare lo username oppure l'email.

Body:
```json
{ "username": "mrossi", "password": "Password123!" }
```

- `200 OK`
  ```json
  {
    "success": true,
    "message": "Login effettuato con successo",
    "token": "<JWT>",
    "user": { "id": 1, "username": "mrossi", "email": "mario.rossi@example.com", "nome_cognome": "Mario Rossi", "role": "operatore_centrale" }
  }
  ```
- `400` se username o password mancano o non sono testo.
- `401 { "success": false, "message": "Credenziali non valide" }` per utente inesistente, disattivato o password sbagliata (sempre lo stesso messaggio).

Il token è firmato con `JWT_SECRET` (algoritmo HS256), dura `JWT_EXPIRES_IN` (default `24h`) e contiene solo `id`, `email` e `ruolo`.

### GET /api/auth/me
Richiede il token. Restituisce i dati dell'utente collegato: `{ "id": 1, "email": "...", "ruolo": "operatore_centrale" }`.

---

## Segnalazioni

### GET /segnalazioni/stati
Pubblico. Restituisce gli stati e la macchina a stati usata dal backend:

```json
{
  "stati": ["ricevuta", "valutata", "assegnata", "in_intervento", "risolta", "chiusa"],
  "transizioni": {
    "ricevuta": ["valutata"],
    "valutata": ["assegnata"],
    "assegnata": ["in_intervento"],
    "in_intervento": ["risolta"],
    "risolta": ["chiusa"],
    "chiusa": []
  },
  "descrizione": "Sequenza consentita: ricevuta -> valutata -> assegnata -> in_intervento -> risolta -> chiusa"
}
```

La sequenza è **strettamente lineare**: non si torna indietro e non si salta nessuno stato.

### GET /segnalazioni
Ruoli: tutti. Restituisce l'elenco ordinato per `id`, **filtrato in base al ruolo**:

- segnalatore: solo le segnalazioni create da lui;
- squadra: solo quelle assegnate a lui personalmente o a una squadra di cui fa parte;
- operatore di centrale, responsabile, amministratore: tutte.

Ogni elemento contiene tutte le colonne di `segnalazione` più `squadra_assegnata` (nome della squadra) e `utente_assegnato` (nome e cognome della persona), oppure `null`.

### GET /segnalazioni/:id
Ruoli: tutti. Dettaglio di una segnalazione, con gli stessi campi dell'elenco.
`404` se non esiste, `403` se esiste ma non è visibile a quell'utente.

### POST /segnalazioni
Ruoli: **segnalatore, operatore di centrale, amministratore**.

| Campo | Tipo | Obbligatorio | Note |
| :---- | :---- | :---: | :---- |
| `titolo` | testo | **Sì** | non vuoto |
| `id_area` | intero > 0 | **Sì** | deve esistere nella tabella `area` |
| `descrizione` | testo | No | |
| `indirizzo` | testo | No | |
| `latitudine`, `longitudine` | numero | No | tra -90/90 e -180/180 |
| `priorita` | testo | No | `bassa`, `media` (default), `alta`, `urgente` |
| `canale` | testo | No | `telefono`, `email`, `web`, `altro` |
| `id_categoria` | intero | No | deve esistere nella tabella `categoria` |

L'**autore** (`id_utente`) viene preso **dal token**: un `id_utente` nel body viene ignorato. La segnalazione nasce in stato `ricevuta`.
Risposta: `201 Created` con la segnalazione creata.

### PATCH /segnalazioni/:id/stato
Ruoli: **operatore di centrale, squadra, amministratore**. Body: `{ "stato": "valutata" }`.

Stati che ogni ruolo può impostare:

| Ruolo | Stati ammessi |
| :---- | :---- |
| Operatore di centrale | `valutata`, `chiusa` |
| Squadra | `in_intervento`, `risolta` (solo sulle segnalazioni assegnate a lui o alla sua squadra) |
| Amministratore | `ricevuta`, `valutata`, `in_intervento`, `risolta`, `chiusa` |

- Lo stato `assegnata` **non** si imposta con questo endpoint (`400`): si ottiene con `POST /segnalazioni/:id/assegna`.
- Anche con il ruolo giusto, la transizione deve rispettare la macchina a stati: per esempio `ricevuta → chiusa` risponde `400`, anche all'amministratore.
- Quando lo stato diventa `chiusa`, `chiusa_il` viene impostato a `now()`.
- Cambio di stato e riga in `storico_modifica` avvengono nella **stessa transazione** (`BEGIN … SELECT … FOR UPDATE … COMMIT`); in caso di errore si fa `ROLLBACK`.

Risposte: `200` con la segnalazione aggiornata, `400` (stato non valido o transizione non ammessa), `403` (ruolo o segnalazione non permessi), `404`.

### POST /segnalazioni/:id/assegna
Ruoli: **operatore di centrale, amministratore**. Affida la segnalazione a **una squadra intera oppure a una persona** (mai entrambe).

```json
{ "id_squadra": 1 }
```
oppure
```json
{ "id_utente_assegnato": 2 }
```

Regole:
- la segnalazione deve essere `valutata` (oppure già `assegnata`, per riassegnarla), altrimenti `400`;
- la squadra deve esistere ed essere attiva; la persona deve essere un utente attivo con ruolo `squadra`, altrimenti `400`;
- lo stato diventa `assegnata` da solo;
- l'eventuale assegnazione precedente viene chiusa (`terminata_il`) e ne viene creata una nuova nella tabella `assegnazione`;
- in `storico_modifica` vengono scritti l'evento `assegnazione` e, se lo stato è cambiato, l'evento `cambio_stato`.

Risposta: `201 Created` con la segnalazione aggiornata (inclusi `squadra_assegnata` e `utente_assegnato`).

### POST /segnalazioni/:id/note
Ruoli: tutti e 5. Body: `{ "testo": "Squadra sul posto, carreggiata liberata" }` (testo non vuoto).
L'autore viene preso dal token. La segnalazione deve essere visibile all'utente (`403` altrimenti, `404` se non esiste).
Risposta: `201 Created` con la nota.

### GET /segnalazioni/:id/note
Ruoli: tutti, con la stessa visibilità del dettaglio. Restituisce le note in ordine di creazione, con `nome_cognome` dell'autore e `data_ora`.

### GET /segnalazioni/:id/storico
Ruoli: tutti, con la stessa visibilità del dettaglio. Restituisce le righe di `storico_modifica` dalla più recente: `tipo_evento` (`cambio_stato`, `assegnazione`), `campo`, `valore_precedente`, `valore_nuovo`, `nome_cognome` di chi ha fatto la modifica e `data_ora`.

---

## Utenti (solo amministratore)

### GET /utenti
Elenco utenti con `id`, `username`, `email`, `nome_cognome`, `attivo`, `ruolo`, `created_at`, `updated_at`. **Non** restituisce mai `password_hash`.

### POST /utenti
```json
{ "username": "nuovo", "email": "nuovo@example.com", "password": "Segreta123!", "nome_cognome": "Nome Cognome", "ruolo": "responsabile" }
```
- `username`, `email`, `password`, `ruolo` obbligatori; password di almeno 8 caratteri; ruolo tra `segnalatore`, `operatore_centrale`, `squadra`, `responsabile`, `amministratore`.
- La password viene salvata solo come hash bcrypt.
- Risposte: `201`, `400`, `409` se username o email esistono già.

---

## Squadre

### GET /squadre
Ruoli: **operatore di centrale, responsabile, amministratore**. Squadre attive con i loro componenti, usate dal menu "Assegna a…" del frontend:

```json
[
  { "id": 2, "nome": "Squadra Centro", "membri": [ { "id": 3, "username": "gverdi", "nome_cognome": "Giulia Verdi" } ] },
  { "id": 1, "nome": "Squadra Nord", "membri": [ { "id": 2, "username": "lbianchi", "nome_cognome": "Luca Bianchi" } ] }
]
```

---

## Non ancora disponibili

Previsti dai requisiti ma **non implementati** nel backend: filtri di ricerca su `GET /segnalazioni` (RF3), caricamento delle foto (tabella `allegato`, RF4) e suggerimento AI di categoria e priorità (tabella `suggerimento_ai`, RF2).

Per provare gli endpoint: `prove.http` (estensione REST Client di VS Code, partendo dalla richiesta **0. LOGIN**) oppure i comandi in `docs/chiama-api.md`.
