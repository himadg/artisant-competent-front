export interface ConflictConversationMessage {
  id: string;
  type: string;
  content: string;
  fileUrl: string | null;
  createdAt: string;
  author: { firstName: string; lastName: string; role: { code: string } };
}
