/* Call Off List: what's saved on this phone, and the trip to the master sheet.
   The app page and the background helper (sw.js) both use this, so they always agree.

   Saved on the phone (IndexedDB "call-off-list"):
     data     { entries, lists }    every call off and the pick lists
     me       "Alyssa"              who's using this phone (goes on every change in the sheet's History)
     outbox   [op, ...]             changes the master sheet hasn't confirmed yet
     lastOk   time of the last good trip to the sheet
     lastErr  why the last trip failed, if it did */
(function (root) {
  "use strict";
  const DB_NAME = "call-off-list";
  const STORE = "kv";
  const OPEN_MS = 4000;
  let dbp = null, conn = null, gen = 0;

  // Opens this phone's storage. A stuck open gives up after a few seconds so the next try starts fresh
  // (iPhones sometimes can't reach storage for a moment right after the app comes back).
  function open() {
    if (dbp) return dbp;
    const my = ++gen;
    const p = new Promise((resolve, reject) => {
      let req, timer = null, done = false;
      const fail = err => { if (done) return; done = true; clearTimeout(timer); reject(err); };
      timer = setTimeout(() => fail(new Error("This phone's storage didn't answer")), OPEN_MS);
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { fail(e); return; }
      req.onupgradeneeded = () => { const d = req.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE); };
      req.onsuccess = () => {
        const d = req.result;
        if (done || gen !== my) { try { d.close(); } catch (e) { /* late answer */ } fail(new Error("Storage reopened")); return; }
        done = true; clearTimeout(timer);
        d.onversionchange = () => { try { d.close(); } catch (e) { /* closed */ } if (gen === my) { dbp = null; conn = null; } };
        d.onclose = () => { if (gen === my) { dbp = null; conn = null; } };
        conn = d; resolve(d);
      };
      req.onerror = () => fail(req.error || new Error("Couldn't open this phone's storage"));
    });
    dbp = p;
    p.catch(() => { if (gen === my) { dbp = null; conn = null; } });
    return p;
  }
  function reset() { gen++; dbp = null; const d = conn; conn = null; if (d) { try { d.close(); } catch (e) { /* closed */ } } }

  function attempt(mode, body) {
    return open().then(d => new Promise((resolve, reject) => {
      let t;
      try { t = d.transaction(STORE, mode); } catch (e) { reject(e); return; }
      let out;
      try { out = body(t.objectStore(STORE)); }
      catch (e) { try { t.abort(); } catch (x) { /* done */ } try { e.mine = true; } catch (x) { /* plain */ } reject(e); return; }
      t.oncomplete = () => resolve(typeof out === "function" ? out() : out);
      t.onerror = () => reject(t.error || new Error("Storage error"));
      t.onabort = () => reject(t.error || new Error("Storage write was cancelled"));
    }));
  }
  // A failed step gets one more try on a fresh connection (nothing is ever half-saved).
  function run(mode, body) {
    return attempt(mode, body).catch(err => {
      if (err && (err.mine || err.name === "QuotaExceededError" || err.name === "DataCloneError")) throw err;
      reset();
      return new Promise(r => setTimeout(r, 150)).then(() => attempt(mode, body));
    });
  }
  const get = key => run("readonly", s => { const q = s.get(key); return () => q.result; });
  const set = (key, val) => run("readwrite", s => { s.put(val, key); return val; });
  // Read, change and write one value in a single step, so the page and the background helper can't step on each other.
  function update(key, fn) {
    return run("readwrite", s => { let out; const q = s.get(key); q.onsuccess = () => { out = fn(q.result); s.put(out, key); }; return () => out; });
  }
  // Saves the new data and its change together: either both land or neither does.
  function commit(data, op) {
    return run("readwrite", s => {
      s.put(data, "data");
      if (op) { const q = s.get("outbox"); q.onsuccess = () => { s.put(list(q.result).concat([op]), "outbox"); }; }
      return true;
    });
  }
  const list = v => (Array.isArray(v) ? v : []);
  const dropOps = ids => { const gone = new Set(ids); return update("outbox", ob => list(ob).filter(op => op && !gone.has(op.opId))); };

  const syncUrl = () => String(((root.CO_CONFIG || {}).syncUrl) || "").trim();

  // The master sheet's link is a Google Apps Script web app. Plain text keeps the browser from asking
  // permission first (Google doesn't answer that), and Google redirects to the answer.
  async function post(url, body, ms) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, ms || 45000);
    try {
      const r = await fetch(url, { method: "POST", body: JSON.stringify(body), redirect: "follow", credentials: "omit", cache: "no-store",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, signal: ctl ? ctl.signal : undefined });
      const text = await r.text();
      try { return JSON.parse(text); } catch (e) {
        const err = new Error(r.ok ? "The sheet sent back something unexpected." : "The sheet answered with error " + r.status + ".");
        err.server = true; throw err;
      }
    } finally { clearTimeout(timer); }
  }

  // One trip: send up to 40 waiting changes, oldest first.
  async function syncOnce(opts) {
    opts = opts || {};
    const url = syncUrl();
    if (!url) return { ok: false, error: "not_setup" };
    const ops = list(await get("outbox")).slice(0, 40);
    if (!ops.length) return { ok: true, sent: 0, left: 0 };
    let res;
    try { res = await post(url, { ops }, opts.timeout); }
    catch (e) {
      const msg = e && e.server ? e.message : (e && e.name === "AbortError" ? "The sheet took too long to answer." : "No signal.");
      await set("lastErr", msg);
      return { ok: false, offline: !(e && e.server), error: msg };
    }
    if (!res || res.ok !== true) { const m = (res && res.error) || "The sheet said no."; await set("lastErr", m); return { ok: false, error: m }; }
    const done = list(res.done);
    if (done.length) await dropOps(done);
    await set("lastOk", Date.now()); await set("lastErr", "");
    return { ok: true, sent: ops.length, left: list(await get("outbox")).length, done: done.length };
  }
  async function syncAll(opts) {
    let last = null;
    for (let i = 0; i < 8; i++) { last = await syncOnce(opts); if (!last.ok || !last.left || !last.done) break; }
    return last;
  }
  // The page and the background helper never talk to the sheet at the same time.
  function withLock(fn) {
    const nav = root.navigator;
    if (nav && nav.locks && typeof nav.locks.request === "function") return nav.locks.request("co-sync", fn);
    return fn();
  }

  root.COSync = { open, reset, get, set, update, commit, dropOps, post, syncOnce, syncAll, withLock, syncUrl };
})(typeof self !== "undefined" ? self : globalThis);
