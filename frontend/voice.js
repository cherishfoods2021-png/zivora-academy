// Voice chat in the learner space (docs/VOICE.md): the child taps the
// microphone, talks in English or Urdu, and the server turns it into text;
// Zivora's replies can be read aloud. Recordings go to the server once and are
// not kept. Works without a microphone too: then only "read aloud" is offered.
(function () {
  const STORE = "zv-voice-settings";
  const MAX_MS = 60_000;   // one recording: up to a minute
  let settings = { lang: "en", readAloud: true };
  try { settings = { ...settings, ...JSON.parse(localStorage.getItem(STORE) || "{}") }; } catch (_) { /* defaults */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch (_) { /* ignore */ } };

  const canRecord = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  let getToken = async () => "";
  let playing = null, recording = null;

  function pickType() {
    for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    }
    return "";
  }

  function stopPlaying() {
    if (playing) { playing.pause(); URL.revokeObjectURL(playing.src); playing = null; }
  }

  // Reads text aloud in Zivora's voice. Quietly does nothing if voice is off.
  async function speak(text, { force = false } = {}) {
    if (!text || (!settings.readAloud && !force)) return;
    stopPlaying();
    try {
      const r = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + (await getToken()) },
        body: JSON.stringify({ text, lang: settings.lang })
      });
      if (!r.ok) return;
      const audio = new Audio(URL.createObjectURL(await r.blob()));
      playing = audio;
      audio.addEventListener("ended", () => { if (playing === audio) stopPlaying(); });
      await audio.play().catch(() => {});
    } catch (_) { /* reading aloud is a bonus; the text is on screen */ }
  }

  // Wires a microphone button. onText(text) gets what the child said.
  // onStatus(text) shows short messages ("Listening...", errors).
  function attachMic(button, { onText, onStatus }) {
    if (!canRecord) { button.hidden = true; return; }
    const idle = button.textContent;
    const reset = () => { button.textContent = idle; button.classList.remove("live"); button.disabled = false; button.setAttribute("aria-pressed", "false"); };
    button.addEventListener("click", async () => {
      if (recording && recording.button === button) { recording.stop(); return; }
      if (recording) return;   // another microphone is on
      stopPlaying();
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (_) { onStatus("Zivora can't use the microphone. Ask a grown-up to allow it, or type instead."); return; }
      const type = pickType();
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks = [];
      rec.addEventListener("dataavailable", e => { if (e.data && e.data.size) chunks.push(e.data); });
      const timer = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_MS);
      rec.addEventListener("stop", async () => {
        clearTimeout(timer);
        stream.getTracks().forEach(t => t.stop());
        recording = null;
        button.textContent = "Listening...";
        button.classList.remove("live");
        button.disabled = true;
        const blob = new Blob(chunks, { type: (rec.mimeType || type || "audio/webm") });
        try {
          const r = await fetch("/api/voice/transcribe?lang=" + settings.lang, {
            method: "POST",
            headers: { "Content-Type": blob.type.split(";")[0] || "audio/webm", Authorization: "Bearer " + (await getToken()) },
            body: blob
          });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) onStatus(data.error || "Zivora couldn't hear that. Please try again.");
          else { onStatus(""); await onText(data.text); }
        } catch (_) { onStatus("Zivora couldn't hear that. Please try again."); }
        finally { reset(); }
      });
      recording = { button, stop: () => rec.state === "recording" && rec.stop() };
      rec.start();
      button.textContent = "⏹ I'm done";
      button.classList.add("live");
      button.setAttribute("aria-pressed", "true");
      onStatus("I'm listening... Tap \"I'm done\" when you finish.");
    });
  }

  // Spoken English: records one "say it like me" sentence as a 16 kHz mono
  // WAV (wav-core.js), the format the pronunciation check needs. Tap to
  // start, tap again to stop (or it stops by itself after maxMs).
  // onWav(blob) gets the recording; onStatus(text) shows short messages.
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const canWav = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && AudioCtx && window.ZivoraWav);
  function attachSayIt(button, { onWav, onStatus, maxMs = 15_000 }) {
    if (!canWav) { button.hidden = true; return; }
    const idle = button.textContent;
    const reset = () => { button.textContent = idle; button.classList.remove("live"); button.disabled = false; button.setAttribute("aria-pressed", "false"); };
    button.addEventListener("click", async () => {
      if (recording && recording.button === button) { recording.stop(); return; }
      if (recording) return;
      stopPlaying();
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
      catch (_) { onStatus("Zivora can't use the microphone. Ask a grown-up to allow it, or type instead."); return; }
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const chunks = [];
      proc.onaudioprocess = e => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      src.connect(proc);
      proc.connect(ctx.destination);   // the output stays silent; browsers only run it when connected
      let done = false;
      const stop = async () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { proc.disconnect(); src.disconnect(); } catch (_) { /* already off */ }
        stream.getTracks().forEach(t => t.stop());
        const rate = ctx.sampleRate;
        ctx.close().catch(() => {});
        recording = null;
        button.textContent = "Checking...";
        button.classList.remove("live");
        button.disabled = true;
        const W = window.ZivoraWav;
        const blob = new Blob([W.encodeWav(W.downsample(W.join(chunks), rate))], { type: "audio/wav" });
        try { await onWav(blob); } finally { reset(); }
      };
      const timer = setTimeout(stop, maxMs);
      recording = { button, stop };
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      button.textContent = "⏹ I'm done";
      button.classList.add("live");
      button.setAttribute("aria-pressed", "true");
      onStatus("Say the sentence, then tap \"I'm done\".");
    });
  }

  // Turns a WAV recording into text (when pronunciation checks are off).
  async function transcribe(blob) {
    const r = await fetch("/api/voice/transcribe?lang=en", {
      method: "POST",
      headers: { "Content-Type": "audio/wav", Authorization: "Bearer " + (await getToken()) },
      body: blob
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Zivora couldn't hear that. Please try again.");
    return data.text;
  }

  // The language and read-aloud settings at the top of the page.
  function attachSettings({ langButtons, readAloudBox, note }) {
    const paint = () => {
      for (const b of langButtons) b.setAttribute("aria-pressed", String(b.dataset.lang === settings.lang));
      readAloudBox.checked = settings.readAloud;
    };
    for (const b of langButtons) b.addEventListener("click", () => { settings.lang = b.dataset.lang; save(); paint(); });
    readAloudBox.addEventListener("change", () => { settings.readAloud = readAloudBox.checked; save(); if (!settings.readAloud) stopPlaying(); });
    if (note && !canRecord) note.textContent = "Talking isn't available in this browser, but Zivora can still read to you.";
    paint();
  }

  window.ZivoraVoice = {
    init(tokenGetter) { getToken = tokenGetter; },
    attachMic, attachSettings, attachSayIt, transcribe, speak, stopPlaying,
    lang: () => settings.lang,
    canRecord, canWav
  };
})();
