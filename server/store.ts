import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import profiles from "./canon.json" with { type: "json" };
import type { State, Entry } from "../src/shared.ts";

export function openStore(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS mentors(slug TEXT PRIMARY KEY, profile TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
 CREATE VIRTUAL TABLE IF NOT EXISTS journal USING fts5(owner UNINDEXED, id UNINDEXED, text, tokenize='porter unicode61');`);
  const seed = db.prepare("INSERT OR REPLACE INTO mentors VALUES (?,?)");
  profiles.forEach((m) => seed.run(m.slug, JSON.stringify(m)));
  function read(owner: string) {
    const row = db.prepare("SELECT * FROM workspaces WHERE id=?").get(owner);
    const state: State = row
      ? JSON.parse(String(row.state))
      : {
          name: "My workspace",
          entries: [],
          actions: [],
          chats: [],
          lessons: [],
          days: [],
          memory: true,
        };
    return { state, revision: Number(row?.revision ?? 0) };
  }
  function update(
    owner: string,
    state: State,
    revision: number,
    reindex = false,
  ) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (read(owner).revision !== revision) throw new Error("conflict");
      db.prepare("INSERT OR REPLACE INTO workspaces VALUES(?,?,?)").run(
        owner,
        JSON.stringify(state),
        revision + 1,
      );
      if (reindex) {
        db.prepare("DELETE FROM journal WHERE owner=?").run(owner);
        const insert = db.prepare("INSERT INTO journal VALUES (?,?,?)");
        state.entries.forEach((e) => insert.run(owner, e.id, e.text));
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function recall(owner: string, entries: Entry[], question: string) {
    const words = question
      .toLowerCase()
      .match(/[\p{L}\p{N}]{4,}/gu)
      ?.filter(
        (w) =>
          ![
            "what",
            "where",
            "with",
            "from",
            "have",
            "want",
            "that",
            "about",
            "should",
            "would",
            "this",
            "when",
            "could",
            "your",
            "will",
            "more",
            "help",
            "need",
            "make",
            "better",
          ].includes(w),
      )
      .slice(0, 32);
    if (!words?.length) return;
    const hit = db
      .prepare(
        "SELECT id FROM journal WHERE journal MATCH ? AND owner=? ORDER BY rank LIMIT 1",
      )
      .get(words.map((w) => '"' + w + '"').join(" OR "), owner);
    return entries.find((e) => e.id === hit?.id);
  }
  return {
    read,
    update,
    recall,
    db,
    mentors: db
      .prepare("SELECT profile FROM mentors ORDER BY rowid")
      .all()
      .map((r) => JSON.parse(String(r.profile)) as (typeof profiles)[number]),
  };
}
