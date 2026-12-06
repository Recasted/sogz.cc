// SQLite via Node's built-in driver (node:sqlite, Node 22.13+). No native addons.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export let db: DatabaseSync;

export function openDb(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path);
  db.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "schema.sql"), "utf8"));
  return db;
}

type Row = Record<string, unknown>;
export const all = <T = Row>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).all(...p) as T[];
export const get = <T = Row>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: (string | number | null)[]) => db.prepare(sql).run(...p);
export const nowIso = () => new Date().toISOString();
