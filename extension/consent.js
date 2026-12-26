const statusText = document.getElementById("status");
const toggle = document.getElementById("toggle");

const names = new Intl.DisplayNames(["en"], { type: "language" });
const selects = [...document.querySelectorAll("select")];

for (const select of selects) {
  select.append(...LANGUAGES.map((code) => new Option(names.of(code), code)).sort((a, b) => a.text.localeCompare(b.text)));
  select.onchange = async () => {
    const saved = await chrome.storage.local.get(DEFAULT_LANGUAGES);
    const other = selects.find((each) => each !== select);
    if (other.value === select.value) other.value = saved[select.id];
    await chrome.storage.local.set(Object.fromEntries(selects.map(({ id, value }) => [id, value])));
  };
}

chrome.storage.local.get(DEFAULT_LANGUAGES).then((saved) => {
  for (const select of selects) select.value = saved[select.id];
});

async function render() {
  const { consent } = await chrome.storage.local.get("consent");
  statusText.textContent = consent ? "Translation is on. Hover a subtitle on YouTube." : "Translation is off. Nothing is sent.";
  toggle.textContent = consent ? "Turn off" : "Allow and turn on";
  toggle.onclick = async () => {
    await chrome.storage.local.set({ consent: !consent });
    render();
  };
}

render();
