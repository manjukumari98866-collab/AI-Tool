const form = document.querySelector("#generator-form");
const promptField = document.querySelector("#prompt");
const characterCount = document.querySelector("#character-count");
const generateButton = document.querySelector("#generate-button");
const buttonLabel = document.querySelector("#button-label");
const resultState = document.querySelector("#result-state");
const statusMessage = document.querySelector("#status-message");
const emptyState = document.querySelector("#empty-state");
const loadingState = document.querySelector("#loading-state");
const imageError = document.querySelector("#image-error");
const generatedImage = document.querySelector("#generated-image");
const imageActions = document.querySelector("#image-actions");
const openImage = document.querySelector("#open-image");
const downloadButton = document.querySelector("#download-button");
const quotaBadge = document.querySelector("#quota-badge");

let currentImageUrl = "";
let currentImageObjectUrl = "";
const DAILY_QUOTA = 5;
const QUOTA_STORAGE_KEY = "ai-tool-daily-quota";

function getLocalDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readQuota() {
  try {
    const saved = JSON.parse(localStorage.getItem(QUOTA_STORAGE_KEY));
    if (saved?.date === getLocalDateKey()) {
      const remaining = Number(saved.remaining);
      if (Number.isFinite(remaining)) {
        return Math.max(0, Math.min(DAILY_QUOTA, remaining));
      }
    }
  } catch {
    // Invalid or unavailable local storage starts a fresh quota.
  }

  const freshQuota = { date: getLocalDateKey(), remaining: DAILY_QUOTA };
  try {
    localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(freshQuota));
  } catch {
    // The app can still work in private contexts that block local storage.
  }
  return DAILY_QUOTA;
}

function saveRemainingQuota(remaining) {
  try {
    localStorage.setItem(
      QUOTA_STORAGE_KEY,
      JSON.stringify({ date: getLocalDateKey(), remaining }),
    );
  } catch {
    // A session-only quota remains better than uncapped usage.
  }
}

function updateQuotaDisplay() {
  const remaining = readQuota();
  quotaBadge.textContent = `${remaining} / ${DAILY_QUOTA} free`;
  quotaBadge.classList.toggle("quota-empty", remaining === 0);
  quotaBadge.title =
    remaining === 0
      ? "Daily quota used. It resets at the next local midnight."
      : "Free image generations remaining today";
  return remaining;
}

function consumeQuota() {
  const remaining = readQuota();
  if (remaining <= 0) return false;
  saveRemainingQuota(remaining - 1);
  updateQuotaDisplay();
  return true;
}

function buildImagePrompt(prompt) {
  return `${prompt}. Create this as a photorealistic photograph with lifelike detail, believable anatomy and materials, natural light and shadows, realistic textures, and subtle cinematic color grading. Avoid illustration, cartoon, CGI, plastic-looking surfaces, and exaggerated features.`;
}

function updateCharacterCount() {
  characterCount.textContent = `${promptField.value.length} / 5000`;
}

function providerMessage(value) {
  if (typeof value === "string") {
    const text = value.trim();
    if (!text || text === "[object Object]") return "";
    try {
      return providerMessage(JSON.parse(text)) || text;
    } catch {
      return text;
    }
  }

  if (Array.isArray(value)) {
    return value.map(providerMessage).filter(Boolean).join("; ");
  }

  if (value && typeof value === "object") {
    for (const key of ["message", "detail", "description", "error", "errors", "reason"]) {
      const message = providerMessage(value[key]);
      if (message) return message;
    }
  }

  return "";
}

async function readImageResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.toLowerCase().startsWith("image/")) {
    const body = await response.text();
    const message = providerMessage(body);
    throw new Error(message || `Image service returned an unexpected response (HTTP ${response.status}).`);
  }

  const image = await response.blob();
  if (!image.size) throw new Error("Image service returned an empty image.");
  return image;
}

function readableError(error) {
  if (error?.name === "AbortError") return "Image generation timed out. Please try again.";
  const message = providerMessage(error?.message || error);
  if (message && message !== "Failed to fetch") return message;
  return "Could not connect to the image service. Check your connection and try again.";
}

function showImage() {
  loadingState.hidden = true;
  emptyState.hidden = true;
  imageError.hidden = true;
  generatedImage.hidden = false;
  imageActions.hidden = false;
  generateButton.disabled = false;
  buttonLabel.textContent = "Generate again";
  resultState.textContent = "IMAGE READY";
  statusMessage.textContent = "Your scene is ready to save or share.";
}

function showError(error) {
  const message = readableError(error);
  loadingState.hidden = true;
  emptyState.hidden = true;
  generatedImage.hidden = true;
  imageActions.hidden = true;
  imageError.hidden = false;
  imageError.querySelector("p").textContent = message;
  imageError.querySelector("span:last-child").textContent = "Check the message below, then try again.";
  generateButton.disabled = false;
  buttonLabel.textContent = currentImageUrl ? "Try again" : "Generate image";
  resultState.textContent = "GENERATION FAILED";
  statusMessage.textContent = message;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const prompt = promptField.value.trim();
  if (!prompt) {
    promptField.focus();
    return;
  }

  const remainingBeforeRequest = updateQuotaDisplay();
  if (remainingBeforeRequest <= 0) {
    showError(new Error("Your 5 free images for today are used. Please try again after midnight."));
    return;
  }

  const seed = Math.floor(Math.random() * 1_000_000_000);
  const imagePrompt = buildImagePrompt(prompt);
  currentImageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(imagePrompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
  if (currentImageObjectUrl) URL.revokeObjectURL(currentImageObjectUrl);
  currentImageObjectUrl = "";
  generateButton.disabled = true;
  buttonLabel.textContent = "Creating…";
  resultState.textContent = "CREATING YOUR IMAGE";
  statusMessage.textContent = "This can take a few moments.";
  emptyState.hidden = true;
  imageError.hidden = true;
  generatedImage.hidden = true;
  imageActions.hidden = true;
  loadingState.hidden = false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch(currentImageUrl, { signal: controller.signal });
    const imageBlob = await readImageResponse(response);
    consumeQuota();
    currentImageObjectUrl = URL.createObjectURL(imageBlob);
    openImage.href = currentImageObjectUrl;
    generatedImage.onload = showImage;
    generatedImage.onerror = () => showError(new Error("The image could not be displayed."));
    generatedImage.src = currentImageObjectUrl;
  } catch (error) {
    showError(error);
  } finally {
    clearTimeout(timeout);
  }
});

promptField.addEventListener("input", updateCharacterCount);

downloadButton.addEventListener("click", () => {
  if (!currentImageObjectUrl) return;
  const link = document.createElement("a");
  link.href = currentImageObjectUrl;
  link.download = "ai-tool-image.png";
  link.click();
  statusMessage.textContent = "Your image download has started.";
});

openImage.addEventListener("click", event => {
  if (!currentImageUrl) event.preventDefault();
});

updateCharacterCount();
updateQuotaDisplay();
setInterval(updateQuotaDisplay, 60_000);
