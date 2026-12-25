const CACHE_NAME = "mdv-pwa-v0.0.2";

const PRECACHE_URLS = [
	"./",
	"./index.html",
	"./manifest.webmanifest",
	"./icons/app-icon.svg",
	"./icons/icon-192.png",
	"./icons/icon-512.png",
	"./README.md",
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

	const isNavigationOrHtml = req.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html");

	if (isNavigationOrHtml) {
		event.respondWith(
			fetch(req)
				.then((res) => {
					if (res && res.status === 200 && res.type === "basic") {
						const clone = res.clone();
						caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
					}
					return res;
				})
				.catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => cached || caches.match("./index.html")))
		);
		return;
	}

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
				.catch(() => new Response("Offline", { status: 503, statusText: "Offline" }));
		})
	);
});
