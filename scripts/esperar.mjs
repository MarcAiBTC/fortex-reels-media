// Espera dentro de GitHub Actions hasta la hora del próximo reel de cola-instagram.json (el cron de GitHub se salta horas,
// así que no nos fiamos de él: un «vigilante» espera despierto y publica en el minuto exacto).
// Cada 5 min vuelve a leer la cola (git pull) por si se ha añadido o cambiado un reel.
// Sale cuando: toca publicar algo (o ya tocaba), no queda nada pendiente, o se acerca el límite de 6 h de GitHub.
// Escribe en $GITHUB_OUTPUT «pendientes=N» (reels por publicar que aún están a tiempo) para el relevo.
import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const LIMITE_MS = 5.5 * 3600e3;          // GitHub corta los trabajos a las 6 h
const MAX_RETRASO_MS = 6 * 3600e3;       // igual que publicar-instagram.mjs
const inicio = Date.now();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const hora = (ms) => new Date(ms).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' });

function pendientes() {
  try { execFileSync('git', ['pull', '-q', '--ff-only'], { stdio: 'ignore' }); } catch { /* sin cambios o sin red: seguimos con lo que hay */ }
  const cola = JSON.parse(readFileSync(new URL('../cola-instagram.json', import.meta.url), 'utf8'));
  return cola.filter((r) => !r.publicado && Date.parse(r.cuando) > Date.now() - MAX_RETRASO_MS)
    .map((r) => ({ id: r.id, t: Date.parse(r.cuando) })).sort((a, b) => a.t - b.t);
}
function salir(motivo, n) {
  console.log(motivo);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `pendientes=${n}\n`);
  process.exit(0);
}

for (;;) {
  const p = pendientes();
  if (!p.length) salir('Nada pendiente en la cola.', 0);
  const falta = p[0].t - Date.now();
  if (falta <= 20e3) salir(`Toca ya: ${p[0].id} (${hora(p[0].t)})`, p.length);
  if (Date.now() - inicio > LIMITE_MS) salir(`Límite de tiempo; el relevo seguirá esperando a ${p[0].id} (${hora(p[0].t)})`, p.length);
  console.log(`Esperando a ${p[0].id} · ${hora(p[0].t)} · faltan ${Math.round(falta / 60e3)} min`);
  await espera(Math.min(falta - 10e3, 5 * 60e3, LIMITE_MS - (Date.now() - inicio) + 1e3));
}
