import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SignatureEvidence, SignatureKind, SignatureView, SignPayload } from '../../shared/interfaces/signature';
import { LangService } from './lang.service';

@Injectable({ providedIn: 'root' })
export class SignatureService {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);

  view(kind: SignatureKind, targetId: string): Promise<SignatureView> {
    const params = { lang: this.langService.lang() };
    return firstValueFrom(this.http.get<SignatureView>(`/signatures/${kind}/${targetId}`, { params }));
  }

  /** Octets exacts du PDF figé : c'est ce fichier, et non un aperçu, que l'on signe. */
  file(kind: SignatureKind, targetId: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`/signatures/${kind}/${targetId}/file`, { responseType: 'blob' }));
  }

  requestCode(kind: SignatureKind, targetId: string): Promise<{ maskedEmail: string; expiresAt: string }> {
    return firstValueFrom(
      this.http.post<{ maskedEmail: string; expiresAt: string }>(`/signatures/${kind}/${targetId}/code`, {
        lang: this.langService.lang(),
      }),
    );
  }

  sign(kind: SignatureKind, targetId: string, payload: SignPayload): Promise<{ signedAt: string; final: boolean }> {
    return firstValueFrom(
      this.http.post<{ signedAt: string; final: boolean }>(`/signatures/${kind}/${targetId}/sign`, {
        ...payload,
        lang: this.langService.lang(),
      }),
    );
  }

  evidence(kind: SignatureKind, targetId: string): Promise<SignatureEvidence> {
    return firstValueFrom(this.http.get<SignatureEvidence>(`/admin/signatures/${kind}/${targetId}`));
  }

  evidencePdf(kind: SignatureKind, targetId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`/admin/signatures/${kind}/${targetId}/evidence.pdf`, { responseType: 'blob' }),
    );
  }
}
