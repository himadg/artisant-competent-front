import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { ConversationMessage, ConversationSummary } from '../../../interfaces/conversation';
import { DocModal } from '../../doc-modal/doc-modal';
import { UserAvatar } from '../../user-avatar/user-avatar';
import { PreviewDocument } from '../../../interfaces/preview-document';
import { LocalizedDatePipe } from '../../../pipes/localized-date.pipe';
import { FlashMessageService } from '../../../../core/services/flash-message.service';
import { ALLOWED_DOCUMENT_TYPES, isFileTypeAllowed } from '../../../../core/utils/file-types';
import { LangService } from '../../../../core/services/lang.service';
import { QuoteService } from '../../../../core/services/quote.service';
import { AppConfigService } from '../../../../core/services/app-config.service';
import { DATE_STYLE_COMPACT, formatLocalizedDate, formatLocalizedTime } from '../../../../core/utils/date-format';

@Component({
  selector: 'conversation-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslocoModule, DocModal, UserAvatar, LocalizedDatePipe],
  templateUrl: './conversation-view.html',
  styleUrl: './conversation-view.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  // Retour arrière depuis la page Stripe : le navigateur peut restaurer la page telle quelle, bouton
  // encore grisé.
  host: { '(window:pageshow)': 'resumingPaymentQuoteId.set(null)' },
})
export class ConversationView {
  private readonly flashMessage = inject(FlashMessageService);
  private readonly langService = inject(LangService);
  private readonly transloco = inject(TranslocoService);
  private readonly quoteService = inject(QuoteService);
  private readonly configService = inject(AppConfigService);

  readonly comingSoonEnabled = this.configService.get('comingSoonEnabled') === 'true';

  readonly conversation = input.required<ConversationSummary>();
  readonly messages = input.required<ConversationMessage[]>();
  readonly loadingMore = input(false);
  readonly hasMore = input(true);

  readonly back = output<void>();
  readonly sendMessage = output<string>();
  readonly declineOffer = output<void>();
  readonly createQuote = output<string>();
  readonly viewQuote = output<string>();
  readonly modifyQuote = output<string>();
  readonly leaveReview = output<void>();
  readonly reportDispute = output<void>();
  readonly openDemand = output<string>();
  readonly sendAttachment = output<File>();
  readonly loadMore = output<void>();

  readonly messagesContainer = viewChild<ElementRef<HTMLDivElement>>('messagesContainer');
  readonly oldestSentinel = viewChild<ElementRef<HTMLDivElement>>('oldestSentinel');

  readonly draft = signal('');
  readonly actionsMenuOpen = signal(false);
  readonly docToPreview = signal<PreviewDocument | null>(null);
  readonly resumingPaymentQuoteId = signal<string | null>(null);

  // Hauteur de scroll capturée juste avant de déclencher le chargement des messages plus anciens,
  // pour compenser leur insertion et éviter que la vue ne saute (cf. l'effect ci-dessous).
  private pendingScrollHeight: number | null = null;

  constructor() {
    // Sentinelle observée via IntersectionObserver plutôt qu'un calcul de scrollTop : ça évite
    // toute hypothèse sur le sens réel du scroll induit par column-reverse (cf. .chat-messages).
    effect((onCleanup) => {
      const root = this.messagesContainer()?.nativeElement;
      const sentinel = this.oldestSentinel()?.nativeElement;
      if (!root || !sentinel) return;

      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries[0]?.isIntersecting || this.loadingMore() || !this.hasMore()) return;
          this.pendingScrollHeight = root.scrollHeight;
          this.loadMore.emit();
        },
        { root, threshold: 0 },
      );
      observer.observe(sentinel);
      onCleanup(() => observer.disconnect());
    });

    // ResizeObserver plutôt qu'un effect sur messages() : il se déclenche au moment exact où la
    // hauteur réelle du conteneur change (donc après peinture des nouveaux messages), sans dépendre
    // du timing de propagation du signal messages() du parent vers cet input.
    effect((onCleanup) => {
      const container = this.messagesContainer()?.nativeElement;
      if (!container) return;

      const resizeObserver = new ResizeObserver(() => {
        const captured = this.pendingScrollHeight;
        if (captured === null) return;
        this.pendingScrollHeight = null;
        container.scrollTop += container.scrollHeight - captured;
      });
      resizeObserver.observe(container);
      onCleanup(() => resizeObserver.disconnect());
    });
  }

  readonly demandPreview = computed(() => {
    const description = this.conversation().demandDescription;
    return description.length > 100 ? `${description.slice(0, 100)}…` : description;
  });

  readonly canManageQuote = computed(() => {
    const status = this.conversation().quoteStatus;
    return !this.conversation().isAuthor && !(status === 'SIGNED_BY_PRO' || status === 'PENDING_PAYMENT' || status === 'PAID');
  });

  /** Devis envoyé, pas encore signé par le client : l'artisan peut le reprendre. */
  readonly canModifyQuote = computed(
    () => !this.conversation().isAuthor && this.conversation().quoteStatus === 'SIGNED_BY_PRO',
  );

  /** Verrouille la conversation (saisie désactivée) si la demande est annulée, ou si elle est
   * devenue indisponible parce qu'un AUTRE pro a été retenu (son devis à lui n'est pas PAID) — la
   * conversation du pro dont le devis est payé (devenue la mission) reste ouverte. */
  readonly isLocked = computed(() => {
    const conversation = this.conversation();
    return conversation.demandStatus === 'CANCELLED' || (conversation.demandStatus === 'UNAVAILABLE' && conversation.quoteStatus !== 'PAID');
  });

  formatBubbleTime(iso: string): string {
    const date = new Date(iso);
    const now = new Date();
    const isSameDay =
      date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
    const lang = this.langService.lang();
    const time = formatLocalizedTime(date, lang);
    const day = isSameDay ? this.transloco.translate('common.today') : formatLocalizedDate(date, lang, DATE_STYLE_COMPACT);
    return `${day} - ${time}`;
  }

  onDraftInput(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  submit(): void {
    const value = this.draft().trim();
    if (!value) return;
    this.sendMessage.emit(value);
    this.draft.set('');
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.submit();
    }
  }

  openImagePreview(message: ConversationMessage): void {
    if (!message.fileUrl) return;
    this.docToPreview.set({ url: message.fileUrl, title: message.content });
  }

  async onAttachmentSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_DOCUMENT_TYPES))) {
      this.flashMessage.set({ type: 'error', key: 'dashboard.messages.invalidAttachment' });
      return;
    }
    this.sendAttachment.emit(file);
  }

  /** Un devis modifié est annoncé par plusieurs messages (le plus récent en premier) : un seul bouton payer. */
  isLatestOfQuote(message: ConversationMessage): boolean {
    return this.messages().find((m) => m.quoteId === message.quoteId)?.id === message.id;
  }

  openQuoteMessage(message: ConversationMessage): void {
    if (this.comingSoonEnabled || !message.quoteId) return;
    if (message.quoteStatus === 'PENDING_PAYMENT' || message.quoteStatus === 'PAID') {
      this.quoteService
        .getSignedPdfUrl(message.quoteId)
        .then(({ url }) => window.open(url, '_blank', 'noopener'))
        .catch(() => this.flashMessage.set({ type: 'error', key: 'errors.unknown' }));
      return;
    }
    // L'artisan a repris son devis : il retrouve son formulaire, le client attend la nouvelle version.
    if (message.quoteStatus === 'DRAFT') {
      if (this.conversation().isAuthor) this.flashMessage.set({ type: 'info', key: 'quote.modify.inProgress' });
      else this.createQuote.emit(this.conversation().demandId);
      return;
    }
    this.viewQuote.emit(message.quoteId);
  }

  onResumePayment(message: ConversationMessage): void {
    if (!message.quoteId || this.resumingPaymentQuoteId()) return;
    this.resumingPaymentQuoteId.set(message.quoteId);
    // Pas de réarmement en cas de succès : le bouton reste grisé jusqu'au départ vers Stripe.
    this.quoteService.redirectToCheckout(message.quoteId).catch(() => {
      this.flashMessage.set({ type: 'error', key: 'quote.agreement.paymentError' });
      this.resumingPaymentQuoteId.set(null);
    });
  }

  toggleActionsMenu(): void {
    this.actionsMenuOpen.update((open) => !open);
  }

  closeActionsMenu(): void {
    this.actionsMenuOpen.set(false);
  }
}
