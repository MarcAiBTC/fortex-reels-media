// Publica en Instagram los reels de cola-instagram.json cuya hora ya ha llegado.
// Lo ejecuta GitHub Actions cada 15 minutos (.github/workflows/publicar-instagram.yml).
// Necesita IG_USER_ID e IG_TOKEN como variables de entorno (secretos de GitHub). Nunca imprime el token.
// PRUEBA=1 → solo dice qué haría, sin publicar ni tocar la cola.
import { readFileSync, writeFileSync } from 'node:fs';

const COLA = new URL('../cola-instagram.json', import.meta.url);
const BASE_VIDEOS = 'https://marcaibtc.github.io/fortex-reels-media/';
const MAX_RETRASO_H = 6; // si GitHub se retrasa más que esto, no publica (avisa en el registro)
const { IG_USER_ID: id, IG_TOKEN: token, PRUEBA } = process.env;
if (!id || !token) throw new Error('Faltan los secretos IG_USER_ID / IG_TOKEN');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const primeraLinea = (t) => (t || '').split('\n')[0].trim();

async function api(metodo, ruta, params = {}) {
  const url = new URL(`https://graph.facebook.com/${ruta}`);
  const opciones = { method: metodo, headers: { Authorization: `Bearer ${token}` } };
  if (metodo === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else opciones.body = new URLSearchParams(params);
  const json = await (await fetch(url, opciones)).json();
  if (json.error) throw new Error(`${json.error.message} (código ${json.error.code})`);
  return json;
}

const cola = JSON.parse(readFileSync(COLA, 'utf8'));
const ahora = Date.now();
let cambios = false;

for (const reel of cola) {
  if (reel.publicado) continue;
  const cuando = Date.parse(reel.cuando);
  if (Number.isNaN(cuando)) { console.log(`⚠️ ${reel.id}: fecha no válida`); continue; }
  if (cuando > ahora) { console.log(`⏳ ${reel.id}: toca el ${reel.cuando}`); continue; }
  if (ahora - cuando > MAX_RETRASO_H * 3600e3) { console.log(`⚠️ ${reel.id}: se pasó la hora hace más de ${MAX_RETRASO_H} h, no lo publico`); continue; }

  // Seguro contra duplicados: si ya hay una publicación reciente con la misma primera línea, la damos por hecha.
  const recientes = await api('GET', `${id}/media`, { fields: 'caption,permalink', limit: '10' });
  const ya = (recientes.data || []).find((m) => primeraLinea(m.caption) === primeraLinea(reel.texto));
  if (ya) {
    console.log(`✅ ${reel.id}: ya estaba publicado (${ya.permalink})`);
    reel.publicado = { enlace: ya.permalink, nota: 'encontrado ya publicado' };
    cambios = true;
    continue;
  }

  if (PRUEBA) { console.log(`🧪 ${reel.id}: AHORA LO PUBLICARÍA (${reel.video})`); continue; }

  console.log(`🚀 ${reel.id}: subiendo ${reel.video}`);
  const params = {
    media_type: 'REELS',
    video_url: BASE_VIDEOS + reel.video,
    caption: reel.texto,
    share_to_feed: 'true',
  };
  // Reel de prueba (solo a no seguidores): "prueba": true → Instagram lo comparte solo con todos si va bien;
  // "prueba": "manual" → lo decide Marc en la app. Necesita 200 seguidores (Instagram lo rechaza antes).
  if (reel.prueba) {
    params.trial_params = JSON.stringify({ graduation_strategy: reel.prueba === 'manual' ? 'MANUAL' : 'SS_PERFORMANCE' });
    delete params.share_to_feed;
  }
  if (reel.portada_ms != null) params.thumb_offset = String(reel.portada_ms);
  // Portada dibujada aparte (desde el 7 dic): si la hay, manda sobre portada_ms
  if (reel.portada) params.cover_url = BASE_VIDEOS + reel.portada;
  // Si Instagram no acepta la portada, se publica igual con el fotograma de portada_ms (mejor sin portada que sin reel)
  async function subir(p) {
    const { id: contenedor } = await api('POST', `${id}/media`, p);
    let estado = '';
    for (let i = 0; i < 60 && estado !== 'FINISHED'; i++) {
      await espera(10_000);
      const r = await api('GET', contenedor, { fields: 'status_code,status' });
      estado = r.status_code;
      if (estado === 'ERROR' || estado === 'EXPIRED') throw new Error(`Instagram rechazó ${reel.id}: ${r.status}`);
    }
    if (estado !== 'FINISHED') throw new Error(`${reel.id}: Instagram tardó demasiado en procesar el vídeo`);
    return contenedor;
  }
  let contenedor;
  if (params.trial_params) {
    try { contenedor = await subir(params); }
    catch (e0) {
      // Primero, como con los normales: si falla con la portada, otra vez sin ella (sigue siendo de prueba)
      if (params.cover_url && !/trial/i.test(e0.message)) {
        console.log(`⚠️ ${reel.id}: falló con la portada (${e0.message}); lo subo sin ella`);
        delete params.cover_url;
        try { contenedor = await subir(params); } catch (e1) { e0 = e1; }
      }
      if (!contenedor) {
      const e = e0;
      // Por defecto NO se publica normal (podría ser una resubida que no queremos en el perfil).
      // "si_falla_prueba": "normal" en la cola → entonces sí, como reel normal.
      if (reel.si_falla_prueba !== 'normal') throw new Error(`${reel.id}: no se pudo como reel de prueba: ${e.message}`);
      console.log(`⚠️ ${reel.id}: no se pudo como reel de prueba (${e.message}); lo publico normal`);
      delete params.trial_params; params.share_to_feed = 'true';
      }
    }
  }
  if (!contenedor) try { contenedor = await subir(params); }
  catch (e) {
    if (!params.cover_url) throw e;
    console.log(`⚠️ ${reel.id}: falló con la portada (${e.message}); lo subo sin ella`);
    delete params.cover_url; contenedor = await subir(params);
  }
  const { id: media } = await api('POST', `${id}/media_publish`, { creation_id: contenedor });
  const { permalink } = await api('GET', media, { fields: 'permalink' });
  console.log(`✅ ${reel.id}: publicado ${permalink}`);
  reel.publicado = { enlace: permalink, fecha: new Date().toISOString() };
  cambios = true;
}

if (cambios && !PRUEBA) writeFileSync(COLA, JSON.stringify(cola, null, 2) + '\n');
