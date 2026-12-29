import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { AdminIncompleteProfessional } from '../../../../../shared/interfaces/admin-professional';

/** Nombre de relances automatiques prévues (J+3, J+7, J+14, J+30 — `REMINDER_SCHEDULE_DAYS` côté back). */
const MAX_PROFILE_REMINDERS = 4;

@Component({
  selector: 'admin-pro-incomplete-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule, LocalizedDatePipe],
  templateUrl: './pro-incomplete-view.html',
  styleUrl: './pro-incomplete-view.scss',
})
export class ProIncompleteView {
  readonly maxReminders = MAX_PROFILE_REMINDERS;

  pro = input.required<AdminIncompleteProfessional>();
}
