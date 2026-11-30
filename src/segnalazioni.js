const express = require('express');
const pool = require('./db');
const { autentica, autorizza, RUOLI } = require('./middleware/auth');

const router = express.Router();
const { SEGNALATORE, OPERATORE, SQUADRA, RESPONSABILE, ADMIN } = RUOLI;

const STATI_PER_RUOLO = {
  [OPERATORE]: ['valutata', 'chiusa'],
  [SQUADRA]: ['in_intervento', 'risolta'],
  [ADMIN]: ['ricevuta', 'valutata', 'in_intervento', 'risolta', 'chiusa']
};

function filtroVisibilita(utente, primoParametro) {
  const p = `$${primoParametro}`;
  if (utente.ruolo === SEGNALATORE) {
    return { sql: `s.id_utente = ${p}`, valori: [utente.id] };
  }
  if (utente.ruolo === SQUADRA) {
    return {
      sql: `(s.id_utente_assegnato = ${p}
             OR s.id_squadra_assegnata IN (SELECT su.id_squadra
                                             FROM squadra_utente su
                                            WHERE su.id_utente = ${p}))`,
      valori: [utente.id]
    };
  }
  return { sql: 'TRUE', valori: [] };
}

async function verificaAccessoSegnalazione(idSegnalazione, utente) {
  const esiste = await pool.query('SELECT id FROM segnalazione WHERE id = $1', [idSegnalazione]);
  if (esiste.rows.length === 0) {
    return { ok: false, status: 404, errore: 'Segnalazione non trovata' };
  }
  const filtro = filtroVisibilita(utente, 2);
  const visibile = await pool.query(
    `SELECT 1 FROM segnalazione s WHERE s.id = $1 AND ${filtro.sql}`,
    [idSegnalazione, ...filtro.valori]
  );
  if (visibile.rows.length === 0) {
    return { ok: false, status: 403, errore: 'Non hai i permessi per accedere a questa segnalazione' };
  }
  return { ok: true };
}

const SELECT_SEGNALAZIONE = `
  SELECT s.*,
         sq.nome         AS squadra_assegnata,
         ua.nome_cognome AS utente_assegnato
    FROM segnalazione s
    LEFT JOIN squadra sq ON sq.id = s.id_squadra_assegnata
    LEFT JOIN utente  ua ON ua.id = s.id_utente_assegnato`;

const STATI_VALIDI = ['ricevuta', 'valutata', 'assegnata', 'in_intervento', 'risolta', 'chiusa'];
const MACCHINA_STATI = {
  ricevuta: ['valutata'],
  valutata: ['assegnata'],
  assegnata: ['in_intervento'],
  in_intervento: ['risolta'],
  risolta: ['chiusa'],
  chiusa: []
};

router.get('/stati', (req, res) => {
  res.json({
    stati: STATI_VALIDI,
    transizioni: MACCHINA_STATI,
    descrizione: 'Sequenza consentita: ricevuta -> valutata -> assegnata -> in_intervento -> risolta -> chiusa'
  });
});

router.use(autentica);

function gestisciErrore(err, res) {
  console.error('Errore:', err.message);
  if (err.code === '23514') return res.status(400).json({ errore: 'Valore non valido (stato, priorita o canale)' });
  if (err.code === '23503') return res.status(400).json({ errore: 'Utente, area o categoria inesistente' });
  if (err.code === '23502') return res.status(400).json({ errore: 'Campo obbligatorio mancante' });
  if (err.code === '22P02') return res.status(400).json({ errore: 'Formato dei dati non valido' });
  res.status(500).json({ errore: 'Errore interno del server' });
}

function validaTransizione(statoCorrente, nuovoStato) {
  const transizioniConsentite = MACCHINA_STATI[statoCorrente] || [];
  if (!transizioniConsentite.includes(nuovoStato)) {
    throw new Error(
      `Transizione non valida: ${statoCorrente} -> ${nuovoStato}. ` +
      `Stati consentiti: ${transizioniConsentite.join(', ') || 'nessuno'}`
    );
  }
}

router.post('/', autorizza(SEGNALATORE, OPERATORE, ADMIN), async (req, res) => {
  const { titolo, descrizione, indirizzo, latitudine, longitudine,
          priorita, canale, id_area, id_categoria } = req.body || {};
  const id_utente = req.utente.id;

  const idAreaNum = Number(id_area);
  if (
    typeof titolo !== 'string' ||
    !titolo.trim() ||
    !Number.isInteger(idAreaNum) ||
    idAreaNum <= 0
  ) {
    return res.status(400).json({ errore: 'titolo (testo) e id_area (intero positivo) sono obbligatori' });
  }

  try {
    const risultato = await pool.query(
      `INSERT INTO segnalazione
         (titolo, descrizione, indirizzo, latitudine, longitudine,
          priorita, canale, id_utente, id_area, id_categoria)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, 'media'), $7, $8, $9, $10)
       RETURNING *`,
      [titolo.trim(), descrizione, indirizzo, latitudine, longitudine,
       priorita, canale, id_utente, idAreaNum, id_categoria]
    );
    res.status(201).json(risultato.rows[0]);
  } catch (err) {
    gestisciErrore(err, res);
  }
});

router.get('/', async (req, res) => {
  try {
    const filtro = filtroVisibilita(req.utente, 1);
    const risultato = await pool.query(
      `${SELECT_SEGNALAZIONE} WHERE ${filtro.sql} ORDER BY s.id`,
      filtro.valori
    );
    res.json(risultato.rows);
  } catch (err) {
    gestisciErrore(err, res);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const accesso = await verificaAccessoSegnalazione(req.params.id, req.utente);
    if (!accesso.ok) {
      return res.status(accesso.status).json({ errore: accesso.errore });
    }
    const risultato = await pool.query(`${SELECT_SEGNALAZIONE} WHERE s.id = $1`, [req.params.id]);
    res.json(risultato.rows[0]);
  } catch (err) {
    gestisciErrore(err, res);
  }
});

router.patch('/:id/stato', autorizza(OPERATORE, SQUADRA, ADMIN), async (req, res) => {
  const { stato } = req.body || {};

  if (!stato || typeof stato !== 'string') {
    return res.status(400).json({ errore: 'stato obbligatorio' });
  }

  const nuovoStato = stato.trim();

  if (!STATI_VALIDI.includes(nuovoStato)) {
    return res.status(400).json({ errore: `stato non valido: ${nuovoStato}` });
  }

  if (nuovoStato === 'assegnata') {
    return res.status(400).json({
      errore: 'Per assegnare usa POST /segnalazioni/:id/assegna indicando la squadra o la persona'
    });
  }

  if (!STATI_PER_RUOLO[req.utente.ruolo].includes(nuovoStato)) {
    return res.status(403).json({
      errore: `Il ruolo "${req.utente.ruolo}" non puo impostare lo stato "${nuovoStato}"`
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const segnalazione = await client.query(
      'SELECT id, stato, id_utente FROM segnalazione WHERE id = $1 FOR UPDATE',
      [req.params.id]
    );

    if (segnalazione.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ errore: 'Segnalazione non trovata' });
    }

    const statoCorrente = segnalazione.rows[0].stato;
    const idUtenteStorico = req.utente.id;

    if (req.utente.ruolo === SQUADRA) {
      const filtro = filtroVisibilita(req.utente, 2);
      const assegnata = await client.query(
        `SELECT 1 FROM segnalazione s WHERE s.id = $1 AND ${filtro.sql}`,
        [req.params.id, ...filtro.valori]
      );
      if (assegnata.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(403).json({ errore: 'Questa segnalazione non e assegnata a te o alla tua squadra' });
      }
    }

    try {
      validaTransizione(statoCorrente, nuovoStato);
    } catch (err) {
      await client.query('ROLLBACK');
      return res.status(400).json({ errore: err.message });
    }

    const risultato = await client.query(
      `UPDATE segnalazione
          SET stato = $1::varchar,
              chiusa_il = CASE
                WHEN $1::varchar = 'chiusa' THEN COALESCE(chiusa_il, now())
                ELSE NULL
              END
        WHERE id = $2
        RETURNING *`,
      [nuovoStato, req.params.id]
    );

    await client.query(
      `INSERT INTO storico_modifica (tipo_evento, campo, valore_precedente, valore_nuovo, id_segnalazione, id_utente)
       VALUES ('cambio_stato', 'stato', $1, $2, $3, $4)`,
      [statoCorrente, nuovoStato, req.params.id, idUtenteStorico]
    );

    await client.query('COMMIT');
    res.json(risultato.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    gestisciErrore(err, res);
  } finally {
    client.release();
  }
});

router.post('/:id/note', autorizza(SEGNALATORE, OPERATORE, SQUADRA, RESPONSABILE, ADMIN), async (req, res) => {
  const { testo } = req.body || {};
  const id_utente = req.utente.id;
  const id_segnalazione = req.params.id;

  if (typeof testo !== 'string' || !testo.trim()) {
    return res.status(400).json({ errore: 'Il testo della nota è obbligatorio' });
  }

  try {
    const accesso = await verificaAccessoSegnalazione(id_segnalazione, req.utente);
    if (!accesso.ok) {
      return res.status(accesso.status).json({ errore: accesso.errore });
    }

    const risultato = await pool.query(
      `INSERT INTO nota (id_segnalazione, id_utente, testo)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [id_segnalazione, id_utente, testo.trim()]
    );

    res.status(201).json(risultato.rows[0]);
  } catch (err) {
    gestisciErrore(err, res);
  }
});

router.get('/:id/note', async (req, res) => {
  try {
    const accesso = await verificaAccessoSegnalazione(req.params.id, req.utente);
    if (!accesso.ok) {
      return res.status(accesso.status).json({ errore: accesso.errore });
    }

    const risultato = await pool.query(
      `SELECT n.*, u.nome_cognome, n.creata_il AS data_ora
       FROM nota n
       LEFT JOIN utente u ON n.id_utente = u.id
       WHERE n.id_segnalazione = $1
       ORDER BY n.creata_il ASC`,
      [req.params.id]
    );
    res.json(risultato.rows);
  } catch (err) {
    gestisciErrore(err, res);
  }
});

router.post('/:id/assegna', autorizza(OPERATORE, ADMIN), async (req, res) => {
  const idSquadra = req.body?.id_squadra ?? null;
  const idPersona = req.body?.id_utente_assegnato ?? null;
  const idSegnalazione = req.params.id;

  if ((idSquadra === null) === (idPersona === null)) {
    return res.status(400).json({ errore: 'Indica una squadra (id_squadra) oppure una persona (id_utente_assegnato), non entrambe' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const segn = await client.query(
      'SELECT id, stato, id_squadra_assegnata, id_utente_assegnato FROM segnalazione WHERE id = $1 FOR UPDATE',
      [idSegnalazione]
    );
    if (segn.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ errore: 'Segnalazione non trovata' });
    }
    const attuale = segn.rows[0];

    if (!['valutata', 'assegnata'].includes(attuale.stato)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        errore: `Non si puo assegnare una segnalazione in stato "${attuale.stato}": deve essere "valutata" (o gia "assegnata" per riassegnarla)`
      });
    }

    let nomeAssegnatario;
    if (idSquadra !== null) {
      const sq = await client.query('SELECT nome FROM squadra WHERE id = $1 AND attiva', [idSquadra]);
      if (sq.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ errore: 'Squadra inesistente o non attiva' });
      }
      nomeAssegnatario = `squadra: ${sq.rows[0].nome}`;
    } else {
      const ut = await client.query(
        `SELECT u.nome_cognome, u.username FROM utente u JOIN ruolo r ON r.id = u.id_ruolo
          WHERE u.id = $1 AND u.attivo AND r.nome = $2`,
        [idPersona, SQUADRA]
      );
      if (ut.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ errore: 'La persona deve essere un utente attivo con ruolo "squadra"' });
      }
      nomeAssegnatario = `persona: ${ut.rows[0].nome_cognome || ut.rows[0].username}`;
    }

    await client.query(
      'UPDATE assegnazione SET terminata_il = now() WHERE id_segnalazione = $1 AND terminata_il IS NULL',
      [idSegnalazione]
    );
    await client.query(
      `INSERT INTO assegnazione (id_segnalazione, id_squadra, id_utente_assegnato, id_utente)
       VALUES ($1, $2, $3, $4)`,
      [idSegnalazione, idSquadra, idPersona, req.utente.id]
    );

    await client.query(
      `UPDATE segnalazione
          SET id_squadra_assegnata = $1,
              id_utente_assegnato  = $2,
              stato = 'assegnata'
        WHERE id = $3`,
      [idSquadra, idPersona, idSegnalazione]
    );

    await client.query(
      `INSERT INTO storico_modifica (tipo_evento, campo, valore_precedente, valore_nuovo, id_segnalazione, id_utente)
       VALUES ('assegnazione', 'assegnata_a', $1, $2, $3, $4)`,
      [
        attuale.id_squadra_assegnata ? `squadra #${attuale.id_squadra_assegnata}`
          : attuale.id_utente_assegnato ? `persona #${attuale.id_utente_assegnato}` : null,
        nomeAssegnatario, idSegnalazione, req.utente.id
      ]
    );
    if (attuale.stato === 'valutata') {
      await client.query(
        `INSERT INTO storico_modifica (tipo_evento, campo, valore_precedente, valore_nuovo, id_segnalazione, id_utente)
         VALUES ('cambio_stato', 'stato', 'valutata', 'assegnata', $1, $2)`,
        [idSegnalazione, req.utente.id]
      );
    }

    await client.query('COMMIT');

    const aggiornata = await pool.query(`${SELECT_SEGNALAZIONE} WHERE s.id = $1`, [idSegnalazione]);
    res.status(201).json(aggiornata.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    gestisciErrore(err, res);
  } finally {
    client.release();
  }
});

router.get('/:id/storico', async (req, res) => {
  try {
    const accesso = await verificaAccessoSegnalazione(req.params.id, req.utente);
    if (!accesso.ok) {
      return res.status(accesso.status).json({ errore: accesso.errore });
    }

    const risultato = await pool.query(
      `SELECT s.*, u.nome_cognome, s."timestamp" AS data_ora
       FROM storico_modifica s
       LEFT JOIN utente u ON s.id_utente = u.id
       WHERE s.id_segnalazione = $1
       ORDER BY s."timestamp" DESC`,
      [req.params.id]
    );
    res.json(risultato.rows);
  } catch (err) {
    gestisciErrore(err, res);
  }
});

module.exports = router;