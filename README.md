# 1erdna Lab

[Open 1erdna Lab](https://1erdna.github.io/cubecam-connect/) for speedcubing practice with 2×2 through 5×5, Mirror Cube and Pyraminx. Each puzzle has its own solve history and averages.

Follow the highlighted moves at 0.25× to 2× speed. **Rw** turns the two right layers together. Lowercase Pyraminx moves turn only the tips. Mirror Cube uses 3×3 notation.

Press **Space** to start and stop. During a solve the dashboard fades away, leaving the clock centered in the current tab. Press **Space** or tap the clock to stop.

## Play and connect

- **Battle** opens a private, first-to-three match. Share the link with one opponent. Both players scramble, select Ready, then start independently. Results are self-reported. Signed-in players sync their battle name and latest 25 matches. Guests play locally over the same private links.
- **Account** uses Google sign-in and Firebase Realtime Database. Use the same account on each device. Solves, sessions, goals and inspection settings sync automatically. Choose **Copy guest data** once per device to merge local solves. **Copy previous local profile** appears if a previous account identifier remains on this device. Sync uses a private change log, so deleting a time removes it from the visible history but earlier cloud entries can still contain it. Signing out restores the guest profile. Local caches remain on the device.
- **Devices** pairs compatible Bluetooth 3×3 cubes and GAN timers in Web Bluetooth browsers. Apply the displayed scramble from solved, arm the cube, then turn without rotating the cube. If a move is missed, stop with Space. A wired Stackmat needs a compatible data cable, audio input and browser microphone permission. Audio is processed locally.

## Practice

- Enable **15s inspection** to inspect on the first start and solve on the second. Voice alerts sound at 8 and 12 seconds when supported. Starting at 15 seconds adds two seconds. Starting at 17 seconds counts as DNF.
- Use **•••** beside the session name to organize practice. Select a time to edit its penalty or delete it. **Undo** restores the last edit or deletion before switching sessions.
- Open **Progress** for goals, trends, records, CSV export and JSON backups. Import a Lab backup or supported csTimer sessions into new sessions. Backups exclude recordings.

## Training and review

- Open **CFOP trainer** for an optimal white cross or one of 41 F2L, 57 OLL and 21 PLL cases. Drag the cube, step through a solution, or time a drill. Recognition tests favor missed cases. Training results stay separate from solves.
- In **Replays**, analyze a saved clip or open a local video. Mark Start and each CFOP finish. Marks persist on saved replays only. Compare videos side by side, select the source FPS for approximate frame steps, or export a silent video with a timer. Keep the tab visible throughout export.

## Phone pads

1. On your laptop, select **Phone pads**.
2. Scan the QR code with your phone’s camera, open the link and turn your phone sideways. The pads connect automatically. If browser controls remain visible, tap **Full screen** where available.
3. Hold both sides until green. Lift both hands to start. Touch both sides again to stop and bring back the dashboard.

**Hand Pad Pro** adjusts arming time, stop filtering and vibration on supported phones. The delay indicator shows round-trip time. The phone retries dropped connections. If a solve loses connection, stop it on the laptop with Space.

The laptop saves your time and switches to minutes and seconds at **1:00.00**. Pairing requires internet access and uses touch events only. Spacebar timing and laptop webcam detection are also available.

Recordings and training results stay in your browser. Download important recordings before clearing site data.

[Third-party notices](THIRD_PARTY_NOTICES.md)
