import { MissionAttachment } from './mission';

export type MissionEntryStateStatus = 'DRAFT' | 'PENDING_CLIENT_DECISION' | 'VALIDATED';

export interface MissionEntryStateItem {
  id: string;
  entryStateId: string;
  text: string;
  photoKeys: string[];
  photos: MissionAttachment[];
  authorUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MissionEntryState {
  status: MissionEntryStateStatus;
  submittedAt: string | null;
  validatedAt: string | null;
  items: MissionEntryStateItem[];
}
