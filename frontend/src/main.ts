import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { environment } from './environments/environment';

// Estadísticas de visitas de Vercel (Web Analytics): solo en producción, donde Vercel sirve el script.
if (environment.production) {
  const analytics = document.createElement('script');
  analytics.src = '/_vercel/insights/script.js';
  analytics.defer = true;
  document.head.appendChild(analytics);
}

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
