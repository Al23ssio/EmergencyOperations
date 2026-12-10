# Modello dati — Emergency Operations

|  |  |
| :---- | :---- |
| **Progetto** | Emergency Operations — Territorio Sicuro Consorzio |
| **Team** | Team 3 |
| **Aggiornato al** | 10/12/2026 (allineato a `db/schema.sql`) |

Modello logico del database PostgreSQL: **12 tabelle**. Notazione: **chiave primaria** in grassetto, *chiave esterna* in corsivo, con la tabella a cui punta. Lo schema eseguibile, con vincoli, indici e dati di prova, è in `db/schema.sql`.

**RUOLO**(**id**, nome, descrizione)

**UTENTE**(**id**, username, email, password_hash, nome_cognome, attivo, *id_ruolo*, created_at, updated_at)

* *id_ruolo* $\rightarrow$ **RUOLO**(*id*)



**SQUADRA**(**id**, nome, attiva)

**SQUADRA_UTENTE**(**id_squadra**, **id_utente**)

* *id_squadra* $\rightarrow$ **SQUADRA**(*id*)


* *id_utente* $\rightarrow$ **UTENTE**(*id*)



**AREA**(**id**, nome, codice_comune)

**CATEGORIA**(**id**, nome, descrizione)

**SEGNALAZIONE**(**id**, titolo, descrizione, indirizzo, latitudine, longitudine, priorita, stato, canale, classificazione_ai, creata_il, chiusa_il, *id_utente*, *id_area*, *id_categoria*, *id_squadra_assegnata*, *id_utente_assegnato*)

* *id_utente* $\rightarrow$ **UTENTE**(*id*)


* *id_squadra_assegnata* $\rightarrow$ **SQUADRA**(*id*) — squadra che ha in carico ora la segnalazione (facoltativo)


* *id_utente_assegnato* $\rightarrow$ **UTENTE**(*id*) — persona che ha in carico ora la segnalazione (facoltativo; mai insieme alla squadra)


* *id_area* $\rightarrow$ **AREA**(*id*)


* *id_categoria* $\rightarrow$ **CATEGORIA**(*id*)



**ALLEGATO**(**id**, nome_file, percorso, mime_type, dimensione, caricato_il, *id_segnalazione*)

* *id_segnalazione* $\rightarrow$ **SEGNALAZIONE**(*id*)



**ASSEGNAZIONE**(**id**, assegnata_il, terminata_il, *id_squadra*, *id_utente_assegnato*, *id_utente*, *id_segnalazione*)

* *id_squadra* $\rightarrow$ **SQUADRA**(*id*) — oppure:


* *id_utente_assegnato* $\rightarrow$ **UTENTE**(*id*) — esattamente uno dei due è valorizzato


* *id_utente* $\rightarrow$ **UTENTE**(*id*)


* *id_segnalazione* $\rightarrow$ **SEGNALAZIONE**(*id*)



**NOTA**(**id**, testo, creata_il, *id_utente*, *id_segnalazione*, *id_allegato*)

* *id_utente* $\rightarrow$ **UTENTE**(*id*)


* *id_segnalazione* $\rightarrow$ **SEGNALAZIONE**(*id*)


* *id_allegato* $\rightarrow$ **ALLEGATO**(*id*)



**STORICO_MODIFICA**(**id**, tipo_evento, campo, valore_precedente, valore_nuovo, timestamp, *id_utente*, *id_segnalazione*)

* *id_utente* $\rightarrow$ **UTENTE**(*id*)


* *id_segnalazione* $\rightarrow$ **SEGNALAZIONE**(*id*)



**SUGGERIMENTO_AI**(**id**, priorita_suggerita, confidenza, modello, accettato, creato_il, *id_segnalazione*, *id_categoria*, *id_utente_validatore*)

* *id_segnalazione* $\rightarrow$ **SEGNALAZIONE**(*id*)


* *id_categoria* $\rightarrow$ **CATEGORIA**(*id*)


* *id_utente_validatore* $\rightarrow$ **UTENTE**(*id*)

---

## Vincoli principali (in `db/schema.sql`)

| Tabella | Vincolo |
| :---- | :---- |
| `utente` | `username` ed `email` unici; `password_hash` contiene solo l'hash bcrypt; `updated_at` aggiornato in automatico dal trigger `trg_utente_updated_at` |
| `segnalazione` | `stato` tra `ricevuta`, `valutata`, `assegnata`, `in_intervento`, `risolta`, `chiusa` (default `ricevuta`) |
| `segnalazione` | `priorita` tra `bassa`, `media`, `alta`, `urgente` (default `media`); `canale` tra `telefono`, `email`, `web`, `altro` |
| `segnalazione` | `chiusa_il` valorizzato **solo** quando lo stato è `chiusa` |
| `segnalazione` | `latitudine` tra -90 e 90, `longitudine` tra -180 e 180 |
| `segnalazione` | `id_squadra_assegnata` e `id_utente_assegnato` mai valorizzati insieme |
| `assegnazione` | esattamente uno tra `id_squadra` e `id_utente_assegnato`; `terminata_il` non precede `assegnata_il` |
| `allegato` | `dimensione` (in byte) non negativa |
| `suggerimento_ai` | `confidenza` tra 0 e 1; `accettato` resta `NULL` finché l'operatore non conferma o rifiuta |

Le date sono `TIMESTAMPTZ` (con fuso orario). Sono presenti indici sulle chiavi esterne più usate nelle ricerche (stato, area, categoria, assegnatari, segnalazione).

## Uso attuale delle tabelle

- Usate dal backend: `ruolo`, `utente`, `squadra`, `squadra_utente`, `area`, `categoria`, `segnalazione`, `assegnazione`, `nota`, `storico_modifica`.
- Predisposte ma non ancora usate da nessun endpoint: `allegato` (foto, RF4) e `suggerimento_ai` (suggerimento AI, RF2).
