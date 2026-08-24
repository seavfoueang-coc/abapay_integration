import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/index.js';

const emptyStore = () => ({
  users: [], campaigns: [], payments: [], walletLedger: [], processedTransactions: [],
});
let queue = Promise.resolve();

async function read() {
  try {
    const data = JSON.parse(await fs.readFile(config.dataFile, 'utf8'));
    // Forward-compatible defaults for stores created by older versions.
    return { ...emptyStore(), ...data };
  } catch (error) {
    if (error.code === 'ENOENT') return emptyStore();
    throw error;
  }
}

async function write(data) {
  await fs.mkdir(path.dirname(config.dataFile), { recursive: true });
  const temp = `${config.dataFile}.${process.pid}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  await fs.rename(temp, config.dataFile);
}

export function transaction(operation) {
  const work = queue.then(async () => {
    const data = await read();
    const result = await operation(data);
    await write(data);
    return result;
  });
  queue = work.catch(() => {});
  return work;
}

export function snapshot() {
  return queue.then(read);
}

export const id = () => crypto.randomUUID();
