import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoModule } from '@jsverse/transloco';
import { Subject, takeUntil } from 'rxjs';
import { AppConfigService } from '../../../../core/services/app-config.service';
import { AuthService } from '../../../../core/services/auth.service';
import { FlashMessageService } from '../../../../core/services/flash-message.service';
import { TradeApiService } from '../../../../core/services/trade-api.service';
import { UserApiService } from '../../../../core/services/user-api.service';
import { clearAffiliateCode, evaluatePasswordCriteria, formatFirstName, formatLastName, getAffiliateCode, normalizePhone } from '../../../../core/utils/common-utils';
import { NAME_REGEXP, PASSWORD_STRONG_REGEXP, PHONE_FR_REGEXP } from '../../../../core/utils/regexp';
import { LegalModal } from '../../../../shared/components/legal-modal/legal-modal';
import { TurnstileComponent } from '../../../../shared/components/turnstile/turnstile';
import { Trade } from '../../../../shared/interfaces/trade';

/** Ce que l'API peut répondre à une pré-inscription refusée, ramené à un message affichable. */
export type PreRegistrationError = 'form' | 'email' | 'phone' | 'referral' | 'rateLimited' | 'captcha' | 'generic';

export { normalizePhone };

export function toPreRegistrationError(err: { status?: number; error?: { code?: string } } | null): PreRegistrationError {
  const code = err?.error?.code;
  if (code === 'EMAIL_ALREADY_USED') return 'email';
  if (code === 'PHONE_ALREADY_USED') return 'phone';
  if (code === 'INVALID_REFERRAL_CODE') return 'referral';
  if (err?.status === 429) return 'rateLimited';
  if (err?.status === 401) return 'captcha';
  return 'generic';
}

/**
 * Pré-inscription prestataire : une seule page, sans étape. Le reste du profil (adresses, SIRET,
 * photo, documents…) est complété ensuite dans l'espace prestataire, onglet « Profil entreprise ».
 */
@Component({
  selector: 'register-professional-short',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoModule, TurnstileComponent, LegalModal, RouterLink],
  templateUrl: './professional-short.html',
  styleUrl: './professional-short.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class RegisterProfessionalShort implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly tradeApi = inject(TradeApiService);
  private readonly userApi = inject(UserApiService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly flashMessage = inject(FlashMessageService);
  private readonly destroy$ = new Subject<void>();

  readonly turnstileSiteKey = inject(AppConfigService).get('turnstileSiteKey');
  @ViewChild(TurnstileComponent) private readonly turnstile?: TurnstileComponent;

  readonly trades = toSignal(this.tradeApi.getAll(), { initialValue: [] as Trade[] });
  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly legalModalOpen = signal(false);
  readonly captchaToken = signal<string | null>(null);
  readonly error = signal<PreRegistrationError | null>(null);
  /** Vrai après un envoi tenté sans captcha résolu : le widget est alors encadré en rouge. */
  readonly captchaMissing = signal(false);

  readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(NAME_REGEXP)]],
    lastName: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(NAME_REGEXP)]],
    companyName: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, (c: { value: string }) => (PHONE_FR_REGEXP.test(normalizePhone(c.value)) ? null : { phone: true })]],
    tradeId: ['', Validators.required],
    password: ['', [Validators.required, Validators.pattern(PASSWORD_STRONG_REGEXP)]],
    terms: [false, Validators.requiredTrue],
  });

  private readonly passwordValue = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  readonly passwordCriteria = computed(() => evaluatePasswordCriteria(this.passwordValue()));

  onCaptchaResolved(token: string) {
    this.captchaToken.set(token);
    this.captchaMissing.set(false);
  }

  onCaptchaReset() {
    this.captchaToken.set(null);
  }

  /** Vrai quand le champ est invalide et que l'utilisateur l'a touché ou a tenté d'envoyer. */
  showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  submit() {
    this.error.set(null);
    this.captchaMissing.set(!this.captchaToken());
    if (this.form.invalid || !this.captchaToken() || this.submitting()) {
      this.form.markAllAsTouched();
      // Sans message, un champ refusé (chiffre dans le nom…) ne se voit qu'à sa bordure, hors écran sur mobile.
      if (this.form.invalid) this.error.set('form');
      return;
    }

    const raw = this.form.getRawValue();
    const referralCode = getAffiliateCode();
    const payload = {
      firstName: formatFirstName(raw.firstName),
      lastName: formatLastName(raw.lastName),
      companyName: raw.companyName.trim(),
      email: raw.email.trim(),
      phone: normalizePhone(raw.phone),
      tradeId: raw.tradeId,
      password: raw.password,
      ...(referralCode ? { referralCode } : {}),
    };

    this.submitting.set(true);
    this.userApi
      .registerProfessional(payload, this.captchaToken()!)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ accessToken, user }) => {
          clearAffiliateCode();
          // Connecté directement : la session est ouverte et on emmène le pro compléter son profil.
          this.authService.setSession(accessToken, user);
          this.flashMessage.set({ type: 'success', key: 'register.proShort.completeToBeVisible' });
          void this.router.navigate(['/dashboard/profile'], { queryParams: { tab: 'personal' } });
        },
        error: (err) => {
          this.submitting.set(false);
          this.error.set(toPreRegistrationError(err));
          // Le jeton Turnstile est à usage unique : il faut en obtenir un nouveau avant de réessayer.
          this.turnstile?.reset();
          this.onCaptchaReset();
        },
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
