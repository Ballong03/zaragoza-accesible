/** La IA no está disponible: sin clave, cuota agotada, servicio saturado, timeout o respuesta inválida. */
export class AiUnavailableError extends Error {
  constructor(message = 'La IA no está disponible') {
    super(message);
    this.name = 'AiUnavailableError';
  }
}
