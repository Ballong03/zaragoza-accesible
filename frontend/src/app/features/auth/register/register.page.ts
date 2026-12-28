import { Spinner } from '../../../shared/spinner/spinner';
import { Logo } from '../../../shared/logo/logo';
import { GoogleButton } from '../../../shared/google-button/google-button';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { PasswordToggle } from '../../../shared/password-toggle/password-toggle';

type Field = 'name' | 'email' | 'password';

@Component({
  selector: 'app-register-page',
  imports: [Spinner, GoogleButton, ReactiveFormsModule, RouterLink, Logo, PasswordToggle],
  templateUrl: './register.page.html',
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
  });
  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected invalid(name: Field): boolean {
    return this.submitted() && this.form.controls[name].invalid;
  }

  protected error(name: Field): string {
    const c = this.form.controls[name];
    if (c.hasError('required')) {
      return {
        name: 'Introduce tu nombre.',
        email: 'Introduce tu email.',
        password: 'Introduce una contraseña.',
      }[name];
    }
    if (c.hasError('email')) return 'Introduce un email válido.';
    if (c.hasError('minlength')) {
      return name === 'password'
        ? 'La contraseña debe tener al menos 8 caracteres.'
        : 'El nombre debe tener al menos 2 caracteres.';
    }
    return 'Este campo es demasiado largo.';
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.serverError.set(null);
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    try {
      const { name, email, password } = this.form.getRawValue();
      await this.auth.register(name.trim(), email, password);
      await this.router.navigateByUrl('/cuenta');
    } catch (err) {
      this.serverError.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
