# Architettura — Emergency Operations / Territorio Sicuro Consorzio

**Team:** Ignat Gabriel, Spaneshi Sabrina, Innocenti Alessio, Nuvoli Carmen  
**Cliente:** Territorio Sicuro Consorzio  
**Data:** 14/10/2026 · aggiornato al 10/12/2026  
**Versione:** v3 (allineata al codice di `main`)

La prima versione di questo documento descriveva l'architettura prevista. Questa versione distingue i componenti **realizzati** da quelli **previsti ma non ancora implementati**.

## Componenti realizzati

* **Frontend Web (thin client)** — `public/index.html`, `public/app.js`, `public/style.css`
  * *Responsabilità:* mostrare login, elenco delle segnalazioni, modulo di creazione, cambio di stato, menu "Assegna a…", note e gestione utenti, mostrando a ogni ruolo solo le azioni che può fare. Tutte le chiamate passano da `apiFetch()`, che allega il token JWT e gestisce 401 e 403.
  * *Non-responsabilità:* non contiene regole di business né controlli di sicurezza definitivi (quelli sono nel backend); non accede al database.
  * È servito dallo **stesso server Express** del backend, sulla stessa porta: nessun container frontend separato e nessun problema di CORS.

* **Backend API** — Node.js 22 + Express 5 (`src/`)
  * *Responsabilità:* login con password bcrypt e token JWT (`src/auth.js`); controllo di autenticazione e ruoli (`src/middleware/auth.js`); segnalazioni, macchina a stati, assegnazione, note e storico (`src/segnalazioni.js`); utenti (`src/utenti.js`); squadre (`src/squadre.js`); `GET /health`.
  * *Non-responsabilità:* non conserva stato in memoria (è **stateless**: può girare in più repliche); non salva file.
  * All'avvio controlla le variabili obbligatorie e si ferma se ne manca una (fail-fast).

* **Database** — PostgreSQL 16 (`db/schema.sql`, 12 tabelle)
  * *Responsabilità:* conservare utenti, ruoli, squadre, segnalazioni, assegnazioni, note e storico delle modifiche, facendo rispettare chiavi esterne e vincoli `CHECK` (stati, priorità, canale, coordinate, chiusura).
  * *Non-responsabilità:* non fa calcoli di AI e non mostra niente a schermo.

## Componenti previsti, non ancora implementati

* **Modulo AI (suggeritore)** — dovrà suggerire categoria e priorità dalla descrizione; l'operatore conferma sempre (campo `accettato`). Oggi esiste solo la tabella `suggerimento_ai`.
* **Storage delle foto** — dovrà conservare le foto; il database ne terrà solo i metadati nella tabella `allegato`. Oggi non c'è un endpoint di caricamento.
* **Servizio notifiche** — previsto come predisposizione futura dalla richiesta del cliente.

---

## Diagramma

```mermaid
flowchart LR
    Utente -->|HTTP| Ingress[Ingress Kubernetes]
    Ingress -->|porta 3000| SVC[Service emergency-ops-backend]
    SVC --> P1[Pod backend 1<br/>Express: frontend + API]
    SVC --> P2[Pod backend 2<br/>Express: frontend + API]
    P1 -->|SQL| DBS[Service postgres-service :5432]
    P2 -->|SQL| DBS
    DBS --> DB[(PostgreSQL 16)]
    CM[ConfigMap + Secret] -.->|envFrom| P1
    CM -.->|envFrom| P2
    P1 -.->|previsto| AI[Modulo AI]
    P1 -.->|previsto| FOTO[Storage foto]
```

In sviluppo locale lo stesso schema si riduce a: browser → `npm start` (Express sulla porta 3000) → PostgreSQL avviato con `docker compose up -d db`.

## Esecuzione e deploy

| Ambiente | Come gira | File |
| :---- | :---- | :---- |
| Locale | `npm start` + database in Docker Compose | `.env`, `docker-compose.yml` |
| Docker Compose | servizi `db` (postgres:16) e `backend` (immagine del progetto) | `docker-compose.yml`, `config/dev.env`, `config/test.env` |
| Kubernetes (MicroK8s) | Deployment backend con 2 repliche e probe su `/health`, Deployment del database, Service, Ingress, ConfigMap e Secret | `k8s/*.yaml` |

L'immagine è unica per tutti gli ambienti: `localhost:32000/emergency-operations-backend:1.0.0`. Dettagli di configurazione in `docs/configuration.md`.
