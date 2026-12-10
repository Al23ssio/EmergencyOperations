# Requisiti — Emergency Operations / Territorio Sicuro Consorzio

**Team:** Ignat Gabriel, Spaneshi Sabrina, Innocenti Alessio, Nuvoli Carmen  
**Cliente:** Territorio Sicuro Consorzio  
**Data:** 14/10/2026 · stato aggiornato al 10/12/2026  
**Versione:** v2.1  

## Problema
Le segnalazioni arrivano attraverso telefono, e-mail e diversi canali non coordinati. Gli operatori di centrale e il personale di supporto devono ricostruire manualmente priorità, stato dell'intervento e squadra incaricata. Ciò causa ritardi nell'intervento, mancanza di tracciabilità dello storico e rischio di dispersione delle informazioni critiche sul territorio. 

---

## Obiettivi del progetto
- Raccogliere e centralizzare tutte le segnalazioni sul territorio in un unico sistema condiviso.
- Automatizzare e facilitare la classificazione e la prioritizzazione degli eventi tramite strumenti di supporto.
- Assegnare in modo chiaro e rapido gli interventi alle squadre operative monitorandone lo stato.
- Mantenere uno storico completo, tracciabile e consultabile delle attività e delle modifiche effettuate.
- Offrire una visione complessiva in tempo reale delle criticità territoriali ai responsabili.

---

## Requisiti funzionali

* **RF1 — Gestione Ciclo di Vita:** Il sistema consente la creazione, la valutazione, l'assegnazione, la gestione dello stato (ricevuta, valutata, assegnata, in intervento, risolta, chiusa), l'aggiornamento e la chiusura di una segnalazione. 
* **RF2 — Supporto IA:** Il sistema suggerisce categoria e priorità tramite IA in base alla descrizione della segnalazione, richiedendo la conferma dell'operatore e mostrando visibilmente che si tratta di un suggerimento automatico. 
* **RF3 — Ricerca e Log Modifiche:** Il sistema offre una ricerca con filtri (per categoria, priorità, area geografica, squadra e periodo) e consente la consultazione dell'intero log di tracciabilità delle modifiche e delle assegnazioni. 
* **RF4 — Geolocalizzazione ed Allegati:** Il sistema permette la registrazione e la visualizzazione della localizzazione (tramite indirizzo o coordinate) e l’aggiunta di fotografie allegate e note di aggiornamento. 
* **RF5 — Autenticazione e Controllo Accessi:** Il sistema gestisce l'accesso basato su ruoli distinti (Segnalatore/Front-office, Operatore di centrale, Squadra sul territorio, Responsabile, Amministratore) limitando le visibilità e le funzionalità operative. 

---

## Requisiti non funzionali

* **RNF1 — Stabilità e Carico:** Stabilità del sistema sotto carico esteso (es. la lista degli interventi aperti compare in meno di 2 secondi con 5.000 interventi a archivio).
* **RNF2 — Diagnostica e Health Check:** Presenza di log di errore ed endpoint di Health Check dei servizi.
* **RNF3 — Tracciabilità degli errori:** Gli errori devono essere registrati e diagnosticabili.
* **RNF4 — Separazione dei servizi:** La progettazione deve dividere i servizi degli utenti dalla parte per i componenti di supporto.

---

## Vincoli dichiarati dal cliente
- Non è richiesta una vera integrazione con centrali di emergenza o servizi pubblici.
- Le coordinate e gli eventi sul territorio potranno essere simulati.
- Il cliente non impone una specifica piattaforma tecnologica.
- La soluzione deve poter essere dimostrata anche con più segnalazioni ed utenti operativi contemporanei.

---

## Stato di copertura nel progetto (al 10/12/2026)

| Requisito | Stato | Dove si vede |
| :---- | :---- | :---- |
| RF1 — Ciclo di vita | **Fatto** | creazione, macchina a stati lineare, assegnazione a squadra o persona, chiusura (`src/segnalazioni.js`, `docs/api.md`) |
| RF2 — Supporto IA | **Non fatto** | solo la tabella `suggerimento_ai` predisposta nello schema |
| RF3 — Ricerca e log modifiche | **In parte** | lo storico è consultabile (`GET /segnalazioni/:id/storico`); i filtri di ricerca non ci sono ancora |
| RF4 — Localizzazione e allegati | **In parte** | indirizzo, coordinate e note sì; il caricamento delle foto no (tabella `allegato` predisposta) |
| RF5 — Autenticazione e ruoli | **Fatto** | login con JWT e password bcrypt, 5 ruoli con visibilità diverse (`docs/autenticazione-permessi.md`) |
| RNF1 — Prestazioni | **Non misurato** | indici sulle chiavi esterne; nessun test di carico |
| RNF2 — Health check e log | **Fatto** | `GET /health`, probe Kubernetes, log degli errori su console |
| RNF3 — Errori diagnosticabili | **Fatto** | errori del database tradotti in risposte JSON chiare, gestore globale degli errori, avvio fail-fast |
| RNF4 — Separazione dei servizi | **In parte** | frontend, backend e database separati e in container; AI e storage foto non ancora presenti |

---

## Glossario

* **Segnalazione:** Evento o problematica sul territorio (es. albero caduto, allagamento, guasto) registrato nel sistema con localizzazione, descrizione e categoria. 
* **Ciclo di Vita (Stati):** Sequenza ordinata di stati attraverso cui passa un intervento: Ricevuta ➔ Valutata ➔ Assegnata ➔ In intervento ➔ Risolta ➔ Chiusa. 
* **Squadra Operativa:** Unità di personale che opera fisicamente sul territorio incaricata di svolgere e aggiornare l'intervento. 
* **Suggerimento IA:** Proposta automatizzata generata dall'Intelligenza Artificiale per classificare categoria e priorità in base al testo inserito, soggetta a validazione umana. 
* **Health Check:** Interfaccia/Endpoint software che restituisce lo stato di salute di un microservizio, del database o delle integrazioni esterne.
