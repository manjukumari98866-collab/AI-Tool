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

let currentImageUrl = "";

function updateCharacterCount() {
  characterCount.textContent = `${promptField.value.length} / 5000`;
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

function showError() {
  loadingState.hidden = true;
  emptyState.hidden = true;
  generatedImage.hidden = true;
  imageActions.hidden = true;
  imageError.hidden = false;
  generateButton.disabled = false;
  buttonLabel.textContent = currentImageUrl ? "Try again" : "Generate image";
  resultState.textContent = "GENERATION FAILED";
  statusMessage.textContent = "The image service may be busy. Please try again.";
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const prompt = promptField.value.trim();
  if (!prompt) {
    promptField.focus();
    return;
  }

  const seed = Math.floor(Math.random() * 1_000_000_000);
  currentImageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
  openImage.href = currentImageUrl;
  generateButton.disabled = true;
  buttonLabel.textContent = "Creating…";
  resultState.textContent = "CREATING YOUR IMAGE";
  statusMessage.textContent = "This can take a few moments.";
  emptyState.hidden = true;
  imageError.hidden = true;
  generatedImage.hidden = true;
  imageActions.hidden = true;
  loadingState.hidden = false;

  generatedImage.onload = showImage;
  generatedImage.onerror = showError;
  generatedImage.src = currentImageUrl;
});

promptField.addEventListener("input", updateCharacterCount);

downloadButton.addEventListener("click", async () => {
  if (!currentImageUrl) return;
  downloadButton.disabled = true;
  const originalLabel = downloadButton.innerHTML;
  downloadButton.textContent = "Preparing…";
  try {
    const response = await fetch(currentImageUrl);
    if (!response.ok) throw new Error(`Image download failed (${response.status}).`);
    const image = await response.blob();
    const imageUrl = URL.createObjectURL(image);
    const link = document.createElement("a");
    link.href = imageUrl;
    link.download = "ai-tool-image.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
    statusMessage.textContent = "Your image download has started.";
  } catch {
    statusMessage.textContent = "Download unavailable. Use “Open image” to save it from your browser.";
  } finally {
    downloadButton.disabled = false;
    downloadButton.innerHTML = originalLabel;
  }
});

openImage.addEventListener("click", event => {
  if (!currentImageUrl) event.preventDefault();
});

updateCharacterCount();
