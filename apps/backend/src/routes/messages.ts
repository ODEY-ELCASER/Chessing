import { Router } from 'express';
import { z } from 'zod';
import type { DirectMessageDTO } from '@chessing/shared';
import type { ChatFilter } from '../chat/chat-filter.js';
import { getConversationHistory, sendDirectMessage } from '../chat/direct-messages.js';
import { AppError } from '../lib/AppError.js';
import { requireAuth } from '../middleware/auth.js';

export interface MessagesRouterOptions {
  onMessageSent?: (message: DirectMessageDTO) => void;
  isUserOnline?: (userId: string) => boolean;
  chatFilter?: ChatFilter;
}

const SendMessageBodySchema = z.object({
  text: z.string(),
});

export function createMessagesRouter(options: MessagesRouterOptions = {}): Router {
  const router = Router();

  router.get('/:username', requireAuth, async (req, res, next) => {
    try {
      const rawUsername = req.params.username;
      const targetUsername = Array.isArray(rawUsername) ? rawUsername[0] : rawUsername;
      if (!targetUsername) {
        return next(AppError.badRequest('Username is required'));
      }

      const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      const history = await getConversationHistory(req.auth!.userId, targetUsername, {
        limit: Number.isFinite(limitParam) ? limitParam : 60,
        isUserOnline: options.isUserOnline,
      });
      res.json(history);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:username', requireAuth, async (req, res, next) => {
    try {
      const rawUsername = req.params.username;
      const targetUsername = Array.isArray(rawUsername) ? rawUsername[0] : rawUsername;
      if (!targetUsername) {
        return next(AppError.badRequest('Username is required'));
      }

      const body = SendMessageBodySchema.parse(req.body ?? {});
      const message = await sendDirectMessage({
        senderId: req.auth!.userId,
        recipientUsername: targetUsername,
        rawText: body.text,
        chatFilter: options.chatFilter,
        emitMessage: options.onMessageSent,
      });
      res.status(201).json(message);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const messagesRouter = createMessagesRouter();
