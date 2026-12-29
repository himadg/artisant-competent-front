import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { AdminApiService } from '../../../../../core/services/admin-api.service';
import { PendingUser, RejectProfessionalPayload } from '../../../../../shared/interfaces/user';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { FlashMessageService } from '../../../../../core/services/flash-message.service';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ProDetailView } from '../../shared/pro-detail-view/pro-detail-view';
import { RejectProModal } from '../../reject-pro-modal/reject-pro-modal';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

@Component({
  selector: 'admin-pending-pros-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslocoModule, DocModal, ProDetailView, RejectProModal],
  templateUrl: './admin-pending-pros-section.html',
  styleUrl: './admin-pending-pros-section.scss',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class AdminPendingProsSection implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly transloco = inject(TranslocoService);
  private readonly flashMessage = inject(FlashMessageService);

  readonly pendingUsers = signal<PendingUser[]>([]);
  readonly loading = signal(true);
  readonly selectedUser = signal<any>(null);
  readonly mobileShowDetail = signal(false);

  readonly rejectTarget = signal<{ id: string; displayName: string } | null>(null);
  readonly rejecting = signal(false);

  readonly modalDocument = signal<PreviewDocument | null>(null);

  ngOnInit() {
    this.loadPendingUsers();
  }

  loadPendingUsers() {
    this.loading.set(true);
    this.adminApi.getPendingUsers().subscribe({
      next: (users) => {
        this.pendingUsers.set(users);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  viewDetails(id: string) {
    this.adminApi.getUserDetails(id).subscribe({ next: (user) => this.selectedUser.set(user) });
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }

  approveUser(id: string) {
    if (!confirm(this.transloco.translate('dashboard.admin.confirmApprove'))) return;
    this.adminApi.approveUser(id).subscribe({
      next: () => {
        this.selectedUser.set(null);
        this.loadPendingUsers();
      },
    });
  }

  rejectUser(user: any) {
    const company = user.professionalProfile?.companyName;
    const name = `${user.firstName} ${user.lastName}`;
    this.rejectTarget.set({ id: user.id, displayName: company ? `${name} — ${company}` : name });
  }

  cancelReject() {
    this.rejectTarget.set(null);
  }

  confirmReject(payload: RejectProfessionalPayload) {
    const target = this.rejectTarget();
    if (!target) return;
    this.rejecting.set(true);
    this.adminApi.rejectProfessional(target.id, payload).subscribe({
      next: ({ mailSent, email }) => {
        this.rejecting.set(false);
        this.rejectTarget.set(null);
        this.selectedUser.set(null);
        this.loadPendingUsers();
        this.flashMessage.set(
          mailSent
            ? { type: 'success', key: 'dashboard.admin.rejectModal.success' }
            : { type: 'warning', key: 'dashboard.admin.rejectModal.mailFailed', params: { email } },
        );
      },
      error: () => {
        this.rejecting.set(false);
        this.flashMessage.set({ type: 'error', key: 'dashboard.admin.rejectModal.error' });
      },
    });
  }
}
