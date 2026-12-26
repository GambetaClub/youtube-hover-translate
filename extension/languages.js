const LANGUAGES = [
  "ar", "bn", "ca", "cs", "da", "de", "el", "en", "es", "et", "fa", "fi", "fr", "he", "hi", "hr", "hu", "id",
  "it", "ja", "ko", "lt", "lv", "ms", "nl", "no", "pl", "pt", "ro", "ru", "sk", "sl", "sr", "sv", "sw", "ta",
  "th", "tl", "tr", "uk", "ur", "vi", "zh-CN", "zh-TW",
];
const DEFAULT_LANGUAGES = { to: "en", fallback: "nl" };

// Sources name one language differently: zh-Hant and zh-TW, iw and he.
function sameLanguage(a, b) {
  // YouTube can append a track id ("en-nP7-2PuUl7o"), which Intl.Locale rejects.
  const tag = /^[a-z]+(-([A-Z][a-z]{3}|[A-Z]{2}))?(?![^-])/;
  const [first, second] = [a, b].map((code) => new Intl.Locale(code.match(tag)?.[0] ?? code).maximize());
  return first.language === second.language && first.script === second.script;
}
