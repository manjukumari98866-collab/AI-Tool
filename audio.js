const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave"]);

export function validateAudioFile(file) {
  const extension = file.name.toLowerCase().split(".").pop();
  if (!AUDIO_TYPES.has(file.type) && !["mp3", "wav"].includes(extension)) {
    throw new Error("Choose an MP3 or WAV audio file.");
  }
  if (!file.size) throw new Error("The selected audio file is empty.");
}

export async function loadOfflineFallbackAudio(config, signal) {
  if (!config.offlineAudioUrl) throw new Error("No offline fallback audio is configured.");
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => controller.abort(), config.offlineAudioTimeoutMs || 10000);
  try {
    const response = await fetch(config.offlineAudioUrl, { signal: controller.signal });
    if (!response.ok) throw new Error(`Offline fallback audio returned HTTP ${response.status}.`);
    const blob = await response.blob();
    if (!blob.size || !blob.type.startsWith("audio/")) {
      throw new Error("The bundled fallback audio is missing or invalid.");
    }
    return blob;
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Audio loading cancelled.", "AbortError");
    if (error.name === "AbortError") throw new Error("Loading the bundled audio timed out.");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

export async function generateSpeechBlob(text, voice, config, signal) {
  if (!config.ttsEndpoint) throw new Error("No text-to-speech service is configured.");
  const url = new URL(config.ttsEndpoint);
  url.searchParams.set("voice", voice);
  url.searchParams.set("text", text);
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => controller.abort(), config.ttsTimeoutMs || 30000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Text-to-speech service returned HTTP ${response.status}.`);
    const blob = await response.blob();
    if (!blob.size || !blob.type.startsWith("audio/")) {
      throw new Error("Text-to-speech returned an empty or unsupported audio response.");
    }
    return blob;
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Audio generation cancelled.", "AbortError");
    if (error.name === "AbortError") throw new Error("Audio generation timed out. Try again or upload an audio file.");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}
