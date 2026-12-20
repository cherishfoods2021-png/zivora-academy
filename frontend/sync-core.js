// Pure helpers for syncing the dashboard's browser storage with the cloud.
// No browser or network code here, so it can be tested on its own.
(function (root) {
  const PREFIX = "zivora-";
  const KEY_PATTERN = /^zivora-[A-Za-z0-9_-]{1,90}$/;

  function isSyncedKey(key) {
    return typeof key === "string" && KEY_PATTERN.test(key);
  }

  // Every synced key and its value, from a Storage-like object.
  function snapshot(storage) {
    const out = {};
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (isSyncedKey(key)) out[key] = storage.getItem(key);
    }
    return out;
  }

  // What changed between two snapshots.
  function diff(before, after) {
    const upserts = [];
    const deletes = [];
    for (const [key, value] of Object.entries(after)) {
      if (before[key] !== value) upserts.push([key, value]);
    }
    for (const key of Object.keys(before)) {
      if (!(key in after)) deletes.push(key);
    }
    return { upserts, deletes };
  }

  function sameData(a, b) {
    const d = diff(a, b);
    return d.upserts.length === 0 && d.deletes.length === 0;
  }

  // Make the browser's storage hold exactly `data` for synced keys.
  function replaceAll(storage, data) {
    for (const key of Object.keys(snapshot(storage))) {
      if (!(key in data)) storage.removeItem(key);
    }
    for (const [key, value] of Object.entries(data)) storage.setItem(key, value);
  }

  function clearAll(storage) {
    for (const key of Object.keys(snapshot(storage))) storage.removeItem(key);
  }

  const api = { PREFIX, isSyncedKey, snapshot, diff, sameData, replaceAll, clearAll };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraSyncCore = api;
})(typeof window !== "undefined" ? window : globalThis);
