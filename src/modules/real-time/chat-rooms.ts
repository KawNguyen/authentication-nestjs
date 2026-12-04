export const chatUserRoom = (userId: string): string => `user:${userId}`;

export const chatConversationRoom = (conversationId: string): string =>
  `conversation:${conversationId}`;
