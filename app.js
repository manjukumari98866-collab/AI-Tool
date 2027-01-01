import { generateSpeechBlob, loadOfflineFallbackAudio, validateAudioFile } from "./audio.js";
import { exportKineticVideo } from "./kinetic-video.js";
import { consumeLipSyncQuota, getLipSyncQuota } from "./quota.js";
import { generateLipSync, resolveMediaUrl } from "./sadtalker.js";

const config = window.APP_CONFIG || {};
const scriptField = document.querySelector("#script");
const voiceField = document.querySelector("#voice");
const audioUpload = document.querySelector("#audio-upload");
const audioPreview = document.querySelector("#audio-preview");
const audioEmpty = document.querySelector("#audio-empty");
const ttsButton = document.querySelector("#tts-button");
const offlineAudioButton = document.querySelector("#offline-audio-button");
const approveButton = document.querySelector("#approve-audio");
const approvalState = document.querySelector("#approval-state");
const portraitField = document.querySelector("#portrait");
const lipSyncButton = document.querySelector("#lipsync-button");
const fallbackButton = document.querySelector("#fallback-button");
const cancelButton = document.querySelector("#cancel-button");
const quotaBadge = document.querySelector("#quota-badge");
const resultState = document.querySelector("#result-state");
const statusMessage = document.querySelector("#status-message");
const emptyState = document.querySelector("#empty-state");
const loadingState = document.querySelector("#loading-state");
const loadingMessage = document.querySelector("#loading-message");
const videoError = document.querySelector("#video-error");
const resultVideo = document.querySelector("#result-video");
const downloadVideo = document.querySelector("#download-video");

let audioBlob = null;
let audioKind = "";
let previewUrl = "";
let approved = false;
let activeController = null;
let currentVideoUrl = "";
let currentVideoObjectUrl = "";

function updateQuota() {
  const { limit, remaining } = getLipSyncQuota();
  quotaBadge.textContent = `${remaining} / ${limit} lip-sync today`;
  quotaBadge.classList.toggle("quota-empty", remaining === 0);
  quotaBadge.title = remaining === 0
    ? "Daily lip-sync cap reached. Resets at local midnight."
    : "Free-tier lip-sync attempts remaining today";
  updateControls();
  return remaining;
}

function updateControls() {
  const hasAudio = Boolean(audioBlob);
  const remaining = getLipSyncQuota().remaining;
  scriptField.disabled = Boolean(activeController);
  voiceField.disabled = Boolean(activeController);
  audioUpload.disabled = Boolean(activeController);
  portraitField.disabled = Boolean(activeController);
  ttsButton.disabled = Boolean(activeController);
  offlineAudioButton.disabled = Boolean(activeController);
  approveButton.disabled = !hasAudio || Boolean(activeController);
  lipSyncButton.disabled = !approved || !portraitField.files[0] || Boolean(activeController) || audioKind === "offline";
  lipSyncButton.textContent = audioKind === "offline"
    ? "Offline audio · export only"
    : remaining === 0 ? "Limit reached · export fallback" : "Generate lip-sync";
  lipSyncButton.title = audioKind === "offline"
    ? "The bundled demo track is for local visualizer export, not lip-sync."
    : remaining === 0
    ? "Your daily cap is reached. This action only starts the free fallback."
    : "Use one of today's free-tier lip-sync attempts";
  fallbackButton.disabled = !approved || Boolean(activeController);
}

function showBusy(message) {
  emptyState.hidden = true;
  resultVideo.hidden = true;
  videoError.hidden = true;
  loadingState.hidden = false;
  loadingMessage.textContent = message;
  cancelButton.hidden = false;
  resultState.textContent = "WORKING";
  statusMessage.textContent = message;
}

function showError(message) {
  loadingState.hidden = true;
  cancelButton.hidden = true;
  resultVideo.hidden = true;
  videoError.hidden = false;
  videoError.textContent = message;
  resultState.textContent = "NEEDS ATTENTION";
  statusMessage.textContent = message;
}

function revokePreview() {
  audioPreview.pause();
  audioPreview.removeAttribute("src");
  audioPreview.load();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
}

function setAudio(blob, kind = "tts") {
  revokePreview();
  audioBlob = blob;
  audioKind = kind;
  approved = false;
  previewUrl = URL.createObjectURL(blob);
  audioPreview.src = previewUrl;
  audioPreview.hidden = false;
  audioEmpty.hidden = true;
  approvalState.textContent = "Listen, then approve this audio before continuing.";
  loadingState.hidden = true;
  cancelButton.hidden = true;
  videoError.hidden = true;
  resultState.textContent = currentVideoUrl ? "VIDEO READY" : "READY WHEN YOU ARE";
  resultVideo.hidden = !currentVideoUrl;
  emptyState.hidden = Boolean(currentVideoUrl);
  updateControls();
}

function clearGeneratedAudio() {
  if (audioKind !== "tts") return;
  revokePreview();
  audioBlob = null;
  audioKind = "";
  approved = false;
  audioPreview.hidden = true;
  audioEmpty.hidden = false;
  approvalState.textContent = "Text or voice changed. Generate a fresh audio preview.";
}

function clearResult() {
  resultVideo.pause();
  resultVideo.removeAttribute("src");
  resultVideo.load();
  if (currentVideoObjectUrl) URL.revokeObjectURL(currentVideoObjectUrl);
  currentVideoObjectUrl = "";
  currentVideoUrl = "";
  downloadVideo.removeAttribute("href");
  downloadVideo.hidden = true;
}

function showVideo(url, { objectUrl = false, downloadName } = {}) {
  clearResult();
  currentVideoUrl = url;
  if (objectUrl) currentVideoObjectUrl = url;
  resultVideo.src = url;
  resultVideo.hidden = false;
  emptyState.hidden = true;
  loadingState.hidden = true;
  videoError.hidden = true;
  cancelButton.hidden = true;
  resultState.textContent = "VIDEO READY";
  statusMessage.textContent = "Your video is ready to preview.";
  downloadVideo.href = url;
  if (downloadName) {
    downloadVideo.download = downloadName;
    downloadVideo.removeAttribute("target");
    downloadVideo.removeAttribute("rel");
    downloadVideo.textContent = "Download video ↓";
    downloadVideo.hidden = false;
  } else {
    downloadVideo.removeAttribute("download");
    downloadVideo.target = "_blank";
    downloadVideo.rel = "noreferrer";
    downloadVideo.textContent = "Open video ↗";
    downloadVideo.hidden = false;
  }
}

function cancelActiveWork() {
  activeController?.abort();
  activeController = null;
  audioPreview.pause();
  loadingState.hidden = true;
  cancelButton.hidden = true;
  if (currentVideoUrl) {
    resultVideo.hidden = false;
    emptyState.hidden = true;
  } else {
    emptyState.hidden = false;
  }
  resultState.textContent = "CANCELLED";
  statusMessage.textContent = "The active operation was cancelled.";
  updateControls();
}

function beginWork(message) {
  activeController = new AbortController();
  showBusy(message);
  updateControls();
  return activeController;
}

function endWork() {
  activeController = null;
  loadingState.hidden = true;
  cancelButton.hidden = true;
  updateControls();
}

async function runFallback(reason = "") {
  if (!approved || !audioBlob || activeController) return;
  const controller = beginWork(reason || "Rendering a kinetic-caption fallback…");
  if (reason) statusMessage.textContent = reason;
  try {
    const videoBlob = await exportKineticVideo(
      audioBlob,
      audioKind === "offline" ? "Offline audio visualizer demo" : scriptField.value,
      controller.signal,
      message => { loadingMessage.textContent = message; },
    );
    const url = URL.createObjectURL(videoBlob);
    endWork();
    const extension = videoBlob.type.includes("mp4") ? "mp4" : "webm";
    showVideo(url, { objectUrl: true, downloadName: `ai-tool-kinetic-captions.${extension}` });
    statusMessage.textContent = "Lip-sync was unavailable; your approved audio was exported with kinetic captions and a live waveform.";
  } catch (error) {
    endWork();
    if (error.name === "AbortError") {
      statusMessage.textContent = "Video export cancelled.";
      resultState.textContent = "CANCELLED";
      return;
    }
    showError(error.message || "The fallback video could not be exported.");
  }
}

async function runLipSync() {
  if (!approved || !audioBlob || audioKind === "offline" || !portraitField.files[0] || activeController) return;
  if (!config.sadtalkerSpaceUrl) {
    await runFallback("SadTalker Space is not configured. Exporting the free kinetic-caption fallback.");
    return;
  }
  const remaining = updateQuota();
  if (remaining <= 0) {
    await runFallback("Daily lip-sync limit reached. Exporting the free kinetic-caption fallback.");
    return;
  }
  if (!consumeLipSyncQuota()) {
    updateQuota();
    await runFallback("The daily lip-sync quota could not be stored. Exporting the free fallback instead.");
    return;
  }
  updateQuota();
  const controller = beginWork("Connecting to the free-tier SadTalker Space…");
  try {
    const output = await generateLipSync(
      portraitField.files[0],
      audioBlob,
      config,
      controller.signal,
      () => { loadingMessage.textContent = "SadTalker timed out. Switching to kinetic captions…"; },
    );
    if (controller.signal.aborted) return;
    const outputUrl = resolveMediaUrl(output, config.sadtalkerSpaceUrl);
    endWork();
    showVideo(outputUrl);
    statusMessage.textContent = "SadTalker completed on the configured Space.";
  } catch (error) {
    if (controller.signal.aborted) return;
    endWork();
    await runFallback(`${error.message || "SadTalker is unavailable."} Starting the free kinetic-caption fallback.`);
  }
}

ttsButton.addEventListener("click", async () => {
  const text = scriptField.value.trim();
  if (!text || activeController) {
    if (!text) scriptField.focus();
    return;
  }
  const controller = beginWork("Generating audio preview…");
  try {
    const blob = await generateSpeechBlob(text, voiceField.value, config, controller.signal);
    if (controller.signal.aborted) return;
    endWork();
    setAudio(blob, "tts");
    statusMessage.textContent = "Preview the generated audio, then approve it before lip-sync.";
  } catch (error) {
    endWork();
    if (error.name === "AbortError") {
      statusMessage.textContent = "Audio generation cancelled.";
      return;
    }
    showError(error.message || "Could not generate the audio preview.");
  }
});

audioUpload.addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    validateAudioFile(file);
    setAudio(file, "upload");
    statusMessage.textContent = "Uploaded audio is ready to preview and approve.";
  } catch (error) {
    event.target.value = "";
    showError(error.message);
  }
});

offlineAudioButton.addEventListener("click", async () => {
  if (activeController) return;
  const controller = beginWork("Loading bundled offline demo audio…");
  try {
    const blob = await loadOfflineFallbackAudio(config, controller.signal);
    if (controller.signal.aborted) return;
    endWork();
    setAudio(blob, "offline");
    statusMessage.textContent = "Offline demo audio is ready to preview; it can be exported locally but is not sent to lip-sync.";
  } catch (error) {
    endWork();
    if (error.name === "AbortError") {
      statusMessage.textContent = "Offline audio loading cancelled.";
      return;
    }
    showError(error.message || "Could not load bundled fallback audio.");
  }
});

approveButton.addEventListener("click", () => {
  if (!audioBlob || activeController) return;
  approved = true;
  approvalState.textContent = "Audio approved. Lip-sync can now use this audio.";
  updateControls();
  statusMessage.textContent = "Audio approved. Choose a portrait for lip-sync or export the fallback.";
});

scriptField.addEventListener("input", () => {
  if (audioKind === "tts") {
    clearGeneratedAudio();
  } else if (approved && audioKind === "upload") {
    approved = false;
    approvalState.textContent = "Text changed. Approve the audio again before continuing.";
  }
  updateControls();
});
voiceField.addEventListener("change", () => {
  clearGeneratedAudio();
  updateControls();
});
portraitField.addEventListener("change", updateControls);
lipSyncButton.addEventListener("click", runLipSync);
fallbackButton.addEventListener("click", () => runFallback());
cancelButton.addEventListener("click", cancelActiveWork);

window.addEventListener("pagehide", () => {
  activeController?.abort();
  audioPreview.pause();
  revokePreview();
  clearResult();
});

updateQuota();
updateControls();
setInterval(updateQuota, 60_000);
