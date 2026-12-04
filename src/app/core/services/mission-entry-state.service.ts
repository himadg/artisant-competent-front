import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { MissionEntryState, MissionEntryStateItem } from '../../shared/interfaces/mission-entry-state';

@Injectable({ providedIn: 'root' })
export class MissionEntryStateService {
  private readonly http = inject(HttpClient);

  private base(missionId: string): string {
    return `/missions/${missionId}/entry-state`;
  }

  get(missionId: string): Promise<MissionEntryState> {
    return firstValueFrom(this.http.get<MissionEntryState>(this.base(missionId)));
  }

  createItem(missionId: string, text: string): Promise<MissionEntryStateItem> {
    return firstValueFrom(this.http.post<MissionEntryStateItem>(`${this.base(missionId)}/items`, { text }));
  }

  updateItem(missionId: string, itemId: string, text: string): Promise<MissionEntryStateItem> {
    return firstValueFrom(this.http.patch<MissionEntryStateItem>(`${this.base(missionId)}/items/${itemId}`, { text }));
  }

  deleteItem(missionId: string, itemId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base(missionId)}/items/${itemId}`));
  }

  uploadItemPhotos(missionId: string, itemId: string, files: File[]): Promise<MissionEntryStateItem> {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return firstValueFrom(
      this.http.post<MissionEntryStateItem>(`${this.base(missionId)}/items/${itemId}/photos`, form),
    );
  }

  submit(missionId: string): Promise<MissionEntryState> {
    return firstValueFrom(this.http.post<MissionEntryState>(`${this.base(missionId)}/submit`, {}));
  }

  validate(missionId: string): Promise<MissionEntryState> {
    return firstValueFrom(this.http.post<MissionEntryState>(`${this.base(missionId)}/validate`, {}));
  }

  contest(missionId: string): Promise<MissionEntryState> {
    return firstValueFrom(this.http.post<MissionEntryState>(`${this.base(missionId)}/contest`, {}));
  }
}
