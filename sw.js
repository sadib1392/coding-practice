/* Practice Log service worker */
const SHELL = "shell-v20";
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
      .then(() => self.clients.claim())
  );
});

// Language runtimes: Pyodide (Python), WebR (R), and Mermaid (diagram
// rendering). They live in their own cache and are kept forever, so only a
// complete, successful response is stored: never an error page, a redirect
// (a wifi login page), or an opaque response other than a script's.
const isRuntime = (url) =>
  url.includes("pyodide") || url.includes("webr.r-wasm.org") ||
  url.includes("/npm/mermaid") ||
  url.endsWith(".wasm") || url.endsWith(".zip") || url.endsWith(".data");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = req.url;

  // Runtimes: cache-first and keep forever. This is what makes Python and R work underground.
  if (isRuntime(url)) {
    e.respondWith(
      caches.open(RUNTIME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          // pyodide.js arrives through a plain <script> tag, so its response is
          // opaque; that one case is still cached, for scripts only.
          const good = res && ((res.ok && !res.redirected) || (res.type === "opaque" && req.destination === "script"));
          if (good) cache.put(req, res.clone());
          return res;
        } catch (err) {
          return new Response("", { status: 504, statusText: "offline, runtime not cached" });
        }
      })
    );
    return;
  }

  // App shell: network-first so edits show up, cache as the offline fallback.
  if (url.startsWith(self.location.origin)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          // A 404, a server error or a captive-portal redirect must not
          // replace the good offline copy. Serve the cached copy instead.
          if (!res || !res.ok || res.redirected) {
            return caches.match(req).then((hit) => hit || res);
          }
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
  }
});

// Lets the page ask how much of the runtime is cached.
self.addEventListener("message", async (e) => {
  if (e.data === "runtime-status") {
    const cache = await caches.open(RUNTIME);
    const keys = await cache.keys();
    e.source.postMessage({ type: "runtime-status", files: keys.length });
  }
});
