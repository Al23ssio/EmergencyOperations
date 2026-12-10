# Emergency Operations — Territorio Sicuro Consorzio

|  |  |
| :---- | :---- |
| **Cliente** | Territorio Sicuro Consorzio |
| **Team** | Team 3 |
| **Membri** | Alessio Innocenti, Gabriel Ignat, Sabrina Spaneshi, Carmen Nuvoli |
| **Data** | 10/12/2026 |
| **Versione** | v1.1 |

## Cosa fa il progetto

Emergency Operations gestisce segnalazioni territoriali, assegnazioni alle squadre, note operative, storico delle modifiche e controlli di accesso per ruolo.

Le funzionalità realizzate comprendono:

- frontend statico servito da Express;
- login con PostgreSQL, password `bcrypt` e token JWT;
- permessi RBAC per `segnalatore`, `operatore_centrale`, `squadra`, `responsabile` e `amministratore`;
- creazione, consultazione e dettaglio delle segnalazioni;
- macchina a stati, assegnazione a squadra o persona e tracciamento dello storico;
- note operative con controllo della visibilità;
- health check pubblico per server e database;
- avvio locale con Docker Compose, immagine Docker e manifest Kubernetes.

Le fotografie, i suggerimenti AI e i filtri di ricerca sono previsti ma non ancora implementati.

## Stack reale

| Parte | Tecnologia |
| :---- | :---- |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL 16 con libreria `pg` |
| Autenticazione | JWT (`jsonwebtoken`) e password `bcryptjs` |
| Frontend | HTML, CSS e JavaScript statici in `public/` |
| Configurazione | variabili d'ambiente e `dotenv` |
| Container | Docker Compose e Dockerfile basato su `node:22-alpine` |
| Deployment | manifest Kubernetes in `k8s/` |
| Test | Node `node:test`, test PostgreSQL reali e script end-to-end |

## Requisiti

- Node.js 22 o superiore con `npm`;
- Docker Desktop con **Linux containers**;
- Git;
- Kubernetes/Minikube/MicroK8s solo per il deployment Kubernetes.

PostgreSQL non va installato manualmente: viene avviato da Docker Compose o dai manifest Kubernetes.

## Avvio locale

Tutti i comandi vanno eseguiti dalla cartella principale del repository.

### 1. Configurazione

Per eseguire il backend con Node direttamente sul computer, crea `.env` a partire dall'esempio:

```bash
copy .env.example .env   # Windows
cp .env.example .env     # macOS/Linux
```

Aggiorna `.env` con credenziali e un `JWT_SECRET` proprio. Non committare il file `.env`.

Il repository include anche `config/dev.env` e `config/test.env`, usati da Docker Compose e nei test multi-ambiente.

Le variabili obbligatorie sono `DB_HOST`, `DB_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` e `JWT_SECRET`. Tutti i dettagli sono in `docs/configuration.md`.

### 2. Database

Avvia PostgreSQL:

```bash
docker compose up -d db
```

Al primo avvio Docker monta `db/schema.sql` in `/docker-entrypoint-initdb.d` e inizializza tabelle, vincoli e dati di prova.

Comandi utili:

| Comando | Effetto |
| :---- | :---- |
| `docker compose up -d db` | avvia solo il database |
| `docker compose up -d` | avvia database e backend |
| `docker compose ps` | mostra lo stato dei container |
| `docker compose down` | ferma i container, conservando il volume |
| `docker compose down -v` | cancella anche i dati PostgreSQL |

Dopo modifiche allo schema, il volume deve essere ricreato:

```bash
docker compose down -v
docker compose up -d
```

Questa operazione elimina i dati presenti nel database.

### 3. Backend e frontend

Con il database attivo:

```bash
npm install
npm start
```

Messaggi attesi:

```text
Database connesso
Server avviato sulla porta 3000
```

Poi apri:

- `http://localhost:3000/health` — stato del server e del database;
- `http://localhost:3000/` — frontend dell'applicazione;
- `http://localhost:3000/segnalazioni/stati` — stati e transizioni pubblicate dall'API.

Il backend espone anche il login in `POST /api/auth/login`. Gli utenti di prova e le password sono documentati in `docs/autenticazione-permessi.md` e nello schema SQL.

### 4. Docker Compose completo

Per usare i file di ambiente configurati nel repository:

```bash
ENV_FILE=config/dev.env docker compose up -d        # macOS/Linux o Git Bash
docker compose down
$env:ENV_FILE='config/test.env'; docker compose up -d  # PowerShell
```

Attenzione: in `config/dev.env` e `config/test.env` `DB_HOST` è attualmente `localhost`, quindi il backend Node locale può usarli solo con l'adattamento previsto dal proprio ambiente. In Docker Compose il backend deve poter raggiungere il servizio `db`; il dettaglio è descritto in `docs/configuration.md`.

## Test

Il backend e il database devono essere attivi.

Esecuzione consigliata, con concorrenza disabilitata perché alcune suite usano lo stesso database:

```bash
node --test --test-concurrency=1 tests/unit/*.test.js tests/integration/*.test.js
```

Solo una suite:

```bash
node --test tests/integration/auth-rbac.test.js
```

Test end-to-end DEV/TEST:

```bash
node tests/e2e-multi-env.js
```

Il piano completo e i limiti noti sono in `docs/test-plan.md`.

> `npm test` non è ancora allineato allo schema delle cartelle: nello `package.json` cerca `tests/*.test.js`, mentre i test attuali sono in `tests/unit/` e `tests/integration/`. Finché non viene corretto, usare i comandi `node --test` sopra riportati.

## API e autenticazione

- contratto OpenAPI iniziale: `openapi.yaml`;
- documentazione degli endpoint: `docs/api.md`;
- esempi manuali REST: `prove.http`;
- esempi con `cURL`: `docs/chiama-api.md`;
- login, JWT e matrice dei permessi: `docs/autenticazione-permessi.md`.

Regole principali:

- `GET /health` e `POST /api/auth/login` sono pubblici;
- `GET /segnalazioni/stati` è pubblico;
- le altre rotte operative richiedono un token JWT;
- la mancanza o invalidità del token risponde `401`;
- un ruolo autorizzato al login ma non all'azione riceve `403`;
- l'identità dell'autore viene ottenuta dal token, non da `id_utente` inviato nel body.

## Struttura del repository

```text
.
├── README.md                 introduzione e guida operativa
├── CONTRIBUTING.md            convenzioni Git e Definition of Done
├── openapi.yaml               prima specifica OpenAPI
├── prove.http                 richieste manuali REST Client
├── docker-compose.yml         database e backend
├── dockerfile                immagine backend/frontend
├── package.json              dipendenze e comandi npm
├── .env.example              modello delle variabili d'ambiente
├── .gitignore                esclusioni del repository
├── db/schema.sql             schema PostgreSQL e dati di prova
├── config/                   configurazioni DEV e TEST
├── k8s/                      ConfigMap, Secret, Deployment, Service e Ingress
├── public/                   frontend HTML/CSS/JavaScript
├── src/
│   ├── server.js             avvio Express, middleware e /health
│   ├── db.js                 pool PostgreSQL
│   ├── auth.js               login JWT
│   ├── segnalazioni.js       segnalazioni, stati, assegnazioni, note e storico
│   ├── utenti.js             gestione utenti
│   ├── squadre.js            gestione squadre
│   └── middleware/auth.js     verifica JWT e autorizzazioni
├── tests/
│   ├── unit/                 test unitari
│   ├── integration/          test su API e PostgreSQL reale
│   └── e2e-multi-env.js      test multi-ambiente
└── docs/
    ├── requirements.md
    ├── use-cases.md
    ├── architecture-v1.md
    ├── data-model.md
    ├── api.md
    ├── autenticazione-permessi.md
    ├── configuration.md
    ├── chiama-api.md
    ├── test-plan.md
    ├── e2e-test-report.md
    ├── backlog.md
    ├── domande-cliente.md
    └── ai-usage.md
```

## Stato del progetto

Implementato:

- autenticazione JWT con password bcrypt;
- RBAC e visibilità delle segnalazioni per ruolo;
- gestione segnalazioni, stati, assegnazioni, note e storico;
- validazione dei dati e risposte JSON degli errori;
- database PostgreSQL completo con 12 tabelle;
- frontend integrato nel backend Express;
- test unitari, integrazione ed end-to-end;
- Docker Compose e manifest Kubernetes;
- documentazione tecnica e revisione di sicurezza.

Non ancora implementato:

- caricamento fotografico;
- classificazione e suggerimenti AI;
- filtri di ricerca sulle segnalazioni;
- test di carico e TLS HTTPS sull'Ingress;
- correzione dello script `npm test` e rimozione della vecchia suite Jest;
- persistenza avanzata e schema automatico nel database Kubernetes.

Dettagli sui requisiti coperti: `docs/requirements.md`.

## Deployment Kubernetes

La guida operativa è in `docs/configuration.md`. In sintesi:

```bash
kubectl apply -f k8s/secret-example.yaml
kubectl apply -f k8s/configmap-test.yaml
kubectl apply -f k8s/service-db.yaml
kubectl apply -f k8s/deployment-db.yaml
kubectl apply -f k8s/service-backend.yaml
kubectl apply -f k8s/deployment-backend.yaml
kubectl apply -f k8s/ingress.yaml
```

La porta interna da mantenere allineata su ConfigMap, probe, Deployment e Service è `3000`. L'immagine documentata è:

```text
localhost:32000/emergency-operations-backend:1.0.0
```

## Sicurezza e contribuzione

Le verifiche e le criticità conosciute sono in `security_review.md`.

Prima di proporre modifiche leggere `CONTRIBUTING.md`: il repository usa branch `feature/*`, `fix/*` o `docs/*`, una review indipendente e la Definition of Done.