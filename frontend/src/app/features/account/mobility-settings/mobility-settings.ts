import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../../core/api/api-error';
import { ChoiceGroup, type ChoiceOption } from '../../../shared/choice-group/choice-group';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import type { MobilityOverrides, PublicProfile } from '../../../core/routing/routing.models';

const range = (min: number, max: number) => [Validators.required, Validators.min(min), Validators.max(max)];

/** "Mi perfil de movilidad": perfil por defecto del mapa y ajustes finos (en cm y %). */
@Component({
  selector: 'app-mobility-settings',
  imports: [ReactiveFormsModule, ChoiceGroup],
  templateUrl: './mobility-settings.html',
})
export class MobilitySettingsForm implements OnInit {
  private readonly api = inject(RoutingApiService);

  protected readonly profiles = signal<PublicProfile[]>([]);
  protected readonly form = inject(NonNullableFormBuilder).group({
    profile: [''],
    inclinePct: [6, range(0, 15)],
    kerbCm: [3, range(0, 31)],
  });
  protected readonly selectedSlug = toSignal(this.form.controls.profile.valueChanges, { initialValue: '' });
  protected readonly selected = computed(() => this.profiles().find((p) => p.slug === this.selectedSlug()));
  protected readonly profileOptions = computed<ChoiceOption[]>(() =>
    this.profiles().map((p) => ({ value: p.slug, label: p.name, icon: p.icon })),
  );
  protected readonly isWheelchair = computed(() => this.selected()?.settings.orsProfile === 'wheelchair');
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const [profiles, mine] = await Promise.all([this.api.profiles(), this.api.getMobility()]);
      this.profiles.set(profiles);
      const profile = profiles.find((p) => p.slug === mine.profile) ?? profiles[0];
      if (!profile) return;
      const values = { ...profile.settings, ...(profile.slug === mine.profile ? mine.overrides : {}) };
      this.form.setValue({
        profile: profile.slug,
        inclinePct: values.maxInclinePct ?? 6,
        kerbCm: Math.round((values.maxKerbM ?? 0.03) * 100),
      });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected pickProfile(slug: string): void {
    this.form.controls.profile.setValue(slug);
    this.onProfileChange();
  }

  /** Al cambiar de perfil se proponen sus valores por defecto. */
  protected onProfileChange(): void {
    const s = this.selected()?.settings;
    if (s?.orsProfile === 'wheelchair') {
      this.form.patchValue({ inclinePct: s.maxInclinePct ?? 6, kerbCm: Math.round((s.maxKerbM ?? 0.03) * 100) });
    }
    this.saved.set(false);
  }

  protected invalid(name: 'inclinePct' | 'kerbCm'): boolean {
    return this.submitted() && this.form.controls[name].invalid;
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.saved.set(false);
    this.error.set(null);
    const { profile, inclinePct, kerbCm } = this.form.getRawValue();
    if (this.isWheelchair() && this.form.invalid) return;
    const overrides: MobilityOverrides = this.isWheelchair()
      ? { maxKerbM: Math.round(kerbCm) / 100, maxInclinePct: Math.round(inclinePct) }
      : {};
    this.saving.set(true);
    try {
      await this.api.saveMobility({ profile, overrides });
      this.saved.set(true);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
