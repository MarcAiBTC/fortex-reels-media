# Fortex · vídeos de los reels

Vídeos públicos que Buffer descarga para publicarlos en TikTok, Instagram y YouTube.

## Publicación automática en Instagram (sin Buffer)
- `cola-instagram.json`: reels pendientes (`cuando` en hora de Madrid, `video`, `portada_ms`, `texto`).
- `.github/workflows/publicar-instagram.yml` arranca al subir cambios a la cola, espera despierto hasta la hora exacta (scripts/esperar.mjs), publica con la API oficial y se relanza si quedan reels (el cron de GitHub no es puntual)
  (`scripts/publicar-instagram.mjs`). Al publicar, apunta el enlace en `publicado`.
- Secretos del repo: `IG_USER_ID`, `IG_TOKEN` (token de usuario del sistema, no caduca).
