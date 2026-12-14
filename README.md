# Colson's VR Games

WebXR games for Meta Quest, hosted on GitHub Pages at https://hyphen8d.github.io/xr/

- `stomp/` — **Kaiju Stomp**: be a giant monster and smash a tiny city. VR, mixed reality ("city in my room"), and keyboard/mouse fallback.

Everything is static files. Three.js is vendored in each game's `lib/` folder, so nothing loads from a CDN.
Test locally with `python3 -m http.server` and open http://localhost:8000/ (VR needs https, so test VR on the live Pages URL).
