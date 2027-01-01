function firstOutput(result) {
  const output = Array.isArray(result?.data) ? result.data[0] : result?.data;
  const media = Array.isArray(output) ? output[0] : output;
  if (typeof media === "string") return { url: media };
  if (media && typeof media === "object" && (media.url || media.path)) return media;
  throw new Error("SadTalker returned no video file.");
}

export async function generateLipSync(image, audio, config, signal, onTimeout) {
  if (!config.sadtalkerSpaceUrl) throw new Error("SadTalker Space is not configured.");
  const spaceUrl = new URL(config.sadtalkerSpaceUrl);
  if (!["https:", "http:"].includes(spaceUrl.protocol)) throw new Error("The SadTalker Space URL must use HTTP or HTTPS.");
  let client;
  let timer;
  let abortHandler;
  let timedOut = false;
  try {
    if (!config.gradioClientUrl) throw new Error("The Gradio client URL is not configured.");
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        try { client?.close(); } finally {
          onTimeout?.();
          reject(new Error("SadTalker timed out. Creating a kinetic-caption fallback instead."));
        }
      }, config.sadtalkerTimeoutMs || 180000);
    });
    const cancelled = new Promise((_, reject) => {
      abortHandler = () => {
        try { client?.close(); } finally {
          reject(new DOMException("Lip-sync cancelled.", "AbortError"));
        }
      };
      if (signal?.aborted) abortHandler();
      else signal?.addEventListener("abort", abortHandler, { once: true });
    });
    const request = (async () => {
      const { Client, handle_file: handleFile } = await import(config.gradioClientUrl);
      if (timedOut || signal?.aborted) throw new DOMException("Lip-sync cancelled.", "AbortError");
      client = await Client.connect(spaceUrl.toString());
      if (timedOut || signal?.aborted) {
        client.close();
        throw new DOMException("Lip-sync cancelled.", "AbortError");
      }
      const result = await client.predict(config.sadtalkerApiName || "/predict", {
        source_image: await handleFile(image),
        driven_audio: await handleFile(audio),
        preprocess: "crop",
        still_mode: false,
        use_enhancer: false,
        batch_size: 2,
        size: 256,
      });
      return firstOutput(result);
    })();
    return await Promise.race([request, timeout, cancelled]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abortHandler);
    client?.close();
  }
}

export function resolveMediaUrl(output, spaceUrl) {
  const path = output.url || output.path;
  return new URL(path, spaceUrl).toString();
}
