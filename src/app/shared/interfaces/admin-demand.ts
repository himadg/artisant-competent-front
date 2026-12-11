export type AdminDemandStatus = 'AVAILABLE' | 'UNAVAILABLE' | 'CANCELLED';

export interface AdminDemandListItem {
  id: string;
  description: string;
  status: AdminDemandStatus;
  createdAt: string;
  trade: { id: string; name: string };
  individualProfile: { user: { firstName: string; lastName: string } } | null;
  professionalProfile: { companyName: string } | null;
  mission: { id: string; reference: string; status: string } | null;
}

export interface AdminDemandDetails extends AdminDemandListItem {
  address: unknown;
  photoKeys: string[];
  photoUrls: (string | null)[];
  individualProfile: { user: { firstName: string; lastName: string; email: string } } | null;
  professionals: { id: string; companyName: string }[];
}
