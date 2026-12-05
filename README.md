# Fortex · vídeos de los reels

Vídeos públicos que Buffer descarga para publicarlos en TikTok, Instagram y YouTube.

## Publicación automática en Instagram (sin Buffer)
- `cola-instagram.json`: reels pendientes (`cuando` en hora de Madrid, `video`, `portada_ms`, `texto`).
- `.github/workflows/publicar-instagram.yml` se ejecuta cada 15 min y publica lo que toque con la API oficial
  (`scripts/publicar-instagram.mjs`). Al publicar, apunta el enlace en `publicado`.
- Secretos del repo: `IG_USER_ID`, `IG_TOKEN` (token de usuario del sistema, no caduca).
