import { promises as fs } from 'fs';
import { resolve, join } from 'path';
import { randomUUID } from 'crypto';
const root = resolve(process.env.INSPECTION_STORAGE_DIR || resolve(process.cwd(), '../uploads/inspections'));
const filename = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/;
function safePath(name: string) { if (!filename.test(name)) throw new Error('Invalid stored image reference'); return join(root, name); }
export async function storeImage(bytes: Buffer, extension: 'jpg'|'png'|'webp') { await fs.mkdir(root, { recursive: true, mode: 0o700 }); const name = `${randomUUID()}.${extension}`; await fs.writeFile(safePath(name), bytes, { mode: 0o600, flag: 'wx' }); return name; }
export async function readImage(name: string) { return fs.readFile(safePath(name)); }
export async function removeImage(name: string) { await fs.unlink(safePath(name)).catch((err: NodeJS.ErrnoException) => { if (err.code !== 'ENOENT') throw err; }); }
