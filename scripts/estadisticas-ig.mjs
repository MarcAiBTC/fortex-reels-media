// Solo lectura (GET). El resultado sale cifrado: el repositorio es público.
import { writeFileSync } from 'node:fs';
import { publicEncrypt, randomBytes, createCipheriv } from 'node:crypto';
const PUB = `-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAzhQVsDinFmIHFIXCkA4b
UlEdk6TXiin86z6/aP/Mp28/ltzCW4pmpZuPDFsMHFYj7XjvI+dag5xHUyg9b4eX
AxAJ3vSCpPUFH67yIgpsN5B/qpL8DuJVmI7w97WXfF8L0txsUSQHt5Ug80gTgQAq
7LzG1rhmzAEBpgF78Ch9bxMIG5DwCskypUHFmdqFm5J3Bygn3+/vCvrCw9PwkIra
hh9GjV+/l30YTUFgqV9n8Oj4iwY5BhmZgoob6hFJ53PoU8c7W01+++ZOeAbp9Deo
YJjJIiqcfmpckw8Qzpba5DmijzBvmlfVLGUSt6OnSDeRlzSMWketLITr5Bdt8LJ/
e2cJQtvkCxmqQ7nzD8MPPSkD/5o4HQg94kbpvwCKvEkmzIJ0hh15uH5OBe4WUr77
z2P+FLEjUQn5H0nsJj4EItl4J+NX0THkj+ntZHEttG08aa27Y4LnivcWV/gME36y
aKgXnDNzhvZcEZiMfA0qgc9LTr+wV560eOa9FMqSBdP9AgMBAAE=
-----END PUBLIC KEY-----`;
const { IG_USER_ID: id, IG_TOKEN: token } = process.env;
async function get(ruta, params = {}) {
  const u = new URL(`https://graph.facebook.com/${ruta}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const j = await (await fetch(u, { headers: { Authorization: `Bearer ${token}` } })).json();
  return j.error ? { error: `${j.error.message} (${j.error.code})` } : j;
}
const out = { leido: new Date().toISOString() };
out.cuenta = await get(id, { fields: 'username,followers_count,follows_count,media_count' });
const m = await get(`${id}/media`, { fields: 'id,caption,permalink,timestamp,media_product_type,like_count,comments_count', limit: '100' });
out.error_media = m.error; out.media = [];
const base = 'views,reach,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time,ig_reels_video_view_total_time';
const vals = (r) => Object.fromEntries((r.data || []).map((x) => [x.name, x.values?.[0]?.value ?? x.total_value?.value]));
for (const p of m.data || []) {
  const r = await get(`${p.id}/insights`, { metric: base });
  const s = await get(`${p.id}/insights`, { metric: 'reels_skip_rate' });
  out.media.push({ ...p, ins: vals(r), error: r.error, skip: vals(s), error_skip: s.error });
}
const dia = 86400, fin = Math.floor(Date.now() / 1000);
out.seguidores = await get(`${id}/insights`, { metric: 'follower_count', period: 'day', since: String(fin - 28 * dia), until: String(fin) });
out.cuenta28 = await get(`${id}/insights`, { metric: 'reach,views,profile_views,accounts_engaged,follows_and_unfollows', metric_type: 'total_value', period: 'day', since: String(fin - 28 * dia), until: String(fin) });
const k = randomBytes(32), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv);
const d = Buffer.concat([c.update(JSON.stringify(out), 'utf8'), c.final()]);
const enc = JSON.stringify({ k: publicEncrypt({ key: PUB, oaepHash: 'sha256' }, k).toString('base64'), iv: iv.toString('base64'), t: c.getAuthTag().toString('base64'), d: d.toString('base64') });
writeFileSync('estadisticas.enc.json', enc);
console.log(`Leídas ${out.media.length} publicaciones`);
console.log('ENC' + enc + 'FIN');
