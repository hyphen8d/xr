// The one place versions live. Bump it here and every page that shows it follows.
// XR_VERSION is the hub, Kaiju Stomp, Blossom Pond and Runaway Robot. Chess With Old Tock has its own repository (hyphen8d/chess) and version.
window.XR_VERSION = 'Beta 3';
document.querySelectorAll('[data-version]').forEach((el) => { el.textContent = window.XR_VERSION; });
