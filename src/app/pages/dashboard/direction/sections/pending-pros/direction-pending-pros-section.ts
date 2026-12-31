import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { DirectionApiService } from '../../../../../core/services/direction-api.service';
import { DirectionPendingProfessional } from '../../../../../shared/interfaces/direction';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ProDetailView } from '../../shared/pro-detail-view/pro-detail-view';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

@Component({
  selector: 'direction-pending-pros-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslocoModule, DocModal, ProDetailView],
  templateUrl: './direction-pending-pros-section.html',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class DirectionPendingProsSection implements OnInit {
  private readonly directionApi = inject(DirectionApiService);

  readonly pendingUsers = signal<DirectionPendingProfessional[]>([]);
  readonly loading = signal(true);
  readonly selectedUser = signal<any>(null);
  readonly mobileShowDetail = signal(false);

  readonly modalDocument = signal<PreviewDocument | null>(null);

  ngOnInit() {
    this.loadPendingUsers();
  }

  loadPendingUsers() {
    this.loading.set(true);
    this.directionApi.listPendingProfessionals().subscribe({
      next: (users) => {
        this.pendingUsers.set(users);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  viewDetails(id: string) {
    this.directionApi.getUserDetails(id).subscribe({ next: (user) => this.selectedUser.set(user) });
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }
}
