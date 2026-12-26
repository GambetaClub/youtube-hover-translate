importScripts("languages.js");

async function translateTo(target, lines) {
  const query = new URLSearchParams({ client: "gtx", sl: "auto", tl: target, format: "html" });
  const body = new URLSearchParams(lines.map((line) => ["q", line]));
  const response = await fetch(`https://translate.googleapis.com/translate_a/t?${query}`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const results = await response.json();
  return { target, source: results[0][1], translations: results.map(([translation]) => translation) };
}

async function translate({ lines, target }) {
  if (target) return translateTo(target, lines);
  const { to, fallback } = await chrome.storage.local.get(DEFAULT_LANGUAGES);
  const reply = await translateTo(to, lines);
  return sameLanguage(reply.source, to) ? translateTo(fallback, lines) : reply;
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  translate(request).then(sendResponse, (error) => sendResponse({ error: error.message }));
  return true;
});

chrome.runtime.onInstalled.addListener(async () => {
  const { consent } = await chrome.storage.local.get("consent");
  if (!consent) chrome.tabs.create({ url: "consent.html" });
});
