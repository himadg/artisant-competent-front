export interface AdminIndividualListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
  status: string;
  role: { code: string };
  individualProfile: { phone: string } | null;
}
