# Bug report — 01

| Campo | Dettaglio |
| :---- | :---- |
| **Progetto** | Emergency Operations — Territorio Sicuro Consorzio |
| **Team** | Team 3 |
| **Data** | 11/11/2026 · aggiornato 10/12/2026 |
| **Versione** | v1.0 |
| **Autore** | Carmen Nuvoli |

## Sintomo

L'endpoint autenticato `PATCH /segnalazioni/:id/stato` rispondeva `500 Internal Server Error` per transizioni normalmente valide, come `ricevuta → valutata`. Il cambiamento di stato non veniva salvato.

## Riproduzione

1. Avviare backend e database PostgreSQL.
2. Effettuare il login e ottenere un JWT valido.
3. Inviare una richiesta:

```http
PATCH /segnalazioni/1/stato
Authorization: Bearer <token>
Content-Type: application/json

{
  "stato": "valutata"
}
```

4. Verificare che la risposta sia `500` invece di `200` per una transizione consentita al ruolo autenticato.

## Ambiente

- PostgreSQL 16 con lo schema `db/schema.sql`;
- Express con transazione `BEGIN ... COMMIT/ROLLBACK`;
- endpoint implementato in `src/segnalazioni.js`;
- test in `tests/integration/test-bug-stato.test.js`.

## Causa

Il codice precedente aggiornava correttamente la segnalazione ma tentava di scrivere nello storico usando colonne inesistenti: `stato_precedente`, `stato_nuovo` e `note`.

Lo schema reale della tabella `storico_modifica` usa invece:

- `tipo_evento`;
- `campo`;
- `valore_precedente`;
- `valore_nuovo`;
- `"timestamp"`;
- `id_utente`;
- `id_segnalazione`.

Poiché `UPDATE` e `INSERT` erano nella stessa transazione, l'inserimento dello storico falliva e il `ROLLBACK` annullava anche il cambio di stato.

## Correzione

Le righe nello storico sono state riscritte con le colonne effettivamente definite nello schema:

```sql
INSERT INTO storico_modifica
  (tipo_evento, campo, valore_precedente, valore_nuovo,
   id_segnalazione, id_utente)
VALUES
  ('cambio_stato', 'stato', $1, $2, $3, $4)
```

La correzione mantiene la transazione atomica: in caso di errore non viene aggiornato il nuovo stato e non viene inserito un evento incompleto nello storico.

## Test di regressione

Il test `tests/integration/test-bug-stato.test.js` verifica che una richiesta `PATCH` valida non restituisca `500 Internal Server Error`.

Esecuzione mirata:

```bash
node --test tests/integration/test-bug-stato.test.js
```

Suite completa:

```bash
node --test --test-concurrency=1 tests/unit/*.test.js tests/integration/*.test.js
```

I test richiedono backend e database PostgreSQL attivi.