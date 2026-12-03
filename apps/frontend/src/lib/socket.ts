import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@chessing/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SOCKET_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || undefined;

export function connectSocket(token: string): TypedClientSocket {
  return io(SOCKET_URL ?? window.location.origin, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
