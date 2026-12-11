export interface MissionConflictReport {
  id: string;
  reason: string;
  createdAt: string;
  mission: {
    id: string;
    reference: string;
    status: string;
    cmodProfile: { id: string; companyName: string } | null;
    cmodUser: { id: string; firstName: string; lastName: string } | null;
  };
}

export interface CmodCandidate {
  id: string;
  companyName: string;
  user: { firstName: string; lastName: string };
}
