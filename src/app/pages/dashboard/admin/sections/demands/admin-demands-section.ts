import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AdminApiService } from '../../../../../core/services/admin-api.service';
import { AdminDemandDetails, AdminDemandListItem, AdminDemandStatus } from '../../../../../shared/interfaces/admin-demand';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

@Component({
  selector: 'admin-demands-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslocoModule, LocalizedDatePipe, DocModal, ListPagination],
  templateUrl: './admin-demands-section.html',
  styleUrl: './admin-demands-section.scss',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class AdminDemandsSection implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly router = inject(Router);

  readonly items = signal<AdminDemandListItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly status = signal<AdminDemandStatus | ''>('');
  readonly loading = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly selectedDetails = signal<AdminDemandDetails | null>(null);
  readonly modalDocument = signal<PreviewDocument | null>(null);
  readonly mobileShowDetail = signal(false);
  readonly pageSize = PAGE_SIZE;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.adminApi
      .listDemands({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined, status: this.status() || undefined })
      .subscribe({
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

  onStatusChange(value: string) {
    this.status.set(value as AdminDemandStatus | '');
    this.page.set(1);
    this.load();
  }

  onPageChange(page: number) {
    this.page.set(page);
    this.load();
  }

  viewDetails(id: string) {
    this.selectedId.set(id);
    this.adminApi.getDemandDetails(id).subscribe({ next: (demand) => this.selectedDetails.set(demand) });
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }

  goToMission(missionId: string) {
    this.router.navigate(['/dashboard/missions'], { queryParams: { id: missionId } });
  }
}
