/* =========================================================
   LIGHTNING ROUND — quiz logic
   - fetches live questions from the Open Trivia DB API
   - runs an interactive multiple-choice quiz with a countdown timer
   - tracks score / streak and shows a results summary
   ========================================================= */

(() => {
  "use strict";

  const QUESTION_COUNT = 10;
  const TIME_PER_QUESTION = 20; // seconds
  const TIMER_CIRCUMFERENCE = 100.5; // matches stroke-dasharray in CSS

  // ---- DOM refs ----
  const setupPanel = document.getElementById("setupPanel");
  const quizPanel = document.getElementById("quizPanel");
  const resultsPanel = document.getElementById("resultsPanel");

  const categorySelect = document.getElementById("categorySelect");
  const difficultySelect = document.getElementById("difficultySelect");
  const startBtn = document.getElementById("startBtn");
  const fetchStatus = document.getElementById("fetchStatus");

  const qCount = document.getElementById("qCount");
  const qCategory = document.getElementById("qCategory");
  const qText = document.getElementById("qText");
  const answersGrid = document.getElementById("answersGrid");
  const progressFill = document.getElementById("progressFill");
  const feedback = document.getElementById("feedback");
  const nextBtn = document.getElementById("nextBtn");
  const timerNum = document.getElementById("timerNum");
  const timerRing = document.getElementById("timerRing");

  const scoreValue = document.getElementById("scoreValue");
  const streakValue = document.getElementById("streakValue");

  const finalScore = document.getElementById("finalScore");
  const finalStreak = document.getElementById("finalStreak");
  const finalAccuracy = document.getElementById("finalAccuracy");
  const resultsTitle = document.getElementById("resultsTitle");
  const restartBtn = document.getElementById("restartBtn");

  // ---- state ----
  let questions = [];
  let currentIndex = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let timerId = null;
  let timeLeft = TIME_PER_QUESTION;
  let answerLocked = false;

  // Fallback question bank in case the API is unreachable (offline demo mode)
  const FALLBACK_QUESTIONS = [
    { category: "General Knowledge", question: "What is the capital of Australia?", correct_answer: "Canberra", incorrect_answers: ["Sydney", "Melbourne", "Perth"] },
    { category: "General Knowledge", question: "How many continents are there on Earth?", correct_answer: "7", incorrect_answers: ["5", "6", "8"] },
    { category: "Science", question: "What gas do plants primarily absorb for photosynthesis?", correct_answer: "Carbon dioxide", incorrect_answers: ["Oxygen", "Nitrogen", "Hydrogen"] },
    { category: "Science", question: "What is the chemical symbol for gold?", correct_answer: "Au", incorrect_answers: ["Ag", "Gd", "Go"] },
    { category: "History", question: "In which year did World War II end?", correct_answer: "1945", incorrect_answers: ["1939", "1942", "1950"] },
    { category: "Geography", question: "Which is the longest river in the world?", correct_answer: "The Nile", incorrect_answers: ["The Amazon", "The Yangtze", "The Mississippi"] },
    { category: "Film", question: "Who directed the movie 'Jaws'?", correct_answer: "Steven Spielberg", incorrect_answers: ["George Lucas", "Martin Scorsese", "James Cameron"] },
    { category: "Music", question: "How many strings does a standard guitar have?", correct_answer: "6", incorrect_answers: ["4", "5", "7"] },
    { category: "Sports", question: "How many players are on a standard football (soccer) team on the field?", correct_answer: "11", incorrect_answers: ["9", "10", "12"] },
    { category: "Computers", question: "What does 'HTML' stand for?", correct_answer: "HyperText Markup Language", incorrect_answers: ["HighText Machine Language", "HyperTransfer Markup Language", "Home Tool Markup Language"] }
  ];

  // ---- helpers ----

  // OpenTDB returns HTML-encoded text (e.g. &quot;) — decode it for display
  function decodeHTML(str) {
    const el = document.createElement("textarea");
    el.innerHTML = str;
    return el.value;
  }

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function setFetchStatus(msg, isError = false) {
    fetchStatus.textContent = msg;
    fetchStatus.classList.toggle("is-error", isError);
  }

  // ---- fetch questions from the API ----
  async function fetchQuestions(category, difficulty) {
    const url = `https://opentdb.com/api.php?amount=${QUESTION_COUNT}&category=${category}&difficulty=${difficulty}&type=multiple`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Network response was not ok");
    const data = await response.json();
    if (data.response_code !== 0 || !data.results || data.results.length === 0) {
      throw new Error("No questions returned");
    }
    return data.results.map(q => ({
      category: decodeHTML(q.category),
      question: decodeHTML(q.question),
      correct_answer: decodeHTML(q.correct_answer),
      incorrect_answers: q.incorrect_answers.map(decodeHTML)
    }));
  }

  async function startRound() {
    startBtn.disabled = true;
    setFetchStatus("Fetching questions from the API…");

    const category = categorySelect.value;
    const difficulty = difficultySelect.value;

    try {
      questions = await fetchQuestions(category, difficulty);
      setFetchStatus("");
    } catch (err) {
      console.warn("API fetch failed, using offline question bank:", err);
      setFetchStatus("Couldn't reach the trivia API — playing with offline questions instead.", true);
      questions = shuffle(FALLBACK_QUESTIONS).slice(0, QUESTION_COUNT);
    }

    startBtn.disabled = false;
    currentIndex = 0;
    score = 0;
    streak = 0;
    bestStreak = 0;
    updateScoreboard();

    setupPanel.classList.add("hidden");
    resultsPanel.classList.add("hidden");
    quizPanel.classList.remove("hidden");

    renderQuestion();
  }

  function updateScoreboard() {
    scoreValue.textContent = String(score).padStart(3, "0");
    streakValue.textContent = String(streak);
  }

  function renderQuestion() {
    answerLocked = false;
    const q = questions[currentIndex];

    qCount.textContent = `Question ${currentIndex + 1} / ${questions.length}`;
    qCategory.textContent = q.category;
    qText.textContent = q.question;
    progressFill.style.width = `${((currentIndex) / questions.length) * 100}%`;

    feedback.textContent = "\u00A0";
    feedback.className = "feedback";
    nextBtn.classList.add("hidden");

    const options = shuffle([q.correct_answer, ...q.incorrect_answers]);
    const letters = ["A", "B", "C", "D"];

    answersGrid.innerHTML = "";
    options.forEach((option, i) => {
      const btn = document.createElement("button");
      btn.className = "answer-btn";
      btn.innerHTML = `<span class="letter">${letters[i]}</span><span>${option}</span>`;
      btn.addEventListener("click", () => handleAnswer(btn, option, q.correct_answer));
      answersGrid.appendChild(btn);
    });

    startTimer();
  }

  function startTimer() {
    clearInterval(timerId);
    timeLeft = TIME_PER_QUESTION;
    timerNum.textContent = timeLeft;
    timerRing.style.stroke = "var(--teal)";
    timerRing.style.strokeDashoffset = 0;

    timerId = setInterval(() => {
      timeLeft -= 1;
      timerNum.textContent = timeLeft;
      const offset = TIMER_CIRCUMFERENCE * (1 - timeLeft / TIME_PER_QUESTION);
      timerRing.style.strokeDashoffset = offset;

      if (timeLeft <= 5) {
        timerRing.style.stroke = "var(--coral)";
      }

      if (timeLeft <= 0) {
        clearInterval(timerId);
        handleTimeout();
      }
    }, 1000);
  }

  function handleTimeout() {
    if (answerLocked) return;
    answerLocked = true;
    streak = 0;
    updateScoreboard();

    feedback.textContent = "Time's up!";
    feedback.classList.add("bad");

    const q = questions[currentIndex];
    [...answersGrid.children].forEach(btn => {
      btn.disabled = true;
      const label = btn.querySelector("span:last-child").textContent;
      if (label === q.correct_answer) btn.classList.add("correct");
      else btn.classList.add("dim");
    });

    nextBtn.classList.remove("hidden");
    nextBtn.focus();
  }

  function handleAnswer(selectedBtn, selectedAnswer, correctAnswer) {
    if (answerLocked) return;
    answerLocked = true;
    clearInterval(timerId);

    const isCorrect = selectedAnswer === correctAnswer;

    [...answersGrid.children].forEach(btn => {
      btn.disabled = true;
      const label = btn.querySelector("span:last-child").textContent;
      if (label === correctAnswer) {
        btn.classList.add("correct");
      } else if (btn === selectedBtn) {
        btn.classList.add("incorrect");
      } else {
        btn.classList.add("dim");
      }
    });

    if (isCorrect) {
      score += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      feedback.textContent = "Correct!";
      feedback.classList.add("good");
    } else {
      streak = 0;
      feedback.textContent = `Not quite — the answer was "${correctAnswer}".`;
      feedback.classList.add("bad");
    }

    updateScoreboard();
    nextBtn.classList.remove("hidden");
    nextBtn.focus();
  }

  function nextQuestion() {
    currentIndex += 1;
    if (currentIndex >= questions.length) {
      finishRound();
    } else {
      renderQuestion();
    }
  }

  function finishRound() {
    clearInterval(timerId);
    progressFill.style.width = "100%";
    quizPanel.classList.add("hidden");
    resultsPanel.classList.remove("hidden");

    const accuracy = Math.round((score / questions.length) * 100);
    finalScore.textContent = String(score);
    finalStreak.textContent = String(bestStreak);
    finalAccuracy.textContent = `${accuracy}%`;

    if (accuracy === 100) resultsTitle.textContent = "Flawless round!";
    else if (accuracy >= 70) resultsTitle.textContent = "Nicely played.";
    else if (accuracy >= 40) resultsTitle.textContent = "Solid effort.";
    else resultsTitle.textContent = "Room to grow — run it back?";
  }

  function resetToSetup() {
    resultsPanel.classList.add("hidden");
    setupPanel.classList.remove("hidden");
  }

  // ---- events ----
  startBtn.addEventListener("click", startRound);
  nextBtn.addEventListener("click", nextQuestion);
  restartBtn.addEventListener("click", resetToSetup);

})();