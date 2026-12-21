// The one place the version lives. Bump it here and the hub and every game menu show it.
window.XR_VERSION = 'Beta 3';
document.querySelectorAll('[data-version]').forEach((el) => { el.textContent = window.XR_VERSION; });
