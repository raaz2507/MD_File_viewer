import hljs from "@highlightjs/cdn-assets/es/core.min.js";
import bash from "@highlightjs/cdn-assets/es/languages/bash.min.js";
import c from "@highlightjs/cdn-assets/es/languages/c.min.js";
import cpp from "@highlightjs/cdn-assets/es/languages/cpp.min.js";
import css from "@highlightjs/cdn-assets/es/languages/css.min.js";
import diff from "@highlightjs/cdn-assets/es/languages/diff.min.js";
import dos from "@highlightjs/cdn-assets/es/languages/dos.min.js";
import go from "@highlightjs/cdn-assets/es/languages/go.min.js";
import ini from "@highlightjs/cdn-assets/es/languages/ini.min.js";
import java from "@highlightjs/cdn-assets/es/languages/java.min.js";
import javascript from "@highlightjs/cdn-assets/es/languages/javascript.min.js";
import json from "@highlightjs/cdn-assets/es/languages/json.min.js";
import kotlin from "@highlightjs/cdn-assets/es/languages/kotlin.min.js";
import markdown from "@highlightjs/cdn-assets/es/languages/markdown.min.js";
import plaintext from "@highlightjs/cdn-assets/es/languages/plaintext.min.js";
import powershell from "@highlightjs/cdn-assets/es/languages/powershell.min.js";
import python from "@highlightjs/cdn-assets/es/languages/python.min.js";
import rust from "@highlightjs/cdn-assets/es/languages/rust.min.js";
import sql from "@highlightjs/cdn-assets/es/languages/sql.min.js";
import typescript from "@highlightjs/cdn-assets/es/languages/typescript.min.js";
import xml from "@highlightjs/cdn-assets/es/languages/xml.min.js";
import yaml from "@highlightjs/cdn-assets/es/languages/yaml.min.js";

const LANGUAGES = {
	bash,
	c,
	cpp,
	css,
	diff,
	dos,
	go,
	ini,
	java,
	javascript,
	json,
	kotlin,
	markdown,
	plaintext,
	powershell,
	python,
	rust,
	sql,
	typescript,
	xml,
	yaml
};

for (const [name, definition] of Object.entries(LANGUAGES)) {
	hljs.registerLanguage(name, definition);
}

export default hljs;
