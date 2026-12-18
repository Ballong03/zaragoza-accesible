export const environment = {
  production: true,
  // Mismo dominio: Vercel reenvía /api/* al back de Render (ver vercel.json). Así el navegador no
  // habla directamente con Render, cuyo Cloudflare puede pedir una comprobación anti-bots que la app no puede pasar.
  apiUrl: '/api',
  // ID de cliente OAuth de Google (público, no es secreto). Vacío: no sale el botón de Google.
  googleClientId: '212046130840-te9tjheq5vlmoil408v0vqknt5f5teld.apps.googleusercontent.com',
};
