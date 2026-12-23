const CACHE_NAME = "mdv-pwa-v0.0.1";

const PRECACHE_URLS = [
	"./",
	"./index.html",
	"./manifest.webmanifest",
	"./icons/app-icon.svg",
	"./icons/icon-192.png",
	"./icons/icon-512.png",
	"./lib/katex/katex.min.css",
	"./lib/katex/katex.min.js",
	"./lib/katex/contrib/auto-render.min.js",
	"./lib/highlightjs/github-dark.min.css",
	"./lib/highlightjs/highlight.min.js",
	"./lib/marked/marked.min.js",
	"./lib/emoji/marked-emoji.min.js",
	"./lib/emoji/gemoji-map.js",
	"./lib/mermaid/mermaid.min.js",
	"./lib/roughjs/rough.js",
	"./README.md",
	"./lib/katex/katex.min.css",
];

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
	);
	self.skipWaiting();
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches.keys().then((keys) =>
			Promise.all(
				keys
					.filter((key) => key.startsWith("mdv-pwa-") && key !== CACHE_NAME)
					.map((key) => caches.delete(key))
			)
		)
	);
	self.clients.claim();
});

self.addEventListener("fetch", (event) => {
	const req = event.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	event.respondWith(
		caches.match(req, { ignoreSearch: true }).then((cached) => {
			if (cached) return cached;
			return fetch(req)
				.then((res) => {
					if (res && res.status === 200 && res.type === "basic") {
						const clone = res.clone();
						caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
					}
					return res;
				})
				.catch(() => {
					if (req.mode === "navigate") {
						return caches.match("./index.html");
					}
					return new Response("Offline", { status: 503, statusText: "Offline" });
				});
		})
	);
});
