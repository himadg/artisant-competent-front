import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AdminApiService } from '../../../../../core/services/admin-api.service';
import { AdminProfessionalListItem, AdminProfessionalListStatus } from '../../../../../shared/interfaces/admin-professional';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { BanUserPayload, DeleteProfessionalPayload } from '../../../../../shared/interfaces/ban';
import { FlashMessageService } from '../../../../../core/services/flash-message.service';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ProDetailView } from '../../shared/pro-detail-view/pro-detail-view';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { BanModal } from '../../shared/ban-modal/ban-modal';
import { DeleteProModal } from '../../shared/delete-pro-modal/delete-pro-modal';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

@Component({
  selector: 'admin-pros-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    DocModal,
    ProDetailView,
    ListPagination,
    BanModal,
    DeleteProModal,
    LocalizedDatePipe,
  ],
  templateUrl: './admin-pros-section.html',
  styleUrl: './admin-pros-section.scss',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class AdminProsSection implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly flashMessage = inject(FlashMessageService);

  /** Onglet de la page Pros servi par cette section (`data.status` de la route). */
  readonly status: AdminProfessionalListStatus = inject(ActivatedRoute).snapshot.data['status'] ?? 'ACTIVE';

  readonly items = signal<AdminProfessionalListItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly loading = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly selectedDetails = signal<any>(null);
  readonly modalDocument = signal<PreviewDocument | null>(null);
  readonly mobileShowDetail = signal(false);
  readonly pageSize = PAGE_SIZE;

  readonly banTarget = signal<{ id: string; displayName: string } | null>(null);
  readonly banning = signal(false);

  readonly deleteTarget = signal<{ id: string; companyName: string } | null>(null);
  readonly deleting = signal(false);

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.adminApi.listProfessionals({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined, status: this.status }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.total.set(result.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onSearchChange(value: string) {
    this.search.set(value);
    this.page.set(1);
    this.load();
  }

  onPageChange(page: number) {
    this.page.set(page);
    this.load();
  }

  viewDetails(id: string) {
    this.selectedId.set(id);
    this.adminApi.getUserDetails(id).subscribe({ next: (user) => this.selectedDetails.set(user) });
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }

  /** Après ban/débannissement/suppression, le pro ne correspond plus jamais au filtre de l'onglet
   * courant — contrairement à un rafraîchissement classique, on ferme le détail plutôt que de le
   * recharger, pour rester cohérent avec la liste qui vient de le faire disparaître. */
  private deselect() {
    this.selectedId.set(null);
    this.selectedDetails.set(null);
    this.mobileShowDetail.set(false);
  }

  openBanModal(user: any) {
    this.banTarget.set({ id: user.id, displayName: `${user.firstName} ${user.lastName}` });
  }

  cancelBan() {
    this.banTarget.set(null);
  }

  confirmBan(payload: BanUserPayload) {
    const target = this.banTarget();
    if (!target) return;
    this.banning.set(true);
    this.adminApi.banUser(target.id, payload).subscribe({
      next: ({ mailSent, email }) => {
        this.banning.set(false);
        this.banTarget.set(null);
        this.deselect();
        this.load();
        this.flashMessage.set(
          mailSent
            ? { type: 'success', key: 'dashboard.admin.banModal.success' }
            : { type: 'warning', key: 'dashboard.admin.banModal.mailFailed', params: { email } },
        );
      },
      error: () => {
        this.banning.set(false);
        this.flashMessage.set({ type: 'error', key: 'dashboard.admin.banModal.error' });
      },
    });
  }

  unbanUser(id: string) {
    this.adminApi.unbanUser(id).subscribe({
      next: () => {
        this.deselect();
        this.load();
        this.flashMessage.set({ type: 'success', key: 'dashboard.admin.banModal.unbanSuccess' });
      },
      error: () => this.flashMessage.set({ type: 'error', key: 'dashboard.admin.banModal.unbanError' }),
    });
  }

  openDeleteModal(user: any) {
    this.deleteTarget.set({ id: user.id, companyName: user.professionalProfile.companyName });
  }

  cancelDelete() {
    this.deleteTarget.set(null);
  }

  confirmDelete(payload: DeleteProfessionalPayload) {
    const target = this.deleteTarget();
    if (!target) return;
    this.deleting.set(true);
    this.adminApi.deleteProfessional(target.id, payload).subscribe({
      next: ({ mailSent, email }) => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.deselect();
        this.load();
        this.flashMessage.set(
          mailSent
            ? { type: 'success', key: 'dashboard.admin.deleteModal.success' }
            : { type: 'warning', key: 'dashboard.admin.deleteModal.mailFailed', params: { email } },
        );
      },
      error: () => {
        this.deleting.set(false);
        this.flashMessage.set({ type: 'error', key: 'dashboard.admin.deleteModal.error' });
      },
    });
  }
}
