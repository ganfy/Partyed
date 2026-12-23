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

// Cartas especiales de docs/probable.md.
export const probableSpecials = [
  { id: 'unanime', name: 'Unánime', text: 'Todos deben señalar a la misma persona o explicar sus diferencias.' },
  { id: 'auto', name: 'Autoincriminación', text: 'Todos pueden señalarse a sí mismos.' },
  { id: 'defiendete', name: 'Defiéndete', text: 'La persona más señalada tiene 30 segundos para defenderse.' },
  { id: 'venganza', name: 'Venganza', text: 'La persona más señalada elige a quién señalar en la siguiente ronda.' },
  { id: 'tribunal', name: 'El tribunal', text: 'La persona señalada puede interrogar a quienes la señalaron.' },
  { id: 'confesion', name: 'Confesión', text: 'La persona más señalada debe contar si la acusación tiene algo de verdad.' },
  { id: 'roles', name: 'Cambio de roles', text: 'Señala a quien crees que te señalaría a ti.' },
  { id: 'doble', name: 'Doble exposición', text: 'Elige dos personas en lugar de una.' },
];

// Cartas de giro y reglas opcionales de "Sin Salida". "effect" es lo que la app aplica sola.
export const twists = [
  { name: 'Giro inesperado', text: 'Después de las soluciones, quien lee añade una complicación.', effect: 'late' },
  { name: 'Cambio de escenario', text: 'Quien lee cambia una condición del problema.', effect: 'note', ask: 'La nueva condición…' },
  { name: 'Recurso obligatorio', text: 'Toda solución debe usar el objeto que elija el grupo.', effect: 'note', ask: 'El objeto elegido…' },
  { name: 'Solución colectiva', text: 'Construyan entre todos una única solución.', effect: 'together' },
  { name: 'Tiempo límite', text: 'Solo 30 segundos.', effect: 'fast' },
  { name: 'Presupuesto cero', text: 'Todas las soluciones deben ser gratuitas.' },
  { name: 'Presupuesto limitado', text: 'La solución no puede costar más de 50 soles.' },
  { name: 'Sin mentiras', text: 'Resuélvelo sin engañar a nadie.' },
  { name: 'Efecto dominó', text: 'Explica también las consecuencias de tu solución.' },
  { name: 'Abogado del diablo', text: 'Al final, quien lee busca un defecto en la solución ganadora.' },
  { name: 'Sin restricciones', text: 'Propón absolutamente cualquier cosa, por absurda que sea.' },
];
