import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { ConversationList } from './conversation-list/conversation-list';
import { ConversationView } from './conversation-view/conversation-view';
import { ConversationMessage } from '../../interfaces/conversation';
import { ChatService } from '../../../core/services/chat.service';
import { QuoteModal } from '../quote-modal/quote-modal';
import { QuoteClientView } from '../quote-client-view/quote-client-view';
import { AppConfigService } from '../../../core/services/app-config.service';
import { QuoteService } from '../../../core/services/quote.service';
import { MissionService } from '../../../core/services/mission.service';
import { FlashMessageService } from '../../../core/services/flash-message.service';

const MESSAGES_PAGE_SIZE = 50;

@Component({
  selector: 'messaging',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslocoModule, ConversationList, ConversationView, QuoteModal, QuoteClientView],
  templateUrl: './messaging.html',
  styleUrl: './messaging.scss',
})
export class Messaging {
  private readonly chatService = inject(ChatService);
  private readonly configService = inject(AppConfigService);
  private readonly missionService = inject(MissionService);
  private readonly quoteService = inject(QuoteService);
  private readonly flashMessage = inject(FlashMessageService);

  readonly comingSoonEnabled = this.configService.get('comingSoonEnabled') === 'true';

  // Permet à un appelant externe (ex: bouton "envoyer un message" sur une demande) de préselectionner une conversation.
  readonly initialConversationId = input<string | null>(null);
  readonly openDemand = output<string>();
  /** Émis juste après avoir appliqué initialConversationId : signale à l'appelant qu'il peut
   * remettre sa source (ex: pendingConversationId) à null, pour qu'une prochaine préselection sur
   * la même conversation redéclenche bien l'effet (sinon une valeur inchangée ne notifie personne). */
  readonly initialConversationConsumed = output<void>();

  readonly conversations = this.chatService.conversations;
  readonly selectedConversationId = signal<string | null>(null);
  readonly mobileShowConversation = signal(false);
  readonly messages = signal<ConversationMessage[]>([]);
  readonly messagesLoading = signal(false);
  readonly loadingMoreMessages = signal(false);
  readonly hasMoreMessages = signal(true);
  // `null` = fermé, sinon l'id de la demande pour laquelle le devis est en cours de création.
  readonly quoteModalOpen = signal<string | null>(null);
  // `null` = fermé, sinon l'id du devis précis à afficher en lecture seule (client, cmod plus tard).
  readonly quoteViewerOpen = signal<string | null>(null);
  // Demande dont l'artisan veut reprendre le devis envoyé, en attente de sa confirmation.
  readonly quoteToModify = signal<string | null>(null);
  readonly reopeningQuote = signal(false);
  // Signalement d'un litige depuis le chat — n'a de sens que si la conversation a une mission liée
  // (devis payé), condition déjà vérifiée côté template (conversation-view) avant d'émettre.
  readonly reportDisputeOpen = signal(false);
  readonly disputeReason = signal('');
  readonly submittingDispute = signal(false);

  readonly selectedConversation = computed(
    () => this.conversations().find((c) => c.id === this.selectedConversationId()) ?? null,
  );

  // Fenêtre de messages déjà chargée par conversation (historique paginé + arrivées temps réel),
  // conservée pour la durée de la session : revenir sur une conversation déjà visitée ne doit pas
  // perdre les pages plus anciennes chargées via loadMoreMessages, ni refaire un aller-retour réseau.
  private readonly messagesCache = new Map<string, ConversationMessage[]>();
  private readonly hasMoreCache = new Map<string, boolean>();

  // Dernière valeur de initialConversationId déjà appliquée — permet de ne réagir qu'à un vrai
  // changement de cet input, jamais à un changement de selectedConversationId lui-même (sinon
  // sélectionner une autre conversation, ou fermer la vue mobile, se ferait aussitôt écraser).
  private lastAppliedInitialId: string | null = null;

  constructor() {
    effect(() => {
      const id = this.initialConversationId();
      if (id && id !== this.lastAppliedInitialId) {
        this.lastAppliedInitialId = id;
        this.selectConversation(id);
        this.initialConversationConsumed.emit();
      }
    });

    effect(() => {
      const message = this.chatService.incomingMessage();
      if (message?.conversationId !== this.selectedConversationId()) return;

      this.messages.update((list) => (list.some((m) => m.id === message.id) ? list : [message, ...list]));
      if (!message.isOwnMessage) void this.chatService.markAsRead(message.conversationId);
    });

    // Message EXISTANT dont le statut a changé (ex: devis accepté/refusé, cf.
    // ConversationService.broadcastQuoteStatusChange) — jamais un nouveau message, on remplace juste
    // la version en cache sans toucher au compteur de non-lus ni à l'aperçu de la conversation.
    // Patché aussi dans messagesCache (pas seulement `messages`) : sinon, revenir plus tard sur une
    // conversation actuellement fermée réafficherait la version figée au moment de sa mise en cache.
    effect(() => {
      const message = this.chatService.updatedMessage();
      if (!message) return;

      const patch = (list: ConversationMessage[]) => list.map((m) => (m.id === message.id ? message : m));
      if (message.conversationId === this.selectedConversationId()) this.messages.update(patch);

      const cached = this.messagesCache.get(message.conversationId);
      if (cached) this.messagesCache.set(message.conversationId, patch(cached));
    });

    effect(() => {
      const id = this.selectedConversationId();
      const messages = this.messages();
      const hasMore = this.hasMoreMessages();
      if (!id) return;
      this.messagesCache.set(id, messages);
      this.hasMoreCache.set(id, hasMore);
    });

    effect(() => {
      this.chatService.reconnected();
      const id = this.selectedConversationId();
      if (id) this.resyncMessages(id);
    });
  }

  private resyncMessages(conversationId: string): void {
    this.chatService
      .loadMessages(conversationId, undefined, MESSAGES_PAGE_SIZE)
      .then((latest) => {
        if (this.selectedConversationId() !== conversationId) return;
        this.messages.update((list) => {
          const byId = new Map(list.map((m) => [m.id, m]));
          for (const m of latest) byId.set(m.id, m);
          return [...byId.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
      })
      .catch(() => {});
  }

  selectConversation(id: string): void {
    if (id === this.selectedConversationId()) {
      this.mobileShowConversation.set(true);
      return;
    }
    this.selectedConversationId.set(id);
    this.mobileShowConversation.set(true);

    const cached = this.messagesCache.get(id);
    if (cached) {
      this.messages.set(cached);
      this.hasMoreMessages.set(this.hasMoreCache.get(id) ?? true);
    } else {
      this.messagesLoading.set(true);
      this.hasMoreMessages.set(true);

      this.chatService
        .loadMessages(id, undefined, MESSAGES_PAGE_SIZE)
        .then((messages) => {
          this.messages.set(messages);
          this.hasMoreMessages.set(messages.length === MESSAGES_PAGE_SIZE);
        })
        .finally(() => this.messagesLoading.set(false));
    }

    void this.chatService.loadConversationDetail(id);
    void this.chatService.markAsRead(id);
  }

  loadMoreMessages(): void {
    const conversationId = this.selectedConversationId();
    const oldest = this.messages().at(-1);
    if (!conversationId || !oldest || this.loadingMoreMessages() || !this.hasMoreMessages()) return;

    this.loadingMoreMessages.set(true);
    this.chatService
      .loadMessages(conversationId, oldest.id, MESSAGES_PAGE_SIZE)
      .then((older) => {
        this.hasMoreMessages.set(older.length === MESSAGES_PAGE_SIZE);
        this.messages.update((list) => [...list, ...older]);
      })
      .finally(() => this.loadingMoreMessages.set(false));
  }

  openQuoteModal(demandId: string): void {
    if (this.comingSoonEnabled) return;
    this.quoteModalOpen.set(demandId);
  }

  openQuoteViewer(quoteId: string): void {
    if (this.comingSoonEnabled) return;
    this.quoteViewerOpen.set(quoteId);
  }

  modifyQuote(demandId: string): void {
    if (this.reopeningQuote()) return;
    this.reopeningQuote.set(true);
    this.quoteService
      .reopen(demandId)
      .then(() => this.quoteModalOpen.set(demandId))
      .catch(() => this.flashMessage.set({ type: 'error', key: 'quote.modify.error' }))
      .finally(() => {
        this.reopeningQuote.set(false);
        this.quoteToModify.set(null);
      });
  }

  openReportDispute(): void {
    this.disputeReason.set('');
    this.reportDisputeOpen.set(true);
  }

  closeReportDispute(): void {
    this.reportDisputeOpen.set(false);
  }

  submitReportDispute(): void {
    const missionId = this.selectedConversation()?.missionId;
    const reason = this.disputeReason().trim();
    if (!missionId || reason.length < 10) return;

    this.submittingDispute.set(true);
    this.missionService
      .reportConflict(missionId, reason)
      .then(() => {
        this.flashMessage.set({ type: 'success', key: 'mission.conflict.success' });
        this.reportDisputeOpen.set(false);
      })
      .catch(() => this.flashMessage.set({ type: 'error', key: 'mission.conflict.error' }))
      .finally(() => this.submittingDispute.set(false));
  }

  closeConversation(): void {
    this.mobileShowConversation.set(false);
    // Sans ça, les messages reçus pour cette conversation continueraient à être marqués lus
    // automatiquement (cf. effect ci-dessus) alors que l'utilisateur est revenu sur la liste.
    this.selectedConversationId.set(null);
  }

  async sendMessage(content: string): Promise<void> {
    const conversationId = this.selectedConversationId();
    if (!conversationId) return;

    try {
      const message = await this.chatService.sendMessage(conversationId, content);
      this.messages.update((list) => (list.some((m) => m.id === message.id) ? list : [message, ...list]));
    } catch (err) {
      this.handleSendError(err, conversationId);
    }
  }

  async sendAttachment(file: File): Promise<void> {
    const conversationId = this.selectedConversationId();
    if (!conversationId) return;

    try {
      const message = await this.chatService.sendAttachment(conversationId, file);
      this.messages.update((list) => (list.some((m) => m.id === message.id) ? list : [message, ...list]));
    } catch (err) {
      this.handleSendError(err, conversationId);
    }
  }

  // CONVERSATION_LOCKED : rafraîchit la conversation (le message "demande annulée/indisponible"
  // prend le relais à la place de l'input, inutile de dupliquer l'info dans un toast).
  private handleSendError(err: unknown, conversationId: string): void {
    const code = (err as { error?: { code?: string } })?.error?.code;
    if (code === 'CONVERSATION_LOCKED') {
      void this.chatService.loadConversationDetail(conversationId);
    } else {
      this.flashMessage.set({ type: 'error', key: 'errors.unknown' });
    }
  }
}
