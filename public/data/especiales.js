// Cartas especiales de docs/barajas.md. "effect" es lo que la app aplica sola; el resto lo cumple el grupo.
export const specials = [
  { name: 'MULTIVERSO', text: 'Puedes combinar dos cartas blancas.', effect: 'double' },
  { name: 'CAMBIO DE DESTINO', text: 'Todos pasan sus cartas al jugador de la derecha.', effect: 'rotate' },
  { name: 'CONFESIONARIO', text: 'Todos deben revelar si alguna vez les pasó algo parecido.' },
  { name: 'SIN ESCAPATORIA', text: 'El ganador debe explicar por qué eligió esa combinación.' },
  { name: 'EL ACUSADO', text: 'El grupo vota quién es más probable que protagonice la situación.' },
  { name: 'FUNADO', text: 'El grupo puede exigir que defiendas tu combinación.' },
  { name: 'CAMEO', text: 'Puedes incorporar el nombre de cualquier celebridad a tu respuesta.' },
  { name: 'CANCELADO', text: 'El ganador debe explicar por qué su combinación no debería salir de la habitación.' },
  { name: "DIRECTOR'S CUT", text: 'El jugador puede añadir una frase adicional a su respuesta.' },
  { name: 'NPC', text: 'Todos deben jugar su carta más absurda.' },
];
