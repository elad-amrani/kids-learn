// ─────────────────────────────────────────────────────────────
// LETTER DATA
// phonetic = display text in choice buttons
// speakAs  = text fed to TTS to produce the phoneme sound
// ─────────────────────────────────────────────────────────────
const LETTERS = [
  { id: 'A', phonetic: 'ah',   speakAs: 'aah'   },
  { id: 'B', phonetic: 'buh',  speakAs: 'buh'   },
  { id: 'C', phonetic: 'kuh',  speakAs: 'kuh'   },
  { id: 'D', phonetic: 'duh',  speakAs: 'duh'   },
  { id: 'E', phonetic: 'eh',   speakAs: 'eh'    },
  { id: 'F', phonetic: 'fff',  speakAs: 'ffuh'  },
  { id: 'G', phonetic: 'guh',  speakAs: 'guh'   },
  { id: 'H', phonetic: 'huh',  speakAs: 'huh'   },
  { id: 'I', phonetic: 'ih',   speakAs: 'ih'    },
  { id: 'J', phonetic: 'juh',  speakAs: 'juh'   },
  { id: 'K', phonetic: 'kuh',  speakAs: 'kuh'   },
  { id: 'L', phonetic: 'luh',  speakAs: 'luh'   },
  { id: 'M', phonetic: 'muh',  speakAs: 'muh'   },
  { id: 'N', phonetic: 'nuh',  speakAs: 'nuh'   },
  { id: 'O', phonetic: 'oh',   speakAs: 'oh'    },
  { id: 'P', phonetic: 'puh',  speakAs: 'puh'   },
  { id: 'Q', phonetic: 'kwuh', speakAs: 'kwuh'  },
  { id: 'R', phonetic: 'ruh',  speakAs: 'ruh'   },
  { id: 'S', phonetic: 'sss',  speakAs: 'sss'   },
  { id: 'T', phonetic: 'tuh',  speakAs: 'tuh'   },
  { id: 'U', phonetic: 'uh',   speakAs: 'uh'    },
  { id: 'V', phonetic: 'vuh',  speakAs: 'vuh'   },
  { id: 'W', phonetic: 'wuh',  speakAs: 'wuh'   },
  { id: 'X', phonetic: 'ks',   speakAs: 'ks'    },
  { id: 'Y', phonetic: 'yuh',  speakAs: 'yuh'   },
  { id: 'Z', phonetic: 'zzz',  speakAs: 'zzz'   },
];

// ─────────────────────────────────────────────────────────────
// SPEECH
// ─────────────────────────────────────────────────────────────
function speak(text, rate = 0.75) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate  = rate;
  utt.pitch = 1.1;
  window.speechSynthesis.speak(utt);
}

// ─────────────────────────────────────────────────────────────
// SPACED REPETITION  (simplified SM-2)
// ─────────────────────────────────────────────────────────────
const STORAGE_KEY = 'kids_learn_cards_v1';

function loadCards() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
}

function saveCards(cards) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
}

function defaultCard(id) {
  return { id, interval: 0, easeFactor: 2.5, repetitions: 0, dueDate: 0, introduced: false };
}

function updateCard(letterId, correct) {
  const cards = loadCards();
  const card  = cards[letterId] || defaultCard(letterId);
  const q     = correct ? 5 : 1;

  if (q >= 3) {
    if      (card.repetitions === 0) card.interval = 1;
    else if (card.repetitions === 1) card.interval = 6;
    else                             card.interval = Math.round(card.interval * card.easeFactor);
    card.repetitions++;
  } else {
    card.repetitions = 0;
    card.interval    = 1;
  }

  card.easeFactor = Math.max(
    1.3,
    card.easeFactor + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)
  );
  card.dueDate    = Date.now() + card.interval * 24 * 60 * 60 * 1000;
  card.introduced = true;
  cards[letterId] = card;
  saveCards(cards);
}

// ─────────────────────────────────────────────────────────────
// SESSION  (due reviews + new introductions)
// ─────────────────────────────────────────────────────────────
const NEW_PER_SESSION = 4;   // new letters to introduce per session
const MAX_SESSION     = 12;  // cap total cards per session

function getSessionCards() {
  const cards = loadCards();
  const now   = Date.now();

  const due = LETTERS.filter(l => {
    const c = cards[l.id];
    return c?.introduced && c.dueDate <= now;
  }).sort((a, b) => cards[a.id].dueDate - cards[b.id].dueDate);

  const fresh = LETTERS.filter(l => !cards[l.id]?.introduced);

  const session = [...due, ...fresh.slice(0, NEW_PER_SESSION)];
  return shuffle(session).slice(0, MAX_SESSION);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─────────────────────────────────────────────────────────────
// QUESTION GENERATION
// ─────────────────────────────────────────────────────────────
function generateQuestion(target) {
  const mode = Math.random() < 0.5 ? 'letter-to-sound' : 'sound-to-letter';
  const distractors = shuffle(LETTERS.filter(l => l.id !== target.id)).slice(0, 3);
  const choices     = shuffle([...distractors, target]);
  return { mode, target, choices };
}

// ─────────────────────────────────────────────────────────────
// APP STATE
// ─────────────────────────────────────────────────────────────
let sessionCards    = [];
let currentIndex    = 0;
let currentQuestion = null;
let sessionStars    = 0;
let streak          = 0;
let answered        = false;
let totalStars      = 0;

// ─────────────────────────────────────────────────────────────
// INIT / NEXT
// ─────────────────────────────────────────────────────────────
function init() {
  totalStars   = parseInt(localStorage.getItem('total_stars') || '0');
  sessionStars = 0;
  streak       = 0;
  sessionCards = getSessionCards();
  currentIndex = 0;

  if (sessionCards.length === 0) {
    renderAllCaughtUp();
    return;
  }
  renderQuestion();
}

function nextQuestion() {
  currentIndex++;
  if (currentIndex >= sessionCards.length) {
    renderSessionComplete();
    return;
  }
  renderQuestion();
}

// ─────────────────────────────────────────────────────────────
// RENDER QUESTION
// ─────────────────────────────────────────────────────────────
function renderQuestion() {
  answered        = false;
  const target    = sessionCards[currentIndex];
  currentQuestion = generateQuestion(target);

  const area = document.getElementById('quiz-area');
  area.innerHTML = '';
  updateHeader();

  if (currentQuestion.mode === 'letter-to-sound') {
    renderLetterToSound(area);
  } else {
    renderSoundToLetter(area);
  }
}

function renderLetterToSound(container) {
  const { target, choices } = currentQuestion;

  container.appendChild(makeInstruction('What sound does this letter make?'));

  const card = document.createElement('div');
  card.className = 'question-card';
  const big = document.createElement('div');
  big.className  = 'big-letter';
  big.textContent = target.id;
  card.appendChild(big);
  container.appendChild(card);

  container.appendChild(makeChoices(choices, target, /* showPhonetic */ true));
}

function renderSoundToLetter(container) {
  const { target, choices } = currentQuestion;

  container.appendChild(makeInstruction('Which letter makes this sound?'));

  const card    = document.createElement('div');
  card.className = 'question-card';
  const icon    = document.createElement('div');
  icon.className  = 'sound-icon';
  icon.textContent = '🔊';
  icon.title      = 'Tap to hear again';
  icon.addEventListener('click', () => speak(target.speakAs));
  card.appendChild(icon);
  container.appendChild(card);

  // Auto-play after a short delay
  setTimeout(() => speak(target.speakAs), 400);

  container.appendChild(makeChoices(choices, target, /* showPhonetic */ false));
}

// ─────────────────────────────────────────────────────────────
// UI HELPERS
// ─────────────────────────────────────────────────────────────
function makeInstruction(text) {
  const el = document.createElement('div');
  el.className   = 'instruction';
  el.textContent = text;
  return el;
}

function makeChoices(choices, target, showPhonetic) {
  const grid = document.createElement('div');
  grid.className = 'choices';

  choices.forEach(letter => {
    const btn = document.createElement('button');
    btn.className    = 'choice-btn';
    btn.textContent  = showPhonetic ? letter.phonetic : letter.id;
    btn.dataset.id   = letter.id;

    btn.addEventListener('click', () => {
      if (answered) return;

      // In letter-to-sound mode, play the tapped sound
      if (showPhonetic) speak(letter.speakAs);

      handleAnswer(btn, letter.id === target.id);
    });

    grid.appendChild(btn);
  });

  return grid;
}

// ─────────────────────────────────────────────────────────────
// ANSWER HANDLING
// ─────────────────────────────────────────────────────────────
function handleAnswer(btn, correct) {
  answered = true;

  // Disable all buttons
  document.querySelectorAll('.choice-btn').forEach(b => { b.disabled = true; });

  if (correct) {
    btn.classList.add('correct');
    streak++;
    sessionStars++;
    totalStars++;
    localStorage.setItem('total_stars', totalStars);
    updateHeader();

    if (streak > 0 && streak % 5 === 0) {
      showOverlay('🌟', '🎉 Amazing! 🎉', `${streak} in a row!`);
      setTimeout(nextQuestion, 2600);
    } else {
      setTimeout(nextQuestion, 1100);
    }
  } else {
    btn.classList.add('wrong');
    streak = 0;
    updateHeader();

    // Reveal the correct answer
    document.querySelectorAll('.choice-btn').forEach(b => {
      if (b.dataset.id === currentQuestion.target.id) b.classList.add('correct');
    });

    setTimeout(nextQuestion, 1900);
  }

  updateCard(currentQuestion.target.id, correct);
}

// ─────────────────────────────────────────────────────────────
// HEADER
// ─────────────────────────────────────────────────────────────
function updateHeader() {
  document.getElementById('star-count').textContent    = totalStars;
  document.getElementById('streak-count').textContent  = streak;
  document.getElementById('session-progress').textContent =
    `${Math.min(currentIndex + 1, sessionCards.length)} / ${sessionCards.length}`;
}

// ─────────────────────────────────────────────────────────────
// OVERLAY
// ─────────────────────────────────────────────────────────────
function showOverlay(emoji, title, sub) {
  const overlay = document.getElementById('overlay');
  overlay.innerHTML = `
    <div class="overlay-emoji">${emoji}</div>
    <div class="overlay-title">${title}</div>
    <div class="overlay-sub">${sub}</div>
  `;
  overlay.classList.remove('hidden');
  setTimeout(() => overlay.classList.add('hidden'), 2200);
}

// ─────────────────────────────────────────────────────────────
// END SCREENS
// ─────────────────────────────────────────────────────────────
function renderSessionComplete() {
  const area = document.getElementById('quiz-area');
  const emoji = sessionStars === sessionCards.length ? '🏆' : '🎊';
  area.innerHTML = `
    <div class="complete-screen">
      <h1>${emoji} Great job! ${emoji}</h1>
      <p>You got <strong>${sessionStars}</strong> out of <strong>${sessionCards.length}</strong> right!</p>
      <p>Total stars: ⭐ ${totalStars}</p>
      <button class="play-again-btn" id="play-again">Play Again! 🚀</button>
    </div>
  `;
  document.getElementById('play-again').addEventListener('click', init);
}

function renderAllCaughtUp() {
  const area = document.getElementById('quiz-area');
  area.innerHTML = `
    <div class="complete-screen">
      <h1>🌈 All caught up!</h1>
      <p>Come back tomorrow for more practice.</p>
      <p>Total stars: ⭐ ${totalStars}</p>
      <button class="play-again-btn" id="play-again">Play Again! 🚀</button>
    </div>
  `;
  document.getElementById('play-again').addEventListener('click', init);
}

// ─────────────────────────────────────────────────────────────
// START
// ─────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', init);
