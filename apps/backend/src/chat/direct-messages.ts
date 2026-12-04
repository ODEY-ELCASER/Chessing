import type { DirectMessageDTO, DirectMessagesResponse, FollowUserDTO } from '@chessing/shared';
import { AppError } from '../lib/AppError.js';
import { prisma } from '../lib/prisma.js';
import { ChatFilter } from './chat-filter.js';

const defaultDmFilter = new ChatFilter({ maxMessageLength: 500 });

function bestRatingOf(ratings: Array<{ rating: number }>): number {
  return ratings.length > 0 ? Math.max(...ratings.map((r) => r.rating)) : 1200;
}

export interface MutualFriendTarget {
  id: string;
  username: string;
  avatarUrl: string | null;
  bestRating: number;
}

export async function resolveMutualFriend(
  viewerUserId: string,
  targetUsername: string,
): Promise<MutualFriendTarget> {
  const cleanUsername = targetUsername.trim();
  if (!cleanUsername) {
    throw AppError.badRequest('Username is required');
  }

  const target = await prisma.user.findFirst({
    where: { username: { equals: cleanUsername, mode: 'insensitive' } },
    select: {
      id: true,
      username: true,
      avatarUrl: true,
      isBanned: true,
      ratings: { select: { rating: true } },
    },
  });

  if (!target || target.isBanned) {
    throw AppError.notFound('User not found');
  }
  if (target.id === viewerUserId) {
    throw AppError.badRequest('You cannot message yourself');
  }

  const follows = await prisma.userFollow.findMany({
    where: {
      OR: [
        { followerId: viewerUserId, followingId: target.id },
        { followerId: target.id, followingId: viewerUserId },
      ],
    },
    select: { followerId: true },
  });

  if (follows.length < 2) {
    throw AppError.forbidden('You can only message mutual friends');
  }

  return {
    id: target.id,
    username: target.username,
    avatarUrl: target.avatarUrl,
    bestRating: bestRatingOf(target.ratings),
  };
}

function toDirectMessageDto(row: {
  id: string;
  senderId: string;
  recipientId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
  sender: { username: string };
  recipient: { username: string };
}): DirectMessageDTO {
  return {
    id: row.id,
    senderId: row.senderId,
    senderUsername: row.sender.username,
    recipientId: row.recipientId,
    recipientUsername: row.recipient.username,
    text: row.text,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getConversationHistory(
  viewerUserId: string,
  targetUsername: string,
  options: { limit?: number; isUserOnline?: (userId: string) => boolean } = {},
): Promise<DirectMessagesResponse> {
  const target = await resolveMutualFriend(viewerUserId, targetUsername);
  const limit = Math.min(Math.max(options.limit ?? 60, 1), 100);

  await prisma.directMessage.updateMany({
    where: {
      senderId: target.id,
      recipientId: viewerUserId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });

  const rows = await prisma.directMessage.findMany({
    where: {
      OR: [
        { senderId: viewerUserId, recipientId: target.id },
        { senderId: target.id, recipientId: viewerUserId },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      sender: { select: { username: true } },
      recipient: { select: { username: true } },
    },
  });

  const friend: FollowUserDTO = {
    userId: target.id,
    username: target.username,
    avatarUrl: target.avatarUrl,
    bestRating: target.bestRating,
    isMutualFriend: true,
    followedAt: new Date().toISOString(),
    isOnline: options.isUserOnline ? options.isUserOnline(target.id) : false,
    unreadCount: 0,
  };

  return {
    friend,
    messages: rows.reverse().map(toDirectMessageDto),
  };
}

export async function sendDirectMessage(params: {
  senderId: string;
  recipientUsername: string;
  rawText: string;
  chatFilter?: ChatFilter;
  emitMessage?: (msg: DirectMessageDTO) => void;
}): Promise<DirectMessageDTO> {
  const target = await resolveMutualFriend(params.senderId, params.recipientUsername);

  const filter = params.chatFilter ?? defaultDmFilter;
  const checked = filter.checkAndSanitize(params.senderId, params.rawText);
  if (!checked.ok) {
    throw new AppError(
      checked.code === 'CHAT_RATE_LIMITED' ? 429 : 400,
      checked.code,
      checked.message,
    );
  }

  const created = await prisma.directMessage.create({
    data: {
      senderId: params.senderId,
      recipientId: target.id,
      text: checked.text,
    },
    include: {
      sender: { select: { username: true } },
      recipient: { select: { username: true } },
    },
  });

  const dto = toDirectMessageDto(created);
  params.emitMessage?.(dto);
  return dto;
}
