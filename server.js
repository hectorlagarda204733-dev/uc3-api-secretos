require('dotenv').config();
const express = require('express');
const _ = require('lodash');
const { timingSafeEqual } = require('node:crypto');

async function cargarApiKey() {
  if (process.env.SECRET_SOURCE === 'vault') {
    if (!process.env.VAULT_ADDR || !process.env.VAULT_TOKEN) {
      throw new Error('Faltan VAULT_ADDR o VAULT_TOKEN');
    }
    const res = await fetch(`${process.env.VAULT_ADDR}/v1/secret/data/api-segura`, {
      headers: { 'X-Vault-Token': process.env.VAULT_TOKEN },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Bóveda no disponible (HTTP ${res.status})`);
    const body = await res.json();
    const key = body?.data?.data?.API_KEY;
    if (!key) throw new Error('La bóveda no contiene API_KEY');
    return key;
  }
  if (!process.env.API_KEY) {
    throw new Error('Falta API_KEY (entorno o Codespaces secret)');
  }
  return process.env.API_KEY;
}

function mismaClave(enviada, esperada) {
  if (typeof enviada !== 'string') return false;
  const a = Buffer.from(enviada);
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function iniciar() {
  const apiKey = await cargarApiKey(); // No se imprime ni se devuelve el valor.
  const app = express();
  app.get('/api/datos', (req, res) => {
    if (!mismaClave(req.get('x-api-key'), apiKey)) {
      return res.status(401).json({ error: 'no autorizado' });
    }
    res.json({ ok: true, lodash: _.VERSION });
  });
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '127.0.0.1', () => console.log(`API lista en puerto ${port}`));
}

iniciar().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
