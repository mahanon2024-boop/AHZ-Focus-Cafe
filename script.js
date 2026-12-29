const $ = (id) => document.getElementById(id);

/* ---------- 1. User Profile & Local State (Instant Load) ---------- */
let sessionId = localStorage.getItem("ahz_focus_uid");
if (!sessionId) {
  sessionId = "user_" + Math.random().toString(36).slice(2, 10);
  localStorage.setItem("ahz_focus_uid", sessionId);
}

let userProfile = JSON.parse(localStorage.getItem("ahz_focus_profile")) || {
  name: "Student #" + sessionId.slice(-4),
  country: "🇷🇺",
  task: "Deep Focus Session"
};

$("userNameInput").value = userProfile.name;
$("countrySelect").value = userProfile.country;
$("userTaskInput").value = userProfile.task;
$("activeGoalDisplay").textContent = userProfile.task;

let isFocusing = false;
let syncPresenceFn = null;

function renderLocalUserOnly() {
  $("onlineCount").textContent = "1";
  const list = $("liveUsersList");
  list.innerHTML = `
    <div class="user-pill">
      <span class="user-flag">${userProfile.country}</span>
      <div class="user-meta">
        <strong>${userProfile.name} (You)</strong>
        <span>${userProfile.task}</span>
      </div>
      <span class="focus-chip">${isFocusing ? "Focusing" : "Online"}</span>
    </div>
  `;
}
renderLocalUserOnly();

$("updateStatusBtn").onclick = () => {
  userProfile.name = $("userNameInput").value.trim() || "Anonymous";
  userProfile.country = $("countrySelect").value;
  userProfile.task = $("userTaskInput").value.trim() || "Studying";
  localStorage.setItem("ahz_focus_profile", JSON.stringify(userProfile));
  $("activeGoalDisplay").textContent = userProfile.task;
  renderLocalUserOnly();
  syncPresenceFn?.();
};

/* ---------- 2. Pomodoro Timer & Daily Stats ---------- */
let totalSeconds = 25 * 60;
let remainingSeconds = totalSeconds;
let timerInterval = null;
let currentMode = "focus";

const ring = $("progressRing");
const circumference = 2 * Math.PI * 118;
ring.style.strokeDasharray = `${circumference} ${circumference}`;

function updateRing() {
  const offset = circumference - (remainingSeconds / totalSeconds) * circumference;
  ring.style.strokeDashoffset = offset;
}

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function renderTimer() {
  $("timerDisplay").textContent = formatTime(remainingSeconds);
  document.title = `${formatTime(remainingSeconds)} · AHZ Focus Café`;
  updateRing();
}

document.querySelectorAll(".mode-btn").forEach(btn => {
  btn.onclick = () => {
    pauseTimer();
    document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentMode = btn.dataset.mode;
    totalSeconds = Number(btn.dataset.minutes) * 60;
    remainingSeconds = totalSeconds;
    $("timerStateLabel").textContent = currentMode === "focus" ? "READY TO FOCUS" : "BREAK TIME";
    renderTimer();
  };
});

function startTimer() {
  if (timerInterval) return;
  isFocusing = currentMode === "focus";
  renderLocalUserOnly();
  syncPresenceFn?.();
  $("startPauseBtn").textContent = "⏸ Pause";
  $("timerStateLabel").textContent = currentMode === "focus" ? "FOCUSING NOW..." : "RECHARGING...";

  timerInterval = setInterval(() => {
    remainingSeconds--;
    renderTimer();
    if (remainingSeconds <= 0) completeSession();
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  isFocusing = false;
  renderLocalUserOnly();
  syncPresenceFn?.();
  $("startPauseBtn").textContent = "▶ Start Focus";
  $("timerStateLabel").textContent = "PAUSED";
}

$("startPauseBtn").onclick = () => (timerInterval ? pauseTimer() : startTimer());
$("resetTimerBtn").onclick = () => {
  pauseTimer();
  remainingSeconds = totalSeconds;
  $("timerStateLabel").textContent = "READY TO FOCUS";
  renderTimer();
};

const todayKey = new Date().toISOString().slice(0, 10);
let stats = JSON.parse(localStorage.getItem("ahz_focus_stats")) || {
  date: todayKey, minutes: 0, sessions: 0, streak: 1
};
if (stats.date !== todayKey) {
  stats = { date: todayKey, minutes: 0, sessions: 0, streak: stats.streak + 1 };
  localStorage.setItem("ahz_focus_stats", JSON.stringify(stats));
}

function renderStats() {
  const hrs = Math.floor(stats.minutes / 60);
  const mins = stats.minutes % 60;
  $("todayMinutes").textContent = hrs ? `${hrs}h ${mins}m` : `${mins}m`;
  $("sessionsCount").textContent = stats.sessions;
  $("streakCount").textContent = `${stats.streak} 🔥`;
}
renderStats();

function playBell() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 2.2);
  } catch {}
}

function completeSession() {
  pauseTimer();
  playBell();
  if (currentMode === "focus") {
    stats.minutes += Math.round(totalSeconds / 60);
    stats.sessions += 1;
    localStorage.setItem("ahz_focus_stats", JSON.stringify(stats));
    renderStats();
  }
  remainingSeconds = totalSeconds;
  renderTimer();
  alert(currentMode === "focus" ? "🎉 Focus session completed! Great job." : "☕ Break over! Ready for next focus?");
}

/* ---------- 3. Built-in Web Audio Soundscape Mixer ---------- */
let audioCtx = null;
const soundNodes = {};

function initAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function createNoiseBuffer(type) {
  const bufferSize = audioCtx.sampleRate * 2;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = buffer.getChannelData(0);
  let lastOut = 0.0;

  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    if (type === "brown") {
      output[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = output[i];
      output[i] *= 3.5;
    } else if (type === "rain") {
      output[i] = white * (Math.random() > 0.98 ? 0.8 : 0.15);
    } else {
      output[i] = white * 0.25;
    }
  }
  return buffer;
}

function setSoundVolume(type, volume) {
  initAudio();
  if (volume <= 0) {
    if (soundNodes[type]) soundNodes[type].gain.gain.value = 0;
    return;
  }

  if (!soundNodes[type]) {
    const gain = audioCtx.createGain();
    gain.gain.value = volume;
    gain.connect(audioCtx.destination);

    if (type === "binaural") {
      const oscL = audioCtx.createOscillator();
      const oscR = audioCtx.createOscillator();
      const merger = audioCtx.createChannelMerger(2);
      oscL.frequency.value = 200;
      oscR.frequency.value = 240;
      oscL.connect(merger, 0, 0);
      oscR.connect(merger, 0, 1);
      merger.connect(gain);
      oscL.start();
      oscR.start();
      soundNodes[type] = { gain };
    } else {
      const source = audioCtx.createBufferSource();
      source.buffer = createNoiseBuffer(type);
      source.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = type === "wind" ? "bandpass" : "lowpass";
      filter.frequency.value = type === "rain" ? 1200 : type === "wind" ? 450 : 300;

      source.connect(filter);
      filter.connect(gain);
      source.start();
      soundNodes[type] = { gain };
    }
  } else {
    soundNodes[type].gain.gain.value = volume;
  }
}

document.querySelectorAll(".sound-slider").forEach(slider => {
  slider.oninput = (e) => setSoundVolume(e.target.dataset.sound, parseFloat(e.target.value));
});

$("muteAllBtn").onclick = () => {
  document.querySelectorAll(".sound-slider").forEach(slider => {
    slider.value = 0;
    setSoundVolume(slider.dataset.sound, 0);
  });
};

/* ---------- 4. Session Goals (To-Do) ---------- */
let tasks = JSON.parse(localStorage.getItem("ahz_focus_tasks")) || [];

function renderTasks() {
  const list = $("taskList");
  list.replaceChildren();
  let doneCount = 0;

  tasks.forEach((t, idx) => {
    if (t.done) doneCount++;
    const li = document.createElement("li");
    li.className = "task-item" + (t.done ? " done" : "");

    const span = document.createElement("span");
    span.textContent = (t.done ? "☑ " : "☐ ") + t.text;
    span.onclick = () => {
      tasks[idx].done = !tasks[idx].done;
      if (!tasks[idx].done) {
        userProfile.task = tasks[idx].text;
        $("activeGoalDisplay").textContent = t.text;
        renderLocalUserOnly();
        syncPresenceFn?.();
      }
      saveTasks();
    };

    const del = document.createElement("button");
    del.className = "del-task";
    del.textContent = "✕";
    del.onclick = () => { tasks.splice(idx, 1); saveTasks(); };

    li.append(span, del);
    list.append(li);
  });
  $("taskCounter").textContent = `${doneCount}/${tasks.length}`;
}

function saveTasks() {
  localStorage.setItem("ahz_focus_tasks", JSON.stringify(tasks));
  renderTasks();
}

$("taskForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("newTaskInput").value.trim();
  if (!text) return;
  tasks.push({ text, done: false });
  $("newTaskInput").value = "";
  userProfile.task = text;
  $("activeGoalDisplay").textContent = text;
  renderLocalUserOnly();
  syncPresenceFn?.();
  saveTasks();
};
renderTasks();

/* ---------- 5. Themes & Rain Animation ---------- */
$("themeSelect").onchange = (e) => { document.body.className = e.target.value; };

const rainCanvas = $("rainCanvas");
const rCtx = rainCanvas.getContext("2d");
let drops = [];

function resizeRain() {
  rainCanvas.width = window.innerWidth;
  rainCanvas.height = window.innerHeight;
  drops = Array.from({ length: 75 }, () => ({
    x: Math.random() * rainCanvas.width,
    y: Math.random() * rainCanvas.height,
    len: Math.random() * 18 + 10,
    speed: Math.random() * 4 + 3
  }));
}
window.addEventListener("resize", resizeRain);
resizeRain();

function animateRain() {
  rCtx.clearRect(0, 0, rainCanvas.width, rainCanvas.height);
  rCtx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  rCtx.lineWidth = 1.2;
  for (const d of drops) {
    rCtx.beginPath();
    rCtx.moveTo(d.x, d.y);
    rCtx.lineTo(d.x - 1, d.y + d.len);
    rCtx.stroke();
    d.y += d.speed;
    if (d.y > rainCanvas.height) { d.y = -20; d.x = Math.random() * rainCanvas.width; }
  }
  requestAnimationFrame(animateRain);
}
animateRain();

/* ---------- 6. Shareable Viral Focus Card ---------- */
$("shareCardBtn").onclick = () => {
  const c = $("shareCanvas");
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 600, 340);
  grad.addColorStop(0, "#0f172a");
  grad.addColorStop(1, "#311042");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 600, 340);

  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 564, 304);

  ctx.fillStyle = "#a78bfa";
  ctx.font = "bold 18px system-ui";
  ctx.fillText("☕ AHZ FOCUS CAFÉ · DAILY REPORT", 40, 62);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px system-ui";
  ctx.fillText(`${userProfile.country} ${userProfile.name}`, 40, 115);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "18px system-ui";
  ctx.fillText(`Goal: ${userProfile.task}`, 40, 150);

  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 46px system-ui";
  ctx.fillText($("todayMinutes").textContent, 40, 225);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "16px system-ui";
  ctx.fillText(`Focused Today  ·  ${stats.sessions} Sessions  ·  ${stats.streak} Day Streak 🔥`, 40, 265);

  ctx.fillStyle = "#64748b";
  ctx.font = "14px system-ui";
  ctx.fillText("Study & work live with people worldwide", 40, 300);

  $("shareModal").classList.remove("hidden");
};

$("closeShareBtn").onclick = () => $("shareModal").classList.add("hidden");
$("downloadCardBtn").onclick = () => {
  const link = document.createElement("a");
  link.download = `AHZ-Focus-${todayKey}.png`;
  link.href = $("shareCanvas").toDataURL("image/png");
  link.click();
};

renderTimer();

/* ---------- 7. Non-Blocking Firebase Live Sync ---------- */
(async function connectLiveRoom() {
  try {
    const CDN = "https://" + "esm.sh/firebase@11.1.0";
    const { initializeApp } = await import(`${CDN}/app`);
    const { getFirestore, collection, doc, setDoc, onSnapshot, query, where, serverTimestamp } = await import(`${CDN}/firestore`);

    const firebaseConfig = {
      apiKey: "AIzaSyBgCnrTscNWrlBSzL7QAEXN1QxWnbaNFXc",
      authDomain: "ahz-focus-cafe." + "firebaseapp.com",
      projectId: "ahz-focus-cafe",
      storageBucket: "ahz-focus-cafe.firebasestorage.app",
      messagingSenderId: "1096716110547",
      appId: "1:1096716110547:web:46772d2100e1dd7fe16226",
      measurementId: "G-VNB47Q38F9"
    };

    const app = initializeApp(firebaseConfig);
    const db = getFirestore(app);

    syncPresenceFn = async () => {
      try {
        await setDoc(doc(db, "focus_rooms", sessionId), {
          name: userProfile.name, country: userProfile.country, task: userProfile.task,
          focusing: isFocusing, lastPing: Date.now(), updatedAt: serverTimestamp()
        }, { merge: true });
      } catch {}
    };

    syncPresenceFn();
    setInterval(syncPresenceFn, 25000);

    const activeQuery = query(collection(db, "focus_rooms"), where("lastPing", ">", Date.now() - 90000));
    onSnapshot(activeQuery, (snap) => {
      const now = Date.now();
      const users = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => now - (u.lastPing || 0) < 90000);
      if (!users.length) return;
      $("onlineCount").textContent = users.length;
      const list = $("liveUsersList");
      list.replaceChildren();
      for (const u of users) {
        const div = document.createElement("div");
        div.className = "user-pill";
        div.innerHTML = `
          <span class="user-flag">${u.country || "🌍"}</span>
          <div class="user-meta">
            <strong>${u.name} ${u.id === sessionId ? "(You)" : ""}</strong>
            <span>${u.task || "Focusing..."}</span>
          </div>
          <span class="focus-chip">${u.focusing ? "Focusing" : "Online"}</span>
        `;
        list.append(div);
      }
    });
  } catch (e) {
    console.warn("Running in instant local mode:", e.message);
  }
})();
