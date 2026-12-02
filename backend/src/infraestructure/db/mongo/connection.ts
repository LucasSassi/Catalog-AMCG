import mongoose from "mongoose";

const PING_TIMEOUT_MS = 2000;

export async function connectMongo(uri: string): Promise<typeof mongoose> {
  return mongoose.connect(uri);
}

export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}

export async function verificarConexaoMongo(
  timeoutMs = PING_TIMEOUT_MS,
): Promise<boolean> {
  const db = mongoose.connection.db;

  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected || !db) {
    return false;
  }

  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });

  try {
    return await Promise.race([
      db.admin().ping().then(() => true),
      timeout,
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
