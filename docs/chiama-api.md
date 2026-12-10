# Test manuali delle API con cURL

Comandi per provare a mano gli endpoint principali (descritti in `docs/api.md`) con il backend avviato su `http://localhost:3000`.

- Scritti per **Git Bash** (o un terminale Linux/macOS). In PowerShell usate `curl.exe` invece di `curl`, perché `curl` lì è un altro comando.
- Gli utenti di prova sono in `db/schema.sql`; la password è `Password123!` per tutti (vedi `docs/autenticazione-permessi.md`).
- In alternativa ai comandi c'è `prove.http`, da usare con l'estensione REST Client di VS Code.

### 1. Health check (pubblico)
```bash
curl -i http://localhost:3000/health
```
Atteso: `200` con `"server":"ok","database":"ok"`.

### 2. Stati e transizioni (pubblico)
```bash
curl -i http://localhost:3000/segnalazioni/stati
```

### 3. Senza token → 401
```bash
curl -i http://localhost:3000/segnalazioni
```
Atteso: `401 {"errore":"Accesso richiesto: token mancante"}`.

### 4. Login e salvataggio del token
```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"mrossi","password":"Password123!"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
echo $TOKEN
```
Con una password sbagliata la risposta è `401 {"success":false,"message":"Credenziali non valide"}`.

### 5. Elenco segnalazioni (con token)
```bash
curl -i http://localhost:3000/segnalazioni -H "Authorization: Bearer $TOKEN"
```

### 6. Creazione di una segnalazione
```bash
curl -i -X POST http://localhost:3000/segnalazioni \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"titolo":"Albero caduto in via Roma","id_area":1,"id_categoria":4,"priorita":"alta","canale":"telefono"}'
```
Atteso: `201` con stato `ricevuta`. Annotate l'`id` restituito (sotto è `1`).

### 7. Cambio di stato
```bash
curl -i -X PATCH http://localhost:3000/segnalazioni/1/stato \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"stato":"valutata"}'
```
Provate anche un salto vietato, per esempio `{"stato":"chiusa"}` su una segnalazione `ricevuta`: atteso `400`.

### 8. Assegnazione a una persona (o a una squadra)
```bash
curl -i -X POST http://localhost:3000/segnalazioni/1/assegna \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"id_utente_assegnato":2}'
```
Per una squadra intera: `-d '{"id_squadra":1}'`. Atteso: `201` e stato `assegnata`.

### 9. Note e storico
```bash
curl -i -X POST http://localhost:3000/segnalazioni/1/note \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"testo":"Squadra avvisata"}'

curl -i http://localhost:3000/segnalazioni/1/storico -H "Authorization: Bearer $TOKEN"
```

### 10. Ruolo sbagliato → 403
Rifate il login del punto 4 con `pgialli` (responsabile) e ripetete la creazione del punto 6: atteso `403`, perché il responsabile non può creare segnalazioni.
