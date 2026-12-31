import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { DirectionApiService } from '../../../../../core/services/direction-api.service';
import { DirectionIncompleteProfessional } from '../../../../../shared/interfaces/direction';
import { ProIncompleteView } from '../../shared/pro-incomplete-view/pro-incomplete-view';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

@Component({
  selector: 'direction-incomplete-pros-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoModule, ProIncompleteView, ListPagination],
  templateUrl: './direction-incomplete-pros-section.html',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class DirectionIncompleteProsSection implements OnInit {
  private readonly directionApi = inject(DirectionApiService);

  readonly items = signal<DirectionIncompleteProfessional[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly loading = signal(true);
  // La liste contient déjà tout ce que la vue affiche : pas d'appel de détail.
  readonly selected = signal<DirectionIncompleteProfessional | null>(null);
  readonly mobileShowDetail = signal(false);
  readonly pageSize = PAGE_SIZE;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.directionApi.listIncompleteProfessionals({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined }).subscribe({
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

  select(pro: DirectionIncompleteProfessional) {
    this.selected.set(pro);
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }
}
