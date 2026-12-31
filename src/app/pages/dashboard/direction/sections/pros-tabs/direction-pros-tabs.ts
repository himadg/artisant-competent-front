import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';

/** Page « Pros » : un onglet par étape du dossier, chacun servi par sa propre section (route enfant). */
@Component({
  selector: 'direction-pros-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TranslocoModule],
  templateUrl: './direction-pros-tabs.html',
  styles: [FILL_HEIGHT_HOST_STYLE],
})
export class DirectionProsTabs {
  readonly tabs = [
    { path: 'incomplete', label: 'dashboard.direction.pros.tabs.INCOMPLETE' },
    { path: 'pending', label: 'dashboard.direction.pros.tabs.PENDING_VALIDATION' },
    { path: 'active', label: 'dashboard.direction.pros.tabs.ACTIVE' },
    { path: 'rejected', label: 'dashboard.direction.pros.tabs.REJECTED' },
  ] as const;
}
