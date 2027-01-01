# Kasino

Det klassiske danske kortspil Kasino til telefon og computer. Spil mod computeren, eller spil med venner på afstand.

- `docs/` er selve spillet. `engine.js` er reglerne og computerspillerne, og `index.html` er det, man ser.
- `server/` er serveren til spil med venner. `bord.mjs` er bordet, og `index.mjs` holder forbindelserne (Cloudflare Workers og Durable Objects).
- `test/` kontrollerer reglerne og serveren.

Serveren deler kort ud og kontrollerer hvert træk. Hver spiller får kun sine egne kort at se.

## Kør det selv

```
npm install
npm start      # spil og server på http://localhost:8787
npm test
```

## Læg det på nettet

`npm run deploy` lægger både spil og server op hos Cloudflare. Forbindes projektet til Cloudflare, sker det af sig selv, hver gang `main` ændres.
