import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  computed,
  effect,
  inject,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { MissionService } from '../../../core/services/mission.service';
import { CompletionReportService } from '../../../core/services/completion-report.service';
import { MissionEntryStateService } from '../../../core/services/mission-entry-state.service';
import { StagedFiles } from '../../../core/utils/staged-files';
import { MissionCompletionReportSummary, MissionFollowUpEntry } from '../../interfaces/mission';
import { MissionEntryStateItem } from '../../interfaces/mission-entry-state';
import {
  CompletionReportPrefill,
  CompletionReportPreviewData,
  CompletionReportQuoteReference,
  MissionCompletionReport,
} from '../../interfaces/mission-completion-report';
import { PreviewDocument } from '../../interfaces/preview-document';
import { AttachmentGrid } from '../attachment-grid/attachment-grid';
import { DocCard } from '../doc-card/doc-card';
import { DocModal } from '../doc-modal/doc-modal';
import { CompletionReportPreview } from '../completion-report-preview/completion-report-preview';
import { InlineEditActions } from '../inline-edit-actions/inline-edit-actions';
import { UserAvatar } from '../user-avatar/user-avatar';
import { LocalizedDatePipe } from '../../pipes/localized-date.pipe';
import { FlashMessageService } from '../../../core/services/flash-message.service';
import { isFileTypeAllowed } from '../../../core/utils/file-types';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

/** Format `YYYY-MM-DD` attendu par `<input type="date">`. */
function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const MISSION_TABS = ['infos', 'entryState', 'suivi', 'documents', 'pv'] as const;
type MissionTab = (typeof MISSION_TABS)[number];

@Component({
  selector: 'mission-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    TranslocoModule,
    AttachmentGrid,
    DocCard,
    DocModal,
    CompletionReportPreview,
    InlineEditActions,
    UserAvatar,
    LocalizedDatePipe,
  ],
  templateUrl: './mission-detail.html',
  styleUrl: './mission-detail.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class MissionDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly missionService = inject(MissionService);
  private readonly completionReportService = inject(CompletionReportService);
  private readonly entryStateService = inject(MissionEntryStateService);
  private readonly flashMessage = inject(FlashMessageService);
  private readonly authService = inject(AuthService);
  private readonly transloco = inject(TranslocoService);
  private readonly notificationService = inject(NotificationService);

  private readonly paramMap = toSignal(this.route.paramMap);
  readonly missionId = computed(() => this.paramMap()?.get('id') ?? '');

  readonly today = toDateInputValue(new Date());

  private readonly queryParamMap = toSignal(this.route.queryParamMap);
  readonly activeTab = computed<MissionTab>(() => {
    const tab = this.queryParamMap()?.get('tab') as MissionTab | null;
    return tab && MISSION_TABS.includes(tab) ? tab : 'infos';
  });
  setTab(tab: MissionTab): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Recharge aussi dès qu'une notification temps réel arrive, le webhook de signature n'étant
   * jamais synchrone avec le retour du widget. */
  private lastNotificationId: string | null = null;
  constructor() {
    effect(() => {
      const notifications = this.notificationService.notifications();
      const latest = notifications[0];
      if (!latest || latest.id === this.lastNotificationId) return;
      this.lastNotificationId = latest.id;
      if (latest.link.includes(`/missions/${this.missionId()}`)) {
        this.completionReportsResource.reload();
        this.documentsResource.reload();
      }
    });

    // Angular réutilise cette instance en changeant de mission (route missions/:id) : reset
    // explicite pour ne pas garder les brouillons de la mission précédente.
    effect(() => {
      this.missionId();
      untracked(() => this.resetLocalState());
    });

    // Recharge la ressource de l'onglet ouvert à chaque fois (un webhook peut avoir mis à jour le
    // statut après qu'on ait quitté l'onglet, cf. awaitingStatusUpdate côté completion-report-preview).
    effect(() => {
      const tab = this.activeTab();
      untracked(() => {
        this.missionResource.reload();
        if (tab === 'entryState') this.entryStateResource.reload();
        if (tab === 'suivi') this.followUpResource.reload();
        if (tab === 'pv') this.completionReportsResource.reload();
        if (tab === 'documents') {
          this.documentsResource.reload();
          this.completionReportsResource.reload();
        }
      });
    });
  }

  private resetLocalState(): void {
    this.previewReportId.set(null);
    this.docToPreview.set(null);
    this.addingEntry.set(false);
    this.newEntryNote.set('');
    this.newEntryDate.set(toDateInputValue(new Date()));
    this.savingEntry.set(false);
    this.newEntryFiles.clear();
    this.editingEntryId.set(null);
    this.editEntryNote.set('');
    this.editEntryDate.set('');
    this.savingEditEntry.set(false);
    this.editEntryFiles.clear();
    this.addingStateItem.set(false);
    this.newStateItemText.set('');
    this.savingStateItem.set(false);
    this.newStateItemFiles.clear();
    this.editingStateItemId.set(null);
    this.editStateItemText.set('');
    this.savingEditStateItem.set(false);
    this.editStateItemFiles.clear();
    this.changingEntryStateStatus.set(false);
    this.uploadingInvoice.set(false);
    this.deletingInvoice.set(false);
    this.validatingInvoice.set(false);
  }

  /** Une entrée de suivi ne peut pas précéder la date de début prévue de la mission. */
  readonly followUpMinDate = computed(() => {
    const date = this.missionResource.value()?.quote.estimatedStartDate;
    return date ? toDateInputValue(new Date(date)) : undefined;
  });

  readonly missionResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.missionService.getById(params),
  });

  /** Jamais déduit de `role.code` — compare les profils réellement liés à CETTE mission/conversation. */
  readonly viewerRole = computed<'pro' | 'client' | 'cmod'>(() => {
    const professionalProfileId = this.authService.currentUser()?.professionalProfile?.id;
    const mission = this.missionResource.value();
    if (professionalProfileId && professionalProfileId === mission?.conversation.recipientProfessionalProfile.id) {
      return 'pro';
    }
    if (professionalProfileId && professionalProfileId === mission?.cmodProfile?.id) return 'cmod';
    return 'client';
  });

  /** Seul le pro de la mission peut modifier le suivi — le client ne peut que le lire. */
  readonly isProfessional = computed(() => this.viewerRole() === 'pro');

  readonly isClient = computed(() => this.viewerRole() === 'client');

  readonly followUpResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.missionService.getFollowUp(params),
  });

  /** Condition pour démarrer le suivi ou le PV. */
  readonly entryStateValidated = computed(() => this.entryStateResource.value()?.status === 'VALIDATED');

  readonly documentsResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.missionService.getDocuments(params),
  });

  readonly completionReportsResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.completionReportService.getForMission(params),
  });

  /** Ajoute les identités client/pro (connues de la mission) à un rapport brut. */
  private toCompletionReportPreviewData(
    report: MissionCompletionReport & { quote: CompletionReportQuoteReference },
  ): CompletionReportPreviewData | null {
    const mission = this.missionResource.value();
    if (!mission) return null;
    const clientUser = mission.demand.individualProfile?.user ?? mission.demand.professionalProfile?.user;
    return {
      ...report,
      client: { firstName: clientUser?.firstName ?? '', lastName: clientUser?.lastName ?? '' },
      professional: {
        firstName: mission.conversation.recipientProfessionalProfile.user.firstName,
        lastName: mission.conversation.recipientProfessionalProfile.user.lastName,
        companyName: mission.conversation.recipientProfessionalProfile.companyName,
      },
    };
  }

  /** Le dernier rapport non-terminal, sinon le plus récent (COMPLETED/REFUSED). */
  readonly activeCompletionReport = computed<CompletionReportPreviewData | null>(() => {
    const reports = this.completionReportsResource.value() ?? [];
    const active = reports.find((r) => r.status !== 'COMPLETED' && r.status !== 'REFUSED') ?? reports[0];
    return active ? this.toCompletionReportPreviewData(active) : null;
  });

  /** Plus de nouvelle entrée de suivi tant que le PV le plus récent n'est pas (re)passé en DRAFT. */
  readonly followUpLockedByCompletionReport = computed(() => {
    const reports = this.completionReportsResource.value() ?? [];
    return reports.length > 0 && reports[0].status !== 'DRAFT';
  });

  /** Aperçu en lecture seule d'un PV pas encore signé des 2 parties (pas de PDF téléchargeable). */
  readonly previewReportId = signal<string | null>(null);
  readonly previewReport = computed<CompletionReportPreviewData | null>(() => {
    const id = this.previewReportId();
    if (!id) return null;
    const report = this.completionReportsResource.value()?.find((r) => r.id === id);
    return report ? this.toCompletionReportPreviewData(report) : null;
  });

  openCompletionReportPreview(reportId: string): void {
    this.previewReportId.set(reportId);
  }

  /** Le PV courant — un refusé bascule dans l'historique dès sa finalisation. */
  activeCompletionReportOf(reports: MissionCompletionReportSummary[]): MissionCompletionReportSummary | null {
    return reports.find((r) => r.status !== 'REFUSED') ?? null;
  }

  refusedCompletionReportsOf(reports: MissionCompletionReportSummary[]): MissionCompletionReportSummary[] {
    return reports.filter((r) => r.status === 'REFUSED');
  }

  // Images converties en .webp à l'upload, PDF gardent leur extension.
  isPdfDocument(fileKey: string): boolean {
    return fileKey.endsWith('.pdf');
  }

  closeCompletionReportPreview(): void {
    this.previewReportId.set(null);
  }

  /** Pré-remplit la section 1 du PV depuis des infos déjà déclarées ailleurs. */
  readonly completionReportPrefill = computed<CompletionReportPrefill | null>(() => {
    const mission = this.missionResource.value();
    if (!mission) return null;

    const individual = mission.demand.individualProfile;
    const professional = mission.demand.professionalProfile;
    const clientFullName = individual
      ? `${individual.user.firstName} ${individual.user.lastName}`
      : (professional?.companyName ??
        `${professional?.user.firstName ?? ''} ${professional?.user.lastName ?? ''}`.trim());

    return {
      clientFullName,
      companyName: mission.conversation.recipientProfessionalProfile.companyName,
      rcProInsurer: mission.quote.rcProInsurer ?? '',
      rcProPolicyNumber: mission.quote.rcProPolicyNumber ?? '',
      decennaleInsurer: mission.quote.decennaleInsurer ?? '',
      decennalePolicyNumber: mission.quote.decennalePolicyNumber ?? '',
    };
  });

  onCompletionReportChanged(): void {
    this.completionReportsResource.reload();
    this.documentsResource.reload();
  }

  readonly docToPreview = signal<PreviewDocument | null>(null);

  openDoc(url: string | null, label: string): void {
    if (!url) return;
    this.docToPreview.set({ url, title: label });
  }

  openAttachment(url: string): void {
    this.openDoc(url, this.transloco.translate('mission.attachments.file'));
  }

  // ── Facture (pro) ──────────────────────────────────────────────────────────
  readonly uploadingInvoice = signal(false);

  /** Transmissible dès réception des travaux, indépendamment du paiement au pro — un refus bloque. */
  canUploadInvoice(missionStatus: string): boolean {
    return this.isProfessional() && (missionStatus === 'AWAITING_PAYMENT' || missionStatus === 'COMPLETED');
  }

  async onInvoiceFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!(await isFileTypeAllowed(file, new Set(['application/pdf'])))) {
      this.flashMessage.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      return;
    }
    this.uploadingInvoice.set(true);
    try {
      await this.missionService.uploadInvoice(this.missionId(), file);
      this.documentsResource.reload();
    } catch {
      this.flashMessage.set({ type: 'error', key: 'errors.unknown' });
    } finally {
      this.uploadingInvoice.set(false);
    }
  }

  readonly deletingInvoice = signal(false);
  readonly validatingInvoice = signal(false);

  async deleteInvoice(): Promise<void> {
    this.deletingInvoice.set(true);
    try {
      await this.missionService.deleteInvoice(this.missionId());
      this.documentsResource.reload();
    } catch {
      this.flashMessage.set({ type: 'error', key: 'errors.unknown' });
    } finally {
      this.deletingInvoice.set(false);
    }
  }

  // Toast sur la validation uniquement, email/notif client restent des effets de bord non reportés.
  async validateInvoice(): Promise<void> {
    this.validatingInvoice.set(true);
    try {
      await this.missionService.validateInvoice(this.missionId());
      this.documentsResource.reload();
      this.flashMessage.set({ type: 'success', key: 'mission.documents.invoiceValidateSuccess' });
    } catch {
      this.flashMessage.set({ type: 'error', key: 'mission.documents.invoiceValidateError' });
    } finally {
      this.validatingInvoice.set(false);
    }
  }

  // ── Suivi : ajout d'une entrée ───────────────────────────────────────────
  readonly addingEntry = signal(false);
  readonly newEntryNote = signal('');
  readonly newEntryDate = signal(toDateInputValue(new Date()));
  readonly savingEntry = signal(false);
  readonly newEntryFiles = new StagedFiles();

  startAddEntry(): void {
    this.newEntryNote.set('');
    this.newEntryDate.set(toDateInputValue(new Date()));
    this.newEntryFiles.clear();
    this.addingEntry.set(true);
  }

  cancelAddEntry(): void {
    this.newEntryFiles.clear();
    this.addingEntry.set(false);
  }

  /** Le texte prime sur les photos : un échec d'upload ne doit jamais empêcher
   * l'enregistrement de l'entrée, les photos ne font que l'accompagner. */
  async saveNewEntry(): Promise<void> {
    const note = this.newEntryNote().trim();
    const date = this.newEntryDate();
    if (!note || !date) return;

    this.savingEntry.set(true);
    try {
      const entry = await this.missionService.createFollowUpEntry(this.missionId(), {
        note,
        date: new Date(date).toISOString(),
      });
      await this.uploadStaged(this.newEntryFiles, 'mission.followUp.photoUploadError', (files) =>
        this.missionService.uploadFollowUpPhotos(this.missionId(), entry.id, files),
      );
      this.followUpResource.reload();
      this.addingEntry.set(false);
    } catch {
      this.flashMessage.set({ type: 'error', key: 'mission.followUp.error' });
    } finally {
      this.savingEntry.set(false);
    }
  }

  // ── Suivi : modification / suppression d'une entrée ──────────────────────
  readonly editingEntryId = signal<string | null>(null);
  readonly editEntryNote = signal('');
  readonly editEntryDate = signal('');
  readonly savingEditEntry = signal(false);
  readonly editEntryFiles = new StagedFiles();

  startEditEntry(entry: MissionFollowUpEntry): void {
    this.editingEntryId.set(entry.id);
    this.editEntryNote.set(entry.note ?? '');
    this.editEntryDate.set(entry.date ? toDateInputValue(new Date(entry.date)) : toDateInputValue(new Date()));
    this.editEntryFiles.clear();
  }

  cancelEditEntry(): void {
    this.editEntryFiles.clear();
    this.editingEntryId.set(null);
  }

  /** Même logique que `saveNewEntry` : le texte est validé indépendamment de l'upload des photos. */
  async saveEditEntry(entryId: string): Promise<void> {
    const note = this.editEntryNote().trim();
    const date = this.editEntryDate();
    if (!note || !date) return;

    this.savingEditEntry.set(true);
    try {
      await this.missionService.updateFollowUpEntry(this.missionId(), entryId, {
        note,
        date: new Date(date).toISOString(),
      });
      await this.uploadStaged(this.editEntryFiles, 'mission.followUp.photoUploadError', (files) =>
        this.missionService.uploadFollowUpPhotos(this.missionId(), entryId, files),
      );
      this.followUpResource.reload();
      this.editingEntryId.set(null);
    } catch {
      this.flashMessage.set({ type: 'error', key: 'mission.followUp.error' });
    } finally {
      this.savingEditEntry.set(false);
    }
  }

  /** Upload des fichiers en attente après enregistrement du texte — un échec n'annule pas le texte. */
  private async uploadStaged(
    staged: StagedFiles,
    warningKey: string,
    upload: (files: File[]) => Promise<unknown>,
  ): Promise<void> {
    const files = staged.files();
    if (files.length > 0) {
      try {
        await upload(files);
      } catch {
        this.flashMessage.set({ type: 'warning', key: warningKey });
      }
    }
    staged.clear();
  }

  deleteEntry(entryId: string): void {
    if (!confirm(this.transloco.translate('mission.followUp.deleteConfirm'))) return;

    this.missionService
      .deleteFollowUpEntry(this.missionId(), entryId)
      .then(() => this.followUpResource.reload())
      .catch(() => this.flashMessage.set({ type: 'error', key: 'mission.followUp.error' }));
  }

  /** Photo déjà enregistrée (appel serveur) — distinct de StagedFiles.remove (local). */
  removeFollowUpPhoto(entryId: string, key: string): void {
    if (!confirm(this.transloco.translate('mission.followUp.deletePhotoConfirm'))) return;

    this.missionService
      .removeFollowUpPhoto(this.missionId(), entryId, key)
      .then(() => this.followUpResource.reload())
      .catch(() => this.flashMessage.set({ type: 'error', key: 'mission.followUp.error' }));
  }

  // ── État des lieux d'entrée ──────────────────────────────────────────────
  readonly entryStateResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.entryStateService.get(params),
  });

  readonly canEditEntryState = computed(
    () => this.isProfessional() && this.entryStateResource.value()?.status === 'DRAFT',
  );

  readonly addingStateItem = signal(false);
  readonly newStateItemText = signal('');
  readonly savingStateItem = signal(false);
  readonly newStateItemFiles = new StagedFiles();

  startAddStateItem(): void {
    this.newStateItemText.set('');
    this.newStateItemFiles.clear();
    this.addingStateItem.set(true);
  }

  cancelAddStateItem(): void {
    this.newStateItemFiles.clear();
    this.addingStateItem.set(false);
  }

  async saveNewStateItem(): Promise<void> {
    const text = this.newStateItemText().trim();
    if (!text) return;

    this.savingStateItem.set(true);
    try {
      const item = await this.entryStateService.createItem(this.missionId(), text);
      await this.uploadStaged(this.newStateItemFiles, 'mission.entryState.photoUploadError', (files) =>
        this.entryStateService.uploadItemPhotos(this.missionId(), item.id, files),
      );
      this.entryStateResource.reload();
      this.addingStateItem.set(false);
    } catch {
      this.flashMessage.set({ type: 'error', key: 'mission.entryState.error' });
    } finally {
      this.savingStateItem.set(false);
    }
  }

  readonly editingStateItemId = signal<string | null>(null);
  readonly editStateItemText = signal('');
  readonly savingEditStateItem = signal(false);
  readonly editStateItemFiles = new StagedFiles();

  startEditStateItem(item: MissionEntryStateItem): void {
    this.editingStateItemId.set(item.id);
    this.editStateItemText.set(item.text);
    this.editStateItemFiles.clear();
  }

  cancelEditStateItem(): void {
    this.editStateItemFiles.clear();
    this.editingStateItemId.set(null);
  }

  async saveEditStateItem(itemId: string): Promise<void> {
    const text = this.editStateItemText().trim();
    if (!text) return;

    this.savingEditStateItem.set(true);
    try {
      await this.entryStateService.updateItem(this.missionId(), itemId, text);
      await this.uploadStaged(this.editStateItemFiles, 'mission.entryState.photoUploadError', (files) =>
        this.entryStateService.uploadItemPhotos(this.missionId(), itemId, files),
      );
      this.entryStateResource.reload();
      this.editingStateItemId.set(null);
    } catch {
      this.flashMessage.set({ type: 'error', key: 'mission.entryState.error' });
    } finally {
      this.savingEditStateItem.set(false);
    }
  }

  deleteStateItem(itemId: string): void {
    if (!confirm(this.transloco.translate('mission.entryState.deleteConfirm'))) return;

    this.entryStateService
      .deleteItem(this.missionId(), itemId)
      .then(() => this.entryStateResource.reload())
      .catch(() => this.flashMessage.set({ type: 'error', key: 'mission.entryState.error' }));
  }

  readonly changingEntryStateStatus = signal(false);

  submitEntryState(): void {
    this.changeEntryStateStatus(
      () => this.entryStateService.submit(this.missionId()),
      'mission.entryState.submitError',
      'mission.entryState.submitSuccess',
    );
  }

  validateEntryState(): void {
    if (!confirm(this.transloco.translate('mission.entryState.validateConfirm'))) return;
    this.changeEntryStateStatus(
      () => this.entryStateService.validate(this.missionId()),
      'mission.entryState.validateError',
      'mission.entryState.validateSuccess',
    );
  }

  contestEntryState(): void {
    this.changeEntryStateStatus(() => this.entryStateService.contest(this.missionId()), 'mission.entryState.error');
  }

  private changeEntryStateStatus(action: () => Promise<unknown>, errorKey: string, successKey?: string): void {
    this.changingEntryStateStatus.set(true);
    action()
      .then(() => {
        this.entryStateResource.reload();
        if (successKey) this.flashMessage.set({ type: 'success', key: successKey });
      })
      .catch(() => this.flashMessage.set({ type: 'error', key: errorKey }))
      .finally(() => this.changingEntryStateStatus.set(false));
  }
}
