import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { ConflictConversationMessage } from '../../../../../shared/interfaces/admin-conflict-conversation';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';

// Lecture seule, volontairement : pas de zone de saisie, pas d'output d'envoi — jamais `Messaging`
// ni `conversation-view`, qui ont des actions d'envoi câblées en dur pour pro/individuel.
@Component({
  selector: 'admin-conflict-conversation-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslocoModule, LocalizedDatePipe],
  templateUrl: './conflict-conversation-view.html',
  styleUrl: './conflict-conversation-view.scss',
})
export class ConflictConversationView {
  messages = input.required<ConflictConversationMessage[]>();
  openDocument = output<PreviewDocument>();
}
