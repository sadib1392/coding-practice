/* Practice Log service worker */
const SHELL = "shell-v100";
const RUNTIME = "pyodide-v1";

const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./book/ch01.js",
  "./book/ch02.js",
  "./book/ch03.js",
  "./book/ch04.js",
  "./book/ch05.js",
  "./book/ch06.js",
  "./book/ch07.js",
  "./book/ch08.js",
  "./book/ch09.js",
  "./book/ch10.js",
  "./book/ch11.js",
  "./book/ch12.js",
  "./book/ch13.js",
  "./book/ch14.js",
  "./book/ch15.js",
  "./book/ch16.js",
  "./book/ch17.js",
  "./book/ch18.js",
  "./book/ch19.js",
  "./book/ch20.js",
  "./book/ch21.js",
  "./book/ch22.js",
  "./book/ch23.js",
  "./book/ch24.js",
  "./book/r01.js",
  "./book/r02.js",
  "./book/r03.js",
  "./book/r04.js",
  "./book/r05.js",
  "./book/r06.js",
  "./book/r07.js",
  "./book/r08.js",
  "./book/r09.js",
  "./book/r10.js",
  "./book/r11.js",
  "./book/r12.js",
  "./book/r13.js",
  "./book/r14.js",
  "./book/r15.js",
  "./book/r16.js",
  "./book/r17.js",
  "./book/r18.js",
  "./book/r19.js",
  "./book/r20.js",
  "./book/r21.js",
  "./book/r22.js",
  "./book/r23.js",
  "./book/r24.js",
  "./book/r25.js",
  "./book/r26.js",
  "./book/r27.js",
  "./book/r28.js",
  "./book/r29.js",
  "./drill_solutions.js",
  "./book_solutions.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL)
      .then((c) => c.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k))
      ))
      // The module build of Mermaid the app used before is not needed now.
      .then(() => caches.open(RUNTIME))
      .then((c) => c.keys().then((ks) => Promise.all(ks.filter((k) => /\/npm\/mermaid.*\.mjs$/.test(k.url)).map((k) => c.delete(k)))))
      .then(() => self.clients.claim())
  );
});

// Language runtimes: Pyodide (Python), WebR (R), and Mermaid (diagram
// rendering). They live in their own cache and are kept forever, so only a
// complete, successful response is stored: never an error page, a redirect
// (a wifi login page), or an opaque response other than a script's.
const isRuntime = (url) =>
  url.includes("pyodide") || url.includes("webr.r-wasm.org") || url.includes("repo.r-wasm.org") ||
  url.includes(".r-universe.dev") ||
  url.includes("/npm/mermaid") ||
  url.endsWith(".wasm") || url.endsWith(".zip") || url.endsWith(".data");

// R package files are named name_version.tgz. The package list changes over
// time, so with no signal any kept version of the package will do.
const pkgStem = (url) => (/^(.*\/)([A-Za-z0-9.]+)_[^/]*\.tgz$/.exec(url) || []).slice(1).join("");
const pkgCopies = async (cache, url) => {
  const stem = pkgStem(url);
  return stem ? (await cache.keys()).filter((k) => k.url !== url && pkgStem(k.url) === stem) : [];
};
const noRuntime = () => new Response("", { status: 504, statusText: "offline, runtime not cached" });

// R asks for the size of some of its files (HEAD) before reading them. Answer
// from the kept copy, so that R starts with no signal. Leaving out
// Accept-Ranges makes R read the file whole, which is the copy we keep.
async function runtimeHead(url) {
  const cache = await caches.open(RUNTIME);
  let res = await cache.match(url);
  if (!res || res.type === "opaque") {
    try {
      res = await fetch(url);
      if (!res.ok || res.redirected) return res;
      await cache.put(url, res.clone()).catch(() => {});
    } catch (err) { return noRuntime(); }
  }
  const size = (await res.arrayBuffer()).byteLength;
  return new Response(null, { status: 200, headers: { "content-length": String(size), "content-type": res.headers.get("content-type") || "application/octet-stream" } });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = req.url;
  if (req.method === "HEAD" && url.includes("webr.r-wasm.org")) { e.respondWith(runtimeHead(url)); return; }
  if (req.method !== "GET") return;

  // Runtimes: cache-first and keep forever. This is what makes Python and R work underground.
  if (isRuntime(url)) {
    e.respondWith(
      caches.open(RUNTIME).then(async (cache) => {
        const hit = await cache.match(req);
        // An opaque copy (kept from a plain <script> tag) cannot answer a CORS
        // request, so fetch a readable one instead; it replaces the old copy.
        // R's package list goes stale, so it comes from the network first.
        const list = /\/PACKAGES(\.rds|\.gz)?$/.test(url);
        if (hit && !list && (hit.type !== "opaque" || req.mode === "no-cors")) return hit;
        try {
          const res = await fetch(req);
          // pyodide.js arrives through a plain <script> tag, so its response is
          // opaque; that one case is still cached, for scripts only.
          // r-universe hands package files over from its storage host.
          const moved = res && res.redirected && !(url.includes(".r-universe.dev") && /gzip|octet-stream|x-tar|x-tgz/.test(res.headers.get("content-type") || ""));
          const good = res && ((res.ok && !moved) || (res.type === "opaque" && req.destination === "script"));
          if (good) {
            // A newer build of a package replaces the one kept before.
            const old = await pkgCopies(cache, url);
            e.waitUntil(cache.put(req, res.clone()).then(() => Promise.all(old.map((k) => cache.delete(k)))).catch(() => {}));
          }
          return res;
        } catch (err) {
          if (hit) return hit;
          const old = await pkgCopies(cache, url);
          return (old.length && await cache.match(old[0])) || noRuntime();
        }
      })
    );
    return;
  }

  // App shell: network-first so edits show up, cache as the offline
  // fallback. On a weak signal the network gets 3 seconds; after that the
  // cached copy is served and the network answer still refreshes the cache.
  if (url.startsWith(self.location.origin)) {
    const net = fetch(req).then((res) => {
      // A 404, a server error or a captive-portal redirect must not replace
      // the good offline copy.
      if (res && res.ok && !res.redirected) {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const finish = (r) => { if (!done && r) { done = true; resolve(r); } };
      const fallback = () => caches.match(req).then((hit) => hit || caches.match("./index.html"));
      const timer = setTimeout(() => caches.match(req).then(finish), 3000);
      net.then((res) => {
        clearTimeout(timer);
        if (res && res.ok && !res.redirected) finish(res);
        else caches.match(req).then((hit) => finish(hit || res));
      }).catch(() => { clearTimeout(timer); fallback().then((r) => finish(r || Response.error())); });
    }));
  }
});

// Lets the page ask how much of the runtime is cached.
self.addEventListener("message", async (e) => {
  if (e.data === "runtime-status") {
    const cache = await caches.open(RUNTIME);
    const keys = await cache.keys();
    const urls = keys.map((k) => k.url);
    e.source.postMessage({ type: "runtime-status", shell: SHELL, files: keys.length,
      py: urls.filter((u) => u.includes("pyodide")).length,
      // R starts with no signal once its engine and the startup file it asks
      // about first are both kept. rPkgs: the packages kept, by name.
      r: urls.some((u) => u.endsWith("/R.wasm")) && urls.some((u) => u.endsWith("/translations/DESCRIPTION")) ? 1 : 0,
      mmd: urls.filter((u) => u.includes("/npm/mermaid")),
      rPkgs: urls.map((u) => (/\/([A-Za-z0-9.]+)_[^/]*\.tgz$/.exec(u) || [])[1]).filter(Boolean) });
  }
});
