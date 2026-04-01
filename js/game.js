// ============ GAME STATE ============
const QUESTIONS_PER_SESSION = 20;

const GameState = {
  currentCategory: null,
  currentQuestionIndex: 0,
  score: 0,
  correctAnswers: 0,
  wrongAnswers: 0,
  totalScore: 0,
  categoriesCompleted: 0,
  categoryProgress: {},
  soundEnabled: true,
  answered: false,
  sessionQuestions: [],
};

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============ AUDIO ============
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new AudioCtx();
  return audioCtx;
}

function playTone(frequency, duration, type = 'sine', volume = 0.3) {
  if (!GameState.soundEnabled) return;
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  } catch (e) {}
}

function playCorrect() {
  playTone(523, 0.15, 'sine', 0.3);
  setTimeout(() => playTone(659, 0.15, 'sine', 0.3), 100);
  setTimeout(() => playTone(784, 0.3, 'sine', 0.3), 200);
}

function playWrong() {
  playTone(330, 0.1, 'sawtooth', 0.2);
  setTimeout(() => playTone(277, 0.3, 'sawtooth', 0.2), 100);
}

function playClick() {
  playTone(440, 0.08, 'sine', 0.15);
}

function playVictory() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => setTimeout(() => playTone(n, 0.2, 'sine', 0.3), i * 150));
}

// ============ DOM HELPERS ============
function $(id) { return document.getElementById(id); }

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
}

// ============ LOAD STATE ============
function loadState() {
  try {
    const saved = localStorage.getItem('kidsQuizState');
    if (saved) {
      const data = JSON.parse(saved);
      GameState.totalScore = data.totalScore || 0;
      GameState.categoriesCompleted = data.categoriesCompleted || 0;
      GameState.categoryProgress = data.categoryProgress || {};
    }
  } catch (e) {}
}

function saveState() {
  try {
    localStorage.setItem('kidsQuizState', JSON.stringify({
      totalScore: GameState.totalScore,
      categoriesCompleted: GameState.categoriesCompleted,
      categoryProgress: GameState.categoryProgress,
    }));
  } catch (e) {}
}

// ============ HOME SCREEN ============
function buildHomeScreen() {
  // Update score banner
  $('home-total-score').textContent = GameState.totalScore;
  $('home-categories-done').textContent = GameState.categoriesCompleted;
  $('home-total-questions').textContent =
    QUIZ_CATEGORIES.reduce((acc, c) => acc + c.questions.length, 0);

  const grid = $('categories-grid');
  grid.innerHTML = '';

  QUIZ_CATEGORIES.forEach(cat => {
    const progress = GameState.categoryProgress[cat.id];
    const isCompleted = progress && progress.completed;

    const card = document.createElement('div');
    card.className = 'category-card' + (isCompleted ? ' completed' : '');
    card.style.setProperty('--card-color', cat.color);
    card.style.setProperty('--card-bg', cat.bgColor);
    card.innerHTML = `
      <div class="category-badge">✓ Done</div>
      <span class="category-emoji">${cat.emoji}</span>
      <div class="category-name">${cat.name}</div>
      <div class="category-count">${cat.questions.length} questions</div>
    `;
    card.addEventListener('click', () => {
      playClick();
      startCategory(cat);
    });
    card.addEventListener('touchstart', () => {}, { passive: true });
    grid.appendChild(card);
  });
}

// ============ START CATEGORY ============
function startCategory(category) {
  GameState.currentCategory = category;
  GameState.currentQuestionIndex = 0;
  GameState.score = 0;
  GameState.correctAnswers = 0;
  GameState.wrongAnswers = 0;
  GameState.answered = false;

  // Pick random questions for this session
  const pool = [...category.questions];
  GameState.sessionQuestions = shuffleArray(pool).slice(0, Math.min(QUESTIONS_PER_SESSION, pool.length));

  // Apply category color theme
  document.documentElement.style.setProperty('--current-color', category.color);
  document.documentElement.style.setProperty('--current-bg', category.bgColor);

  $('quiz-category-name').textContent = category.emoji + ' ' + category.name;
  $('quiz-category-name').style.color = category.color;

  showScreen('quiz-screen');
  renderQuestion();
}

// ============ RENDER QUESTION ============
function renderQuestion() {
  const cat = GameState.currentCategory;
  const q = GameState.sessionQuestions[GameState.currentQuestionIndex];
  const total = GameState.sessionQuestions.length;
  const idx = GameState.currentQuestionIndex;

  // Header
  $('quiz-progress-text').textContent = `Question ${idx + 1} of ${total}`;
  $('quiz-score-display').textContent = `⭐ ${GameState.score}`;

  // Progress bar
  const pct = (idx / total) * 100;
  $('progress-bar-fill').style.width = pct + '%';
  $('progress-bar-fill').style.background = `linear-gradient(90deg, ${cat.color}, ${cat.color}99)`;

  // Image
  const imgBox = $('question-image');
  imgBox.textContent = q.image;
  imgBox.style.background = cat.bgColor;
  imgBox.style.borderColor = cat.color + '44';

  // Question
  $('question-text').textContent = q.question;

  // Options
  const optGrid = $('options-grid');
  optGrid.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D'];
  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.innerHTML = `<span class="option-letter">${letters[i]}</span>${opt}`;
    btn.addEventListener('click', () => {
      if (!GameState.answered) selectAnswer(i, btn);
    });
    optGrid.appendChild(btn);
  });

  // Reset feedback
  const fb = $('feedback-box');
  fb.classList.remove('show', 'wrong-feedback');
  $('btn-next').classList.remove('show');
  GameState.answered = false;

  // Animate in
  $('question-image').style.animation = 'none';
  void $('question-image').offsetWidth;
  $('question-image').style.animation = 'popIn 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
}

// ============ ANSWER SELECTION ============
function selectAnswer(selectedIdx, selectedBtn) {
  GameState.answered = true;
  const q = GameState.sessionQuestions[GameState.currentQuestionIndex];
  const isCorrect = selectedIdx === q.correct;

  // Disable all options
  const allBtns = document.querySelectorAll('.option-btn');
  allBtns.forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.correct) {
      btn.classList.add('correct');
    } else if (i === selectedIdx && !isCorrect) {
      btn.classList.add('wrong');
    }
  });

  const fb = $('feedback-box');

  if (isCorrect) {
    GameState.correctAnswers++;
    const points = 10;
    GameState.score += points;
    playCorrect();
    spawnCelebration(selectedBtn);

    fb.classList.remove('wrong-feedback');
    $('feedback-icon').textContent = '🎉';
    $('feedback-title').textContent = getCorrectPhrase();
    $('feedback-fact').textContent = '💡 ' + q.fact;
  } else {
    GameState.wrongAnswers++;
    playWrong();

    fb.classList.add('wrong-feedback');
    $('feedback-icon').textContent = '😅';
    $('feedback-title').textContent = `Not quite! The answer was: "${q.options[q.correct]}"`;
    $('feedback-fact').textContent = '💡 ' + q.fact;
  }

  fb.classList.add('show');
  $('quiz-score-display').textContent = `⭐ ${GameState.score}`;

  // Show next button
  setTimeout(() => {
    $('btn-next').classList.add('show');
  }, 600);
}

function getCorrectPhrase() {
  const phrases = [
    'Amazing! You got it! 🌟',
    'Brilliant! That\'s right! 🎊',
    'Wow, you\'re so smart! 🏆',
    'Fantastic! Correct! 🦸',
    'Super! Well done! ⭐',
    'Great job! You rock! 🎸',
  ];
  return phrases[Math.floor(Math.random() * phrases.length)];
}

// ============ NEXT QUESTION ============
function nextQuestion() {
  playClick();
  GameState.currentQuestionIndex++;

  if (GameState.currentQuestionIndex >= GameState.sessionQuestions.length) {
    showResult();
  } else {
    renderQuestion();
  }
}

// ============ RESULT SCREEN ============
function showResult() {
  const cat = GameState.currentCategory;
  const total = GameState.sessionQuestions.length;
  const correct = GameState.correctAnswers;
  const pct = Math.round((correct / total) * 100);

  // Save progress
  const wasCompleted = GameState.categoryProgress[cat.id]?.completed;
  GameState.categoryProgress[cat.id] = {
    completed: true,
    score: GameState.score,
    correct,
    total,
    pct
  };
  if (!wasCompleted) GameState.categoriesCompleted++;
  GameState.totalScore += GameState.score;
  saveState();

  // Trophy emoji based on score
  let trophy, title, message;
  if (pct === 100) {
    trophy = '🏆'; title = 'Perfect Score!';
    message = 'You answered every question correctly! You\'re a genius! 🧠';
  } else if (pct >= 75) {
    trophy = '🥇'; title = 'Awesome Job!';
    message = 'You did really well! Keep practicing and you\'ll be perfect!';
  } else if (pct >= 50) {
    trophy = '🥈'; title = 'Good Try!';
    message = 'Great effort! Try again to beat your score! 💪';
  } else {
    trophy = '🌟'; title = 'Keep Learning!';
    message = 'Every quiz makes you smarter! Try again! 🌈';
  }

  $('result-trophy').textContent = trophy;
  $('result-title').textContent = title;
  $('result-subtitle').textContent = cat.emoji + ' ' + cat.name + ' Quiz Complete!';
  $('result-score-big').textContent = GameState.score;
  $('result-correct').textContent = correct;
  $('result-wrong').textContent = GameState.wrongAnswers;
  $('result-pct').textContent = pct + '%';
  $('result-message').textContent = message;

  // Stars
  const stars = document.querySelectorAll('.star');
  const starCount = pct >= 100 ? 3 : pct >= 60 ? 2 : 1;
  stars.forEach((s, i) => {
    s.textContent = i < starCount ? '⭐' : '☆';
    s.style.animation = 'none';
    void s.offsetWidth;
    s.style.animation = `starPop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) ${0.3 + i * 0.2}s forwards`;
  });

  showScreen('result-screen');
  playVictory();

  if (pct >= 75) {
    setTimeout(launchConfetti, 300);
  }
}

// ============ CONFETTI ============
function launchConfetti() {
  const container = $('confetti-container');
  container.innerHTML = '';
  const colors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#A855F7', '#3B82F6', '#10B981', '#F59E0B'];

  for (let i = 0; i < 80; i++) {
    const conf = document.createElement('div');
    conf.className = 'confetti';
    conf.style.left = Math.random() * 100 + 'vw';
    conf.style.background = colors[Math.floor(Math.random() * colors.length)];
    conf.style.width = (Math.random() * 8 + 6) + 'px';
    conf.style.height = (Math.random() * 10 + 8) + 'px';
    conf.style.animationDuration = (Math.random() * 2 + 2) + 's';
    conf.style.animationDelay = Math.random() * 1.5 + 's';
    conf.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    container.appendChild(conf);
  }

  setTimeout(() => { container.innerHTML = ''; }, 5000);
}

// ============ CELEBRATION EMOJI ============
function spawnCelebration(btn) {
  const emojis = ['⭐', '🎉', '✨', '🌟', '💫', '🎊', '🏆', '🎈'];
  const emoji = emojis[Math.floor(Math.random() * emojis.length)];
  const rect = btn.getBoundingClientRect();

  const el = document.createElement('div');
  el.className = 'celebration-emoji';
  el.textContent = emoji;
  el.style.left = rect.left + rect.width / 2 + 'px';
  el.style.top = rect.top + 'px';
  document.body.appendChild(el);

  setTimeout(() => el.remove(), 1500);
}

// ============ FLOATING SHAPES ============
function addFloatingShapes() {
  const shapes = ['⭐', '🌟', '💫', '✨', '🎈', '🎊'];
  const container = document.querySelector('.floating-shapes');
  shapes.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'floating-shape';
    el.textContent = s;
    el.style.left = (10 + i * 15) + '%';
    el.style.top = (10 + Math.random() * 80) + '%';
    el.style.animationDelay = (i * 1.2) + 's';
    el.style.animationDuration = (6 + Math.random() * 4) + 's';
    el.style.fontSize = (1.5 + Math.random() * 2) + 'rem';
    container.appendChild(el);
  });
}

// ============ SOUND TOGGLE ============
function toggleSound() {
  GameState.soundEnabled = !GameState.soundEnabled;
  $('sound-btn').textContent = GameState.soundEnabled ? '🔊 Sound On' : '🔇 Sound Off';
  playClick();
}

// ============ EVENT LISTENERS ============
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  addFloatingShapes();
  buildHomeScreen();

  // Back button
  $('btn-back').addEventListener('click', () => {
    playClick();
    buildHomeScreen();
    showScreen('home-screen');
  });

  // Next button
  $('btn-next').addEventListener('click', nextQuestion);

  // Result buttons
  $('btn-play-again').addEventListener('click', () => {
    playClick();
    startCategory(GameState.currentCategory);
  });

  $('btn-home').addEventListener('click', () => {
    playClick();
    buildHomeScreen();
    showScreen('home-screen');
  });

  // Sound toggle
  $('sound-btn').addEventListener('click', toggleSound);

  // Mascot
  $('mascot').addEventListener('click', () => {
    const emojis = ['🎉', '⭐', '🎊', '💫', '🌟'];
    $('mascot').textContent = emojis[Math.floor(Math.random() * emojis.length)];
    playTone(880, 0.2, 'sine', 0.2);
    setTimeout(() => { $('mascot').textContent = '🦊'; }, 1000);
  });

  // Show home
  showScreen('home-screen');
});
