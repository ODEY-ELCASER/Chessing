import { pickBotMove, type BotDifficulty } from './bot-ai.ts';

interface BotRequest {
  id: number;
  fen: string;
  difficulty: BotDifficulty;
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<BotRequest>) => void) | null;
  postMessage: (message: unknown) => void;
}

const workerScope = self as unknown as WorkerScope;

workerScope.onmessage = (event: MessageEvent<BotRequest>) => {
  const { id, fen, difficulty } = event.data;
  try {
    const move = pickBotMove(fen, difficulty);
    workerScope.postMessage({ id, move });
  } catch {
    workerScope.postMessage({ id, move: null });
  }
};
