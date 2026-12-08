import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { FlashMessageService } from '../../core/services/flash-message.service';
import { QuoteService } from '../../core/services/quote.service';
import { QuotePaymentState } from '../../shared/interfaces/quote';

type View = 'checking' | 'confirmed' | 'awaiting' | 'review' | 'cancelled' | 'processing' | 'error';

const POLL_INTERVAL_MS = 2000;
// Virement attendu : il peut mettre des jours, on rafraîchit seulement tant que la page est ouverte.
const AWAITING_POLL_INTERVAL_MS = 10000;
const MAX_POLLS = 15;

/**
 * Retour depuis Stripe Checkout. L'adresse de retour ne prouve rien : l'état affiché vient toujours
 * du backend, qui ne le change que sur webhook. `cancelled` ne sert qu'à éviter d'attendre quand le
 * client est revenu sans payer.
 */
@Component({
  selector: 'ac-payment-return',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, RouterLink, TranslocoModule],
  templateUrl: './payment-return.html',
  styleUrl: './payment-return.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  host: { '(window:pageshow)': 'redirecting.set(false)' },
})
export class PaymentReturnPage implements OnInit, OnDestroy {
  private readonly quoteService = inject(QuoteService);
  private readonly flash = inject(FlashMessageService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly queryParams = inject(ActivatedRoute).snapshot.queryParamMap;

  private readonly quoteId = this.queryParams.get('quoteId');
  private readonly cancelled = this.queryParams.has('cancelled');

  readonly state = signal<QuotePaymentState | null>(null);
  readonly failed = signal(false);
  readonly redirecting = signal(false);
  private readonly polls = signal(0);
  private pollTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly view = computed<View>(() => {
    if (this.failed()) return 'error';
    const state = this.state();
    if (!state) return 'checking';
    if (state.quoteStatus === 'PAID') return 'confirmed';

    const status = state.payment?.status;
    if (status === 'SUCCEEDED') return 'review';
    if (status === 'AWAITING_FUNDS') return 'awaiting';
    if (!status || status === 'FAILED' || status === 'CANCELLED' || (status === 'PENDING' && this.cancelled)) {
      return 'cancelled';
    }
    // Retour de Stripe avant l'arrivée du webhook : on patiente un peu.
    return this.polls() < MAX_POLLS ? 'checking' : 'processing';
  });

  ngOnInit(): void {
    if (!this.isBrowser) return;
    if (!this.quoteId) {
      this.failed.set(true);
      return;
    }
    this.load(this.quoteId);
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  refresh(): void {
    if (!this.quoteId) return;
    this.polls.set(0);
    this.load(this.quoteId);
  }

  pay(replacePending = false): void {
    if (!this.quoteId || this.redirecting()) return;
    this.redirecting.set(true);
    this.quoteService.redirectToCheckout(this.quoteId, replacePending).catch(() => {
      this.flash.set({ type: 'error', key: 'quote.agreement.paymentError' });
      this.redirecting.set(false);
    });
  }

  private load(quoteId: string): void {
    this.stopPolling();
    this.quoteService
      .getPayment(quoteId)
      .then((state) => {
        this.state.set(state);
        const view = this.view();
        if (view !== 'checking' && view !== 'awaiting') return;
        this.pollTimeout = setTimeout(
          () => {
            this.polls.update((count) => count + 1);
            this.load(quoteId);
          },
          view === 'awaiting' ? AWAITING_POLL_INTERVAL_MS : POLL_INTERVAL_MS,
        );
      })
      .catch(() => this.failed.set(true));
  }

  private stopPolling(): void {
    if (this.pollTimeout !== null) clearTimeout(this.pollTimeout);
    this.pollTimeout = null;
  }
}
