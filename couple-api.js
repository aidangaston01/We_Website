/* ============================================================================
 *  COUPLE API · the data layer for the Aidan & Olivia site
 *  ---------------------------------------------------------------------------
 *  Everything lives in a PRIVATE GitHub repo (DATA_REPO):
 *     data/state.json   reactions, daily events, wish lists, photo list
 *     photos/*.jpg      the pictures
 *  The browser talks straight to api.github.com with a fine-grained token that
 *  can only read/write that one repo. No server to run, nothing to pay for.
 *
 *  Public functions (all async unless noted):
 *     CoupleAPI.connect(token)       check the key works, remember it on this device
 *     CoupleAPI.disconnect()         forget the key on this device (sync)
 *     CoupleAPI.isConnected()        true if a key is saved (sync)
 *     CoupleAPI.load()               -> state
 *     CoupleAPI.update(fn)           run fn(state) on the newest copy, save it, -> state
 *     CoupleAPI.photoURL(file)       -> object URL for a photo in the repo
 *     CoupleAPI.uploadPhoto(file, blob)
 *     CoupleAPI.deletePhoto(file)
 *
 *  Add ?demo to the page URL to try the site with data kept in this browser only.
 * ========================================================================== */
(function () {
  "use strict";

  const DATA_REPO = "aidangaston01/We_Website_Data";   // owner/name of the private repo
  const BRANCH    = "main";
  const STATE     = "data/state.json";
  const KEY       = "us-key";
  const API       = "https://api.github.com/repos/" + DATA_REPO + "/contents/";
  const DEMO      = new URLSearchParams(location.search).has("demo");

  const EMPTY = { version: 1, together: "", photos: [], reactions: [], events: [], wishes: [] };

  let token = null;
  try { token = localStorage.getItem(KEY); } catch (e) {}
  let sha = null;                       // sha of state.json we last saw
  const photoCache = new Map();

  /* ---------- helpers ---------- */
  const enc = new TextEncoder(), dec = new TextDecoder();
  function b64FromBytes(bytes) {
    let s = ""; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  function bytesFromB64(b64) {
    const s = atob(b64.replace(/\s/g, "")); const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function norm(s) {
    s = s && typeof s === "object" ? s : {};
    const out = Object.assign({}, EMPTY, s);
    ["photos", "reactions", "events", "wishes"].forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
    return out;
  }
  class APIError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

  async function gh(path, opts = {}) {
    if (!token) throw new APIError("No key saved on this device.", 401);
    const sep = path.includes("?") ? "&" : "?";
    const res = await fetch(API + path + (opts.method ? "" : sep + "ref=" + BRANCH + "&t=" + Date.now()), {
      method: opts.method || "GET",
      headers: Object.assign({
        "Authorization": "Bearer " + token,
        "Accept": opts.raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      }, opts.body ? { "Content-Type": "application/json" } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store"
    });
    if (res.status === 401) throw new APIError("That key didn't work (it may have expired).", 401);
    if (res.status === 403) throw new APIError("GitHub refused: the key needs Contents read & write on the data repo, or you hit a rate limit.", 403);
    if (res.status === 404 && opts.allow404) return null;
    if (res.status === 404) throw new APIError("Couldn't find the data repo. Check the key can reach " + DATA_REPO + ".", 404);
    if (!res.ok) throw new APIError("GitHub error " + res.status, res.status);
    return opts.raw ? res.blob() : res.json();
  }

  /* ---------- GitHub-backed store ---------- */
  async function ghLoad() {
    const j = await gh(STATE, { allow404: true });
    if (!j) { sha = null; return norm(null); }
    sha = j.sha;
    return norm(JSON.parse(dec.decode(bytesFromB64(j.content))));
  }
  async function ghSave(state, message) {
    const body = { message, branch: BRANCH, content: b64FromBytes(enc.encode(JSON.stringify(state, null, 2))) };
    if (sha) body.sha = sha;
    const j = await gh(STATE, { method: "PUT", body });
    sha = j.content.sha;
  }
  async function ghUpdate(fn, message) {
    // Read newest, apply change, write with its sha. If the other person saved in between,
    // GitHub answers 409/422, so read again and re-apply the same change.
    for (let attempt = 0; attempt < 4; attempt++) {
      const state = await ghLoad();
      fn(state);
      try { await ghSave(state, message || "Update"); return state; }
      catch (e) { if (e.status !== 409 && e.status !== 422) throw e; await new Promise(r => setTimeout(r, 400 + Math.random() * 600)); }
    }
    throw new APIError("Couldn't save right now. Try again in a moment.", 409);
  }

  /* ---------- demo store (this browser only) ---------- */
  const DEMO_KEY = "us-demo-state";
  const demoLoad = () => { try { return norm(JSON.parse(localStorage.getItem(DEMO_KEY))); } catch (e) { return norm(null); } };
  const demoSave = s => localStorage.setItem(DEMO_KEY, JSON.stringify(s));

  /* ---------- public API ---------- */
  window.CoupleAPI = {
    demo: DEMO,
    repo: DATA_REPO,
    isConnected: () => DEMO || !!token,
    async connect(t) {
      if (DEMO) return true;
      t = String(t || "").trim();
      if (!t) throw new APIError("Paste the secret key first.", 400);
      const prev = token; token = t;
      try {
        await gh("", {});                         // lists the repo root: proves read access
        try { localStorage.setItem(KEY, t); } catch (e) {}
        return true;
      } catch (e) { token = prev; throw e; }
    },
    disconnect() { token = null; sha = null; photoCache.clear(); try { localStorage.removeItem(KEY); } catch (e) {} },
    async load() { return DEMO ? demoLoad() : ghLoad(); },
    async update(fn, message) {
      if (DEMO) { const s = demoLoad(); fn(s); demoSave(s); return s; }
      return ghUpdate(fn, message);
    },
    async photoURL(file) {
      if (photoCache.has(file)) return photoCache.get(file);
      let url;
      if (DEMO) { url = localStorage.getItem("us-demo-photo:" + file) || ("demo/" + file.split("/").pop()); }
      else { url = URL.createObjectURL(await gh(encodeURI(file), { raw: true })); }
      photoCache.set(file, url);
      return url;
    },
    async uploadPhoto(file, blob) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (DEMO) { const u = "data:image/jpeg;base64," + b64FromBytes(bytes); try { localStorage.setItem("us-demo-photo:" + file, u); } catch (e) { throw new APIError("Demo storage is full.", 413); } photoCache.set(file, u); return; }
      await gh(encodeURI(file), { method: "PUT", body: { message: "Add photo", branch: BRANCH, content: b64FromBytes(bytes) } });
      photoCache.set(file, URL.createObjectURL(blob));
    },
    async deletePhoto(file) {
      photoCache.delete(file);
      if (DEMO) { localStorage.removeItem("us-demo-photo:" + file); return; }
      const j = await gh(encodeURI(file), { allow404: true });
      if (j) await gh(encodeURI(file), { method: "DELETE", body: { message: "Remove photo", branch: BRANCH, sha: j.sha } });
    }
  };
})();
