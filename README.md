# UC3 · API segura: claves y secretos

Práctica académica. **Nunca publiques credenciales reales**. Este repositorio se publica sin
la clave deliberadamente insegura: el ejercicio de detección se hace **en un commit local**
del Codespace que se elimina antes del primer `git push`. No tomes capturas con el valor.

## 1. Preparación en Codespaces

Abre este repositorio en un Codespace de 2 núcleos. En la terminal:

```bash
printf '\n.env\nvault.log\nvault.zip\ngitleaks.tar.gz\n' >> .gitignore
git add .gitignore && git commit -m "Ignorar artefactos locales"
git push
npm ci
```

El commit inicial de la práctica (`90fce22`) fijaba `lodash@4.17.15`
**solo por motivos didácticos**. Dependabot corrigió el lockfile
en el [PR #1](https://github.com/hectorlagarda204733-dev/uc3-api-secretos/pull/1);
`main` ahora usa `lodash@4.18.1`. Si repites el ejercicio, hazlo en
un Codespace o clon de laboratorio y no vuelvas a publicar la versión vulnerable.

## 2. Gitleaks: fuga local sin push

Sobrescribe *temporalmente* `server.js` con la versión insegura del PDF
(página de la práctica, paso 2), que contiene una **clave ficticia**,
y confirma `server.js` en un commit local sin `push`. Instala Gitleaks:

```bash
curl -sSfL -o gitleaks.tar.gz https://github.com/gitleaks/gitleaks/releases/download/v8.18.4/gitleaks_8.18.4_linux_x64.tar.gz
tar -xzf gitleaks.tar.gz gitleaks && sudo mv gitleaks /usr/local/bin/
git add server.js && git commit -m "v1 insegura (solo local; no push)"
gitleaks detect --source . -c .gitleaks.toml --redact -v
```

El último comando debe encontrar `lab-api-key` y terminar con código 1.
**No pegues el valor de la clave en el reporte.** Evita usar `git log -p`
sin filtrar/redactar, pues mostraría la clave.

Para borrar **solo el commit temporal que acabas de crear**, vuelve al
commit remoto limpio. El procedimiento siguiente descarta únicamente
la versión insegura del laboratorio; conserva antes cualquier otro cambio
que quieras guardar:

```bash
git reset --soft origin/main
git restore --staged .
# Vuelve a copiar server.js seguro desde el estado original del repositorio:
git show origin/main:server.js > server.js
gitleaks detect --source . -c .gitleaks.toml --redact -v
git log --oneline -3
```

La segunda ejecución debe quedar sin hallazgos. En este caso **nunca** se hizo
push de la clave ficticia. Si una clave real se publicó, hay que revocarla/
rotarla, purgar historial y retirar copias/cachés expuestas.

## 3. Entorno y Codespaces secret

En Codespaces, para probar localmente sin revelar el valor en una captura:

```bash
printf 'API_KEY=%s\n' "$(openssl rand -hex 24)" > .env
node server.js &
curl -s -o /dev/null -w 'sin clave: %{http_code}\n' http://127.0.0.1:3000/api/datos
KEY=$(sed -n 's/^API_KEY=//p' .env)
curl -s -o /dev/null -w 'con clave: %{http_code}\n' -H "x-api-key: $KEY" http://127.0.0.1:3000/api/datos
kill %1
```

Después crea un secreto de Codespaces llamado `API_KEY` en
https://github.com/settings/codespaces, restringido a este repositorio;
asigna **otro** valor generado con `openssl rand -hex 24`. Borra el `.env`
local, reconstruye el contenedor (Codespaces: Rebuild Container) y verifica
`printenv API_KEY | wc -c` (solo longitud; **no `printenv API_KEY`**).
No copies contraseñas, tokens de Vault o `.env` a los logs ni al PDF.

## 4. Vault de laboratorio en Codespaces

Instalación del PDF (Linux x64) y arranque **solo de laboratorio**, sin exponer
los puertos al público:

```bash
curl -fsSL -o vault.zip https://releases.hashicorp.com/vault/1.17.2/vault_1.17.2_linux_amd64.zip
unzip vault.zip && sudo mv vault /usr/local/bin/
vault server -dev -dev-root-token-id="root-lab" > vault.log 2>&1 &
export VAULT_ADDR=http://127.0.0.1:8200 VAULT_TOKEN=root-lab SECRET_SOURCE=vault
vault kv put secret/api-segura API_KEY="$(openssl rand -hex 24)"
vault audit enable file file_path=/tmp/vault_audit.log
node server.js &
KEY=$(vault kv get -field=API_KEY secret/api-segura)
curl -s -o /dev/null -w 'antes de rotar: %{http_code}\n' -H "x-api-key: $KEY" http://127.0.0.1:3000/api/datos
vault kv put secret/api-segura API_KEY="$(openssl rand -hex 24)"
vault kv metadata get secret/api-segura
```

Para que la API recargue la clave hay que **reiniciarla**: carga el secreto al
arrancar; no rota en caliente. Tras detener el proceso `node server.js` con
`jobs`/`kill`, vuelve a iniciarlo y comprueba:

```bash
node server.js &
curl -s -o /dev/null -w 'clave vieja: %{http_code}\n' -H "x-api-key: $KEY" http://127.0.0.1:3000/api/datos
NEW=$(vault kv get -field=API_KEY secret/api-segura)
curl -s -o /dev/null -w 'clave nueva: %{http_code}\n' -H "x-api-key: $NEW" http://127.0.0.1:3000/api/datos
tail -n 1 /tmp/vault_audit.log
```

Nunca usar en producción el token root `root-lab`, almacenamiento en memoria
ni HTTP. En producción: TLS, AppRole/Kubernetes/IAM, política de solo lectura,
almacenamiento persistente y auditoría gestionada.

## 5. Dependabot y cierre

En esta práctica se activaron `Dependabot alerts`
y `Dependabot security updates`. Revisa la alerta de lodash, su
**CVE/GHSA/CVSS/CWE concretos** y el PR sugerido. Lee el diff antes
de fusionarlo. Aunque el PDF indica `lodash >=4.17.21` para
CVE-2021-23337, en 2026 también existe CVE-2026-4800 (afecta hasta
4.17.23): se necesita **lodash >=4.18.0**, mejor **4.18.1 o posterior**.
Hubo cinco alertas para 4.17.15: la #5 es CVE-2026-4800,
CVSS 8.1, CWE-94; registra los detalles de la alerta real.

```bash
git pull
npm ci
npm ls lodash
npm audit --audit-level=high
npm test
git status --short
```

Guarda capturas de E1–E6 sin mostrar claves o tokens, detén Vault/API y
**detén el Codespace** en la web para conservar la cuota gratuita.
