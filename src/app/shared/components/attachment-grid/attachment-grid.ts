import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject, input, output } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { FlashMessageService } from '../../../core/services/flash-message.service';
import { ALLOWED_DOCUMENT_TYPES, isFileTypeAllowed } from '../../../core/utils/file-types';
import { StagedFiles } from '../../../core/utils/staged-files';
import { MissionAttachment } from '../../interfaces/mission';

/** Grille de fichiers (photos/PDF) d'une liste de mission : fichiers enregistrés + ajouts en attente. */
@Component({
  selector: 'attachment-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule],
  templateUrl: './attachment-grid.html',
  styleUrl: './attachment-grid.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AttachmentGrid {
  private readonly flashMessage = inject(FlashMessageService);

  readonly attachments = input<MissionAttachment[]>([]);
  /** Absent en lecture seule : pas de tuile d'ajout, ni de croix de suppression sur les fichiers
   * déjà enregistrés (`attachments()`) — sa seule présence signale un contexte éditable. */
  readonly staged = input<StagedFiles | null>(null);

  readonly open = output<string>();
  /** Émis avec la clé du fichier déjà enregistré à retirer — l'appelant gère l'appel serveur et le
   * rechargement, cette grille reste un composant d'affichage pur pour les fichiers déjà existants. */
  readonly removeAttachment = output<string>();

  // Les images sont converties en .webp à l'upload, les PDF gardent leur extension.
  isPdfKey(key: string): boolean {
    return key.endsWith('.pdf');
  }

  isPdfFile(file: File): boolean {
    return file.type === 'application/pdf';
  }

  async onFileSelected(event: Event, staged: StagedFiles): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (!(await isFileTypeAllowed(file, ALLOWED_DOCUMENT_TYPES))) {
      this.flashMessage.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      return;
    }
    staged.add(file);
  }
}
