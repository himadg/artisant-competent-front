export interface AdminProfessionalListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
  status: string;
  role: { code: string };
  professionalProfile: { companyName: string; isCmod: boolean } | null;
}
