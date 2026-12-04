import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { MissionService } from '../../../core/services/mission.service';
import { MissionEntryStateService } from '../../../core/services/mission-entry-state.service';
import { StagedFiles } from '../../../core/utils/staged-files';
import { MissionFollowUpEntry } from '../../interfaces/mission';
import { MissionEntryStateItem } from '../../interfaces/mission-entry-state';
import { PreviewDocument } from '../../interfaces/preview-document';
import { AttachmentGrid } from '../attachment-grid/attachment-grid';
import { DocCard } from '../doc-card/doc-card';
import { DocModal } from '../doc-modal/doc-modal';
import { InlineEditActions } from '../inline-edit-actions/inline-edit-actions';
import { UserAvatar } from '../user-avatar/user-avatar';
import { LocalizedDatePipe } from '../../pipes/localized-date.pipe';
import { FlashMessageService } from '../../../core/services/flash-message.service';
import { AuthService } from '../../../core/services/auth.service';

/** Format `YYYY-MM-DD` attendu par `<input type="date">`. */
function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

type MissionTab = 'infos' | 'entryState' | 'suivi' | 'documents';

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
  private readonly missionService = inject(MissionService);
  private readonly entryStateService = inject(MissionEntryStateService);
  private readonly flashMessage = inject(FlashMessageService);
  private readonly authService = inject(AuthService);
  private readonly transloco = inject(TranslocoService);

  private readonly paramMap = toSignal(this.route.paramMap);
  readonly missionId = computed(() => this.paramMap()?.get('id') ?? '');

  readonly today = toDateInputValue(new Date());

  readonly activeTab = signal<MissionTab>('infos');
  setTab(tab: MissionTab): void {
    this.activeTab.set(tab);
  }

  readonly missionResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.missionService.getById(params),
  });

  /** Seul le pro de la mission peut modifier le suivi — le client ne peut que le lire. */
  readonly isProfessional = computed(() => {
    const professionalProfileId = this.authService.currentUser()?.professionalProfile?.id;
    const recipientId = this.missionResource.value()?.conversation.recipientProfessionalProfile.id;
    return !!professionalProfileId && professionalProfileId === recipientId;
  });

  readonly isClient = computed(() => {
    const mission = this.missionResource.value();
    if (!mission || this.isProfessional()) return false;
    const professionalProfileId = this.authService.currentUser()?.professionalProfile?.id;
    return !professionalProfileId || professionalProfileId !== mission.cmodProfile?.id;
  });

  readonly followUpResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.missionService.getFollowUp(params),
  });

  readonly documentsResource = resource({
    params: this.missionId,
    loader: ({ params }) => this.missionService.getDocuments(params),
  });

  readonly docToPreview = signal<PreviewDocument | null>(null);

  openDoc(url: string | null, label: string): void {
    if (!url) return;
    this.docToPreview.set({ url, title: label });
  }

  openAttachment(url: string): void {
    this.openDoc(url, this.transloco.translate('mission.attachments.file'));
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
    this.changeEntryStateStatus(() => this.entryStateService.submit(this.missionId()));
  }

  validateEntryState(): void {
    if (!confirm(this.transloco.translate('mission.entryState.validateConfirm'))) return;
    this.changeEntryStateStatus(() => this.entryStateService.validate(this.missionId()));
  }

  contestEntryState(): void {
    this.changeEntryStateStatus(() => this.entryStateService.contest(this.missionId()));
  }

  private changeEntryStateStatus(action: () => Promise<unknown>): void {
    this.changingEntryStateStatus.set(true);
    action()
      .then(() => this.entryStateResource.reload())
      .catch(() => this.flashMessage.set({ type: 'error', key: 'mission.entryState.error' }))
      .finally(() => this.changingEntryStateStatus.set(false));
  }
}
