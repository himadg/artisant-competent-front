import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { AdminApiService } from '../../../../../core/services/admin-api.service';
import { CmodCandidate, MissionConflictReport } from '../../../../../shared/interfaces/mission-conflict';
import { ConflictConversationMessage } from '../../../../../shared/interfaces/admin-conflict-conversation';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { FlashMessageService } from '../../../../../core/services/flash-message.service';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ConflictConversationView } from '../../shared/conflict-conversation-view/conflict-conversation-view';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

@Component({
  selector: 'admin-conflicts-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, TranslocoModule, LocalizedDatePipe, DocModal, ConflictConversationView],
  templateUrl: './admin-conflicts-section.html',
  styleUrl: './admin-conflicts-section.scss',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class AdminConflictsSection implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly transloco = inject(TranslocoService);
  private readonly flashMessage = inject(FlashMessageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly conflicts = signal<MissionConflictReport[]>([]);
  readonly loadingConflicts = signal(true);
  readonly selectedConflict = signal<MissionConflictReport | null>(null);
  readonly eligibleCmods = signal<CmodCandidate[]>([]);
  readonly allCmods = signal<CmodCandidate[]>([]);
  readonly cmodAssigning = signal(false);
  readonly resolvingConflict = signal(false);

  readonly conversationMessages = signal<ConflictConversationMessage[] | null>(null);
  readonly loadingConversation = signal(false);

  readonly modalDocument = signal<PreviewDocument | null>(null);

  ngOnInit() {
    this.loadConflicts(this.route.snapshot.queryParamMap.get('reportId'));
  }

  loadConflicts(preselectReportId?: string | null) {
    this.loadingConflicts.set(true);
    this.adminApi.listOpenConflicts().subscribe({
      next: (conflicts) => {
        this.conflicts.set(conflicts);
        this.loadingConflicts.set(false);
        const toSelect = preselectReportId && conflicts.find((c) => c.id === preselectReportId);
        if (toSelect) this.selectConflict(toSelect);
      },
      error: () => this.loadingConflicts.set(false),
    });
  }

  selectConflict(conflict: MissionConflictReport) {
    this.selectedConflict.set(conflict);
    this.eligibleCmods.set([]);
    this.allCmods.set([]);
    this.conversationMessages.set(null);
    this.adminApi.getEligibleCmods(conflict.id).subscribe({ next: (cmods) => this.eligibleCmods.set(cmods) });
    this.adminApi.listAllCmods().subscribe({ next: (cmods) => this.allCmods.set(cmods) });
  }

  closeConflictDetails() {
    this.selectedConflict.set(null);
  }

  loadConversation() {
    const conflict = this.selectedConflict();
    if (!conflict) return;
    this.loadingConversation.set(true);
    this.adminApi.getConflictConversation(conflict.id).subscribe({
      next: ({ messages }) => {
        this.conversationMessages.set(messages);
        this.loadingConversation.set(false);
      },
      error: () => this.loadingConversation.set(false),
    });
  }

  hideConversation() {
    this.conversationMessages.set(null);
  }

  goToMission(missionId: string) {
    this.router.navigate(['/dashboard/missions'], { queryParams: { id: missionId } });
  }

  selfAssignCmod() {
    const conflict = this.selectedConflict();
    if (!conflict) return;
    this.cmodAssigning.set(true);
    this.adminApi.selfAssignCmod(conflict.id).subscribe({
      next: () => {
        this.cmodAssigning.set(false);
        this.flashMessage.set({ type: 'success', key: 'dashboard.admin.conflicts.assignSuccess' });
        this.loadConflicts();
        this.closeConflictDetails();
      },
      error: () => {
        this.cmodAssigning.set(false);
        this.flashMessage.set({ type: 'error', key: 'dashboard.admin.conflicts.assignError' });
      },
    });
  }

  assignRandomEligibleCmod() {
    const conflict = this.selectedConflict();
    const candidates = this.eligibleCmods();
    if (!conflict || candidates.length === 0) return;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.assignCmod(conflict.id, chosen.id);
  }

  assignCmod(reportId: string, cmodProfileId: string) {
    this.cmodAssigning.set(true);
    this.adminApi.assignCmod(reportId, cmodProfileId).subscribe({
      next: () => {
        this.cmodAssigning.set(false);
        this.flashMessage.set({ type: 'success', key: 'dashboard.admin.conflicts.assignSuccess' });
        this.loadConflicts();
        this.closeConflictDetails();
      },
      error: () => {
        this.cmodAssigning.set(false);
        this.flashMessage.set({ type: 'error', key: 'dashboard.admin.conflicts.assignError' });
      },
    });
  }

  resolveConflict(conflict: MissionConflictReport) {
    if (!confirm(this.transloco.translate('dashboard.admin.conflicts.confirmResolve'))) return;
    this.resolvingConflict.set(true);
    this.adminApi.resolveConflict(conflict.id).subscribe({
      next: () => {
        this.resolvingConflict.set(false);
        this.flashMessage.set({ type: 'success', key: 'dashboard.admin.conflicts.resolveSuccess' });
        this.loadConflicts();
        this.closeConflictDetails();
      },
      error: () => {
        this.resolvingConflict.set(false);
        this.flashMessage.set({ type: 'error', key: 'dashboard.admin.conflicts.resolveError' });
      },
    });
  }
}
