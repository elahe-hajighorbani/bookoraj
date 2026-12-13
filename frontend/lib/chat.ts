
import { apiFetch, apiUpload } from "@/lib/api";

export type ChatListing = {
  request_id: number;
  listing_id: number;
  title: string;
  author: string | null;
  listing_type: string;
  listing_status: string;
  request_status: string;
  created_at: string;
};

export type ChatReplyPreview = {
  id: number;
  sender_name: string;
  content: string | null;
  message_type: string;
  deleted_at: string | null;
};

export type ChatAttachment = {
  id: number;
  file_type: "image" | "voice";
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
  url: string;
  created_at: string;
};

export type ChatMessage = {
  id: number;
  conversation_id: number;
  request_id: number | null;
  sender_id: number;
  sender_name: string;
  content: string | null;
  message_type: string;
  reply_to_id: number | null;
  reply_to: ChatReplyPreview | null;
  attachments: ChatAttachment[];
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  read_at: string | null;
};

export type Conversation = {
  id: number;
  created_at: string;
  other_user: {
    id: number;
    full_name: string;
  };
  listings: ChatListing[];
  last_message: ChatMessage | null;
};

export type ConversationList = {
  items: Conversation[];
};

export type ChatMessageList = {
  items: ChatMessage[];
};

export type ChatMessageReportReason =
  | "spam"
  | "harassment"
  | "inappropriate"
  | "scam"
  | "other";

export type ChatMessageReportResponse = {
  message: string;
  report: {
    id: number;
    message_id: number;
    reason: string;
    description: string | null;
    status: "pending" | "reviewed" | "dismissed";
    created_at: string;
  };
};

export const getConversations = () =>
  apiFetch<ConversationList>("/chat/conversations");

export const getConversation = (conversationId: number) =>
  apiFetch<Conversation>(`/chat/conversations/${conversationId}`);

export const getChatMessages = (conversationId: number) =>
  apiFetch<ChatMessageList>(
    `/chat/conversations/${conversationId}/messages?limit=100&offset=0`,
  );

export const sendChatMessage = (
  conversationId: number,
  content: string,
  replyToId?: number | null,
) =>
  apiFetch<ChatMessage>(
    `/chat/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        content,
        reply_to_id: replyToId ?? null,
      }),
    },
  );

export const uploadChatAttachment = (
  conversationId: number,
  file: File,
  fileType: "image" | "voice",
  replyToId?: number | null,
  durationSeconds?: number,
  content?: string,
) => {
  const formData = new FormData();

  formData.append("file", file);
  formData.append("file_type", fileType);

  if (content?.trim()) {
    formData.append("content", content.trim());
  }

  if (replyToId != null) {
    formData.append("reply_to_id", String(replyToId));
  }

  if (durationSeconds != null) {
    formData.append("duration_seconds", String(durationSeconds));
  }

  return apiUpload<ChatMessage>(
    `/chat/conversations/${conversationId}/attachments`,
    formData,
  );
};

export const editChatMessage = (
  conversationId: number,
  messageId: number,
  content: string,
) =>
  apiFetch<ChatMessage>(
    `/chat/conversations/${conversationId}/messages/${messageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ content }),
    },
  );

export const deleteChatMessage = (
  conversationId: number,
  messageId: number,
  scope: "me" | "everyone",
) =>
  apiFetch<{
    message: string;
    message_id: number;
    scope: "me" | "everyone";
  }>(
    `/chat/conversations/${conversationId}/messages/${messageId}?scope=${scope}`,
    {
      method: "DELETE",
    },
  );

export const markConversationAsRead = (conversationId: number) =>
  apiFetch<{
    message: string;
    updated_count: number;
    read_at: string;
  }>(`/chat/conversations/${conversationId}/read`, {
    method: "POST",
  });

export const reportChatMessage = (
  conversationId: number,
  messageId: number,
  reason: ChatMessageReportReason,
  description?: string,
) =>
  apiFetch<ChatMessageReportResponse>(
    `/chat/conversations/${conversationId}/messages/${messageId}/reports`,
    {
      method: "POST",
      body: JSON.stringify({
        reason,
        description: description?.trim() || null,
      }),
    },
  );
