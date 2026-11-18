import { Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { ServerStatusBanner } from './shared/server-status-banner/server-status-banner';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ServerStatusBanner],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
  host: { class: 'd-flex flex-column min-vh-100' },
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    // Al cambiar de página (no en la carga inicial) se mueve el foco a <main>
    // para que el lector de pantalla anuncie el nuevo contenido.
    this.router.events.pipe(
        filter((e) => e instanceof NavigationEnd),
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

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }
}
