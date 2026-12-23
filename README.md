# MGAN (Partyed)

Juegos de fiesta multijugador. Alguien crea una sala, comparte el código (o el enlace) y cada quien juega desde su celular.

## Juegos

| Juego | Personas | Cómo va |
| --- | --- | --- |
| Sin Contexto | 3+ | Completar la frase con cartas o en modo libre. Decide un juez que rota o votan todos. |
| Confesionario | 2+ | Cada quien deja preguntas sin firma, caen al azar a otra persona. Si pasa o se acaba el tiempo, hay castigo: al azar o escrito por el grupo. |
| Dedocracia | 3+ | Todos señalan a la vez. 6 niveles (desbloqueables por votación) y 8 cartas especiales. |
| Sin Salida | 3+ | Cada quien propone una solución a un problema y se vota la mejor. Con cartas de giro. |

## Cómo se conectan

No hay servidor de juego. El celular de quien crea la sala es el anfitrión y los demás se conectan directo a él (WebRTC). El servicio público de PeerJS solo los presenta entre sí.

- El anfitrión debe dejar la página abierta y en primer plano. Si la recarga, la partida se recupera.
- En algunas redes (datos móviles o wifi institucional restrictivas) la conexión directa puede fallar; usar todos la misma wifi suele ayudar.
- El dispositivo anfitrión guarda toda la partida, incluidas las manos y los autores de las preguntas: alguien con conocimientos técnicos podría verlos ahí.

## Correrlo en tu computadora

```bash
npm install
npm start      # http://localhost:3000
npm test
```

## Publicación (GitHub Pages)

1. Una sola vez: en el repo, **Settings → Pages → Source: GitHub Actions**.
2. Cada push ejecuta las pruebas y publica la carpeta `public/`.

## Personalizar

- Cartas y preguntas de "¿Quién es más probable?": edita `docs/barajas.md`, `docs/probable.md` o `docs/sin-salida.md` y corre `npm run cartas`
- Cartas especiales: `public/data/especiales.js`
- Castigos: `public/data/castigos.js` (o escríbelos al iniciar la partida)

## Agregar un juego

1. Crea `public/logica/mijuego.js` con `id`, `name`, `description`, `minPlayers`, `create`, `action`, `view` y, si espera a todos, `playersChanged`. Regístralo en `public/logica/index.js`.
2. Crea `public/pantallas/mijuego.js` que exporte `help`, `options` y `View`, y agrégalo a `screens` en `public/app.js`.

El estado debe ser JSON puro para que la partida se pueda recuperar. `view` recibe quién mira: no envíes ahí nada que esa persona no deba saber.

El contenido de las cartas es para mayores de 18 años.
