import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CONTACT_EMAIL as CONTACT } from '../../core/contact/contact';

/** Política de privacidad: qué datos guarda la app, para qué y cómo pedir que se borren. */
@Component({
  selector: 'app-privacy-page',
  imports: [RouterLink],
  host: { class: 'd-block za-page-narrow' },
  template: `
    <article class="za-card p-4 p-md-5 za-prose">
      <h1>Política de privacidad</h1>
      <p class="text-body-secondary">Última actualización: 27 de noviembre de 2026</p>

      <p>
        Zaragoza a Paso es la práctica final de un máster de desarrollo web: un mapa de rutas
        accesibles de Zaragoza con avisos de la comunidad. Esta página explica qué datos guarda,
        para qué y cómo puedes pedir que se borren.
      </p>

      <h2>Qué datos guardamos</h2>
      <ul>
        <li><strong>Tu cuenta:</strong> nombre, email y tu contraseña cifrada (nunca la contraseña en claro).</li>
        <li>
          <strong>Si entras con Google:</strong> tu nombre, tu email y el identificador de tu
          cuenta de Google. No guardamos tu foto, tus contactos ni nada más de Google, y solo
          pedimos los permisos básicos de identificación (nombre y email).
        </li>
        <li>
          <strong>Tu perfil de movilidad</strong> (por ejemplo, silla de ruedas o carrito), si lo
          rellenas, para calcular rutas adaptadas a ti.
        </li>
        <li>
          <strong>Los avisos que publicas:</strong> la ubicación, la descripción, el tipo y, si la
          añades, la foto. Las fotos se guardan sin sus datos internos (como la ubicación GPS de
          la cámara). Los avisos aceptados se muestran a todo el mundo en el mapa, sin tu nombre.
        </li>
      </ul>
      <p>
        Las rutas que calculas y las preguntas al asistente no se guardan con tu cuenta. Tu
        sesión se guarda en tu navegador (almacenamiento local) para no pedirte la contraseña
        en cada visita. No usamos cookies de publicidad ni de analítica.
      </p>

      <h2>Para qué los usamos</h2>
      <ul>
        <li>Para que puedas entrar en tu cuenta, publicar avisos y calcular rutas para tu perfil.</li>
        <li>Para que el equipo de moderación revise los avisos antes de publicarlos.</li>
      </ul>
      <p><strong>No vendemos ni cedemos tus datos a nadie</strong> ni los usamos para publicidad.</p>

      <h2>Servicios que intervienen</h2>
      <ul>
        <li><strong>Vercel</strong> (la web), <strong>Render</strong> (el servidor) y <strong>Supabase</strong> (la base de datos y las fotos), donde se alojan los datos.</li>
        <li><strong>Google</strong>, solo si eliges «Continuar con Google», para confirmar quién eres.</li>
        <li>
          <strong>Gemini</strong> (inteligencia artificial de Google), que recibe solo texto: la
          descripción y el tipo de los avisos y las preguntas al asistente. Nunca recibe fotos,
          nombres, emails ni identificadores de usuario.
        </li>
        <li><strong>OpenRouteService</strong>, que recibe el origen y el destino para calcular las rutas.</li>
      </ul>

      <h2>Cuánto tiempo los guardamos</h2>
      <p>
        Mientras tengas la cuenta. Puedes borrarla cuando quieras desde «Mi cuenta», con «Borrar mi
        cuenta»: se borran tu cuenta, tu perfil de movilidad y tus lugares guardados. Tus avisos siguen
        publicados sin tu nombre ni tu cuenta, o se borran también, con sus fotos, si lo marcas al borrar.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Puedes pedir ver, corregir o borrar tus datos, o retirar el acceso con Google, escribiendo a
        <a [href]="'mailto:' + contact">{{ contact }}</a>. También puedes quitar el acceso de la app desde
        la página de seguridad de tu cuenta de Google.
      </p>

      <p class="mt-4 mb-0"><a routerLink="/">Volver al mapa</a></p>
    </article>
  `,
})
export class PrivacyPage {
  protected readonly contact = CONTACT;
}
