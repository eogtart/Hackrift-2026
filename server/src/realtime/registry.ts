import type { AppServer } from "./socket";

let current: AppServer | null = null;
export const setIo = (io: AppServer | null) => {
  current = io;
};
/** The running socket server, or null in processes that only serve HTTP (e.g. some tests). */
export const getIo = (): AppServer | null => current;
