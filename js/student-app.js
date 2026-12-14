import { watchAuth, loginUser, registerStudent, logoutUser } from "./auth.js";
import {
  getGrades,
  getUnits,
  getLessons,
  getLessonQuestions,
  getLessonQuizzes
} from "./db-service.js";
import { renderMath } from "./docx-math.js";

const els = {
  statusBox: document.getElementById("statusBox"),
  authSection: document.getElementById("authSection"),
  pendingSection: document.getElementById("pendingSection"),
  learningSection: document.getElementById("learningSection"),
  studentBadge: document.getElementById("studentBadge"),
  adminLink: document.getElementById("adminLink"),
  logoutBtn: document.getElementById("logoutBtn"),
  loginEmail: document.getElementById("loginEmail"),
  loginPassword: document.getElementById("loginPassword"),
  loginBtn: document.getElementById("loginBtn"),
  regName: document.getElementById("regName"),
  regGrade: document.getElementById("regGrade"),
  regEmail: document.getElementById("regEmail"),
  regPassword: document.getElementById("regPassword"),
  registerBtn: document.getElementById("registerBtn"),
  gradeSelect: document.getElementById("gradeSelect"),
  unitSelect: document.getElementById("unitSelect"),
  lessonSelect: document.getElementById("lessonSelect"),
  lessonViewer: document.getElementById("lessonViewer"),
  lessonTitle: document.getElementById("lessonTitle"),
  lessonBookBadge: document.getElementById("lessonBookBadge"),
  lessonExplanation: document.getElementById("lessonExplanation"),
  lessonExamples: document.getElementById("lessonExamples"),
  lessonExercises: document.getElementById("lessonExercises"),
  quizSection: document.getElementById("quizSection"),
  quizList: document.getElementById("quizList"),
  quizRunner: document.getElementById("quizRunner")
};

let currentLessons = [];

function isSolutionStartText(txt = "") {
  const clean = txt.replace(/\s+/g, " ").trim();
  return /^(الحل\s*:|الحل\b|الجواب\s*:|الجواب\b|حل التمرين\s*:?|Solution\s*:?)/i.test(clean);
}

function isNewExerciseStartText(txt = "") {
  const clean = txt.replace(/\s+/g, " ").trim();
  return /^(تمرين\s*\d+|تدريب\s*\d+|مسألة\s*\d+|سؤال\s*\d+|Exercise\s*\d+)/i.test(clean);
}

function parseExercisesWithSolutions(exercisesHtml = "") {
  const raw = (exercisesHtml || "").trim();
  if (!raw) return [];

  const temp = document.createElement("div");
  temp.innerHTML = raw;

  const blocks = [...temp.children];
  const sourceNodes = blocks.length
    ? blocks
    : raw
        .split(/\n{2,}/)
        .map((chunk) => {
          const p = document.createElement("p");
          p.innerHTML = chunk.trim();
          return p;
        })
        .filter((p) => p.textContent.trim());

  const exercises = [];
  let currentEx = null;
  let inSolution = false;

  function ensureExercise() {
    if (!currentEx) {
      currentEx = { questionHtml: "", solutionHtml: "" };
      exercises.push(currentEx);
      inSolution = false;
    }
  }

  for (const node of sourceNodes) {
    const text = (node.textContent || "").trim();
    if (!text && !node.querySelector("img, svg, mjx-container, .math-eq-inline, .math-eq-inline-block")) {
      continue;
    }

    if (isNewExerciseStartText(text) && currentEx && (currentEx.questionHtml || currentEx.solutionHtml)) {
      currentEx = { questionHtml: "", solutionHtml: "" };
      exercises.push(currentEx);
      inSolution = false;
    }

    ensureExercise();

    if (isSolutionStartText(text)) {
      inSolution = true;
    }

    const outer = node.outerHTML || `<p>${node.innerHTML}</p>`;
    if (inSolution) {
      currentEx.solutionHtml += outer;
    } else {
      currentEx.questionHtml += outer;
    }
  }

  return exercises.filter((ex) => ex.questionHtml.trim() || ex.solutionHtml.trim());
}

async function renderInteractiveExercises(exercisesHtml = "") {
  if (!els.lessonExercises) return;
  const exercises = parseExercisesWithSolutions(exercisesHtml);

  if (!exercises.length) {
    els.lessonExercises.innerHTML = "<p>لا توجد تمارين مضافة لهذا الدرس بعد.</p>";
    return;
  }

  els.lessonExercises.innerHTML = `
    <div class="exercises-toolbar">
      <button type="button" id="toggleAllSolutionsBtn" class="btn btn-sm btn-accent">إظهار جميع الحلول</button>
    </div>
    ${exercises
      .map((ex, idx) => {
        const hasSolution = Boolean(ex.solutionHtml.trim());
        const solContent = hasSolution
          ? ex.solutionHtml
          : `<p>لا يوجد حل منفصل مضاف لهذا التمرين، راجع الشرح أو الأمثلة المحلولة.</p>`;

        return `
          <div class="exercise-card" data-ex-index="${idx}">
            <div class="exercise-question">
              <span class="badge">تمرين ${idx + 1}</span>
              <div class="exercise-question-body">${ex.questionHtml || "<p>تمرين</p>"}</div>
            </div>
            <button type="button" class="btn btn-sm toggle-solution-btn" data-target="sol_${idx}" aria-expanded="false">
              إظهار الحل
            </button>
            <div id="sol_${idx}" class="exercise-solution hidden">
              ${solContent}
            </div>
          </div>
        `;
      })
      .join("")}
  `;

  const toggleBtns = [...els.lessonExercises.querySelectorAll(".toggle-solution-btn")];
  const toggleAllBtn = document.getElementById("toggleAllSolutionsBtn");

  function syncToggleAllLabel() {
    if (!toggleAllBtn) return;
    const allOpen = toggleBtns.length > 0 && toggleBtns.every((b) => b.dataset.open === "true");
    toggleAllBtn.textContent = allOpen ? "إخفاء جميع الحلول" : "إظهار جميع الحلول";
  }

  for (const btn of toggleBtns) {
    btn.addEventListener("click", async () => {
      const targetId = btn.dataset.target;
      const solBox = document.getElementById(targetId);
      if (!solBox) return;

      const isOpen = btn.dataset.open === "true";
      if (isOpen) {
        solBox.classList.add("hidden");
        btn.dataset.open = "false";
        btn.setAttribute("aria-expanded", "false");
        btn.textContent = "إظهار الحل";
      } else {
        solBox.classList.remove("hidden");
        btn.dataset.open = "true";
        btn.setAttribute("aria-expanded", "true");
        btn.textContent = "إخفاء الحل";
        await renderMath(solBox);
      }
      syncToggleAllLabel();
    });
  }

  toggleAllBtn?.addEventListener("click", async () => {
    const shouldOpenAll = toggleAllBtn.textContent.includes("إظهار");
    for (const btn of toggleBtns) {
      const solBox = document.getElementById(btn.dataset.target);
      if (!solBox) continue;
      if (shouldOpenAll) {
        solBox.classList.remove("hidden");
        btn.dataset.open = "true";
        btn.setAttribute("aria-expanded", "true");
        btn.textContent = "إخفاء الحل";
      } else {
        solBox.classList.add("hidden");
        btn.dataset.open = "false";
        btn.setAttribute("aria-expanded", "false");
        btn.textContent = "إظهار الحل";
      }
    }
    if (shouldOpenAll) {
      await renderMath(els.lessonExercises);
    }
    syncToggleAllLabel();
  });
}

function ensureStudentBookSelector() {
  const bar = els.learningSection?.querySelector(".grid-3");
  if (!bar || document.getElementById("bookSelect")) return;

  bar.classList.remove("grid-3");
  bar.classList.add("grid-4");

  const bookDiv = document.createElement("div");
  bookDiv.innerHTML = `
    <label for="bookSelect">الكتاب</label>
    <select id="bookSelect">
      <option value="all">جميع الكتب (جبر وهندسة)</option>
      <option value="جبر">جبر</option>
      <option value="هندسة">هندسة</option>
    </select>
  `;
  const gradeParent = els.gradeSelect?.parentElement;
  if (gradeParent && gradeParent.nextSibling) {
    bar.insertBefore(bookDiv, gradeParent.nextSibling);
  } else {
    bar.appendChild(bookDiv);
  }

  document.getElementById("bookSelect").addEventListener("change", loadLessons);
}

function showStatus(msg, type = "info") {
  els.statusBox.textContent = msg;
  els.statusBox.className = `status-msg show ${type}`;
}

function clearStatus() {
  els.statusBox.className = "status-msg";
  els.statusBox.textContent = "";
}

els.loginBtn.addEventListener("click", async () => {
  clearStatus();
  try {
    await loginUser(els.loginEmail.value, els.loginPassword.value);
  } catch (err) {
    const code = err?.code || "unknown-error";
    showStatus(`تعذر تسجيل الدخول (${code}): تحقق من البريد وكلمة المرور.`, "error");
  }
});

els.registerBtn.addEventListener("click", async () => {
  clearStatus();
  try {
    await registerStudent(
      els.regName.value,
      els.regEmail.value,
      els.regPassword.value,
      els.regGrade.value
    );
    showStatus("تم إنشاء الحساب بنجاح وهو بانتظار موافقة الإدارة.", "info");
  } catch (err) {
    const code = err?.code || "unknown-error";
    showStatus(`تعذر إنشاء الحساب (${code}): تحقق من صحة البيانات المدخلة.`, "error");
  }
});

els.logoutBtn.addEventListener("click", async () => {
  await logoutUser();
  window.location.reload();
});

watchAuth(async (user, profile) => {
  if (!user) {
    els.authSection.classList.remove("hidden");
    els.pendingSection.classList.add("hidden");
    els.learningSection.classList.add("hidden");
    els.logoutBtn.classList.add("hidden");
    els.studentBadge.classList.add("hidden");
    return;
  }

  els.authSection.classList.add("hidden");
  els.logoutBtn.classList.remove("hidden");
  els.studentBadge.classList.remove("hidden");
  els.studentBadge.textContent = profile?.name || user.email;

  if (profile?.role === "admin") {
    els.adminLink.classList.remove("hidden");
  }

  if (profile?.role !== "admin" && !profile?.approved) {
    els.pendingSection.classList.remove("hidden");
    els.learningSection.classList.add("hidden");
    return;
  }

  els.pendingSection.classList.add("hidden");
  els.learningSection.classList.remove("hidden");
  ensureStudentBookSelector();
  await loadGrades(profile?.gradeId);
});

async function loadGrades(preferredGradeId = "") {
  try {
    const grades = await getGrades();
    els.gradeSelect.innerHTML = grades
      .map((g) => `<option value="${g.id}">${g.name}</option>`)
      .join("");
    if (preferredGradeId && grades.some((g) => g.id === preferredGradeId)) {
      els.gradeSelect.value = preferredGradeId;
    }
    await loadUnits();
  } catch (err) {
    showStatus(`تعذر تحميل الصفوف الدراسية (${err?.code || "error"}).`, "error");
  }
}

async function loadUnits() {
  const gradeId = els.gradeSelect.value;
  els.unitSelect.innerHTML = "";
  els.lessonSelect.innerHTML = "";
  els.lessonViewer.classList.add("hidden");
  els.quizSection.classList.add("hidden");
  if (!gradeId) return;

  const units = await getUnits(gradeId);
  els.unitSelect.innerHTML = units.length
    ? units.map((u) => `<option value="${u.id}">${u.title}</option>`).join("")
    : `<option value="">لا توجد وحدات بعد</option>`;

  await loadLessons();
}

async function loadLessons() {
  const gradeId = els.gradeSelect.value;
  const unitId = els.unitSelect.value;
  const selectedBook = document.getElementById("bookSelect")?.value || "all";

  els.lessonSelect.innerHTML = "";
  els.lessonViewer.classList.add("hidden");
  els.quizSection.classList.add("hidden");
  if (!gradeId || !unitId) return;

  const allLessons = await getLessons(gradeId, unitId);
  currentLessons =
    selectedBook === "all"
      ? allLessons
      : allLessons.filter((l) => (l.bookType || "جبر") === selectedBook);

  els.lessonSelect.innerHTML = currentLessons.length
    ? currentLessons.map((l) => `<option value="${l.id}">${l.title}</option>`).join("")
    : `<option value="">لا توجد دروس في هذا الكتاب بعد</option>`;

  await renderSelectedLesson();
}

async function renderSelectedLesson() {
  const gradeId = els.gradeSelect.value;
  const unitId = els.unitSelect.value;
  const lessonId = els.lessonSelect.value;
  els.quizRunner.classList.add("hidden");
  els.quizRunner.innerHTML = "";

  const lesson = currentLessons.find((l) => l.id === lessonId);
  if (!lesson) {
    els.lessonViewer.classList.add("hidden");
    els.quizSection.classList.add("hidden");
    return;
  }

  els.lessonViewer.classList.remove("hidden");
  els.lessonTitle.textContent = lesson.title;
  els.lessonBookBadge.textContent = lesson.bookType || "جبر";
  els.lessonExplanation.innerHTML = lesson.explanationHtml || "<p>لا يوجد شرح مضاف بعد.</p>";
  els.lessonExamples.innerHTML = lesson.examplesHtml || "<p>لا توجد أمثلة محلولة مضافة بعد.</p>";
  await renderInteractiveExercises(lesson.exercisesHtml || "");
  await renderMath(els.lessonViewer);

  const quizzes = await getLessonQuizzes(gradeId, unitId, lessonId);
  els.quizSection.classList.remove("hidden");
  els.quizList.innerHTML = quizzes.length
    ? quizzes
        .map(
          (q) => `
        <div class="list-item">
          <div>
            <strong>${q.title}</strong>
            <div class="badge">عدد الأسئلة: ${q.questionCount}</div>
          </div>
          <button class="btn btn-sm start-quiz-btn" data-quiz-id="${q.id}">بدء الاختبار</button>
        </div>`
        )
        .join("")
    : "<p>لا توجد اختبارات منشورة لهذا الدرس بعد.</p>";

  els.quizList.querySelectorAll(".start-quiz-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const quiz = quizzes.find((item) => item.id === btn.dataset.quizId);
      if (quiz) await startQuiz(gradeId, unitId, lessonId, quiz);
    });
  });
}

async function startQuiz(gradeId, unitId, lessonId, quiz) {
  const allQuestions = await getLessonQuestions(gradeId, unitId, lessonId);
  const pool = quiz.questionIds?.length
    ? allQuestions.filter((q) => quiz.questionIds.includes(q.id))
    : allQuestions;

  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, quiz.questionCount || shuffled.length);

  if (!selected.length) {
    els.quizRunner.classList.remove("hidden");
    els.quizRunner.innerHTML = "<p>لا توجد أسئلة كافية في بنك أسئلة هذا الدرس.</p>";
    return;
  }

  els.quizRunner.classList.remove("hidden");
  els.quizRunner.innerHTML =
    selected
      .map(
        (q, idx) => `
      <div class="list-item" style="display:block">
        <p><strong>س${idx + 1}:</strong> ${q.questionText}</p>
        ${(q.options || [])
          .map(
            (opt) => `
          <label style="font-weight:400">
            <input type="radio" name="q_${idx}" value="${opt}" style="width:auto;margin-left:6px" />
            ${opt}
          </label>`
          )
          .join("")}
      </div>`
      )
      .join("") + `<button id="submitQuizBtn" class="btn btn-accent">تسليم الاختبار</button><div id="quizResult" style="margin-top:12px"></div>`;

  await renderMath(els.quizRunner);

  document.getElementById("submitQuizBtn").addEventListener("click", () => {
    let score = 0;
    selected.forEach((q, idx) => {
      const chosen = els.quizRunner.querySelector(`input[name="q_${idx}"]:checked`)?.value;
      if (chosen && chosen.trim() === (q.correctAnswer || "").trim()) {
        score++;
      }
    });
    document.getElementById("quizResult").innerHTML =
      `<strong>نتيجتك: ${score} من ${selected.length}</strong>`;
  });
}

els.gradeSelect.addEventListener("change", loadUnits);
els.unitSelect.addEventListener("change", loadLessons);
els.lessonSelect.addEventListener("change", renderSelectedLesson);
