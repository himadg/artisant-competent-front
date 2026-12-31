import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MissionStatus } from '../../shared/interfaces/mission';
import {
  DirectionConflict,
  DirectionConflictMessage,
  DirectionDemandDetails,
  DirectionDemandListItem,
  DirectionDemandStatus,
  DirectionIncompleteProfessional,
  DirectionIndividualListItem,
  DirectionMissionDetails,
  DirectionMissionListItem,
  DirectionPendingProfessional,
  DirectionProfessionalListItem,
  DirectionProfessionalListStatus,
  ListQueryParams,
  PaginatedResult,
} from '../../shared/interfaces/direction';

/** Routes `/direction/*` : consultation seule, réservées au rôle DIRECTION. */
@Injectable({ providedIn: 'root' })
export class DirectionApiService {
  private readonly http = inject(HttpClient);

  listIncompleteProfessionals(params: ListQueryParams): Observable<PaginatedResult<DirectionIncompleteProfessional>> {
    return this.list('/direction/professionals/incomplete', params);
  }

  listPendingProfessionals(): Observable<DirectionPendingProfessional[]> {
    return this.http.get<DirectionPendingProfessional[]>('/direction/professionals/pending');
  }

  listProfessionals(
    params: ListQueryParams & { status: DirectionProfessionalListStatus },
  ): Observable<PaginatedResult<DirectionProfessionalListItem>> {
    return this.list('/direction/professionals', params);
  }

  listIndividuals(params: ListQueryParams): Observable<PaginatedResult<DirectionIndividualListItem>> {
    return this.list('/direction/individuals', params);
  }

  getUserDetails(id: string): Observable<any> {
    return this.http.get<any>(`/direction/users/${id}`);
  }

  listDemands(params: ListQueryParams & { status?: DirectionDemandStatus }): Observable<PaginatedResult<DirectionDemandListItem>> {
    return this.list('/direction/demands', params);
  }

  getDemandDetails(id: string): Observable<DirectionDemandDetails> {
    return this.http.get<DirectionDemandDetails>(`/direction/demands/${id}`);
  }

  listMissions(params: ListQueryParams & { status?: MissionStatus }): Observable<PaginatedResult<DirectionMissionListItem>> {
    return this.list('/direction/missions', params);
  }

  getMissionDetails(id: string): Observable<DirectionMissionDetails> {
    return this.http.get<DirectionMissionDetails>(`/direction/missions/${id}`);
  }

  listOpenConflicts(): Observable<DirectionConflict[]> {
    return this.http.get<DirectionConflict[]>('/direction/mission-conflicts');
  }

  getConflictConversation(reportId: string): Observable<{ messages: DirectionConflictMessage[] }> {
    return this.http.get<{ messages: DirectionConflictMessage[] }>(`/direction/mission-conflicts/${reportId}/conversation`);
  }

  private list<T>(url: string, params: object): Observable<PaginatedResult<T>> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params as Record<string, string | number | undefined>)) {
      if (value !== undefined && value !== '') httpParams = httpParams.set(key, value);
    }
    return this.http.get<PaginatedResult<T>>(url, { params: httpParams });
  }
}
