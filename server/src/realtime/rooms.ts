// Leaf module (no imports) so services and the socket server can share room names without an import cycle.
export const userRoom = (userId: string) => `user:${userId}`;
export const matchRoom = (matchId: string) => `room:${matchId}`;
