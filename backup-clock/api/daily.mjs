import { timingSafeEqual } from "node:crypto";

// The scheduler can wake Render and verify today's snapshot. It has no
// access to the decryption key, the owner report, or the Redis database.
export default async function daily(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(req.headers.authorization || "");
  if (
    req.method !== "GET" ||
    !secret ||
    secret.length < 32 ||
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    return res.status(401).end();
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await fetch(
        "https://the-mentor-council-ai.onrender.com/api/analytics/backup",
        {
          method: "POST",
          redirect: "error",
          headers: { Authorization: "Bearer " + secret },
          signal: AbortSignal.timeout(65000),
        },
      );
      if (result.ok) {
        const { daily } = await result.json();
        if (
          Number.isSafeInteger(daily) &&
          new Date(daily).toISOString().slice(0, 10) ===
            new Date().toISOString().slice(0, 10)
        ) {
          return res.status(204).end();
        }
      }
    } catch {
      /* Render may be waking up. */
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  return res.status(503).end();
}
