import { Spinner } from '../../../shared/spinner/spinner';
import { Logo } from '../../../shared/logo/logo';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { GoogleButton } from '../../../shared/google-button/google-button';
import { safeReturnUrl } from '../return-url';
import { PasswordToggle } from '../../../shared/password-toggle/password-toggle';
import { CONTACT_EMAIL } from '../../../core/contact/contact';

@Component({
  selector: 'app-login-page',
  imports: [Spinner, ReactiveFormsModule, RouterLink, Logo, GoogleButton, PasswordToggle],
  templateUrl: './login.page.html',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('volver'));
  /** Llega desde «Avisar de un problema» sin sesión: se explica por qué hace falta cuenta. */
  protected readonly fromReport = this.returnUrl.startsWith('/avisar');
  protected readonly contact = CONTACT_EMAIL;
  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected invalid(name: 'email' | 'password'): boolean {
    return this.submitted() && this.form.controls[name].invalid;
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.serverError.set(null);
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email, password);
      await this.router.navigateByUrl(this.returnUrl);
    } catch (err) {
      this.serverError.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
