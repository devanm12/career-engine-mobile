/* End-to-end encryption, the phone's half (the PC's is career_engine/core/crypt.py: same format, so either device
   opens what the other sealed). AES-256-GCM; key = PBKDF2-SHA256(passphrase, salt from meta 'crypto', iter).
   Sealed: "e1:" + base64(nonce12 + ciphertext + tag) for a text column, {"_enc": base64} for a JSON one.
   Unsealed values pass through open, so rows from before encryption still read.
   The passphrase is never stored or sent: this phone keeps only the derived key (localStorage, this phone only). */
(function (root) {
  "use strict";
  const ENC_TABLES = ["prep_library", "prep_notes", "prep_attempts"], JOB_FIELDS = ["notes", "interviews"], CHECK = "eonova-ok";
  const subtle = () => (root.crypto && root.crypto.subtle) || require("crypto").webcrypto.subtle;
  const rnd = n => (root.crypto && root.crypto.getRandomValues ? root.crypto : require("crypto").webcrypto).getRandomValues(new Uint8Array(n));
  const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const isSealed = v => (typeof v === "string" && v.startsWith("e1:")) || (!!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && "_enc" in v);
  async function importKey(raw) { return subtle().importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]); }
  async function derive(passphrase, pub) {          // -> raw key bytes (base64), kept by the caller
    const base = await subtle().importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveBits"]);
    const bits = await subtle().deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(pub.salt), iterations: pub.iter }, base, 256);
    return b64(new Uint8Array(bits));
  }
  const keys = new Map();
  async function keyOf(k64) { if (!keys.has(k64)) keys.set(k64, await importKey(unb64(k64))); return keys.get(k64); }
  async function seal(k64, value, text) {
    if (!k64 || value == null || isSealed(value)) return value;
    const iv = rnd(12), ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, await keyOf(k64), new TextEncoder().encode(JSON.stringify(value))));
    const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
    return text ? "e1:" + b64(all) : { _enc: b64(all) };
  }
  async function open(k64, v) {                      // throws when it can't (no key, or the wrong one)
    if (!isSealed(v)) return v;
    if (!k64) throw new Error("locked");
    const b = unb64(typeof v === "string" ? v.slice(3) : v._enc);
    const pt = await subtle().decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, await keyOf(k64), b.subarray(12));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function check(k64, pub) { try { return (await open(k64, pub && pub.check)) === CHECK; } catch (e) { return false; } }
  const on = pub => !!(pub && pub.v >= 1 && pub.salt);
  const C = { ENC_TABLES, JOB_FIELDS, isSealed, derive, seal, open, check, on };
  if (typeof module !== "undefined" && module.exports) module.exports = C;
  root.Crypt = C;
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);
