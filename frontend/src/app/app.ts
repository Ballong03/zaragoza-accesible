import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { distinctUntilChanged, filter, map, skip, tap } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { StartupService } from './core/startup/startup.service';
import { ThemeService } from './core/theme/theme.service';
import { StartupScreen } from './shared/startup-screen/startup-screen';
import { LoadingBar } from './shared/loading-bar/loading-bar';
import { Logo } from './shared/logo/logo';
import { ServerStatusBanner } from './shared/server-status-banner/server-status-banner';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ServerStatusBanner, Logo, StartupScreen, LoadingBar],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
  host: { class: 'd-flex flex-column min-vh-100', '(document:keydown.escape)': 'closeMenu(true)' },
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly startup = inject(StartupService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  /** Menú plegable en pantallas estrechas. */
  protected readonly menuOpen = signal(false);
  /** Páginas a ancho y alto completos (el mapa): sin contenedor ni pie en escritorio. */
  protected readonly fullLayout = signal(false);
  private readonly menuToggle = viewChild.required<ElementRef<HTMLButtonElement>>('menuToggle');

  constructor() {
    // Al cambiar de página (no en la carga inicial) se mueve el foco a <main>
    // para que el lector de pantalla anuncie el nuevo contenido.
    this.router.events.pipe(
        filter((e) => e instanceof NavigationEnd),
        tap(() => {
          this.menuOpen.set(false);
          let r = this.router.routerState.snapshot.root;
          while (r.firstChild) r = r.firstChild;
          this.fullLayout.set(r.data['layout'] === 'full');
        }),
        // Solo cuando cambia la página: un cambio de ?parámetros (p. ej. las pestañas de
        // «Avisos») no debe quitar el foco a quien está usando el teclado.
        map((e) => (e as NavigationEnd).urlAfterRedirects.split(/[?#]/)[0]),
        distinctUntilChanged(),
        skip(1),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.main().nativeElement.focus());
  }

  // Con <base href="/"> un enlace "#contenido" apuntaría a "/#contenido" y recargaría la portada;
  // por eso se mueve el foco a <main> sin navegar.
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  protected closeMenu(returnFocus: boolean): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (returnFocus) this.menuToggle().nativeElement.focus();
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }
}
