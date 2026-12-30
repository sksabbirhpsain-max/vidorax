# VidoraX
1. Install Node 18+. Copy `.env.example` to `.env` and set a strong ADMIN_PASSWORD.
2. `node server.js`, then open http://localhost:3000 (admin: /admin).

## Media API (you supply)
Use a provider that is licensed or authorized to deliver the media. The server POSTs `{"url":"..."}` with `Authorization: Bearer KEY` and expects
`{"thumbnail":"https://...","items":[{"type":"video|audio|image","url":"https://...","label":"1080p"}]}`.
A provider with a different format needs a small change in `resolve()`.

## Deploy
Any Node host with a persistent disk (for `data/db.json`). Start command `node server.js`; set the variables above, NODE_ENV=production, and use HTTPS.
Behind a proxy, rate limits are shared by all visitors until you read the proxy's client IP.
