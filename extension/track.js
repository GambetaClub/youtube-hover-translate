const openRequest = XMLHttpRequest.prototype.open;

XMLHttpRequest.prototype.open = function (method, url, ...rest) {
  if (String(url).includes("/api/timedtext")) {
    this.addEventListener("load", () => {
      const body = this.responseType === "json" ? JSON.stringify(this.response) : this.responseText;
      if (body) window.postMessage({ subtitleTrack: { url: String(url), body } }, location.origin);
    });
  }
  return openRequest.call(this, method, url, ...rest);
};
