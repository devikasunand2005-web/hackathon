const PROMPTS = {
  Everyday: [
    { text: 'Hello, how are you today?', detail: 'A friendly greeting' },
    { text: 'Could I please have a glass of water?', detail: 'Making a request' },
    { text: 'My name is…', detail: 'Introducing yourself' },
    { text: 'Thank you for your help.', detail: 'Showing appreciation' }
  ],
  Sounds: [
    { text: 'Sunshine', detail: 'Try the “s” sound' },
    { text: 'Beautiful', detail: 'Notice each syllable' },
    { text: 'Red leather, yellow leather', detail: 'A gentle articulation warm-up' },
    { text: 'Pa · Ta · Ka', detail: 'Move through each sound slowly' }
  ],
  Scenarios: [
    { text: 'I would like to introduce myself.', detail: 'Meeting someone new' },
    { text: 'I have an appointment at 10 o’clock.', detail: 'At a reception desk' },
    { text: 'I am interested in this role.', detail: 'At a job interview' },
    { text: 'Could you please explain that again?', detail: 'Asking for clarification' }
  ]
};
const STORAGE_KEY = 'accessspeak-practice-v1';
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
let category = 'Everyday';
let selectedText = PROMPTS.Everyday[0].text;
let stream = null;
let audioContext = null;
let analyser = null;
let source = null;
let animationId = null;
let timerId = null;
let startedAt = 0;
let samples = [];
let activityFrames = 0;
let activeFrames = 0;
let pitchValues = [];
let isRecording = false;
let toastTimer;
const bars = [];

function readHistory() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}
function saveHistory(items) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 100))); }
  catch { showToast('Could not save history in this browser.'); }
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function renderPrompts() {
  const list = $('#prompt-list');
  list.innerHTML = PROMPTS[category].map((prompt) => `
    <button class="prompt-option ${prompt.text === selectedText ? 'selected' : ''}" data-prompt="${escapeHTML(prompt.text)}">
      <span>${escapeHTML(prompt.text)}<small class="prompt-detail"> · ${escapeHTML(prompt.detail)}</small></span><span class="prompt-arrow">›</span>
    </button>`).join('');
  $$('.prompt-option').forEach((button) => button.addEventListener('click', () => choosePrompt(button.dataset.prompt)));
}
function choosePrompt(text) {
  if (isRecording) stopRecording();
  selectedText = text;
  $('#selected-text').textContent = text;
  $('#custom-text').value = '';
  $$('.prompt-option').forEach((button) => button.classList.toggle('selected', button.dataset.prompt === text));
  resetFeedback();
}
function createWaveBars() {
  const container = $('#wave-bars');
  for (let index = 0; index < 37; index += 1) {
    const bar = document.createElement('span');
    bar.className = 'wave-bar';
    container.append(bar);
    bars.push(bar);
  }
}
function setView(viewName) {
  $$('.view').forEach((view) => view.classList.remove('active'));
  $(`#${viewName}-view`).classList.add('active');
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === viewName));
  $('#breadcrumb-current').textContent = viewName === 'practice' ? 'Practice' : viewName === 'progress' ? 'My progress' : 'Settings';
  if (viewName === 'progress') renderProgress();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function updateTimer() {
  const seconds = Math.floor((Date.now() - startedAt) / 1000);
  $('#record-timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('Microphone access needs a secure connection (HTTPS or localhost).');
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Audio analysis is not available in this browser.');
    audioContext = new AudioContextClass();
    await audioContext.resume();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.72;
    source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);
    samples = [];
    activityFrames = 0;
    activeFrames = 0;
    pitchValues = [];
    startedAt = Date.now();
    isRecording = true;
    $('#record-button').classList.add('recording');
    $('#record-button-label').textContent = 'Finish practice';
    $('#status-indicator').classList.add('recording');
    $('#record-status-text').textContent = 'Listening to your voice…';
    $('#visualizer').classList.add('is-recording');
    $('#visualizer-caption').textContent = 'LIVE VOICE ACTIVITY';
    $('#record-timer').textContent = '00:00';
    $('#feedback-badge').textContent = 'PRACTICE IN PROGRESS';
    $('#feedback-note').textContent = 'Your voice activity is being measured on this device. Stop when you are ready.';
    timerId = setInterval(updateTimer, 250);
    analyseAudio();
  } catch (error) {
    stopTracks();
    const message = error.name === 'NotAllowedError' ? 'Microphone permission was not granted. You can try again whenever you like.' : error.message || 'Could not start microphone. Please try again.';
    showToast(message);
    $('#record-status-text').textContent = 'Ready when you are';
  }
}
function analyseAudio() {
  if (!isRecording || !analyser) return;
  const timeData = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(timeData);
  let sumSquares = 0;
  let crossings = 0;
  for (let index = 0; index < timeData.length; index += 1) {
    sumSquares += timeData[index] * timeData[index];
    if (index > 0 && ((timeData[index] >= 0 && timeData[index - 1] < 0) || (timeData[index] < 0 && timeData[index - 1] >= 0))) crossings += 1;
  }
  const rms = Math.sqrt(sumSquares / timeData.length);
  const threshold = 0.012;
  activityFrames += 1;
  const voiced = rms > threshold;
  if (voiced) activeFrames += 1;
  samples.push({ time: Date.now(), voiced, rms });
  if (voiced && crossings > 0) {
    const roughFrequency = (crossings * audioContext.sampleRate) / (2 * timeData.length);
    if (roughFrequency > 65 && roughFrequency < 450) pitchValues.push(roughFrequency);
  }
  const energy = Math.min(1, rms * 11);
  bars.forEach((bar, index) => {
    const shape = Math.max(0.13, 1 - Math.abs(index - (bars.length - 1) / 2) / 23);
    const variation = 0.45 + Math.random() * 0.8;
    bar.style.height = `${Math.max(3, energy * 36 * shape * variation)}px`;
  });
  animationId = requestAnimationFrame(analyseAudio);
}
function stopTracks() {
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  if (source) { try { source.disconnect(); } catch {} }
  source = null;
  if (audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {});
  audioContext = null;
  analyser = null;
  if (animationId) cancelAnimationFrame(animationId);
  animationId = null;
  clearInterval(timerId);
  timerId = null;
  bars.forEach((bar) => { bar.style.height = '5px'; });
}
function describeScore(score, high, medium) {
  if (score >= high) return 'Steady signal detected';
  if (score >= medium) return 'Some voice activity detected';
  return 'Try a little closer to the mic';
}
function finishPractice() {
  const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
  const activityRatio = activityFrames ? activeFrames / activityFrames : 0;
  const activity = Math.round(Math.min(100, activityRatio * 150));
  let pitch = 0;
  if (pitchValues.length > 2) {
    const average = pitchValues.reduce((total, value) => total + value, 0) / pitchValues.length;
    const variance = pitchValues.reduce((total, value) => total + ((value - average) ** 2), 0) / pitchValues.length;
    pitch = Math.round(Math.min(100, Math.sqrt(variance) / 2.8));
  }
  const voicedSamples = samples.filter((sample) => sample.voiced);
  let transitions = 0;
  for (let index = 1; index < samples.length; index += 1) if (samples[index].voiced !== samples[index - 1].voiced) transitions += 1;
  const seconds = Math.max(1, duration);
  const transitionRate = transitions / seconds;
  const rhythm = Math.round(Math.max(15, Math.min(100, 100 - Math.abs(transitionRate - 1.2) * 33)));
  const voicedSeconds = voicedSamples.length * (1000 / 30) / 1000;
  const result = { text: selectedText, date: new Date().toISOString(), duration, activity, pitch, rhythm, voicedSeconds };
  const history = readHistory();
  history.unshift(result);
  saveHistory(history);
  renderFeedback(result);
}
function stopRecording() {
  if (!isRecording) return;
  isRecording = false;
  stopTracks();
  $('#record-button').classList.remove('recording');
  $('#record-button-label').textContent = 'Start speaking again';
  $('#status-indicator').classList.remove('recording');
  $('#record-status-text').textContent = 'Practice complete';
  $('#visualizer').classList.remove('is-recording');
  $('#visualizer-caption').textContent = 'YOUR VOICE, MADE VISIBLE';
  $('#record-timer').textContent = '';
  finishPractice();
}
function renderFeedback(result) {
  $('#feedback-badge').textContent = 'A MOMENT TO CELEBRATE';
  $('#feedback-note').textContent = `You practised “${result.text}” for ${result.duration} second${result.duration === 1 ? '' : 's'}. These are simple audio observations, not a pronunciation score.`;
  const values = [['activity', result.activity], ['pitch', result.pitch], ['rhythm', result.rhythm]];
  values.forEach(([key, value]) => {
    $(`#metric-${key}`).innerHTML = `${value}<small> / 100</small>`;
    $(`#bar-${key}`).style.width = `${value}%`;
  });
  $('#caption-activity').textContent = describeScore(result.activity, 60, 25);
  $('#caption-pitch').textContent = result.pitch ? 'Rough pitch variation detected' : 'Try a longer phrase for this measure';
  $('#caption-rhythm').textContent = result.duration < 3 ? 'Try a longer phrase for this measure' : 'Based on voice activity and pauses';
  const message = result.activity >= 25 ? 'You made your voice visible today. If it feels comfortable, notice the rhythm of each word on your next try.' : 'A signal was hard to detect this time. Try moving a little closer to the microphone, or simply take another turn when ready.';
  $('#insight-text').textContent = message;
  $('#try-again').classList.remove('hidden');
  $('#streak-count').textContent = `${calculateStreak(readHistory())} day${calculateStreak(readHistory()) === 1 ? '' : 's'}`;
}
function resetFeedback() {
  $('#feedback-badge').textContent = 'READY TO BEGIN';
  $('#feedback-note').textContent = "After you speak, you'll see a few gentle observations about your voice. This is a practice aid, not a speech or medical assessment.";
  ['activity', 'pitch', 'rhythm'].forEach((key) => {
    $(`#metric-${key}`).innerHTML = '—<small> / 100</small>';
    $(`#bar-${key}`).style.width = '0%';
    $(`#caption-${key}`).textContent = 'Waiting for a practice';
  });
  $('#insight-text').textContent = 'Your first step is simply showing up. Press “Start speaking” when you feel ready.';
  $('#try-again').classList.add('hidden');
  $('#record-status-text').textContent = 'Ready when you are';
  $('#record-button-label').textContent = 'Start speaking';
}
function calculateStreak(history) {
  if (!history.length) return 0;
  const days = new Set(history.map((entry) => new Date(entry.date).toLocaleDateString('en-CA')));
  const today = new Date();
  let count = 0;
  for (let offset = 0; offset < 365; offset += 1) {
    const day = new Date(today);
    day.setDate(today.getDate() - offset);
    if (days.has(day.toLocaleDateString('en-CA'))) count += 1;
    else if (count > 0 || offset > 0) break;
  }
  return count;
}
function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}
function renderProgress() {
  const history = readHistory();
  $('#total-practices').textContent = history.length;
  $('#total-minutes').textContent = Math.round(history.reduce((total, item) => total + (item.duration || 0), 0) / 60);
  const counts = history.reduce((map, item) => { map[item.text] = (map[item.text] || 0) + 1; return map; }, {});
  const favorite = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  $('#favorite-prompt').textContent = favorite ? favorite[0] : '—';
  $('#history-list').innerHTML = history.length ? history.slice(0, 20).map((item) => `
    <div class="history-row"><span class="history-symbol">↗</span><div class="history-main"><strong>${escapeHTML(item.text)}</strong><small>${formatDate(item.date)} · ${item.duration}s practice</small></div><span class="history-score">${item.activity}<small> / 100</small></span></div>`).join('') : '<div class="empty-history">Your first practice will appear here. There is no rush.</div>';
  const streak = calculateStreak(history);
  $('#streak-count').textContent = `${streak} day${streak === 1 ? '' : 's'}`;
}
function clearHistory() {
  if (!readHistory().length) { showToast('There is no practice history to clear.'); return; }
  if (!window.confirm('Clear all practice history saved in this browser?')) return;
  localStorage.removeItem(STORAGE_KEY);
  renderProgress();
  resetFeedback();
  showToast('Your local practice history was cleared.');
}
function setLanguage(value) {
  $('#language-select').value = value;
  $('#settings-language').value = value;
  try { localStorage.setItem('accessspeak-language', value); } catch {}
}
function init() {
  createWaveBars();
  renderPrompts();
  const now = new Date();
  $('#today-label').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(now);
  const savedLanguage = localStorage.getItem('accessspeak-language') || 'English';
  setLanguage(savedLanguage);
  $('#streak-count').textContent = `${calculateStreak(readHistory())} days`;
  $$('.prompt-tab').forEach((button) => button.addEventListener('click', () => {
    category = button.dataset.category;
    $$('.prompt-tab').forEach((tab) => tab.classList.toggle('selected', tab === button));
    selectedText = PROMPTS[category][0].text;
    $('#selected-text').textContent = selectedText;
    renderPrompts();
    resetFeedback();
  }));
  $$('.nav-item').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  $('#language-select').addEventListener('change', (event) => setLanguage(event.target.value));
  $('#settings-language').addEventListener('change', (event) => setLanguage(event.target.value));
  $('#use-custom').addEventListener('click', () => {
    const text = $('#custom-text').value.trim();
    if (!text) { $('#custom-text').focus(); showToast('Type a word or phrase first.'); return; }
    choosePrompt(text);
    showToast('Your phrase is ready to practise.');
  });
  $('#custom-text').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('#use-custom').click(); });
  $('#record-button').addEventListener('click', () => isRecording ? stopRecording() : startRecording());
  $('#reset-button').addEventListener('click', () => {
    if (isRecording) stopRecording();
    resetFeedback();
    $('#record-timer').textContent = '';
  });
  $('#try-again').addEventListener('click', () => { resetFeedback(); startRecording(); });
  $('#clear-history').addEventListener('click', clearHistory);
  $('#settings-clear').addEventListener('click', clearHistory);
  $('#reduce-motion').addEventListener('change', (event) => document.body.classList.toggle('reduce-motion', event.target.checked));
  $('#help-button').addEventListener('click', () => $('#about-dialog').showModal());
  $('#dialog-close').addEventListener('click', () => $('#about-dialog').close());
  $('#dialog-ok').addEventListener('click', () => $('#about-dialog').close());
  $('#about-dialog').addEventListener('click', (event) => { if (event.target === $('#about-dialog')) $('#about-dialog').close(); });
  renderProgress();
}
document.addEventListener('visibilitychange', () => { if (document.hidden && isRecording) stopRecording(); });
window.addEventListener('beforeunload', stopTracks);
init();
