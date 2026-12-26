const LINES_PER_REQUEST = 100;
const replies = new Map();
const pending = new Set();
const bubble = document.createElement("div");
bubble.className = "hover-translate";

let allowed = false;
let languages = DEFAULT_LANGUAGES;
let track = { captions: [] };
let pointer = { x: -1, y: -1, moved: false };
let hovering = false;
let failure = "";
let retryDelay = 1000;
let retryAt = 0;
let controlsAwakeAt = 0;
let nudge = 0;

document.addEventListener("mousemove", (event) => {
  if (event.isTrusted) pointer = { x: event.clientX, y: event.clientY, moved: true };
}, true);
document.documentElement.addEventListener("mouseleave", () => {
  pointer = { x: -1, y: -1, moved: true };
});

function isUnderPointer(target) {
  const box = target.getBoundingClientRect();
  return pointer.x >= box.left && pointer.x <= box.right && pointer.y >= box.top && pointer.y <= box.bottom;
}

function captionWords(caption) {
  const words = [];
  const nodes = document.createTreeWalker(caption, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    for (const match of nodes.currentNode.data.matchAll(/\S+/g)) {
      const range = new Range();
      range.setStart(nodes.currentNode, match.index);
      range.setEnd(nodes.currentNode, match.index + match[0].length);
      words.push(range);
    }
  }
  return words;
}

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function parseHtml(html) {
  return new DOMParser().parseFromString(html, "text/html").body;
}

async function request(lines, target) {
  const missing = [...new Set(lines)].filter((line) => !replies.has(line) && !pending.has(line));
  if (!missing.length || Date.now() < retryAt) return;
  const requestedTrack = track;
  missing.forEach((line) => pending.add(line));
  try {
    const reply = await chrome.runtime.sendMessage({ lines: missing, target });
    if (reply.error) throw new Error(reply.error);
    failure = "";
    retryDelay = 1000;
    if (requestedTrack !== track) return;
    missing.forEach((line, index) => {
      replies.set(line, { translation: reply.translations[index], target: reply.target });
    });
  } catch (error) {
    failure = error.message;
    retryAt = Date.now() + retryDelay;
    retryDelay = Math.min(retryDelay * 2, 60000);
  } finally {
    missing.forEach((line) => pending.delete(line));
  }
}

// Auto-generated subtitles keep the previous line on screen, so each caption includes the lines still showing.
function captionsOnScreen(events) {
  const lines = events
    .map(({ tStartMs, dDurationMs = 0, segs = [] }) => ({
      start: tStartMs,
      end: tStartMs + dDurationMs,
      text: segs.map(({ utf8 }) => utf8).join("").trim().split(/\s+/).join(" "),
    }))
    .filter(({ text }) => text);
  return lines.map((line, index) => {
    const stillShowing = lines.slice(Math.max(0, index - 3), index).filter(({ end }) => end > line.start);
    return { start: line.start, text: [...stillShowing, line].map(({ text }) => text).join(" ") };
  });
}

function playbackTime() {
  return (document.querySelector("video.html5-main-video")?.currentTime ?? 0) * 1000;
}

async function translateAhead(current) {
  while (allowed && track === current) {
    const missing = current.captions.filter(({ text }) => {
      const line = escapeHtml(text);
      return !replies.has(line) && !pending.has(line);
    });
    if (!missing.length) return;
    const upcoming = missing.filter(({ start }) => start > playbackTime() - 10000);
    const next = [...upcoming, ...missing].slice(0, LINES_PER_REQUEST);
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, retryAt - Date.now())));
    await request(next.map(({ text }) => escapeHtml(text)), current.target);
  }
}

function startTrack(language, captions) {
  const { to, fallback } = languages;
  const target = language && (sameLanguage(language, to) ? fallback : to);
  track = { language, target, captions };
  replies.clear();
  pending.clear();
  translateAhead(track);
}

window.addEventListener("message", ({ source, data }) => {
  if (source !== window || !data?.subtitleTrack) return;
  const { searchParams } = new URL(data.subtitleTrack.url, location.origin);
  const language = searchParams.get("tlang") ?? searchParams.get("lang");
  startTrack(language, captionsOnScreen(JSON.parse(data.subtitleTrack.body).events ?? []));
});

function applySettings({ consent, to, fallback }) {
  allowed = consent === true;
  languages = { to, fallback };
  startTrack(track.language, track.captions);
}

const settings = { consent: false, ...DEFAULT_LANGUAGES };
const loadSettings = () => chrome.storage.local.get(settings).then(applySettings);
loadSettings();
chrome.storage.onChanged.addListener(loadSettings);

function nearestCaption(shown) {
  const now = playbackTime();
  const distance = ({ start }) => Math.abs(start - now);
  return track.captions
    .filter(({ text }) => text.startsWith(shown))
    .reduce((best, caption) => (best && distance(best) <= distance(caption) ? best : caption), undefined);
}

// While auto-generated subtitles scroll, the oldest row is still on screen but no longer part of the caption.
function matchCaption(rows) {
  for (let first = 0; first < rows.length; first++) {
    const words = rows.slice(first).flat();
    const known = nearestCaption(words.join(" "));
    if (known) return { words, known };
  }
  return { words: rows.flat() };
}

function placeAbove(caption) {
  const player = caption.closest(".html5-video-player");
  if (bubble.parentElement !== player) player.append(bubble);
  const playerBox = player.getBoundingClientRect();
  const captionBox = caption.getBoundingClientRect();
  bubble.style.left = `${captionBox.left + captionBox.width / 2 - playerBox.left}px`;
  bubble.style.bottom = `${playerBox.bottom - captionBox.top + 6}px`;
  bubble.style.fontSize = getComputedStyle(caption.querySelector(".ytp-caption-segment")).fontSize;
}

// YouTube slides the caption down, away from a resting mouse, when it hides its controls after 3 seconds.
// It ignores a mousemove at an unchanged position, hence the alternating pixel.
function keepControlsAwake(caption) {
  if (Date.now() - controlsAwakeAt < 1000) return;
  controlsAwakeAt = Date.now();
  nudge = 1 - nudge;
  const position = { clientX: pointer.x + nudge, clientY: pointer.y, bubbles: true };
  caption.closest(".html5-video-player").dispatchEvent(new MouseEvent("mousemove", position));
}

// Google returns the same sentence with <b> around the match; only its spacing can differ, so letters are counted.
function matchInBubble(html) {
  const marked = parseHtml(html);
  const shown = bubble.firstChild;
  const letters = [...shown.data.matchAll(/\S/g)].map((match) => match.index);
  if (marked.textContent.replace(/\s/g, "") !== shown.data.replace(/\s/g, "")) return [];
  const matches = [];
  let position = 0;
  for (const node of marked.childNodes) {
    const length = node.textContent.replace(/\s/g, "").length;
    if (node.nodeName === "B" && length) {
      const range = new Range();
      range.setStart(shown, letters[position]);
      range.setEnd(shown, letters[position + length - 1] + 1);
      matches.push(range);
    }
    position += length;
  }
  return matches;
}

function wordRequests(text) {
  const words = text.split(" ").map(escapeHtml);
  return words.map((_, hovered) => words.map((word, index) => (index === hovered ? `<b>${word}</b>` : word)).join(" "));
}

function highlightWord(words, text) {
  const hovered = words.findIndex(isUnderPointer);
  if (hovered === -1) {
    CSS.highlights.delete("hover-translate-word");
    return;
  }
  const reply = replies.get(wordRequests(text)[hovered]);
  const matches = reply ? matchInBubble(reply.translation) : [];
  CSS.highlights.set("hover-translate-word", new Highlight(words[hovered], ...matches));
}

function hide() {
  bubble.remove();
  CSS.highlights.delete("hover-translate-word");
}

// A resting mouse keeps translating when the next caption is too short to reach it.
function hoveredCaption() {
  const captions = [...document.querySelectorAll(".caption-window")];
  const under = captions.find(isUnderPointer);
  if (pointer.moved || under) hovering = Boolean(under);
  pointer.moved = false;
  return under ?? (hovering ? captions[0] : undefined);
}

function update() {
  requestAnimationFrame(update);
  const caption = allowed && hoveredCaption();
  const rows = caption ? [...caption.querySelectorAll(".caption-visual-line")].map(captionWords) : [];
  const { words, known } = matchCaption(rows.filter((row) => row.length));
  if (!words.length) {
    hide();
    return;
  }
  keepControlsAwake(caption);
  const text = known?.text ?? words.join(" ");
  const reply = replies.get(escapeHtml(text));
  if (!reply) request([escapeHtml(text)], known && track.target);
  if (!reply && !failure) {
    hide();
    return;
  }
  const message = reply ? parseHtml(reply.translation).textContent : `Translation failed (${failure})`;
  if (bubble.textContent !== message) bubble.textContent = message;
  placeAbove(caption);
  if (!reply) return;
  highlightWord(words, text);
  const next = track.captions[track.captions.indexOf(known) + 1];
  request([text, ...(known && next ? [next.text] : [])].flatMap(wordRequests), reply.target);
}

update();
