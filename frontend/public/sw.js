// ZENOVA service worker.
//
// Caching policy:
//   - API responses: never intercepted. They are user-specific (tenant, role,
//     permissions); caching them by URL alone served one user's data to the
//     next user on the same browser profile, and cached copies masked real
//     server state. QA bug: stale `/login` redirect served to a signed-in user.
//   - Page navigations: never cached. HTML/RSC payloads are per-user the same
//     way, and a cached redirect traps the user on the login page.
//   - Static build assets: cache-first (safe: content-hashed filenames).
//   - Network failures are passed through as real errors instead of a synthetic
//     "Offline" 503 response, so the app can show an accurate message.

const CACHE = {
  static: "zenova-static-v2",
};

const PRECACHE_URLS = ["/offline", "/manifest.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE.static)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => !Object.values(CACHE).includes(k)).map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static") ||
    pathname.startsWith("/icons/") ||
    /\.(css|js|svg|png|jpg|jpeg|webp|ico|woff2?)$/.test(pathname)
  );
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Same-origin API and page navigations: let the browser handle them.
  if (url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).catch(() => caches.match("/offline").then((r) => r || Response.error()))
    );
    return;
  }
  if (isStaticAsset(url.pathname)) {
    e.respondWith(cacheFirst(e.request));
  }
});

self.addEventListener("sync", (e) => {
  if (e.tag === "sync-attendance") {
    e.waitUntil(syncAttendance());
  }
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE.static);
    cache.put(request, response.clone());
  }
  return response;
}

async function syncAttendance() {
  if (!navigator.onLine) return;
  try {
    const db = await openAttendanceDB();
    const tx = db.transaction("pending", "readonly");
    const store = tx.objectStore("pending");
    const records = await store.getAll();
    await tx.done;

    for (const record of records) {
      try {
        const res = await fetch("/api/v1/attendance/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(record.data),
        });
        if (res.ok) {
          const deleteTx = db.transaction("pending", "readwrite");
          const deleteStore = deleteTx.objectStore("pending");
          deleteStore.delete(record.id);
          await deleteTx.done;
        }
      } catch {
        // Will retry on next sync
      }
    }
  } catch {
    // IndexedDB not available
  }
}

function openAttendanceDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("zenova-attendance", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("pending", { keyPath: "id", autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
