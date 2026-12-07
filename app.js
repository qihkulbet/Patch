(() => {
  const $ = (id) => document.getElementById(id);
  const state = { patchFile: null, fpsFile: null, ffmpeg: null, busy: false, outputUrl: null };
  const addLog = (message, type = "info") => {
    const list = $("log-list");
    if (list.querySelector(".muted")) list.innerHTML = "";
    const p = document.createElement("p");
    p.textContent = (type === "ok" ? "✓ " : type === "error" ? "✕ " : "› ") + message;
    if (type === "ok") p.style.color = "#4ce5a0";
    if (type === "error") p.style.color = "#ff8b9a";
    list.appendChild(p);
    list.scrollTop = list.scrollHeight;
  };
  const formatSize = (bytes) => bytes < 1024*1024 ? (bytes/1024).toFixed(1)+" KB" : (bytes/1024/1024).toFixed(2)+" MB";
  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds)) return "—";
    const m = Math.floor(seconds/60), s = Math.floor(seconds%60);
    return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  };
  function showInfo(file, prefix) {
    const url = URL.createObjectURL(file), video = document.createElement("video");
    video.preload = "metadata"; video.src = url;
    video.onloadedmetadata = () => {
      $(prefix+"-resolution").textContent = `${video.videoWidth}×${video.videoHeight}`;
      $(prefix+"-fps").textContent = "—";
      $(prefix+"-size").textContent = formatSize(file.size);
      $(prefix+"-duration").textContent = formatTime(video.duration);
      URL.revokeObjectURL(url);
    };
    video.onerror = () => { $(prefix+"-size").textContent = formatSize(file.size); URL.revokeObjectURL(url); };
  }
  function setFile(mode, file) {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|mov|mkv|webm|avi)$/i.test(file.name)) {
      addLog("Please select a supported video file.", "error"); return;
    }
    if (file.size > 500 * 1024 * 1024) {
      addLog("File exceeds the recommended 500 MB limit. Try a smaller video.", "error"); return;
    }
    state[mode+"File"] = file;
    if (mode === "patch") {
      showInfo(file, "patch");
      $("patch-start").disabled = false;
    } else {
      $("fps-selected").textContent = `${file.name} · ${formatSize(file.size)}`;
      $("fps-start").disabled = false;
    }
    addLog(`${mode === "patch" ? "Patch" : "FPS"} mode file selected: ${file.name}`, "ok");
  }
  ["patch","fps"].forEach(mode => {
    $(mode+"-file").addEventListener("change", e => setFile(mode, e.target.files[0]));
    const zone = $(mode+"-drop");
    ["dragenter","dragover"].forEach(evt => zone.addEventListener(evt, e => {e.preventDefault();zone.classList.add("drag");}));
    ["dragleave","drop"].forEach(evt => zone.addEventListener(evt, e => {e.preventDefault();zone.classList.remove("drag");}));
    zone.addEventListener("drop", e => setFile(mode, e.dataTransfer.files[0]));
  });

  async function getFFmpeg() {
    if (state.ffmpeg) return state.ffmpeg;
    if (!window.FFmpeg || !window.FFmpeg.createFFmpeg) throw new Error("FFmpeg library could not load. Check your internet connection and refresh the page.");
    $("process-heading").textContent = "Loading video engine...";
    addLog("Loading FFmpeg engine (first load may take a while)...");
    const ffmpeg = window.FFmpeg.createFFmpeg({
      log: true,
      corePath: "https://unpkg.com/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js"
    });
    ffmpeg.setProgress(({ ratio }) => {
      const pct = Math.max(0, Math.min(99, Math.round((ratio || 0) * 100)));
      $("progress-fill").style.width = pct + "%";
      $("progress-label").textContent = pct + "%";
      $("progress-state").textContent = "Processing";
    });
    ffmpeg.setLogger(({ message }) => {
      if (message && /error|frame=|video:|audio:/i.test(message)) addLog(message.slice(0,150));
    });
    await ffmpeg.load();
    state.ffmpeg = ffmpeg;
    addLog("Video engine ready.", "ok");
    return ffmpeg;
  }
  function safeName(name) {
    const stem = name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]/gi,"_").slice(0,60) || "video";
    return stem;
  }
  async function processVideo(mode) {
    if (state.busy) return;
    const file = state[mode+"File"];
    if (!file) return;
    state.busy = true;
    $("patch-start").disabled = true; $("fps-start").disabled = true;
    $("spinner").classList.add("running");
    $("process-heading").textContent = "Preparing video...";
    $("process-subtitle").textContent = "Processing happens locally in your browser. Keep this tab open.";
    $("progress-fill").style.width = "0%"; $("progress-label").textContent = "0%";
    $("progress-state").textContent = "Starting";
    $("download-link").classList.add("hidden");
    if (state.outputUrl) URL.revokeObjectURL(state.outputUrl);
    try {
      const ffmpeg = await getFFmpeg();
      const inputName = "input" + (file.name.match(/\.[^.]+$/)?.[0] || ".mp4").toLowerCase();
      const outputName = safeName(file.name) + (mode === "patch" ? "-patched" : "-fps") + ".mp4";
      addLog("Reading selected video...");
      ffmpeg.FS("writeFile", inputName, await window.FFmpeg.fetchFile(file));
      addLog("Preparing MP4 H.264 output...");
      const quality = $("quality").value;
      const crf = quality === "high" ? "18" : quality === "smaller" ? "27" : "23";
      const args = ["-i", inputName, "-map", "0:v:0", "-map", "0:a?", "-c:v", "libx264", "-preset", "ultrafast", "-crf", crf, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart"];
      if (mode === "fps") {
        const fps = $("target-fps").value;
        args.push("-vf", `fps=${fps}`);
        addLog(`Converting output frame rate to ${fps} FPS. Note: frames are duplicated/dropped, not AI-interpolated.`);
      } else {
        addLog("Re-encoding video for MP4 playback compatibility.");
      }
      args.push(outputName);
      $("process-heading").textContent = "Processing video...";
      $("progress-state").textContent = "Processing";
      await ffmpeg.run(...args);
      const data = ffmpeg.FS("readFile", outputName);
      const blob = new Blob([data.buffer], {type:"video/mp4"});
      state.outputUrl = URL.createObjectURL(blob);
      $("download-link").href = state.outputUrl;
      $("download-link").download = outputName;
      $("download-link").classList.remove("hidden");
      $("progress-fill").style.width = "100%"; $("progress-label").textContent = "100%";
      $("progress-state").textContent = "Completed";
      $("process-heading").textContent = "Processing completed!";
      $("process-subtitle").textContent = `Output ready · ${formatSize(blob.size)}`;
      $("result-title").textContent = "Your video is ready";
      $("result-description").textContent = `${outputName} · ${formatSize(blob.size)}`;
      $("spinner").classList.remove("running");
      addLog("Processing completed. Your file is ready to download.", "ok");
      ffmpeg.FS("unlink", inputName); ffmpeg.FS("unlink", outputName);
    } catch (err) {
      console.error(err);
      $("process-heading").textContent = "Processing failed";
      $("process-subtitle").textContent = err.message || "An unexpected error occurred.";
      $("progress-state").textContent = "Failed";
      $("spinner").classList.remove("running");
      addLog(err.message || "Unknown processing error.", "error");
    } finally {
      state.busy = false;
      $("patch-start").disabled = !state.patchFile;
      $("fps-start").disabled = !state.fpsFile;
    }
  }
  $("patch-start").addEventListener("click", () => processVideo("patch"));
  $("fps-start").addEventListener("click", () => processVideo("fps"));
})();