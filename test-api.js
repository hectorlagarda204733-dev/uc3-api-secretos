// Pruebas locales sin capturar ni mostrar secretos. Uso: npm test.
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');

async function main() {
  const port = 34000 + Math.floor(Math.random() * 1000);
  const key = randomBytes(24).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname,
    env: { ...process.env, API_KEY: key, SECRET_SOURCE: '', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const url = `http://127.0.0.1:${port}/api/datos`;
    let ready = false;
    for (let i = 0; i < 50; i++) {
      if (child.exitCode !== null) throw new Error('La API terminó antes de responder');
      try {
        await fetch(url);
        ready = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.ok(ready, 'La API no inició');
    const sin = await fetch(url);
    const mal = await fetch(url, { headers: { 'x-api-key': 'incorrecta' } });
    const bien = await fetch(url, { headers: { 'x-api-key': key } });
    assert.equal(sin.status, 401);
    assert.equal(mal.status, 401);
    assert.equal(bien.status, 200);
    assert.equal((await bien.json()).ok, true);
    console.log('API local: sin clave 401; clave incorrecta 401; clave correcta 200.');
    console.log('Versión lodash:', require('lodash').VERSION);
  } finally {
    child.kill();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
