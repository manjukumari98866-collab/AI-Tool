# AI Tool — Lip-Sync Studio V2

A static, browser-based talking-portrait studio. Create TTS audio or upload an
MP3/WAV, preview it, and explicitly approve it before requesting lip-sync.
When SadTalker is unavailable or the daily cap is reached, the browser can
record the approved audio with animated kinetic captions and an audio-reactive
visualizer.

## Run locally

Serve this directory with any static web server, for example:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Configure services

Edit `config.js` before deployment:

- `ttsEndpoint`: default `https://api.streamelements.com/kappa/v2/speech`; the
  browser app adds `voice` and `text` query parameters. The initial voice is
  `Brian`. This public endpoint may have availability or usage limits and
  should be checked for browser CORS and audio responses before deployment.
- `sadtalkerSpaceUrl`: blank by default—there is no bundled/default Hugging
  Face Space URL. Set a trusted public Space URL to enable remote lip-sync.
- `sadtalkerApiName`: prediction endpoint on that Space (default `/predict`).
- `sadtalkerTimeoutMs`: maximum wait for a Space response.
- `gradioClientUrl`: Gradio client module, default
  `https://esm.sh/@gradio/client@1.15.0?bundle`.
- `ttsTimeoutMs`: maximum wait for TTS audio.
- `offlineAudioUrl`: bundled local WAV sample used for preview and local
  visualizer export; its default path is `/public/audio/offline-visualizer.wav`.

This is a static app, so deployment environment variables are not available in
the browser by themselves. A deployment can inject `window.APP_CONFIG` before
`config.js` or generate `config.js` from its environment at build time.

The Gradio client library URL is configurable separately from the Space URL;
the default CDN is a JS package source, not a SadTalker Space or paid
inference endpoint.

## Verify a Space in a real browser

Hugging Face Space and TTS service availability are not verified from this
checkout. Before deployment, open the chosen Space in a real browser and
confirm it is public, awake, and exposes the configured prediction API. Put
its base Space URL in `config.js`, then test with a non-sensitive portrait and
audio while watching the browser Network panel. Also verify that the TTS
endpoint returns playable audio without a CORS error. The app makes one Gradio
prediction request, times out, and switches to local video export; it does not
retry on another Space or invoke paid compute. A sleeping Space, quota
response, or connection failure should result in the kinetic-caption fallback.

## Privacy and quotas

Uploaded audio and portraits are sent to the configured Gradio Space only after
the user approves audio and starts lip-sync. TTS text is sent to the configured
TTS endpoint when audio is generated. Kinetic-caption video rendering happens
in the browser. The app does not invoke paid GPU providers or automatically
switch to paid compute.

The browser stores at most two lip-sync attempts per local calendar day in
local storage, under a date-specific key. This is a client-side guard, not an
identity-enforced quota; clearing storage or using another browser can reset
it. If local storage is unavailable, lip-sync is blocked and the local video
fallback remains available.

Fallback export uses Canvas capture, Web Audio, and MediaRecorder. It prefers
MP4/H.264 + AAC when supported and falls back to WebM/VP9 or WebM/VP8.
The included offline WAV can be previewed and exported locally but is excluded
from SadTalker lip-sync. Mobile Safari and Chrome should be checked on real
devices for recorder MIME support, playback, and download behavior; older
browsers may not expose MediaRecorder or canvas capture.

## Deploy on Render

Create a Static Site for this repository. `render.yaml` configures the static
publish path and the single-page route. No build step is required.
