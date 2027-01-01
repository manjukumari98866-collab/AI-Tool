window.APP_CONFIG = {
  // Set this to the public Hugging Face Space URL used for SadTalker.
  sadtalkerSpaceUrl: "",
  sadtalkerApiName: "/predict",
  sadtalkerTimeoutMs: 180000,
  gradioClientUrl: "https://esm.sh/@gradio/client@1.15.0?bundle",
  ttsEndpoint: "https://api.streamelements.com/kappa/v2/speech",
  ttsTimeoutMs: 30000,
  offlineAudioUrl: "/public/audio/offline-visualizer.wav",
  offlineAudioTimeoutMs: 10000,
  ...(window.APP_CONFIG || {}),
};
