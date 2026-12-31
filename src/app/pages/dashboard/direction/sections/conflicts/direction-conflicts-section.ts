import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { DirectionApiService } from '../../../../../core/services/direction-api.service';
import { DirectionConflict, DirectionConflictMessage } from '../../../../../shared/interfaces/direction';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ConflictConversationView } from '../../shared/conflict-conversation-view/conflict-conversation-view';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

@Component({
  selector: 'direction-conflicts-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, TranslocoModule, LocalizedDatePipe, DocModal, ConflictConversationView],
  templateUrl: './direction-conflicts-section.html',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class DirectionConflictsSection implements OnInit {
  private readonly directionApi = inject(DirectionApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly conflicts = signal<DirectionConflict[]>([]);
  readonly loadingConflicts = signal(true);
  readonly selectedConflict = signal<DirectionConflict | null>(null);

  readonly conversationMessages = signal<DirectionConflictMessage[] | null>(null);
  readonly loadingConversation = signal(false);

  readonly modalDocument = signal<PreviewDocument | null>(null);

  ngOnInit() {
    this.loadConflicts(this.route.snapshot.queryParamMap.get('reportId'));
  }

  loadConflicts(preselectReportId?: string | null) {
    this.loadingConflicts.set(true);
    this.directionApi.listOpenConflicts().subscribe({
      next: (conflicts) => {
        this.conflicts.set(conflicts);
        this.loadingConflicts.set(false);
        const toSelect = preselectReportId && conflicts.find((c) => c.id === preselectReportId);
        if (toSelect) this.selectConflict(toSelect);
      },
      error: () => this.loadingConflicts.set(false),
    });
  }

  selectConflict(conflict: DirectionConflict) {
    this.selectedConflict.set(conflict);
    this.conversationMessages.set(null);
  }

  closeConflictDetails() {
    this.selectedConflict.set(null);
  }

  loadConversation() {
    const conflict = this.selectedConflict();
    if (!conflict) return;
    this.loadingConversation.set(true);
    this.directionApi.getConflictConversation(conflict.id).subscribe({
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
}
