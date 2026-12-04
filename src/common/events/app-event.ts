export const AppEvents = {
  MessageCreated: 'message.created',
  MessageUpdated: 'message.updated',
  MessageDeleted: 'message.deleted',
  ConversationUpdated: 'conversation.updated',
  MembersAdded: 'conversation.members.added',
  MembersRemoved: 'conversation.members.removed',
  MembersChanged: 'conversation.members.changed',
  Typing: 'typing',
  FriendRequested: 'friend.requested',
  FriendResponded: 'friend.responded',
  FriendDeleted: 'friend.deleted',
  PresenceReady: 'online.ready',
  PresenceChanged: 'online.status',
} as const;

export interface MembersChangedEvent {
  conversationId: string;
  userIds: string[];
}

export interface MessageEvent {
  id: string;
  conversationId: string;
  senderId: string | null;
  content: string;
  type: string;
  isRead: boolean;
  fileName: string | null;
  createdAt: Date;
  editedAt: Date | null;
}

export interface ConversationUpdatedEvent {
  conversationId: string;
  lastMessage: MessageEvent;
}

export interface FriendEvent {
  friendId: string;
  requesterId: string;
  addresseeId: string;
  status: string;
}

export interface PresenceEvent {
  userId: string;
  online: boolean;
}
