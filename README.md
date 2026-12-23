# Partyed

Juegos de fiesta multijugador. Alguien crea una sala, comparte el código (o el enlace) y cada quien juega desde su celular.

## Juegos

| Juego | Personas | Cómo va |
| --- | --- | --- |
| Cartas incómodas | 3+ | Completar la frase con cartas o en modo libre; quien juzga elige. |
| Preguntas anónimas | 2+ | Cada quien deja preguntas sin firma, caen al azar a otra persona. Si pasa o se acaba el tiempo, hay castigo. |
| ¿Quién es más probable? | 3+ | Votación secreta. |

## Correrlo

```bash
npm install
npm start      # http://localhost:3000
npm test
```

En la misma red wifi, los demás entran a `http://IP-DE-TU-COMPU:3000`.
Cada navegador es una sola persona: para probar a solas usa ventanas de incógnito de navegadores distintos o varios dispositivos.

## Publicarlo

Necesita un servidor Node que se quede encendido (Render, Railway, Fly.io…); no sirve un hosting solo estático ni serverless.
Comando de instalación: `npm install`. Comando de arranque: `npm start`. El puerto se toma de `PORT`.

Las salas viven en memoria: se pierden si el servidor se reinicia, y funciona con una sola instancia.

## Personalizar

- Cartas: `server/data/cartas.js`
- Castigos: `server/data/castigos.js` (o escríbelos al iniciar la partida)
- Preguntas de "¿Quién es más probable?": `server/data/probable.js`

## Agregar un juego

1. Crea `server/games/mijuego.js` con `id`, `name`, `description`, `minPlayers`, `create`, `action`, `view` y, si espera a todos, `playersChanged`. Regístralo en `server/games/index.js`.
2. Crea `public/games/mijuego.js` que exporte `options` y `View`, y agrégalo a `screens` en `public/app.js`.

`view` recibe quién mira: no envíes ahí nada que esa persona no deba saber.
