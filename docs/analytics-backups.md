# Recovering audience analytics

## What survives

Render runs the website and the live Redis-compatible Key Value store separately. A web deploy or sleep keeps the live store intact. The free store itself has no disk persistence. The app protects the analytics namespace with encrypted, independent snapshots in a private Vercel Blob store.

Open [/analytics](https://the-mentor-council-ai.onrender.com/analytics) with the owner key and check **Last verified**. Refresh to update the time. **Live counts include events awaiting the next backup** means the live store has newer changes. The dashboard can only report on events that reached the service. **Backup delayed** means a run failed, the first backup is pending or the daily copy is overdue. The service logs only success timestamps and generic backup warnings. Use the Vercel project logs to investigate failed scheduled requests.

## Between backups

- Each consenting browser saves a pending event locally before sending it. It sends the same random receipt ID and original time on retries. The server stores a keyed digest of that ID. A Redis script applies each receipt, the browser flags and the counts together. Delayed visits across midnight are attributed to their original UTC day within the 24-hour retry window.
- A 202 response means the server recorded the event and the browser should keep its retry copy. After a verified snapshot covers the receipt, a repeat delivery returns 204 and the browser drops the copy. A lost reply does not increment usage again. The app retries on reconnect, reload and while open. Pending browser entries expire logically after 24 hours and are removed the next time the app checks storage. Opting out clears the retry list. If local storage is full, the browser falls back to memory for new events.
- The Render web process separately retains up to 5,000 unconfirmed events for up to 24 hours in memory using keyed digests. It detects a new Redis generation, restores the latest snapshot first and replays pending events against their receipts. A web process restart leaves Redis running. A Redis restart leaves the web buffer available as long as the same process is awake. Simultaneous loss of both, or a Redis reset during web sleep, can require the browser to reconnect before its retry window closes.
- To exercise delivery against a local Redis, run `TEST_REDIS_PORT=6379 npm run test:delivery` after the Render build. It uses a random loopback namespace and tests duplicate requests, lost acknowledgments, offline delivery, opt-out and UTC ordering. The separate `test:backups` drill restarts a disposable Redis with unsaved changes.

## Snapshot schedule

- After startup, reconnect and every minute while awake, Render checks whether a snapshot is due. The first check each UTC day creates a daily copy with seven days of retention. An independent Vercel Hobby cron runs once in the 00:00–00:59 UTC window to wake a sleeping service. It calls a dedicated authenticated endpoint, retries cold starts and checks for a daily timestamp.
- Changed data gets an additional snapshot after an hour while the service runs. Up to four times per UTC day, a burst of new events can trigger an earlier copy after about three quiet seconds. Vercel rounds expiration up to UTC midnight. Extra copies expire after one full day at the next midnight, daily copies after seven full days at the next midnight. Encrypted records can therefore remain in backups for up to eight extra days. Live records expire after 90 days. Backup recovery skips expired records and preserves the remaining lifetime of each record.
- A backup contains daily totals, keyed visitor digests with their last active date and feature flags, short-lived receipt digests and recent daily flags for retry accounting. Receipt hashes expire after 48 hours. The recent flags are pruned to the replay window on new days and expire after 48 hours of inactivity. There are no raw browser identifiers, questions, answers, owner credentials or journal text. Each compressed snapshot is encrypted with AES-256-GCM and authenticated against its object path. The service reads the private object back, compares the bytes and verifies decryption before updating the dashboard.
- The scheduler cannot read reports or request a restore. Public clients cannot download archives. Keep the private store, the Render environment and the Vercel project restricted to trusted operators.

## Automatic recovery

When the live namespace is empty, the app checks for existing copies before accepting events. It tries the newest copy first and falls back to an older authenticated copy on corruption. A failed storage request or unreadable set of backups blocks collection and reporting until recovery can proceed. Chat remains available. A populated namespace is preserved. Partial key loss is not automatically rolled back.

If a store has to be replaced, point the service's `ANALYTICS_REDIS_URL` at a new empty Redis 7+ or compatible Valkey instance. Preserve the backup token, key and salt, then deploy. Check the recovery timestamp and compare the dashboard with a recent CSV. Keep the old store available until the checks pass. Never clear a working database to test recovery.

If the site is down, an owner can download a private object from the Vercel store. Keep its exact path. With Node 24 and the project dependencies installed, supply the base64url key via a secure environment and verify a downloaded file locally with:

```sh
node --input-type=module -e '
  import { readFileSync } from "node:fs";
  import { openBackup } from "./server/backup.ts";
  const [path, file] = process.argv.slice(1);
  const snapshot = openBackup(Buffer.from(process.env.ANALYTICS_BACKUP_KEY, "base64url"), path, readFileSync(file));
  console.log("Verified", new Date(snapshot.at).toISOString());
' analytics/v1/daily/REPLACE.bin /private/path/to/REPLACE.bin
```

## Deployment and limits

1. Use the app's existing Render analytics configuration. Keep `ANALYTICS_SALT` stable so returning visitors can be recognized after recovery.
2. Set `ANALYTICS_BLOB_TOKEN` to the private store's read/write token and `ANALYTICS_BACKUP_KEY` to an independent random 32-byte base64url key. Keep a secure offline copy of the key and salt in a password manager. Losing the key makes the snapshots unreadable. Never put these values in the frontend or Git.
3. Set a separate strong `ANALYTICS_CRON_SECRET` on Render and the same value as `CRON_SECRET` in the scheduler's production environment. Deploy just the [backup-clock directory](../backup-clock/) as a separate Vercel project with no framework. For a fork, change the hard-coded Render origin before deploying. Redeploy this directory separately after scheduler changes.
4. After a deploy, verify the dashboard and the private file's expiration. Run `npm run build:render` and `npm run test:backups` for the local disaster drill. It requires Chromium and a disposable Redis server binary on PATH or in `REDIS_SERVER`. The test launches and restarts its own database on a random loopback port. No production credentials are needed.

Events can still be lost if every live and retry copy disappears before the next usable snapshot. Sleep, connection failures, heavy concurrent writes, provider outages, missing secrets and quota exhaustion can increase that gap. A prolonged outage can outlast the seven-day archive window. Export CSV for a separate long-term record of aggregates.

A successful normal day uses at most 28 writes plus 28 TTL operations, at most 1,736 advanced operations over 31 days before retries, restore listings and other usage. The snapshot size limit is 8 MiB uncompressed to protect the free server. Monitor the shared [Hobby allowances](https://vercel.com/docs/vercel-blob/usage-and-pricing) and [daily scheduling limits](https://vercel.com/docs/cron-jobs/usage-and-pricing). Exceeding free Blob limits can suspend access. No paid plan or automatic upgrade is required.
