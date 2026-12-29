import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';

/** Page « Pros » : un onglet par étape du dossier, chacun servi par sa propre section (route enfant). */
@Component({
  selector: 'admin-pros-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TranslocoModule],
  templateUrl: './admin-pros-tabs.html',
  styleUrl: './admin-pros-tabs.scss',
  styles: [FILL_HEIGHT_HOST_STYLE],
})
export class AdminProsTabs {
  readonly tabs = [
    { path: 'incomplete', label: 'dashboard.admin.pros.tabs.INCOMPLETE' },
    { path: 'pending', label: 'dashboard.admin.pros.tabs.PENDING_VALIDATION' },
    { path: 'active', label: 'dashboard.admin.pros.tabs.ACTIVE' },
    { path: 'rejected', label: 'dashboard.admin.pros.tabs.REJECTED' },
    { path: 'banned', label: 'dashboard.admin.pros.tabs.BANNED' },
    { path: 'deleted', label: 'dashboard.admin.pros.tabs.DELETED' },
  ] as const;
}
