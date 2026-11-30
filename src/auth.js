const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');
const { autentica } = require('./middleware/auth');

const router = express.Router();

const HASH_FITTIZIO = '$2b$10$0NKT8ICtPaWeqcBdGUINTuWuYVIUi2HI469UBnS2LnSc8kKOmzRYu';

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};

  if (
    typeof username !== 'string' ||
    typeof password !== 'string' ||
    !username.trim() ||
    !password
  ) {
    return res.status(400).json({ success: false, message: 'Username e password sono obbligatori' });
  }

  try {
    const risultato = await pool.query(
      `SELECT u.id, u.username, u.email, u.nome_cognome, u.password_hash, u.attivo, r.nome AS ruolo
         FROM utente u
         JOIN ruolo r ON r.id = u.id_ruolo
        WHERE u.username = $1 OR u.email = $1`,
      [username.trim()]
    );
    const utente = risultato.rows[0];

    const passwordOk = await bcrypt.compare(password, utente ? utente.password_hash : HASH_FITTIZIO);

    if (!utente || !utente.attivo || !passwordOk) {
      return res.status(401).json({ success: false, message: 'Credenziali non valide' });
    }

    const token = jwt.sign(
      { id: utente.id, email: utente.email, ruolo: utente.ruolo },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login effettuato con successo',
      token,
      user: {
        id: utente.id,
        username: utente.username,
        email: utente.email,
        nome_cognome: utente.nome_cognome,
        role: utente.ruolo
      }
    });
  } catch (err) {
    console.error('Errore durante il login:', err.message);
    return res.status(500).json({ success: false, message: 'Errore interno del server' });
  }
});

router.get('/me', autentica, (req, res) => {
  res.json(req.utente);
});

module.exports = router;