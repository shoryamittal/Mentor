import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { get, list, put } from "@vercel/blob";
import type { Redis } from "ioredis";
import { features } from "../src/metrics.ts";

const day = 86400000;
const maxBytes = 8 * 1024 * 1024;
const folder = "analytics/v1/";
const label = (time: number) => new Date(time).toISOString().slice(0, 10);
type Row = [string, number, Record<string, string>];
type Snapshot = { at: number; rows: Row[] };
export type Vault = {
  files(): Promise<string[]>;
  read(path: string): Promise<Buffer>;
  write(path: string, data: Buffer, days: number): Promise<void>;
};

export function privateVault(token: string): Vault {
  const options = () => ({ token, abortSignal: AbortSignal.timeout(15000) });
  return {
    async files() {
      const files = await list({ ...options(), prefix: folder, limit: 1000 });
      if (files.hasMore) throw Error("Unexpected archive size");
      return files.blobs.map((b) => b.pathname);
    },
    async write(path, data, days) {
      const saved = await put(path, data, {
        ...options(),
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        ttlDays: days,
        contentType: "application/octet-stream",
      });
      if (!saved.expiresAt) throw Error("Missing archive expiry");
    },
    async read(path) {
      const result = await get(path, {
        ...options(),
        access: "private",
        useCache: false,
      });
      if (result?.statusCode !== 200 || result.blob.size > maxBytes)
        throw Error("Backup unavailable");
      return Buffer.from(await new Response(result.stream).arrayBuffer());
    },
  };
}

// Authenticate the location as well as the content. No raw browser IDs or
// application secrets are part of the archive. Each object has a new nonce.
function seal(key: Buffer, path: string, snapshot: Snapshot) {
  const data = Buffer.from(JSON.stringify(snapshot));
  if (data.length > maxBytes) throw Error("Backup too large");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(path));
  return Buffer.concat([
    iv,
    cipher.update(gzipSync(data)),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

const flags = new Set<string>(features);
const fields = new Set([
  "visitors",
  "returning",
  "previous",
  ...features.flatMap((f) => [f, "u:" + f, "back:" + f]),
]);
function validRow([name, expiry, hash]: Row, at: number) {
  if (/^e:[a-f0-9]{32}$/.test(name) || /^r:[a-f0-9]{32}$/.test(name)) {
    if (
      !Number.isSafeInteger(expiry) ||
      expiry <= at ||
      expiry > at + 2 * day + 60000
    )
      return false;
    if (name.startsWith("e:"))
      return Object.keys(hash).length === 1 && /^\d+$/.test(hash.seen);
    return Object.entries(hash).every(
      ([date, value]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        /^1?,/.test(value) &&
        value
          .split(",")
          .slice(1)
          .every((name) => !name || flags.has(name)),
    );
  }
  const visitor = /^v:[a-f0-9]{32}$/.test(name);
  return (
    Number.isSafeInteger(expiry) &&
    expiry > at &&
    expiry <= at + 90 * day + 60000 &&
    (visitor
      ? /^\d{4}-\d{2}-\d{2}$/.test(hash.last)
      : /^d:\d{4}-\d{2}-\d{2}$/.test(name) && !!hash.visitors) &&
    Object.entries(hash).every(([field, value]) =>
      visitor
        ? field === "last" || (flags.has(field) && value === "1")
        : fields.has(field) &&
          /^\d+$/.test(value) &&
          Number.isSafeInteger(Number(value)),
    )
  );
}

export function openBackup(key: Buffer, path: string, data: Buffer): Snapshot {
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(path));
  cipher.setAuthTag(data.subarray(-16));
  const bytes = Buffer.concat([
    cipher.update(data.subarray(12, -16)),
    cipher.final(),
  ]);
  const snapshot: Snapshot = JSON.parse(
    gunzipSync(bytes, { maxOutputLength: maxBytes }).toString(),
  );
  if (
    !Number.isSafeInteger(snapshot.at) ||
    !path.endsWith("/" + snapshot.at + ".bin") ||
    !snapshot.rows.every((row) => validRow(row, snapshot.at))
  )
    throw Error("Invalid backup");
  return snapshot;
}

async function capture(
  db: Redis,
  prefix: string,
  at: number,
  meta: string,
  revision: string,
) {
  const rows: Row[] = [];
  const seen = new Set<string>();
  let cursor = "0",
    size = 0;
  do {
    const [next, keys] = await db.scan(
      cursor,
      "MATCH",
      prefix + "[dver]:*",
      "COUNT",
      200,
    );
    cursor = next;
    if (!keys.length) continue;
    const pipeline = db.pipeline();
    for (const key of keys) pipeline.hgetall(key).pexpiretime(key);
    const results = await pipeline.exec();
    if (!results || results.some(([err]) => err))
      throw Error("Snapshot interrupted");
    for (const [i, key] of keys.entries()) {
      const expiry = Number(results[2 * i + 1][1]);
      if (expiry === -2 || seen.has(key)) continue;
      seen.add(key);
      const row: Row = [
        key.slice(prefix.length),
        expiry,
        results[2 * i][1] as Row[2],
      ];
      if (!validRow(row, at)) throw Error("Unexpected analytics record");
      size += JSON.stringify(row).length + 1;
      if (size > maxBytes) throw Error("Snapshot too large");
      rows.push(row);
    }
  } while (cursor !== "0");
  // Reject a scan spanning a write instead of mixing two event revisions.
  if ((await db.hget(meta, "revision")) !== revision)
    throw Error("Retry snapshot");
  return { at, rows };
}

const unlock =
  "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end";
const install = `
if redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('EXISTS',KEYS[2])==1 then return 0 end
local rows=cjson.decode(ARGV[3])
for _,row in ipairs(rows) do
 local key=ARGV[2]..row[1]
 if redis.call('EXISTS',key)==0 then
  -- Restored receipts are covered by the installed snapshot at revision 0.
  if string.sub(row[1],1,2)=='e:' then row[3].seen='0' end
  for field,value in pairs(row[3]) do redis.call('HSET',key,field,value) end
  redis.call('PEXPIREAT',key,row[2])
 end
end
redis.call('HSET',KEYS[2],'generation',ARGV[1],'revision',0,'saved',0,'latest',ARGV[4],'daily',ARGV[5],'recovered',ARGV[4],'fallback',ARGV[6])
return 1`;
const confirm = `
if redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('EXISTS',KEYS[2])==0 then return 0 end
redis.call('HSET',KEYS[2],'latest',ARGV[2],'saved',ARGV[3],'failed',0)
if ARGV[4]=='daily' then redis.call('HSET',KEYS[2],'daily',ARGV[2],'early',0) end
if ARGV[4]=='early' then redis.call('HINCRBY',KEYS[2],'early',1) end
return 1`;

export function backups(
  db: Redis,
  prefix: string,
  clock: () => number,
  vault: Vault,
  key: Buffer,
) {
  if (key.length !== 32) throw Error("Invalid analytics backup key");
  const meta = prefix + "backup",
    lock = prefix + "lock";
  let running: Promise<void> | undefined;
  let starting: Promise<void> | undefined;
  async function exclusive(task: (owner: string) => Promise<void>) {
    const owner = randomUUID();
    if (!(await db.set(lock, owner, "PX", 90000, "NX")))
      throw Error("Backup busy");
    try {
      await task(owner);
    } finally {
      await db.eval(unlock, 1, lock, owner);
    }
  }
  async function bootstrap() {
    // Create a generation token for live stores from earlier releases.
    if (
      await db.eval(
        "if redis.call('HEXISTS',KEYS[1],'revision')==1 then redis.call('HSETNX',KEYS[1],'generation',ARGV[1]); return 1 end return 0",
        1,
        meta,
        randomUUID(),
      )
    )
      return;
    await exclusive(async (owner) => {
      if (await db.exists(meta)) return;
      // Adopt pre-backup installations without altering their keys.
      let cursor = "0",
        existing = false;
      do {
        const [next, keys] = await db.scan(
          cursor,
          "MATCH",
          prefix + "[dv]:*",
          "COUNT",
          200,
        );
        cursor = next;
        if (keys.length) {
          existing = true;
          break;
        }
      } while (cursor !== "0");
      let latest = 0,
        daily = 0,
        fallback = 0;
      let rows: Row[] = [];
      if (!existing) {
        const files = (await vault.files())
          .filter((path) =>
            /^analytics\/v1\/(daily|hourly)\/\d{13}\.bin$/.test(path),
          )
          .sort((a, b) => b.slice(-17).localeCompare(a.slice(-17)));
        for (const path of files) {
          const data = await vault.read(path);
          let snapshot: Snapshot;
          try {
            snapshot = openBackup(key, path, data);
          } catch {
            fallback = 1;
            continue;
          }
          latest = snapshot.at;
          if (latest > clock() + 60000) throw Error("Invalid archive date");
          rows = snapshot.rows.filter((row) => row[1] > clock());
          daily = Number(
            files
              .find(
                (p) =>
                  p.includes("/daily/") && Number(p.slice(-17, -4)) <= latest,
              )
              ?.slice(-17, -4) || 0,
          );
          break;
        }
        if (files.length && !latest)
          throw Error("Unable to authenticate archives");
      }
      if (
        !(await db.eval(
          install,
          2,
          lock,
          meta,
          owner,
          prefix,
          JSON.stringify(rows),
          latest,
          daily,
          fallback,
        ))
      )
        throw Error("Restore interrupted");
      if (latest)
        console.info(
          "Analytics restored from verified backup",
          new Date(latest).toISOString(),
        );
    });
  }
  function ensure() {
    return (starting ??= bootstrap().finally(() => {
      starting = undefined;
    }));
  }
  function due(state: Record<string, string>, now: number) {
    if (!Number(state.daily) || label(Number(state.daily)) !== label(now))
      return "daily";
    if (state.saved === state.revision) return;
    if (now - Number(state.latest) >= 3600000) return "hourly";
    // Render can sleep after 15 quiet minutes. Cover short sessions early
    // without turning every event into a paid storage operation.
    if (Number(state.early || 0) < 4 && now - Number(state.changed) >= 2500)
      return "early";
  }
  async function checkpoint() {
    await ensure();
    if (!due(await db.hgetall(meta), clock())) return;
    await exclusive(async (owner) => {
      const state = await db.hgetall(meta);
      const at = clock(),
        kind = due(state, at);
      if (!kind || !state.revision) return;
      const path =
        folder + (kind === "daily" ? "daily" : "hourly") + "/" + at + ".bin";
      const snapshot = await capture(db, prefix, at, meta, state.revision);
      const encrypted = seal(key, path, snapshot);
      await vault.write(path, encrypted, kind === "daily" ? 7 : 1);
      const copy = await vault.read(path);
      if (!copy.equals(encrypted)) throw Error("Backup verification failed");
      openBackup(key, path, copy);
      if (
        !(await db.eval(
          confirm,
          2,
          lock,
          meta,
          owner,
          at,
          state.revision,
          kind,
        ))
      )
        throw Error("Snapshot interrupted");
      console.info(
        "Analytics backup verified",
        kind,
        new Date(at).toISOString(),
      );
    });
  }
  function run() {
    return (running ??= checkpoint()
      .catch(async () => {
        console.warn("Analytics backup delayed. Will retry automatically.");
        await db
          .eval(
            "if redis.call('EXISTS',KEYS[1])==1 then redis.call('HSET',KEYS[1],'failed',1) end",
            1,
            meta,
          )
          .catch(() => {});
        throw Error("Backup unavailable");
      })
      .finally(() => {
        running = undefined;
      }));
  }
  async function status() {
    const state = await db.hgetall(meta);
    if (!state.revision) throw Error("Recovery pending");
    return {
      latest: Number(state.latest),
      daily: Number(state.daily),
      pending: state.saved !== state.revision,
      failed: state.failed === "1",
      recovered: Number(state.recovered),
      fallback: state.fallback === "1",
    };
  }
  return { ensure, run, status, meta };
}
