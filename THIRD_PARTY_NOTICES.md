# Third-party licenses and design provenance

1erdna Lab is a static HTML/CSS/JavaScript website. The **Studio v3 enhancements**
(visual cube renderer, solve performance graph, replay gallery, draggable zones, and
styling in `cube-preview.js`, `performance.js`, `replay-gallery.js`,
`zone-drag.js`, and `enhancements.css`) were written specifically for this project.
They do **not** copy implementation code, images, or design assets from NexusTimer,
CubeDesk, CubeTime, or other speedcube sites.

The application already uses these third-party dependencies:

- **cubing.js**, obtained on demand from `https://cdn.cubing.net/` for random
  scrambles. The project describes licensing under the **Mozilla Public License 2.0**
  (and also GPL for original contributions; check project for vendored components).
  Repository and licensing: https://github.com/cubing/cubing.js
- **PeerJS 1.5.5**, loaded from cdnjs for phone pairing and private battles:
  **MIT License**. https://github.com/peers/peerjs
- **MediaPipe Tasks Vision 0.10.32**, loaded on demand from jsDelivr and Google's
  hand-landmarker model endpoint to detect hands: **Apache License 2.0** for the
  MediaPipe implementation. https://github.com/google-ai-edge/mediapipe
- **Firebase JavaScript SDK** provides Google sign-in and Realtime Database sync. https://github.com/firebase/firebase-js-sdk (Apache-2.0)
- **gan-web-bluetooth 3.0.2** via esm.sh provides GAN device support (MIT). https://github.com/afedotov/gan-web-bluetooth
- **cubing/bluetooth** provides additional smart puzzle support under the cubing.js license.
- **Browser-native APIs**: Canvas 2D, MediaRecorder, MediaDevices,
  IndexedDB, localStorage and WebRTC: browser features, not new bundled packages.

No third-party dependency or its code was modified as part of Studio v3.
Third-party names, trademarks, and licenses remain those of their respective
owners. This notice does not assign a license to the user's original project;
the project's overall license remains for its owner to choose.

The phone pairing QR code is generated locally using **QRCode for JavaScript**
by Kazuhiko Arase (MIT), from the encoder bundled with qrcode-terminal 0.12.0
(Apache 2.0). The copied encoder was adapted into a browser module.
Source: https://github.com/gtanner/qrcode-terminal/tree/v0.12.0/vendor/QRCode
See [encoder license](vendor/qr-code-LICENSE.txt) and
[qrcode-terminal license](vendor/qrcode-terminal-LICENSE.txt).
