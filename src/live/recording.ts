const KEY = "halverd:recording";

/**
 * Recording mode, for the person recording the demo run. It starts on `/live?record` and lasts
 * for the rest of the browser tab's session, so the page's own links do not end it. In this mode
 * every amount the wallet decrypts is saved for the export as voluntarily disclosed demo data,
 * and the export tools are shown. Visitors on `/live` never have amounts saved.
 */
export const recording: boolean = (() => {
  try {
    const value = new URLSearchParams(window.location.search).get("record");
    if (value === "off") sessionStorage.removeItem(KEY);
    else if (value !== null) sessionStorage.setItem(KEY, "1");
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    // Storage can be blocked. Then only the address decides.
    return new URLSearchParams(window.location.search).has("record");
  }
})();
