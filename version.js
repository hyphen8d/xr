// The one place versions live. Bump one here and every page that shows it follows.
// XR_VERSION is the hub, Kaiju Stomp, Blossom Pond and Runaway Robot. A game in GAME_VERSIONS has its own, and its page
// asks for it by name: <div class="ver" data-version="chess"></div>
window.XR_VERSION = 'Beta 3';
window.GAME_VERSIONS = { chess: 'Beta 3' };
document.querySelectorAll('[data-version]').forEach((el) => { el.textContent = window.GAME_VERSIONS[el.dataset.version] || window.XR_VERSION; });
