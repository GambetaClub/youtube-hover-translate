const statusText = document.getElementById("status");
const toggle = document.getElementById("toggle");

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
