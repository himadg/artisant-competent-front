import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PendingUser, RejectProfessionalPayload, RejectProfessionalResult } from '../../shared/interfaces/user';
import { CmodCandidate, MissionConflictReport } from '../../shared/interfaces/mission-conflict';
import { ListQueryParams, PaginatedResult } from '../../shared/interfaces/admin-list';
import { AdminIncompleteProfessional, AdminProfessionalListItem, AdminProfessionalListStatus } from '../../shared/interfaces/admin-professional';
import { AdminIndividualListItem } from '../../shared/interfaces/admin-individual';
import { AdminDemandDetails, AdminDemandListItem, AdminDemandStatus } from '../../shared/interfaces/admin-demand';
import { AdminMissionDetails, AdminMissionListItem } from '../../shared/interfaces/admin-mission';
import { MissionStatus } from '../../shared/interfaces/mission';
import { ConflictConversationMessage } from '../../shared/interfaces/admin-conflict-conversation';
import { AdminMailActionResult, BanUserPayload, DeleteProfessionalPayload } from '../../shared/interfaces/ban';

function toHttpParams(params: object): HttpParams {
  let httpParams = new HttpParams();
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (value !== undefined && value !== '') httpParams = httpParams.set(key, value as string | number);
  }
  return httpParams;
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);

  getPendingUsers(): Observable<PendingUser[]> {
    return this.http.get<PendingUser[]>('/admin/users/pending');
  }

  getUserDetails(id: string): Observable<any> {
    return this.http.get<any>(`/admin/users/${id}`);
  }

  approveUser(id: string): Observable<void> {
    return this.http.patch<void>(`/admin/users/${id}/status`, { status: 'ACTIVE' });
  }

  rejectProfessional(id: string, payload: RejectProfessionalPayload): Observable<RejectProfessionalResult> {
    return this.http.post<RejectProfessionalResult>(`/admin/users/${id}/reject`, payload);
  }

  listOpenConflicts(): Observable<MissionConflictReport[]> {
    return this.http.get<MissionConflictReport[]>('/admin/mission-conflicts');
  }

  getEligibleCmods(reportId: string): Observable<CmodCandidate[]> {
    return this.http.get<CmodCandidate[]>(`/admin/mission-conflicts/${reportId}/eligible-cmods`);
  }

  listAllCmods(): Observable<CmodCandidate[]> {
    return this.http.get<CmodCandidate[]>('/admin/mission-conflicts/cmods');
  }

  assignCmod(reportId: string, cmodProfileId: string): Observable<void> {
    return this.http.post<void>(`/admin/mission-conflicts/${reportId}/assign-cmod`, { cmodProfileId });
  }

  selfAssignCmod(reportId: string): Observable<void> {
    return this.http.post<void>(`/admin/mission-conflicts/${reportId}/self-assign-cmod`, {});
  }

  resolveConflict(reportId: string): Observable<void> {
    return this.http.post<void>(`/admin/mission-conflicts/${reportId}/resolve`, {});
  }

  getConflictConversation(reportId: string): Observable<{ messages: ConflictConversationMessage[] }> {
    return this.http.get<{ messages: ConflictConversationMessage[] }>(`/admin/mission-conflicts/${reportId}/conversation`);
  }

  listProfessionals(params: ListQueryParams & { status: AdminProfessionalListStatus }): Observable<PaginatedResult<AdminProfessionalListItem>> {
    return this.http.get<PaginatedResult<AdminProfessionalListItem>>('/admin/professionals', { params: toHttpParams(params) });
  }

  listIncompleteProfessionals(params: ListQueryParams): Observable<PaginatedResult<AdminIncompleteProfessional>> {
    return this.http.get<PaginatedResult<AdminIncompleteProfessional>>('/admin/professionals/incomplete', { params: toHttpParams(params) });
  }

  listIndividuals(params: ListQueryParams): Observable<PaginatedResult<AdminIndividualListItem>> {
    return this.http.get<PaginatedResult<AdminIndividualListItem>>('/admin/individuals', { params: toHttpParams(params) });
  }

  listDemands(params: ListQueryParams & { status?: AdminDemandStatus }): Observable<PaginatedResult<AdminDemandListItem>> {
    return this.http.get<PaginatedResult<AdminDemandListItem>>('/admin/demands', { params: toHttpParams(params) });
  }

  getDemandDetails(id: string): Observable<AdminDemandDetails> {
    return this.http.get<AdminDemandDetails>(`/admin/demands/${id}`);
  }

  listMissions(params: ListQueryParams & { status?: MissionStatus }): Observable<PaginatedResult<AdminMissionListItem>> {
    return this.http.get<PaginatedResult<AdminMissionListItem>>('/admin/missions', { params: toHttpParams(params) });
  }

  getMissionDetails(id: string): Observable<AdminMissionDetails> {
    return this.http.get<AdminMissionDetails>(`/admin/missions/${id}`);
  }

  banUser(id: string, payload: BanUserPayload): Observable<AdminMailActionResult> {
    return this.http.post<AdminMailActionResult>(`/admin/users/${id}/ban`, payload);
  }

  unbanUser(id: string): Observable<void> {
    return this.http.post<void>(`/admin/users/${id}/unban`, {});
  }

  deleteProfessional(id: string, payload: DeleteProfessionalPayload): Observable<AdminMailActionResult> {
    return this.http.post<AdminMailActionResult>(`/admin/professionals/${id}/delete`, payload);
  }
}
