export function supportedRecorderFormat(isSupported = type => MediaRecorder.isTypeSupported(type)) {
  return [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
  ].find(format => isSupported(format.mimeType));
}

function drawFrame(context, canvas, analyser, audio, words) {
  const width = canvas.width;
  const height = canvas.height;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(bins);
  const intensity = bins.reduce((sum, value) => sum + value, 0) / bins.length / 255;

  const background = context.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#171a22");
  background.addColorStop(1, "#08090d");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.fillStyle = "rgba(216, 255, 107, 0.08)";
  context.beginPath();
  context.arc(width / 2, height * 0.39, 80 + intensity * 45, 0, Math.PI * 2);
  context.fill();

  const currentWord = audio.duration
    ? Math.min(words.length - 1, Math.floor((audio.currentTime / audio.duration) * words.length))
    : 0;
  const caption = words.slice(Math.max(0, currentWord - 2), currentWord + 5).join(" ");
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "700 42px 'Space Grotesk', sans-serif";
  context.fillStyle = "#f5f4f2";
  context.shadowColor = "rgba(216, 255, 107, 0.3)";
  context.shadowBlur = 18 + intensity * 16;
  context.fillText(caption || " ", width / 2, height * 0.58, width - 120);
  context.shadowBlur = 0;

  const barCount = 48;
  const barWidth = 12;
  const gap = 8;
  const totalWidth = barCount * (barWidth + gap) - gap;
  const startX = (width - totalWidth) / 2;
  for (let index = 0; index < barCount; index += 1) {
    const value = bins[index * 2] || 0;
    const barHeight = 8 + (value / 255) * 70;
    context.fillStyle = index % 4 === 0 ? "#d8ff6b" : "rgba(216, 255, 107, 0.55)";
    context.fillRect(startX + index * (barWidth + gap), height * 0.76 - barHeight / 2, barWidth, barHeight);
  }
  context.fillStyle = "#858791";
  context.font = "600 15px 'DM Sans', sans-serif";
  context.fillText("KINETIC AUDIO VISUAL", width / 2, height * 0.9);
}

export async function exportKineticVideo(audioBlob, captionText, signal, onProgress) {
  if (signal?.aborted) throw new DOMException("Video export cancelled.", "AbortError");
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error("This browser does not support client-side video recording.");
  }
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) throw new Error("This browser does not support Web Audio.");
  const recordingFormat = supportedRecorderFormat();
  if (!recordingFormat) throw new Error("This browser cannot record WebM or MP4 video.");

  const audioUrl = URL.createObjectURL(audioBlob);
  const audio = new Audio(audioUrl);
  audio.preload = "auto";
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext("2d");
  if (!context) {
    URL.revokeObjectURL(audioUrl);
    throw new Error("This browser could not create the fallback video canvas.");
  }
  let audioContext;
  let source;
  let analyser;
  let audioDestination;
  let stream;
  let recorder;
  try {
    audioContext = new AudioContextConstructor();
    source = audioContext.createMediaElementSource(audio);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    analyser.connect(audioContext.destination);
    audioDestination = audioContext.createMediaStreamDestination();
    source.connect(audioDestination);
    stream = canvas.captureStream(30);
    for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
    recorder = new MediaRecorder(stream, { mimeType: recordingFormat.mimeType });
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    audioDestination?.stream.getTracks().forEach(track => track.stop());
    source?.disconnect();
    analyser?.disconnect();
    if (audioContext) await audioContext.close().catch(() => {});
    URL.revokeObjectURL(audioUrl);
    throw error;
  }
  const chunks = [];
  let animationFrame = 0;
  let timeout;
  let stopped = false;
  let failure = null;
  let finalized = false;
  let cleanupPromise;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      if (recorder.state !== "inactive") recorder.stop();
      else void finalize();
    } catch (error) {
      failure ||= error;
      void finalize();
    }
  };
  const cleanup = () => {
    if (!cleanupPromise) {
      cleanupPromise = (async () => {
        cancelAnimationFrame(animationFrame);
        clearTimeout(timeout);
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        for (const track of stream.getTracks()) track.stop();
        for (const track of audioDestination.stream.getTracks()) track.stop();
        source.disconnect();
        analyser.disconnect();
        await audioContext.close().catch(() => {});
        URL.revokeObjectURL(audioUrl);
      })();
    }
    return cleanupPromise;
  };

  return new Promise((resolve, reject) => {
    const words = captionText.trim().split(/\s+/).filter(Boolean);
    const cancel = () => {
      stop();
    };
    const render = () => {
      drawFrame(context, canvas, analyser, audio, words);
      if (!stopped) animationFrame = requestAnimationFrame(render);
    };
    const finalize = async () => {
      if (finalized) return;
      finalized = true;
      signal?.removeEventListener("abort", cancel);
      await cleanup();
      if (signal?.aborted) {
        reject(new DOMException("Video export cancelled.", "AbortError"));
        return;
      }
      if (failure) {
        reject(failure);
        return;
      }
      const blob = new Blob(chunks, { type: recordingFormat.mimeType });
      if (!blob.size) {
        reject(new Error("The fallback video export was empty."));
        return;
      }
      resolve(blob);
    };
    const fail = error => {
      failure ||= error;
      stop();
    };
    signal?.addEventListener("abort", cancel, { once: true });
    recorder.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onerror = () => {
      fail(new Error("The browser could not record the fallback video."));
    };
    recorder.onstop = finalize;
    audio.onended = stop;
    audio.onerror = () => {
      fail(new Error("The approved audio could not be played for video export."));
    };
    timeout = setTimeout(() => {
      stop();
      onProgress?.("Finishing video export…");
    }, 15 * 60 * 1000);
    render();
    try {
      recorder.start(250);
    } catch (error) {
      fail(new Error(`The browser could not start video recording: ${error.message}`));
      return;
    }
    onProgress?.("Recording captions and audio visualizer…");
    audioContext.resume()
      .then(() => {
        if (signal?.aborted) throw new DOMException("Video export cancelled.", "AbortError");
        return audio.play();
      })
      .catch(error => {
        fail(error.name === "AbortError"
          ? error
          : new Error("Audio playback was blocked. Press Export kinetic video to allow playback and recording."));
      });
  });
}
