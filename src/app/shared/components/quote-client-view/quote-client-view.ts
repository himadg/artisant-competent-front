import { Component, ChangeDetectionStrategy, OnInit, inject, input, output, signal } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { QuoteService } from '../../../core/services/quote.service';
import { FlashMessageService } from '../../../core/services/flash-message.service';
import { QuotePreviewData, QuoteStatus, QuoteViewerData } from '../../interfaces/quote';
import { QuotePreview } from '../quote-preview/quote-preview';
import { SignatureDialog } from '../signature-dialog/signature-dialog';

// Exportée : réutilisée telle quelle par quote-print-page (même mise en forme des données, que ce
// soit pour l'aperçu client interactif ou la capture PDF non-interactive).
export function toPreviewData(quote: QuoteViewerData): QuotePreviewData {
  return {
    quoteNumber: quote.quoteNumber,
    createdAt: quote.createdAt,
    validUntil: quote.validUntil,
    professional: quote.professional,
    client: quote.client,
    interventionAddress: quote.interventionAddress,
    materialLines: quote.materialLines,
    laborLines: quote.laborLines,
    logisticsLines: quote.logisticsLines,
    nightWorkSurcharge: quote.nightWorkSurcharge,
    estimatedStartDate: quote.estimatedStartDate,
    estimatedEndDate: quote.estimatedEndDate,
    documents: quote.documents,
    remarks: quote.remarks,
    decennaleInsurer: quote.decennaleInsurer,
    decennalePolicyNumber: quote.decennalePolicyNumber,
    decennaleCoverageArea: quote.decennaleCoverageArea,
    rcProInsurer: quote.rcProInsurer,
    rcProPolicyNumber: quote.rcProPolicyNumber,
    klarnaAccepted: quote.klarnaAccepted,
    vatExempt: quote.vatExempt,
  };
}

/** Vue en lecture seule du devis pour qui n'est pas le pro propriétaire (client, cmod plus tard) —
 * réutilise `quote-preview` (déjà sans aucun champ éditable) plutôt que `quote-modal`, pour ne
 * jamais exposer de champ manipulable côté navigateur (cf. discussion sécurité). */
@Component({
  selector: 'quote-client-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QuotePreview, SignatureDialog, TranslocoModule],
  templateUrl: './quote-client-view.html',
  styleUrl: './quote-client-view.scss',
})
export class QuoteClientView implements OnInit {
  private readonly quoteService = inject(QuoteService);
  private readonly flash = inject(FlashMessageService);
  private readonly transloco = inject(TranslocoService);

  readonly quoteId = input.required<string>();
  readonly closed = output<void>();

  readonly loading = signal(true);
  readonly previewData = signal<QuotePreviewData | null>(null);
  // Masque l'apperçu dès la signature du devis.
  readonly previewVisible = signal(true);
  readonly canSign = signal(false);
  readonly statusNotice = signal<string | null>(null);

  readonly declining = signal(false);
  readonly signatureOpen = signal(false);
  readonly processingPayment = signal(false);

  // Seul DECLINED a un message à afficher, différent selon qui consulte.
  private computeStatusNotice(status: QuoteStatus, isDemandAuthor: boolean): string | null {
    if (status !== 'DECLINED') return null;
    return this.transloco.translate(isDemandAuthor ? 'quote.agreement.noticeDeclined' : 'quote.agreement.noticeDeclinedByClient');
  }

  ngOnInit(): void {
    this.quoteService
      .getForViewer(this.quoteId())
      .then((quote) => {
        this.previewData.set(toPreviewData(quote));
        this.canSign.set(quote.isDemandAuthor && quote.status === 'SIGNED_BY_PRO' && quote.demandStatus === 'AVAILABLE');
        this.statusNotice.set(this.computeStatusNotice(quote.status, quote.isDemandAuthor));
      })
      .catch(() => {
        this.flash.set({ type: 'error', key: 'errors.unknown' });
        this.closed.emit();
      })
      .finally(() => this.loading.set(false));
  }

  /** Le devis est signé par les deux parties : direction la page de paiement. L'écran d'attente reste
   * affiché jusqu'à ce que le navigateur quitte l'application. */
  onClientSigned(): void {
    this.signatureOpen.set(false);
    this.previewVisible.set(false);
    this.processingPayment.set(true);
    this.flash.set({ type: 'success', key: 'quote.agreement.signSuccess' });
    this.quoteService.redirectToCheckout(this.quoteId()).catch(() => {
      this.processingPayment.set(false);
      this.flash.set({ type: 'error', key: 'quote.agreement.paymentError' });
      this.closed.emit();
    });
  }

  onDecline(): void {
    if (this.declining()) return;
    this.declining.set(true);
    this.quoteService
      .decline(this.quoteId())
      .then(() => {
        this.flash.set({ type: 'success', key: 'quote.agreement.declineSuccess' });
        this.closed.emit();
      })
      .catch(() => this.flash.set({ type: 'error', key: 'errors.unknown' }))
      .finally(() => this.declining.set(false));
  }
}
