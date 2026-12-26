import { watchAuth, loginUser, registerStudent, logoutUser } from "./auth.js";
import {
  getGrades,
  getBooks,
  getUnits,
  getLessons,
  getLessonQuestions,
  getGradeExams,
  getExamQuestions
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
  breadcrumbBar: document.getElementById("breadcrumbBar"),
  grade9ModeBar: document.getElementById("grade9ModeBar"),
  modeLessonsBtn: document.getElementById("modeLessonsBtn"),
  modeExamsBtn: document.getElementById("modeExamsBtn"),
  curriculumSection: document.getElementById("curriculumSection"),
  grade9ExamsSection: document.getElementById("grade9ExamsSection"),
  examSelectStudent: document.getElementById("examSelectStudent"),
  examViewerContent: document.getElementById("examViewerContent"),
  startExamQuizBtn: document.getElementById("startExamQuizBtn"),
  examQuizRunner: document.getElementById("examQuizRunner"),
  gradeSelect: document.getElementById("gradeSelect"),
  bookSelect: document.getElementById("bookSelect"),
  unitSelect: document.getElementById("unitSelect"),
  lessonSelect: document.getElementById("lessonSelect"),
  lessonViewer: document.getElementById("lessonViewer"),
  lessonTitle: document.getElementById("lessonTitle"),
  lessonBookBadge: document.getElementById("lessonBookBadge"),
  goToQuizBtn: document.getElementById("goToQuizBtn"),
  lessonExplanation: document.getElementById("lessonExplanation"),
  backToUnitBtn: document.getElementById("backToUnitBtn"),
  prevLessonBtn: document.getElementById("prevLessonBtn"),
  nextLessonBtn: document.getElementById("nextLessonBtn"),
  quizSection: document.getElementById("quizSection"),
  quizHeading: document.getElementById("quizHeading"),
  backToLessonBtn: document.getElementById("backToLessonBtn"),
  quizRunner: document.getElementById("quizRunner")
};

let currentGrades = [];
let currentBooks = [];
let currentUnits = [];
let currentLessons = [];
let currentExams = [];
let activeQuizQuestions = [];
let activeExamQuizQuestions = [];
let currentUserProfile = null;

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapDocxContent(html = "", fallbackMsg = "") {
  const clean = String(html || "").trim();
  if (!clean) return `<p>${fallbackMsg}</p>`;
  if (clean.includes("math-rtl-doc")) return clean;
  return `<div class="math-rtl-doc" dir="rtl">${clean}</div>`;
}

function formatMathOptionHtml(opt = "") {
  const trimmed = String(opt || "").trim();
  if (!trimmed) return "";
  const looksLikePureMath =
    !trimmed.includes("$") &&
    /(\\frac|\\sqrt|\\sum|\\int|\^|_|\b(sin|cos|tan)\b)/i.test(trimmed);
  const renderedOpt = looksLikePureMath ? `$${trimmed}$` : trimmed;
  return `<span dir="auto">${escapeHtml(renderedOpt)}</span>`;
}

function updateBreadcrumb(lessonTitle = "") {
  if (!els.breadcrumbBar) return;
  const gName = currentGrades.find((g) => g.id === els.gradeSelect?.value)?.name || "الصف";
  const bObj = currentBooks.find((b) => b.id === els.bookSelect?.value);
  const bName = bObj?.title || (els.bookSelect?.value === "legacy_جبر" ? "جبر" : els.bookSelect?.value === "legacy_هندسة" ? "هندسة" : "الكتاب");
  const uName = currentUnits.find((u) => u.id === els.unitSelect?.value)?.title || "الوحدة";
  const lName = lessonTitle || currentLessons.find((l) => l.id === els.lessonSelect?.value)?.title || "الدرس";
  els.breadcrumbBar.textContent = `${gName} ← ${bName} ← ${uName} ← ${lName}`;
}

function showStatus(msg, type = "info") {
  if (!els.statusBox) return;
  els.statusBox.textContent = msg;
  els.statusBox.className = `status-msg show ${type}`;
}

function clearStatus() {
  if (!els.statusBox) return;
  els.statusBox.className = "status-msg";
  els.statusBox.textContent = "";
}

function syncGrade9ModeBar() {
  const isAdmin = currentUserProfile?.role === "admin";
  const isGrade9 = els.gradeSelect?.value === "grade_9" || (!isAdmin && currentUserProfile?.gradeId === "grade_9");
  els.grade9ModeBar?.classList.toggle("hidden", !isGrade9);
  if (!isGrade9) {
    els.curriculumSection?.classList.remove("hidden");
    els.grade9ExamsSection?.classList.add("hidden");
  }
}

els.modeLessonsBtn?.addEventListener("click", () => {
  els.curriculumSection?.classList.remove("hidden");
  els.grade9ExamsSection?.classList.add("hidden");
});

els.modeExamsBtn?.addEventListener("click", async () => {
  els.curriculumSection?.classList.add("hidden");
  els.grade9ExamsSection?.classList.remove("hidden");
  await loadGrade9ExamsForStudent();
});

els.loginBtn?.addEventListener("click", async () => {
  clearStatus();
  try {
    await loginUser(els.loginEmail.value, els.loginPassword.value);
  } catch (err) {
    const code = err?.code || "unknown-error";
    showStatus(`تعذر تسجيل الدخول (${code}): تحقق من البريد وكلمة المرور.`, "error");
  }
});

els.registerBtn?.addEventListener("click", async () => {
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

els.logoutBtn?.addEventListener("click", async () => {
  await logoutUser();
  window.location.reload();
});

watchAuth(async (user, profile) => {
  currentUserProfile = profile || null;

  if (!user) {
    els.authSection?.classList.remove("hidden");
    els.pendingSection?.classList.add("hidden");
    els.learningSection?.classList.add("hidden");
    els.logoutBtn?.classList.add("hidden");
    els.studentBadge?.classList.add("hidden");
    return;
  }

  els.authSection?.classList.add("hidden");
  els.logoutBtn?.classList.remove("hidden");
  els.studentBadge?.classList.remove("hidden");
  if (els.studentBadge) els.studentBadge.textContent = profile?.name || user.email;

  if (profile?.role === "admin") {
    els.adminLink?.classList.remove("hidden");
  }

  if (profile?.role !== "admin" && !profile?.approved) {
    els.pendingSection?.classList.remove("hidden");
    els.learningSection?.classList.add("hidden");
    return;
  }

  els.pendingSection?.classList.add("hidden");
  els.learningSection?.classList.remove("hidden");
  await loadGrades(profile?.gradeId);
});

async function loadGrades(preferredGradeId = "") {
  try {
    const allGrades = await getGrades();
    const isAdmin = currentUserProfile?.role === "admin";

    if (!isAdmin && preferredGradeId) {
      currentGrades = allGrades.filter((g) => g.id === preferredGradeId);
      if (els.gradeSelect) {
        els.gradeSelect.innerHTML = currentGrades
          .map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`)
          .join("");
        els.gradeSelect.value = preferredGradeId;
        els.gradeSelect.disabled = true;
      }
    } else {
      currentGrades = allGrades;
      if (els.gradeSelect) {
        els.gradeSelect.innerHTML = currentGrades
          .map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`)
          .join("");
        if (preferredGradeId && currentGrades.some((g) => g.id === preferredGradeId)) {
          els.gradeSelect.value = preferredGradeId;
        }
        els.gradeSelect.disabled = false;
      }
    }

    syncGrade9ModeBar();
    await loadBooks();
  } catch (err) {
    showStatus(`تعذر تحميل الصفوف الدراسية (${err?.code || "error"}).`, "error");
  }
}

async function loadBooks() {
  const gradeId = els.gradeSelect.value;
  syncGrade9ModeBar();
  els.bookSelect.innerHTML = "";
  els.unitSelect.innerHTML = "";
  els.lessonSelect.innerHTML = "";
  els.lessonViewer?.classList.add("hidden");
  els.quizSection?.classList.add("hidden");
  currentBooks = [];
  if (!gradeId) return;

  const dbBooks = await getBooks(gradeId);
  if (dbBooks.length) {
    currentBooks = dbBooks;
  } else {
    const units = await getUnits(gradeId);
    const hasLegacy = units.some((u) => !u.bookId);
    if (hasLegacy) {
      currentBooks = [
        { id: "legacy_جبر", title: "جبر", order: 1 },
        { id: "legacy_هندسة", title: "هندسة", order: 2 }
      ];
    }
  }

  els.bookSelect.innerHTML = currentBooks.length
    ? currentBooks.map((b) => `<option value="${b.id}">${escapeHtml(b.title)}</option>`).join("")
    : `<option value="">لا توجد كتب مضافة لهذا الصف</option>`;

  updateBreadcrumb();
  await loadUnits();
}

async function loadUnits() {
  const gradeId = els.gradeSelect.value;
  const bookId = els.bookSelect.value;

  els.unitSelect.innerHTML = "";
  els.lessonSelect.innerHTML = "";
  els.lessonViewer?.classList.add("hidden");
  els.quizSection?.classList.add("hidden");
  currentUnits = [];
  if (!gradeId || !bookId) return;

  const allUnits = await getUnits(gradeId);
  if (bookId.startsWith("legacy_")) {
    const legacyBookType = bookId.replace("legacy_", "");
    const matchingUnits = [];
    for (const u of allUnits) {
      if (u.bookId) continue;
      const lessons = await getLessons(gradeId, u.id);
      if (lessons.some((l) => (l.bookType || "جبر") === legacyBookType)) {
        matchingUnits.push(u);
      }
    }
    currentUnits = matchingUnits;
  } else {
    currentUnits = allUnits.filter((u) => u.bookId === bookId);
  }

  els.unitSelect.innerHTML = currentUnits.length
    ? currentUnits.map((u) => `<option value="${u.id}">${escapeHtml(u.title)}</option>`).join("")
    : `<option value="">لا توجد وحدات تابعة لهذا الكتاب</option>`;

  updateBreadcrumb();
  await loadLessons();
}

async function loadLessons() {
  const gradeId = els.gradeSelect.value;
  const bookId = els.bookSelect.value;
  const unitId = els.unitSelect.value;

  els.lessonSelect.innerHTML = "";
  els.lessonViewer?.classList.add("hidden");
  els.quizSection?.classList.add("hidden");
  currentLessons = [];
  if (!gradeId || !unitId) return;

  const allLessons = await getLessons(gradeId, unitId);
  if (bookId.startsWith("legacy_")) {
    const legacyBookType = bookId.replace("legacy_", "");
    currentLessons = allLessons.filter((l) => (l.bookType || "جبر") === legacyBookType);
  } else {
    currentLessons = allLessons;
  }

  els.lessonSelect.innerHTML = currentLessons.length
    ? currentLessons.map((l) => `<option value="${l.id}">${escapeHtml(l.title)}</option>`).join("")
    : `<option value="">لا توجد دروس في هذه الوحدة</option>`;

  updateBreadcrumb();
  await renderSelectedLesson();
}

async function renderSelectedLesson() {
  const lessonId = els.lessonSelect.value;
  els.quizSection?.classList.add("hidden");
  if (els.quizRunner) els.quizRunner.innerHTML = "";

  const idx = currentLessons.findIndex((l) => l.id === lessonId);
  const lesson = idx !== -1 ? currentLessons[idx] : null;

  if (!lesson) {
    els.lessonViewer?.classList.add("hidden");
    updateBreadcrumb();
    return;
  }

  const bookTitle =
    currentBooks.find((b) => b.id === els.bookSelect.value)?.title ||
    lesson.bookType ||
    "الكتاب";

  els.lessonViewer?.classList.remove("hidden");
  if (els.lessonTitle) els.lessonTitle.textContent = lesson.title;
  if (els.lessonBookBadge) els.lessonBookBadge.textContent = bookTitle;
  if (els.lessonExplanation) {
    els.lessonExplanation.innerHTML = wrapDocxContent(lesson.explanationHtml, "لا يوجد شرح مضاف بعد.");
  }

  if (els.prevLessonBtn) els.prevLessonBtn.disabled = idx <= 0;
  if (els.nextLessonBtn) els.nextLessonBtn.disabled = idx >= currentLessons.length - 1;

  updateBreadcrumb(lesson.title);
  await renderMath(els.lessonViewer);
}

async function openLessonQuiz() {
  const gradeId = els.gradeSelect.value;
  const unitId = els.unitSelect.value;
  const lessonId = els.lessonSelect.value;
  const lesson = currentLessons.find((l) => l.id === lessonId);

  if (!gradeId || !unitId || !lessonId || !lesson) return;

  els.quizSection?.classList.remove("hidden");
  if (els.quizHeading) {
    els.quizHeading.textContent = `اختبار الدرس: ${lesson.title}`;
  }
  if (els.quizRunner) {
    els.quizRunner.innerHTML = "<p>جاري تحميل أسئلة الدرس من بنك الأسئلة...</p>";
  }

  const bankQuestions = await getLessonQuestions(gradeId, unitId, lessonId);
  if (!bankQuestions.length) {
    if (els.quizRunner) {
      els.quizRunner.innerHTML = `<div class="status-msg show info">لم تتم إضافة اختبار لهذا الدرس بعد</div>`;
    }
    els.quizSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  const shuffled = [...bankQuestions].sort(() => Math.random() - 0.5);
  activeQuizQuestions = shuffled.slice(0, Math.min(10, shuffled.length));
  renderQuizForm();
  els.quizSection?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderQuizForm() {
  if (!els.quizRunner) return;

  els.quizRunner.innerHTML =
    `<div class="math-rtl-doc" dir="rtl">` +
    activeQuizQuestions
      .map((q, idx) => {
        const imgHtml = q.imageUrl
          ? `<div style="margin:8px 0"><img src="${escapeHtml(q.imageUrl)}" alt="صورة السؤال" style="max-width:340px;height:auto;border-radius:6px" /></div>`
          : "";
        return `
        <div class="list-item" style="display:block;padding:14px;border-radius:10px;margin-bottom:12px">
          <p style="margin-bottom:8px"><strong>س${idx + 1}:</strong> ${wrapDocxContent(q.questionText)}</p>
          ${imgHtml}
          <div style="display:flex;flex-direction:column;gap:6px">
            ${(q.options || [])
              .map(
                (opt) => `
              <label style="font-weight:400;display:flex;align-items:center;gap:8px;cursor:pointer">
                <input type="radio" name="quiz_q_${idx}" value="${escapeHtml(opt)}" style="width:auto;margin:0" />
                ${formatMathOptionHtml(opt)}
              </label>`
              )
              .join("")}
          </div>
        </div>`;
      })
      .join("") +
    `</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
      <button id="submitQuizBtn" type="button" class="btn btn-accent">تسليم الاختبار ومراجعة الإجابات</button>
    </div>
    <div id="quizReviewBox" style="margin-top:16px"></div>`;

  renderMath(els.quizRunner);

  document.getElementById("submitQuizBtn")?.addEventListener("click", async () => {
    let score = 0;
    const reviewRows = activeQuizQuestions.map((q, idx) => {
      const chosenInput = els.quizRunner.querySelector(`input[name="quiz_q_${idx}"]:checked`);
      const chosen = chosenInput ? chosenInput.value : "";
      const correct = (q.correctAnswer || "").trim();
      const isCorrect = Boolean(chosen && chosen.trim() === correct);
      if (isCorrect) score++;

      return `
        <div class="list-item" style="display:block;border-right:4px solid ${isCorrect ? "#0d9488" : "#b91c1c"};margin-bottom:10px">
          <p><strong>س${idx + 1}:</strong> ${wrapDocxContent(q.questionText)}</p>
          <div>إجابتك: <strong>${chosen ? formatMathOptionHtml(chosen) : "لم تُجب"}</strong></div>
          <div>الإجابة الصحيحة: <strong>${formatMathOptionHtml(correct)}</strong></div>
          <span class="badge">${isCorrect ? "صحيحة" : "خاطئة"}</span>
        </div>`;
    });

    const reviewBox = document.getElementById("quizReviewBox");
    if (reviewBox) {
      reviewBox.innerHTML = `
        <div class="status-msg show info">
          <strong>نتيجتك: ${score} من ${activeQuizQuestions.length}</strong>
        </div>
        <div class="math-rtl-doc" dir="rtl">${reviewRows.join("")}</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
          <button id="retryQuizBtn" type="button" class="btn btn-accent">إعادة الاختبار</button>
          <button id="returnLessonBtn" type="button" class="btn btn-secondary">العودة إلى الدرس</button>
        </div>`;

      document.getElementById("retryQuizBtn")?.addEventListener("click", openLessonQuiz);
      document.getElementById("returnLessonBtn")?.addEventListener("click", () => {
        els.quizSection?.classList.add("hidden");
        els.lessonViewer?.scrollIntoView({ behavior: "smooth", block: "start" });
      });

      await renderMath(reviewBox);
    }
  });
}

/* ================= نماذج امتحانية ودورات الصف التاسع ================= */

async function loadGrade9ExamsForStudent() {
  if (!els.examSelectStudent || !els.examViewerContent) return;
  els.examViewerContent.innerHTML = "<p>جاري تحميل النماذج والدورات...</p>";
  if (els.examQuizRunner) els.examQuizRunner.innerHTML = "";

  try {
    currentExams = await getGradeExams("grade_9");
    if (!currentExams.length) {
      els.examSelectStudent.innerHTML = `<option value="">لا توجد نماذج أو دورات مضافة بعد</option>`;
      els.examViewerContent.innerHTML = "<p>لم يضف الأستاذ نماذج امتحانية بعد.</p>";
      return;
    }

    els.examSelectStudent.innerHTML = currentExams
      .map((e) => `<option value="${e.id}">${escapeHtml(e.title)} (${escapeHtml(e.category || "نموذج")})</option>`)
      .join("");

    await renderSelectedGrade9Exam();
  } catch (err) {
    els.examViewerContent.innerHTML = `<div class="status-msg show error">تعذر تحميل النماذج (${escapeHtml(err?.code || "error")}).</div>`;
  }
}

async function renderSelectedGrade9Exam() {
  if (!els.examViewerContent) return;
  if (els.examQuizRunner) els.examQuizRunner.innerHTML = "";
  const exam = currentExams.find((e) => e.id === els.examSelectStudent?.value);
  if (!exam) {
    els.examViewerContent.innerHTML = "<p>اختر نموذجاً لعرضه.</p>";
    return;
  }
  els.examViewerContent.innerHTML = wrapDocxContent(
    exam.contentHtml,
    "لا يوجد نص مرفق لهذا النموذج، يمكنك بدء اختبار الأسئلة مباشرة."
  );
  await renderMath(els.examViewerContent);
}

async function startGrade9ExamQuiz() {
  if (!els.examQuizRunner) return;
  const examId = els.examSelectStudent?.value;
  if (!examId) return;

  els.examQuizRunner.innerHTML = "<p>جاري تحميل أسئلة النموذج...</p>";
  try {
    const questions = await getExamQuestions("grade_9", examId);
    if (!questions.length) {
      els.examQuizRunner.innerHTML = `<div class="status-msg show info">لا توجد أسئلة مضافة لهذا النموذج بعد.</div>`;
      return;
    }

    activeExamQuizQuestions = questions;
    els.examQuizRunner.innerHTML =
      `<div class="math-rtl-doc" dir="rtl">` +
      activeExamQuizQuestions
        .map((q, idx) => {
          const imgHtml = q.imageUrl
            ? `<div style="margin:8px 0"><img src="${escapeHtml(q.imageUrl)}" alt="شكل هندسي" style="max-width:340px;height:auto;border-radius:6px" /></div>`
            : "";
          return `
          <div class="list-item" style="display:block;padding:14px;border-radius:10px;margin-bottom:12px">
            <p style="margin-bottom:8px"><strong>س${idx + 1}:</strong> ${wrapDocxContent(q.questionText)}</p>
            ${imgHtml}
            <div style="display:flex;flex-direction:column;gap:6px">
              ${(q.options || [])
                .map(
                  (opt) => `
                <label style="font-weight:400;display:flex;align-items:center;gap:8px;cursor:pointer">
                  <input type="radio" name="exam_q_${idx}" value="${escapeHtml(opt)}" style="width:auto;margin:0" />
                  ${formatMathOptionHtml(opt)}
                </label>`
                )
                .join("")}
            </div>
          </div>`;
        })
        .join("") +
      `</div>
      <button id="submitExamQuizBtn" type="button" class="btn btn-accent" style="margin-top:10px">تسليم اختبار النموذج</button>
      <div id="examQuizReviewBox" style="margin-top:12px"></div>`;

    await renderMath(els.examQuizRunner);

    document.getElementById("submitExamQuizBtn")?.addEventListener("click", async () => {
      let score = 0;
      const rows = activeExamQuizQuestions.map((q, idx) => {
        const chosenInput = els.examQuizRunner.querySelector(`input[name="exam_q_${idx}"]:checked`);
        const chosen = chosenInput ? chosenInput.value : "";
        const correct = (q.correctAnswer || "").trim();
        const isCorrect = Boolean(chosen && chosen.trim() === correct);
        if (isCorrect) score++;

        return `
          <div class="list-item" style="display:block;border-right:4px solid ${isCorrect ? "#0d9488" : "#b91c1c"};margin-bottom:10px">
            <p><strong>س${idx + 1}:</strong> ${wrapDocxContent(q.questionText)}</p>
            <div>إجابتك: <strong>${chosen ? formatMathOptionHtml(chosen) : "لم تُجب"}</strong></div>
            <div>الإجابة الصحيحة: <strong>${formatMathOptionHtml(correct)}</strong></div>
          </div>`;
      });

      const reviewBox = document.getElementById("examQuizReviewBox");
      if (reviewBox) {
        reviewBox.innerHTML = `<div class="status-msg show info"><strong>نتيجة النموذج: ${score} من ${activeExamQuizQuestions.length}</strong></div><div class="math-rtl-doc" dir="rtl">${rows.join("")}</div>`;
        await renderMath(reviewBox);
      }
    });
  } catch (err) {
    els.examQuizRunner.innerHTML = `<div class="status-msg show error">تعذر تحميل أسئلة النموذج (${escapeHtml(err?.code || "error")}).</div>`;
  }
}

els.examSelectStudent?.addEventListener("change", renderSelectedGrade9Exam);
els.startExamQuizBtn?.addEventListener("click", startGrade9ExamQuiz);

els.gradeSelect?.addEventListener("change", () => {
  if (currentUserProfile?.role !== "admin" && currentUserProfile?.gradeId) {
    els.gradeSelect.value = currentUserProfile.gradeId;
    return;
  }
  loadBooks();
});
els.bookSelect?.addEventListener("change", loadUnits);
els.unitSelect?.addEventListener("change", loadLessons);
els.lessonSelect?.addEventListener("change", renderSelectedLesson);

els.goToQuizBtn?.addEventListener("click", openLessonQuiz);
els.backToLessonBtn?.addEventListener("click", () => {
  els.quizSection?.classList.add("hidden");
  els.lessonViewer?.scrollIntoView({ behavior: "smooth", block: "start" });
});
els.backToUnitBtn?.addEventListener("click", () => {
  els.quizSection?.classList.add("hidden");
  els.unitSelect?.focus();
  els.unitSelect?.scrollIntoView({ behavior: "smooth", block: "center" });
});
els.prevLessonBtn?.addEventListener("click", async () => {
  const idx = currentLessons.findIndex((l) => l.id === els.lessonSelect.value);
  if (idx > 0) {
    els.lessonSelect.value = currentLessons[idx - 1].id;
    await renderSelectedLesson();
  }
});
els.nextLessonBtn?.addEventListener("click", async () => {
  const idx = currentLessons.findIndex((l) => l.id === els.lessonSelect.value);
  if (idx !== -1 && idx < currentLessons.length - 1) {
    els.lessonSelect.value = currentLessons[idx + 1].id;
    await renderSelectedLesson();
  }
});
