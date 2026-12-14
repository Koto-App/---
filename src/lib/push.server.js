import { secrets } from "base44:runtime";

// Web Push (VAPID + aes128gcm) на Web Crypto — без внешних библиотек.
const enc = new TextEncoder();

function b64urlToBytes(value) {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const bin = atob((value + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64url(bytes) {
  const arr = new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i += 1) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hmac(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, dataBytes));
}

async function loadVapidKeys() {
  const publicKey = await secrets.get("VAPID_PUBLIC_KEY");
  const privateKey = await secrets.get("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) return null;
  const rawPublic = b64urlToBytes(publicKey);
  if (rawPublic.length !== 65) return null;
  const jwk = {
    kty: "EC",
    crv: "P-256",
    ext: true,
    d: bytesToB64url(b64urlToBytes(privateKey)),
    x: bytesToB64url(rawPublic.slice(1, 33)),
    y: bytesToB64url(rawPublic.slice(33, 65)),
  };
  const signingKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return { publicKey, signingKey };
}

async function vapidHeader(endpoint, keys) {
  const url = new URL(endpoint);
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = bytesToB64url(
    enc.encode(
      JSON.stringify({
        aud: `${url.protocol}//${url.host}`,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: "mailto:support@kotobank.app",
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.signingKey, enc.encode(signingInput));
  return `vapid t=${signingInput}.${bytesToB64url(signature)}, k=${keys.publicKey}`;
}

async function encryptPayload(text, p256dh, auth) {
  const uaPublic = b64urlToBytes(p256dh);
  const authSecret = b64urlToBytes(auth);

  const asKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256),
  );

  const prkKey = await hmac(authSecret, shared);
  const ikm = await hmac(prkKey, concat(enc.encode("WebPush: info\u0000"), uaPublic, asPublic, new Uint8Array([1])));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode("Content-Encoding: aes128gcm\u0000"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode("Content-Encoding: nonce\u0000"), new Uint8Array([1])))).slice(0, 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, tagLength: 128 },
      aesKey,
      concat(enc.encode(text), new Uint8Array([2])),
    ),
  );

  return concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublic.length]), asPublic, cipher);
}

export async function sendPush(sr, { userId, title, body, url }) {
  if (!userId) return { sent: 0 };
  const keys = await loadVapidKeys();
  if (!keys) return { sent: 0 };

  const subscriptions = await sr.entities.PushSubscription.filter({ user_id: userId });
  let sent = 0;

  for (const subscription of subscriptions) {
    try {
      const authorization = await vapidHeader(subscription.endpoint, keys);
      const payload = await encryptPayload(
        JSON.stringify({ title: title || "КотоБанк", body: body || "", url: url || "/", icon: undefined }),
        subscription.p256dh,
        subscription.auth,
      );
      const response = await fetch(subscription.endpoint, {
        method: "POST",
        headers: {
          authorization,
          "content-encoding": "aes128gcm",
          "content-type": "application/octet-stream",
          ttl: "86400",
          urgency: "high",
        },
        body: payload,
      });
      if (response.ok) sent += 1;
      else if (response.status === 404 || response.status === 410) {
        await sr.entities.PushSubscription.delete(subscription.id).catch(() => null);
      }
    } catch {
      /* подписка могла устареть — пропускаем */
    }
  }

  return { sent };
}