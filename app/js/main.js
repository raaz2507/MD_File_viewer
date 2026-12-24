import { Capacitor } from "@capacitor/core";
import "@fontsource/cabin-sketch/400.css";
import "@fontsource/cabin-sketch/700.css";
import "@fontsource/dynapuff/500.css";
import "@fontsource/dynapuff/700.css";
import "@fontsource/pixelify-sans/400.css";
import "@fontsource/pixelify-sans/700.css";

import { bootMarkdownViewerApp } from "./app.js";
import { scheduleLibraryVersionCheck } from "./version-checker.js";

if (window.Capacitor?.isNativePlatform?.()) {
	document.documentElement.classList.add("is-capacitor-native");
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", () => {
		bootMarkdownViewerApp();
		scheduleLibraryVersionCheck();
	});
} else {
	bootMarkdownViewerApp();
	scheduleLibraryVersionCheck();
}

if (!Capacitor.isNativePlatform() && "serviceWorker" in navigator && /^https?:$/i.test(location.protocol)) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}