// ─────────────────────────────────────────────────────────────
// LETTER DATA
// phonetic  = display text in choice buttons
// audioFile = pre-recorded MP3 in sounds/
// ─────────────────────────────────────────────────────────────
const LETTERS = [
  { id: 'A', phonetic: 'ah',   audioFile: 'a.mp3'  },
  { id: 'B', phonetic: 'buh',  audioFile: 'b.mp3'  },
  { id: 'C', phonetic: 'kuh',  audioFile: 'ck.mp3' },
  { id: 'D', phonetic: 'duh',  audioFile: 'd.mp3'  },
  { id: 'E', phonetic: 'eh',   audioFile: 'e.mp3'  },
  { id: 'F', phonetic: 'fuh',  audioFile: 'f.mp3'  },
  { id: 'G', phonetic: 'guh',  audioFile: 'g.mp3'  },
  { id: 'H', phonetic: 'huh',  audioFile: 'h.mp3'  },
  { id: 'I', phonetic: 'ih',   audioFile: 'i.mp3'  },
  { id: 'J', phonetic: 'juh',  audioFile: 'j.mp3'  },
  { id: 'K', phonetic: 'kuh',  audioFile: 'ck.mp3' },
  { id: 'L', phonetic: 'luh',  audioFile: 'l.mp3'  },
  { id: 'M', phonetic: 'muh',  audioFile: 'm.mp3'  },
  { id: 'N', phonetic: 'nuh',  audioFile: 'n.mp3'  },
  { id: 'O', phonetic: 'oh',   audioFile: 'o.mp3'  },
  { id: 'P', phonetic: 'puh',  audioFile: 'p.mp3'  },
  { id: 'Q', phonetic: 'kwuh', audioFile: 'qu.mp3' },
  { id: 'R', phonetic: 'ruh',  audioFile: 'r.mp3'  },
  { id: 'S', phonetic: 'suh',  audioFile: 's.mp3'  },
  { id: 'T', phonetic: 'tuh',  audioFile: 't.mp3'  },
  { id: 'U', phonetic: 'uh',   audioFile: 'u.mp3'  },
  { id: 'V', phonetic: 'vuh',  audioFile: 'v.mp3'  },
  { id: 'W', phonetic: 'wuh',  audioFile: 'w.mp3'  },
  { id: 'X', phonetic: 'ks',   audioFile: 'x.mp3'  },
  { id: 'Y', phonetic: 'yuh',  audioFile: 'y.mp3'  },
  { id: 'Z', phonetic: 'zuh',  audioFile: 'z.mp3'  },
];

// ─────────────────────────────────────────────────────────────
// AUDIO
// ─────────────────────────────────────────────────────────────
let currentAudio = null;

function playSound(filename) {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
  }
  const audio = new Audio(`sounds/${filename}`);
  currentAudio = audio;
  audio.play().catch(() => {});
  return audio;
}

function playLetter(letter) { playSound(letter.audioFile); }
function playCorrect()      { playSound('correct.mp3'); }
function playWrong()        { playSound('incorrect.mp3'); }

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

// quality: 5 = first try, 3 = one retry, 1 = two+ retries
function updateCard(letterId, quality) {
  const cards = loadCards();
  const card  = cards[letterId] || defaultCard(letterId);

  if (quality >= 3) {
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
    card.easeFactor + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)
  );
  card.dueDate    = Date.now() + card.interval * 24 * 60 * 60 * 1000;
  card.introduced = true;
  cards[letterId] = card;
  saveCards(cards);
}

// ─────────────────────────────────────────────────────────────
// SESSION  (active pool of 4 letters)
// ─────────────────────────────────────────────────────────────
const ACTIVE_POOL_SIZE  = 4;   // max letters in play at once
const GRADUATE_INTERVAL = 6;   // days — letter "graduates" after 2 correct answers

function getSessionCards() {
  const cards = loadCards();
  const now   = Date.now();

  // Letters currently being learned (introduced but not yet graduated)
  const active = LETTERS.filter(l => {
    const c = cards[l.id];
    return c?.introduced && c.interval < GRADUATE_INTERVAL;
  });

  // Fill empty slots with new letters (in alphabet order)
  const slots    = Math.max(0, ACTIVE_POOL_SIZE - active.length);
  const newOnes  = LETTERS.filter(l => !cards[l.id]?.introduced).slice(0, slots);
  const pool     = [...active, ...newOnes];

  // Cards due today or newly introduced
  const due = pool.filter(l => {
    const c = cards[l.id];
    return !c?.introduced || c.dueDate <= now;
  });

  // If nothing is due, fall back to the full active pool for extra practice
  return shuffle(due.length > 0 ? due : pool);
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
let wrongAttempts   = 0;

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
  wrongAttempts   = 0;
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
  icon.addEventListener('click', () => playLetter(target));
  card.appendChild(icon);
  container.appendChild(card);

  // Auto-play after a short delay
  setTimeout(() => playLetter(target), 400);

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
    btn.className  = 'choice-btn';
    btn.dataset.id = letter.id;
    btn.textContent = showPhonetic ? letter.phonetic : letter.id;
    btn.addEventListener('click', () => {
      if (answered) return;
      handleAnswer(btn, letter.id === target.id);
    });

    if (showPhonetic) {
      // Wrap button + standalone speaker in a container
      const wrap = document.createElement('div');
      wrap.className = 'choice-wrap';

      const speaker = document.createElement('button');
      speaker.className   = 'speaker-btn';
      speaker.textContent = '🔊';
      speaker.title       = 'Hear this sound';
      speaker.addEventListener('click', () => playLetter(letter));

      wrap.appendChild(btn);
      wrap.appendChild(speaker);
      grid.appendChild(wrap);
    } else {
      grid.appendChild(btn);
    }
  });

  return grid;
}

// ─────────────────────────────────────────────────────────────
// ANSWER HANDLING
// ─────────────────────────────────────────────────────────────
function handleAnswer(btn, correct) {
  if (correct) {
    answered = true;
    document.querySelectorAll('.choice-btn, .speaker-btn').forEach(b => { b.disabled = true; });
    btn.classList.add('correct');
    playCorrect();
    showFeedbackBadge('🌟');

    // quality: 5 = no mistakes, 3 = one mistake, 1 = two+ mistakes
    const quality = wrongAttempts === 0 ? 5 : wrongAttempts === 1 ? 3 : 1;
    updateCard(currentQuestion.target.id, quality);

    sessionStars++;
    totalStars++;
    localStorage.setItem('total_stars', totalStars);
    if (wrongAttempts === 0) streak++;
    updateHeader();

    if (wrongAttempts === 0 && streak % 5 === 0 && streak > 0) {
      showOverlay('🌟', '🎉 Amazing! 🎉', `${streak} in a row!`);
      setTimeout(nextQuestion, 2600);
    } else {
      setTimeout(nextQuestion, 1100);
    }
  } else {
    // Disable only this button — keep others active for retry
    btn.disabled = true;
    btn.classList.add('wrong');
    playWrong();
    showFeedbackBadge('🙈');

    if (wrongAttempts === 0) {
      streak = 0;
      updateHeader();
    }
    wrongAttempts++;
  }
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
function showFeedbackBadge(emoji) {
  const badge = document.createElement('div');
  badge.className   = 'feedback-badge';
  badge.textContent = emoji;
  document.body.appendChild(badge);
  setTimeout(() => badge.remove(), 700);
}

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
window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('reset-btn').addEventListener('click', () => {
    if (confirm('Reset all progress and stars?')) {
      localStorage.clear();
      init();
    }
  });
  init();
});
