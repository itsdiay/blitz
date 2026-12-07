// <agent>-slack-relay: verifies Slack Events API requests and forwards @mentions and DMs to an agent webhook.
// Never logs request bodies.
// AGENT_WEBHOOK_URL (var) and AGENT_WEBHOOK_SECRET, SLACK_SIGNING_SECRET, SLACK_BOT_TOKEN (secrets) come from env.
const MAX_SKEW_S = 300;
const MAX_BODY_BYTES = 1_000_000;
const json = (status, obj) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

async function validSignature(secret, ts, raw, sig) {
  if (!sig || !sig.startsWith("v0=") || !/^\d+$/.test(ts || "")) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > MAX_SKEW_S) return false;
  const hexSig = sig.slice(3);
  if (!/^[0-9a-f]{64}$/i.test(hexSig)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const base = new Uint8Array([...new TextEncoder().encode(`v0:${ts}:`), ...new Uint8Array(raw)]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, base));
  const given = new Uint8Array(32);
  for (let i = 0; i < 32; i++) given[i] = parseInt(hexSig.slice(i * 2, i * 2 + 2), 16);
  return crypto.subtle.timingSafeEqual(given, expected);
}

function relevant(p) {
  if (p?.type !== "event_callback") return false;
  const e = p.event || {};
  if (e.bot_id || e.subtype) return false;
  return e.type === "app_mention" || (e.type === "message" && e.channel_type === "im");
}

async function forward(env, payload) {
  try {
    const r = await fetch(env.AGENT_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.AGENT_WEBHOOK_SECRET}` },
      body: JSON.stringify({ source: "slack-relay", payload }),
    });
    if (!r.ok) console.log(`routine forward failed status=${r.status} event=${payload.event_id}`);
  } catch (err) { console.log(`routine forward error event=${payload.event_id} name=${err?.name}`); }
}

async function react(env, e) {
  try {
    await fetch("https://slack.com/api/reactions.add", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8", authorization: `Bearer ${env.SLACK_BOT_TOKEN}` },
      body: JSON.stringify({ channel: e.channel, timestamp: e.ts, name: "eyes" }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {}
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (url.pathname !== "/slack/events") return json(404, { error: "not_found" });
    const raw = await request.arrayBuffer();
    if (raw.byteLength > MAX_BODY_BYTES) return json(413, { error: "too_large" });
    let payload;
    try { payload = JSON.parse(new TextDecoder().decode(raw)); } catch { return json(400, { error: "bad_json" }); }

    if (payload?.type === "url_verification") {
      if (env.SLACK_SIGNING_SECRET) {
        const ok = await validSignature(env.SLACK_SIGNING_SECRET, request.headers.get("x-slack-request-timestamp"), raw, request.headers.get("x-slack-signature"));
        if (!ok) return json(401, { error: "bad_signature" });
      }
      return new Response(String(payload.challenge ?? ""), { headers: { "content-type": "text/plain" } });
    }
    if (!env.SLACK_SIGNING_SECRET) return json(503, { error: "not_configured" });
    const ok = await validSignature(env.SLACK_SIGNING_SECRET, request.headers.get("x-slack-request-timestamp"), raw, request.headers.get("x-slack-signature"));
    if (!ok) return json(401, { error: "bad_signature" });
    if (request.headers.get("x-slack-retry-num")) return json(200, { ok: true, dropped: "retry" });
    if (!relevant(payload)) return json(200, { ok: true, ignored: true });
    ctx.waitUntil(forward(env, payload));
    if (env.SLACK_BOT_TOKEN) ctx.waitUntil(react(env, payload.event));
    return json(200, { ok: true });
  },
};
