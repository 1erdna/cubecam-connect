# 1erdna Lab v3.8

[Open 1erdna Lab](https://1erdna.github.io/cubecam-connect/) for speedcubing practice with 2×2 through 5×5, Mirror Cube and Pyraminx. Each puzzle has its own solve history and averages.

Follow the highlighted moves at 0.25× to 2× speed. **Rw** turns the two right layers together. Lowercase Pyraminx moves turn only the tips. Mirror Cube uses 3×3 notation.

Press **Space** for a red 3–2–1 countdown. Timing begins on green. Press Space or Escape during the countdown to cancel. The Start button, inspection mode and external inputs retain their existing timing. During a solve the dashboard fades away, leaving the clock centered in the current tab. Press **Space** or tap the clock to stop.

## Local music

Choose **Local music → Add songs** to save copies of audio files in this browser. Create or switch playlists, select a song and use the playback controls. Close the panel to solve while music continues. The selected track, playlist, shuffle and volume return on reload. Press Play to resume from the start of the selected song.

Songs and playlist names stay in this browser profile, outside account sync, exports and phone pairing. Anyone using the same profile can access them. Deleting a playlist removes only its browser copies. Clearing site data or browser storage eviction can remove these copies. Keep the original files.

### Match a Spotify playlist

In **Local music → Import Spotify playlist**, paste a full playlist URL or use the saved Spotify link. Choose **Allow playlist access** if needed, approve Spotify’s read permissions and select **Import playlist**. Spotify may restrict certain playlists or accounts. **Import CSV** accepts a local track list with Title and Artist columns without Spotify sign-in.

**Add folder** reads audio from the selected folder and its subfolders. When an imported list is selected, audio is added to Practice. Matching searches all local playlists by filename, parent folder and supported MP3 tags. Use filenames like `01 Artist - Title.mp3`. Ambiguous matches may remain missing. Select **Missing only** to review unmatched entries. Playback skips them and follows the imported order with shuffle off. Imported lists are snapshots. Deleting a snapshot keeps the local audio. No Spotify audio is downloaded.

## Spotify

Open **Spotify** beside Background. Paste a full link from Spotify’s Share menu, save it and open it in Spotify. Music continues independently while you solve.

For optional Premium controls, register a Spotify Web API app at https://developer.spotify.com/dashboard with the exact redirect URI `https://1erdna.github.io/cubecam-connect/spotify-return.html`. Add authorized testers in the dashboard if needed. Enter the public Client ID in **Connect a Spotify Premium remote** and approve playback control. Never enter a secret. Start playback on your device first. After one connection the timer restores access in the same browser using PKCE and an encrypted refresh token in IndexedDB. Anyone using this browser profile can control playback. Disconnect clears saved access. Reauthorize if Spotify expires or revokes access. No Spotify audio goes through the timer.

## Backgrounds in 3.7

Choose **Background** next to Devices. Preview a live wallpaper, choose a JPEG, PNG, WebP or AVIF photo, or select a video your browser can play. Adjust darkness, then press **Apply**. The pause control freezes motion. Videos fill the screen and loop silently. **Reset to original** followed by **Apply** restores the blue theme.

Video backgrounds start at half speed. Use **Playback speed** to preview 0.25×, 0.5×, 0.75× or 1×, then apply to save locally. Choose 1× for an already slowed clip.

**Performance mode** is on by default for video backgrounds. The video keeps its selected speed through inspection, webcam tracking and solves. The running clock refreshes at up to about 30 fps with a lighter shadow. Timing and input sampling are unchanged. Turn off Performance mode for full-rate clock updates. Tab capture still hides and pauses the background. For smoother idle playback on slower laptops, try a short 720p clip at 24 or 30 fps.

The browser stores one background locally in IndexedDB. Media stays on this device and is independent of account sync. Choosing another background replaces the stored copy. Your original file is unchanged. The timer never sends the background to paired phones. Studio recordings omit it. When recording this timer tab, the app hides the wallpaper and disables the picker until capture ends. Other tabs, external screen sharing and screenshots can still show visible backgrounds. Anyone using this browser profile can see the saved background.

## What changed in 3.2

- **Webcam** starts in Strict mode. Choose Balanced or Fast under camera settings for shorter holds or a three-finger pose. A brief missed frame can recover the same resting hand. A frozen feed or disconnected camera cancels arming. Press Space to finish if tracking stops during a solve.
- **Phone pads** use the browser's touch timestamps, with a fallback for older browsers. The indicator below Hold fills as you arm. Motion follows the reduced-motion preference.
- **Account** shows the synced solve count and retries interrupted writes. Allow pop-ups for Google sign-in.
- **Record** reports the average canvas redraw rate. This is a rendering diagnostic. Actual encoded FPS depends on your browser and device.

[Check the deployment](https://1erdna.github.io/cubecam-connect/version-check.html) or [try a temporary session](https://1erdna.github.io/cubecam-connect/?practice=temporary) before using hardware. Check both pads, remove one hand at a time, then lift both. Verify a single saved time after landing. Compare a short downloaded recording against the clock.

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
