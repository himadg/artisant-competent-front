import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { TranslocoModule } from '@jsverse/transloco';
import SignaturePad from 'signature_pad';
import { SignatureService } from '../../../core/services/signature.service';
import { SignatureInput, SignatureKind, SignatureView } from '../../interfaces/signature';
import { LocalizedDatePipe } from '../../pipes/localized-date.pipe';

const RESEND_DELAY_SECONDS = 60;

const ERROR_KEYS: Record<string, string> = {
  SIGNATURE_CODE_INVALID: 'signature.errors.codeInvalid',
  SIGNATURE_CODE_EXPIRED: 'signature.errors.codeExpired',
  SIGNATURE_CODE_LOCKED: 'signature.errors.codeLocked',
  SIGNATURE_CODE_TOO_SOON: 'signature.errors.codeTooSoon',
  SIGNATURE_CODE_LIMIT: 'signature.errors.codeLimit',
  SIGNATURE_CODE_NOT_SENT: 'signature.errors.codeNotSent',
  SIGNATURE_DOCUMENT_CHANGED: 'signature.errors.documentChanged',
  SIGNATURE_NOT_YOUR_TURN: 'signature.errors.notYourTurn',
  SIGNATURE_DOCUMENT_NOT_FOUND: 'signature.errors.notFound',
  SIGNATURE_FILE_ALTERED: 'signature.errors.fileAltered',
  SIGNATURE_IMAGE_INVALID: 'signature.errors.imageInvalid',
  QUOTE_EXPIRED: 'signature.errors.quoteExpired',
  DEMAND_UNAVAILABLE: 'signature.errors.demandUnavailable',
  PROFESSIONAL_NOT_ELIGIBLE: 'signature.errors.professionalNotEligible',
};
// Le document affiché n'est plus le bon : inutile de laisser l'utilisateur continuer.
const FATAL_CODES = new Set([
  'SIGNATURE_DOCUMENT_CHANGED',
  'SIGNATURE_NOT_YOUR_TURN',
  'SIGNATURE_DOCUMENT_NOT_FOUND',
  'SIGNATURE_FILE_ALTERED',
  'QUOTE_EXPIRED',
  'DEMAND_UNAVAILABLE',
  'PROFESSIONAL_NOT_ELIGIBLE',
]);

/**
 * Fenêtre de signature commune au devis, au PV et à la levée de réserves : lire le document figé, voir
 * ce que l'autre partie a accepté, cocher, signer, confirmer par le code reçu par e-mail.
 */
@Component({
  selector: 'signature-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule, LocalizedDatePipe],
  templateUrl: './signature-dialog.html',
  styleUrl: './signature-dialog.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class SignatureDialog implements OnInit, OnDestroy {
  readonly kind = input.required<SignatureKind>();
  readonly targetId = input.required<string>();
  readonly signed = output<void>();
  readonly closed = output<void>();

  private readonly signatures = inject(SignatureService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly view = signal<SignatureView | null>(null);
  readonly fileUrl = signal<string | null>(null);
  readonly safeFileUrl = computed<SafeResourceUrl | null>(() => {
    const url = this.fileUrl();
    return url && this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });
  readonly errorKey = signal<string | null>(null);
  readonly fatal = signal(false);

  readonly accepted = signal<Record<string, boolean>>({});
  readonly method = signal<'DRAWN' | 'TYPED'>('DRAWN');
  readonly typedName = signal('');
  readonly hasDrawing = signal(false);

  readonly codeSentTo = signal<string | null>(null);
  readonly code = signal('');
  readonly resendIn = signal(0);
  readonly sendingCode = signal(false);
  readonly signing = signal(false);

  readonly consentsReady = computed(
    () => this.view()?.consents.every((consent) => !consent.required || this.accepted()[consent.name]) ?? false,
  );
  readonly signatureReady = computed(() =>
    this.method() === 'DRAWN' ? this.hasDrawing() : this.typedName().trim().length >= 2,
  );
  readonly ready = computed(() => this.consentsReady() && this.signatureReady());
  /** Conséquence à dire clairement : sans cette case, l'artisan doit attendre 14 jours. */
  readonly earlyStartDeclined = computed(
    () =>
      !!this.view()?.consents.some((consent) => consent.name === 'EarlyStart') && !this.accepted()['EarlyStart'],
  );

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private pad: SignaturePad | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private countdown: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const canvas = this.canvas()?.nativeElement;
      if (!canvas || this.pad) return;
      this.pad = new SignaturePad(canvas, { penColor: '#1d2733' });
      this.pad.addEventListener('endStroke', () => this.hasDrawing.set(!this.pad!.isEmpty()));
      this.resizeObserver = new ResizeObserver(() => this.fitCanvas(canvas));
      this.resizeObserver.observe(canvas);
    });
  }

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.pad?.off();
    this.resizeObserver?.disconnect();
    if (this.countdown) clearInterval(this.countdown);
    const url = this.fileUrl();
    if (url) URL.revokeObjectURL(url);
  }

  private async load(): Promise<void> {
    try {
      const view = await this.signatures.view(this.kind(), this.targetId());
      const file = await this.signatures.file(this.kind(), this.targetId());
      this.fileUrl.set(URL.createObjectURL(file));
      this.typedName.set(view.signerName);
      this.view.set(view);
      if (!view.canSign) {
        this.fatal.set(true);
        this.errorKey.set('signature.errors.notYourTurn');
      }
    } catch (err) {
      this.showError(err);
      this.fatal.set(true);
    }
  }

  /** Netteté sur écran haute densité ; le tracé est conservé quand la fenêtre change de taille. */
  private fitCanvas(canvas: HTMLCanvasElement): void {
    const { offsetWidth, offsetHeight } = canvas;
    const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    // Largeur nulle : onglet « taper mon nom » affiché, le canvas est seulement masqué.
    if (!this.pad || !offsetWidth || canvas.width === Math.round(offsetWidth * ratio)) return;
    const strokes = this.pad.toData();
    canvas.width = Math.round(offsetWidth * ratio);
    canvas.height = Math.round(offsetHeight * ratio);
    canvas.getContext('2d')?.scale(ratio, ratio);
    this.pad.fromData(strokes);
  }

  clearDrawing(): void {
    this.pad?.clear();
    this.hasDrawing.set(false);
  }

  toggle(name: string, checked: boolean): void {
    this.accepted.update((current) => ({ ...current, [name]: checked }));
  }

  onCodeInput(event: Event): void {
    const field = event.target as HTMLInputElement;
    field.value = field.value.replace(/\D/g, '').slice(0, 6);
    this.code.set(field.value);
  }

  async sendCode(): Promise<void> {
    if (this.sendingCode() || this.resendIn() > 0) return;
    this.sendingCode.set(true);
    this.errorKey.set(null);
    try {
      const { maskedEmail } = await this.signatures.requestCode(this.kind(), this.targetId());
      this.codeSentTo.set(maskedEmail);
      this.code.set('');
      this.startCountdown(RESEND_DELAY_SECONDS);
    } catch (err) {
      const { code, retryAfterSeconds } = this.showError(err);
      if (code === 'SIGNATURE_CODE_TOO_SOON') {
        // Fenêtre rouverte juste après un envoi : le code reçu reste valable, on permet de le saisir.
        this.codeSentTo.set(this.view()?.maskedEmail ?? null);
        this.startCountdown(retryAfterSeconds ?? RESEND_DELAY_SECONDS);
      }
    } finally {
      this.sendingCode.set(false);
    }
  }

  private startCountdown(seconds: number): void {
    if (this.countdown) clearInterval(this.countdown);
    this.resendIn.set(seconds);
    this.countdown = setInterval(() => {
      this.resendIn.update((left) => left - 1);
      if (this.resendIn() <= 0 && this.countdown) clearInterval(this.countdown);
    }, 1000);
  }

  private signatureInput(): SignatureInput {
    return this.method() === 'DRAWN'
      ? { method: 'DRAWN', image: this.pad!.toDataURL('image/png') }
      : { method: 'TYPED', text: this.typedName().trim() };
  }

  async sign(): Promise<void> {
    const view = this.view();
    if (!view || this.signing() || !this.ready() || this.code().length !== 6) return;
    this.signing.set(true);
    this.errorKey.set(null);
    try {
      await this.signatures.sign(this.kind(), this.targetId(), {
        code: this.code(),
        sha256: view.sha256,
        consents: Object.fromEntries(view.consents.map(({ name }) => [name, !!this.accepted()[name]])),
        signature: this.signatureInput(),
      });
      this.signed.emit();
    } catch (err) {
      this.showError(err);
    } finally {
      this.signing.set(false);
    }
  }

  private showError(err: unknown): { code?: string; retryAfterSeconds?: number } {
    const body = (err instanceof HttpErrorResponse && err.error) || {};
    this.errorKey.set(ERROR_KEYS[body.code] ?? 'errors.unknown');
    if (FATAL_CODES.has(body.code)) this.fatal.set(true);
    return body;
  }
}
