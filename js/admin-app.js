import { watchAuth, loginUser, logoutUser, ADMIN_EMAIL } from "./auth.js";
import {
  ensureDefaultGrades,
  getGrades,
  getBooks,
  addBook,
  updateBook,
  deleteBook,
  getUnits,
  addUnit,
  updateUnit,
  deleteUnit,
  getLessons,
  saveLesson,
  deleteLesson,
  getLessonQuestions,
  addLessonQuestion,
  updateLessonQuestion,
  deleteLessonQuestion,
  getGradeExams,
  saveGradeExam,
  deleteGradeExam,
  getExamQuestions,
  addExamQuestion,
  deleteExamQuestion,
  getAllUsers,
  setUserApproval,
  deleteUser,
  getSettings,
  saveSettings
} from "./db-service.js";
import { convertDocxFileToHtml, renderMath } from "./docx-math.js";
import { getSavedGeminiKey, saveGeminiKey, generateQuestionsOptional } from "./gemini-optional.js";

const els = {
  status: document.getElementById("adminStatus"),
  loginCard: document.getElementById("adminLoginCard"),
  panel: document.getElementById("adminPanel"),
  adminEmail: document.getElementById("adminEmail"),
  adminPassword: document.getElementById("adminPassword"),
  adminLoginBtn: document.getElementById("adminLoginBtn"),
  adminLogoutBtn: document.getElementById("adminLogoutBtn"),
  examsTabBtn: document.getElementById("examsTabBtn"),
  admGrade: document.getElementById("admGrade"),
  admBook: document.getElementById("admBook"),
  admUnit: document.getElementById("admUnit"),
  admLesson: document.getElementById("admLesson"),
  newBookTitle: document.getElementById("newBookTitle"),
  newBookOrder: document.getElementById("newBookOrder"),
  addBookBtn: document.getElementById("addBookBtn"),
  cancelBookEditBtn: document.getElementById("cancelBookEditBtn"),
  booksList: document.getElementById("booksList"),
  newUnitTitle: document.getElementById("newUnitTitle"),
  newUnitOrder: document.getElementById("newUnitOrder"),
  addUnitBtn: document.getElementById("addUnitBtn"),
  unitsList: document.getElementById("unitsList"),
  lessonTitleInput: document.getElementById("lessonTitleInput"),
  lessonOrderInput: document.getElementById("lessonOrderInput"),
  docxFileInput: document.getElementById("docxFileInput"),
  lessonExplanationInput: document.getElementById("lessonExplanationInput"),
  saveLessonBtn: document.getElementById("saveLessonBtn"),
  clearLessonFormBtn: document.getElementById("clearLessonFormBtn"),
  lessonsList: document.getElementById("lessonsList"),
  qFormHeading: document.getElementById("qFormHeading"),
  qTextInput: document.getElementById("qTextInput"),
  qImageUrlInput: document.getElementById("qImageUrlInput"),
  qOptionsInput: document.getElementById("qOptionsInput"),
  qCorrectInput: document.getElementById("qCorrectInput"),
  qDifficultyInput: document.getElementById("qDifficultyInput"),
  addQuestionBtn: document.getElementById("addQuestionBtn"),
  previewQuestionBtn: document.getElementById("previewQuestionBtn"),
  cancelEditQuestionBtn: document.getElementById("cancelEditQuestionBtn"),
  questionPreviewBox: document.getElementById("questionPreviewBox"),
  bankDocxFileInput: document.getElementById("bankDocxFileInput"),
  importBankDocxBtn: document.getElementById("importBankDocxBtn"),
  geminiCountInput: document.getElementById("geminiCountInput"),
  generateGeminiBtn: document.getElementById("generateGeminiBtn"),
  questionsList: document.getElementById("questionsList"),
  usersList: document.getElementById("usersList"),
  siteTitleInput: document.getElementById("siteTitleInput"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  geminiKeyInput: document.getElementById("geminiKeyInput"),
  saveGeminiKeyBtn: document.getElementById("saveGeminiKeyBtn"),
  examTitleInput: document.getElementById("examTitleInput"),
  examCategoryInput: document.getElementById("examCategoryInput"),
  examOrderInput: document.getElementById("examOrderInput"),
  examDocxFileInput: document.getElementById("examDocxFileInput"),
  examContentInput: document.getElementById("examContentInput"),
  saveExamBtn: document.getElementById("saveExamBtn"),
  clearExamFormBtn: document.getElementById("clearExamFormBtn"),
  examSelectAdm: document.getElementById("examSelectAdm"),
  examsList: document.getElementById("examsList"),
  examQTextInput: document.getElementById("examQTextInput"),
  examQOptionsInput: document.getElementById("examQOptionsInput"),
  examQCorrectInput: document.getElementById("examQCorrectInput"),
  addExamQuestionBtn: document.getElementById("addExamQuestionBtn"),
  examQuestionsList: document.getElementById("examQuestionsList")
};

let editingBookId = null;
let editingUnitId = null;
let editingLessonId = null;
let editingQuestionId = null;
let editingExamId = null;

let currentBooks = [];
let currentUnits = [];
let currentLessons = [];
let currentQuestions = [];
let currentExams = [];
let currentExamQuestions = [];

function setHtmlSafe(el, html) {
  if (el) el.innerHTML = html;
}

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatGradeLabel(gradeId = "") {
  if (gradeId === "grade_7") return "الصف السابع الأساسي";
  if (gradeId === "grade_8") return "الصف الثامن الأساسي";
  if (gradeId === "grade_9") return "الصف التاسع الأساسي";
  return gradeId || "غير محدد";
}

function showStatus(msg, type = "info") {
  if (!els.status) return;
  els.status.textContent = msg;
  els.status.className = `status-msg show ${type}`;
}

function fixParallelSymbols(str = "") {
  return String(str || "").replace(/\\\\/g, " \\parallel ");
}

function syncGrade9ExamsTabVisibility() {
  const isGrade9 = els.admGrade?.value === "grade_9";
  if (els.examsTabBtn) {
    els.examsTabBtn.classList.toggle("hidden", !isGrade9);
  }
  const examsTabPanel = document.getElementById("examsTab");
  if (!isGrade9 && examsTabPanel && !examsTabPanel.classList.contains("hidden")) {
    examsTabPanel.classList.add("hidden");
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    const firstBtn = document.querySelector('.tab-btn[data-tab="lessonsTab"]');
    firstBtn?.classList.add("active");
    document.getElementById("lessonsTab")?.classList.remove("hidden");
  }
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab)?.classList.remove("hidden");
  });
});

els.adminLoginBtn?.addEventListener("click", async () => {
  try {
    showStatus("جاري التحقق من بيانات الدخول...", "info");
    await loginUser(els.adminEmail?.value || "", els.adminPassword?.value || "");
  } catch (err) {
    showStatus(`تعذر تسجيل الدخول (${err?.code || "error"}): ${err?.message || ""}`, "error");
  }
});

els.adminLogoutBtn?.addEventListener("click", async () => {
  await logoutUser();
  window.location.reload();
});

watchAuth(async (user, profile) => {
  if (!user) {
    els.loginCard?.classList.remove("hidden");
    els.panel?.classList.add("hidden");
    els.adminLogoutBtn?.classList.add("hidden");
    return;
  }

  const isAdmin =
    profile?.role === "admin" || (user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();

  if (!isAdmin) {
    showStatus("هذا الحساب لا يملك صلاحية الإدارة.", "error");
    await logoutUser();
    return;
  }

  els.loginCard?.classList.add("hidden");
  els.panel?.classList.remove("hidden");
  els.adminLogoutBtn?.classList.remove("hidden");
  if (els.geminiKeyInput) els.geminiKeyInput.value = getSavedGeminiKey();

  try {
    await ensureDefaultGrades();
    await initCurriculum();
    await loadUsersSection();
    await loadSettingsSection();
  } catch (err) {
    showStatus(`تم الدخول ولكن حدث خطأ أثناء تحميل البيانات (${err?.code || "error"}): ${err?.message || ""}`, "error");
  }
});

async function initCurriculum() {
  const grades = await getGrades();
  if (els.admGrade) {
    els.admGrade.innerHTML = grades.map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`).join("");
  }
  syncGrade9ExamsTabVisibility();
  await refreshBooks();
  await refreshGrade9Exams();
}

/* ================= الكتب ================= */

function resetBookForm() {
  editingBookId = null;
  if (els.newBookTitle) els.newBookTitle.value = "";
  if (els.newBookOrder) els.newBookOrder.value = 1;
  if (els.addBookBtn) els.addBookBtn.textContent = "إضافة كتاب";
  els.cancelBookEditBtn?.classList.add("hidden");
}

function renderBooksList() {
  const gradeId = els.admGrade?.value;
  setHtmlSafe(
    els.booksList,
    currentBooks.length
      ? currentBooks
          .map(
            (b) => `
          <div class="list-item">
            <div>
              <strong>${escapeHtml(b.title)}</strong>
              <span class="badge">الترتيب: ${b.order || 1}</span>
              ${b.id.startsWith("legacy_") ? `<span class="badge">توافقي (غير محفوظ ككتاب مستقل)</span>` : ""}
            </div>
            <div>
              ${
                !b.id.startsWith("legacy_")
                  ? `<button class="btn btn-sm edit-book-btn" data-id="${b.id}">تعديل</button>
                     <button class="btn btn-sm btn-danger del-book-btn" data-id="${b.id}">حذف</button>`
                  : `<button class="btn btn-sm btn-accent promote-book-btn" data-title="${escapeHtml(b.title)}">حفظ ككتاب مستقل</button>`
              }
            </div>
          </div>`
          )
          .join("")
      : "<p>لا توجد كتب مضافة لهذا الصف بعد.</p>"
  );

  els.booksList?.querySelectorAll(".edit-book-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const book = currentBooks.find((x) => x.id === btn.dataset.id);
      if (!book) return;
      editingBookId = book.id;
      if (els.newBookTitle) els.newBookTitle.value = book.title || "";
      if (els.newBookOrder) els.newBookOrder.value = book.order || 1;
      if (els.addBookBtn) els.addBookBtn.textContent = "حفظ تعديل الكتاب";
      els.cancelBookEditBtn?.classList.remove("hidden");
    });
  });

  els.booksList?.querySelectorAll(".del-book-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا الكتاب؟")) return;
      await deleteBook(gradeId, btn.dataset.id);
      resetBookForm();
      await refreshBooks();
      showStatus("تم حذف الكتاب.");
    });
  });

  els.booksList?.querySelectorAll(".promote-book-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const newId = await addBook(gradeId, btn.dataset.title, 1);
      await refreshBooks();
      if (els.admBook) els.admBook.value = newId;
      await refreshUnits();
      showStatus("تم حفظ الكتاب ككيان مستقل في Firestore.");
    });
  });
}

async function refreshBooks() {
  const gradeId = els.admGrade?.value;
  syncGrade9ExamsTabVisibility();
  resetBookForm();
  currentBooks = gradeId ? await getBooks(gradeId) : [];

  if (!currentBooks.length && gradeId) {
    const units = await getUnits(gradeId);
    if (units.some((u) => !u.bookId)) {
      currentBooks = [
        { id: "legacy_جبر", title: "جبر", order: 1 },
        { id: "legacy_هندسة", title: "هندسة", order: 2 }
      ];
    }
  }

  if (els.admBook) {
    els.admBook.innerHTML = currentBooks.length
      ? currentBooks.map((b) => `<option value="${b.id}">${escapeHtml(b.title)}</option>`).join("")
      : `<option value="">أضف كتاباً أولاً</option>`;
  }

  renderBooksList();
  await refreshUnits();
  if (gradeId === "grade_9") {
    await refreshGrade9Exams();
  }
}

els.addBookBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const title = els.newBookTitle?.value.trim();
  if (!gradeId || !title) {
    showStatus("أدخل اسم الكتاب أولاً.", "error");
    return;
  }

  if (editingBookId) {
    const targetId = editingBookId;
    await updateBook(gradeId, targetId, title, els.newBookOrder?.value || 1);
    resetBookForm();
    await refreshBooks();
    if (els.admBook) els.admBook.value = targetId;
    await refreshUnits();
    showStatus("تم تعديل الكتاب بنجاح.");
  } else {
    const newId = await addBook(gradeId, title, els.newBookOrder?.value || 1);
    resetBookForm();
    await refreshBooks();
    if (els.admBook) els.admBook.value = newId;
    await refreshUnits();
    showStatus("تمت إضافة الكتاب بنجاح.");
  }
});

els.cancelBookEditBtn?.addEventListener("click", resetBookForm);

/* ================= الوحدات ================= */

function renderUnitsList() {
  const gradeId = els.admGrade?.value;
  setHtmlSafe(
    els.unitsList,
    currentUnits.length
      ? currentUnits
          .map(
            (u) => `
          <div class="list-item">
            <div>
              <strong>${escapeHtml(u.title)}</strong>
              <span class="badge">الترتيب: ${u.order || 1}</span>
            </div>
            <div>
              <button class="btn btn-sm edit-unit-btn" data-id="${u.id}">تعديل</button>
              <button class="btn btn-sm btn-danger del-unit-btn" data-id="${u.id}">حذف</button>
            </div>
          </div>`
          )
          .join("")
      : "<p>لا توجد وحدات مضافة لهذا الكتاب بعد.</p>"
  );

  els.unitsList?.querySelectorAll(".edit-unit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const unit = currentUnits.find((x) => x.id === btn.dataset.id);
      if (!unit) return;
      editingUnitId = unit.id;
      if (els.newUnitTitle) els.newUnitTitle.value = unit.title || "";
      if (els.newUnitOrder) els.newUnitOrder.value = unit.order || 1;
      if (els.addUnitBtn) els.addUnitBtn.textContent = "حفظ تعديل الوحدة";
      showStatus("تم تحميل بيانات الوحدة للتعديل.");
    });
  });

  els.unitsList?.querySelectorAll(".del-unit-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذه الوحدة؟")) return;
      await deleteUnit(gradeId, btn.dataset.id);
      editingUnitId = null;
      if (els.addUnitBtn) els.addUnitBtn.textContent = "إضافة وحدة";
      await refreshUnits();
      showStatus("تم حذف الوحدة.");
    });
  });
}

async function refreshUnits() {
  const gradeId = els.admGrade?.value;
  const bookId = els.admBook?.value;
  editingUnitId = null;
  if (els.addUnitBtn) els.addUnitBtn.textContent = "إضافة وحدة";
  currentUnits = [];

  if (gradeId) {
    const allUnits = await getUnits(gradeId);
    if (bookId && bookId.startsWith("legacy_")) {
      const legacyBookType = bookId.replace("legacy_", "");
      for (const u of allUnits) {
        if (u.bookId) continue;
        const lessons = await getLessons(gradeId, u.id);
        if (lessons.some((l) => (l.bookType || "جبر") === legacyBookType)) {
          currentUnits.push(u);
        }
      }
    } else if (bookId) {
      currentUnits = allUnits.filter((u) => u.bookId === bookId);
    } else {
      currentUnits = allUnits;
    }
  }

  if (els.admUnit) {
    els.admUnit.innerHTML = currentUnits.length
      ? currentUnits.map((u) => `<option value="${u.id}">${escapeHtml(u.title)}</option>`).join("")
      : `<option value="">أضف وحدة أولاً</option>`;
  }

  renderUnitsList();
  await refreshLessons();
}

els.addUnitBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const bookId = els.admBook?.value;
  const bookTitle = currentBooks.find((b) => b.id === bookId)?.title || "";
  const title = els.newUnitTitle?.value.trim();

  if (!gradeId || !bookId || bookId.startsWith("legacy_") || !title) {
    showStatus("اختر كتاباً مستقلاً وأدخل اسم الوحدة أولاً.", "error");
    return;
  }

  if (editingUnitId) {
    const targetId = editingUnitId;
    await updateUnit(gradeId, targetId, title, els.newUnitOrder?.value || 1, bookId, bookTitle);
    editingUnitId = null;
    if (els.newUnitTitle) els.newUnitTitle.value = "";
    if (els.newUnitOrder) els.newUnitOrder.value = 1;
    if (els.addUnitBtn) els.addUnitBtn.textContent = "إضافة وحدة";
    await refreshUnits();
    if (els.admUnit) els.admUnit.value = targetId;
    await refreshLessons();
    showStatus("تم تعديل الوحدة بنجاح.");
  } else {
    const newId = await addUnit(gradeId, title, els.newUnitOrder?.value || 1, bookId, bookTitle);
    if (els.newUnitTitle) els.newUnitTitle.value = "";
    await refreshUnits();
    if (els.admUnit) els.admUnit.value = newId;
    await refreshLessons();
    showStatus("تمت إضافة الوحدة بنجاح.");
  }
});

/* ================= الدروس ================= */

function renderLessonsList() {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;

  setHtmlSafe(
    els.lessonsList,
    currentLessons.length
      ? currentLessons
          .map(
            (l) => `
          <div class="list-item">
            <div>
              <strong>${escapeHtml(l.title)}</strong>
              <span class="badge">الترتيب: ${l.order || 1}</span>
            </div>
            <div>
              <button class="btn btn-sm edit-lesson-btn" data-id="${l.id}">تعديل</button>
              <button class="btn btn-sm btn-danger del-lesson-btn" data-id="${l.id}">حذف</button>
            </div>
          </div>`
          )
          .join("")
      : "<p>لا توجد دروس في هذه الوحدة بعد.</p>"
  );

  els.lessonsList?.querySelectorAll(".edit-lesson-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lesson = currentLessons.find((x) => x.id === btn.dataset.id);
      if (!lesson) return;
      editingLessonId = lesson.id;
      if (els.admLesson) els.admLesson.value = lesson.id;
      if (els.lessonTitleInput) els.lessonTitleInput.value = lesson.title || "";
      if (els.lessonOrderInput) els.lessonOrderInput.value = lesson.order || 1;
      if (els.lessonExplanationInput) els.lessonExplanationInput.value = lesson.explanationHtml || "";
      showStatus("تم تحميل الدرس للتعديل.");
    });
  });

  els.lessonsList?.querySelectorAll(".del-lesson-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا الدرس؟")) return;
      await deleteLesson(gradeId, unitId, btn.dataset.id);
      editingLessonId = null;
      await refreshLessons();
      showStatus("تم حذف الدرس.");
    });
  });
}

async function refreshLessons() {
  const gradeId = els.admGrade?.value;
  const bookId = els.admBook?.value;
  const unitId = els.admUnit?.value;

  const allLessons = gradeId && unitId ? await getLessons(gradeId, unitId) : [];
  if (bookId && bookId.startsWith("legacy_")) {
    const legacyBookType = bookId.replace("legacy_", "");
    currentLessons = allLessons.filter((l) => (l.bookType || "جبر") === legacyBookType);
  } else {
    currentLessons = allLessons;
  }

  if (els.admLesson) {
    els.admLesson.innerHTML = currentLessons.length
      ? currentLessons.map((l) => `<option value="${l.id}">${escapeHtml(l.title)}</option>`).join("")
      : `<option value="">اختر أو أضف درساً</option>`;
  }

  renderLessonsList();
  await refreshLessonBank();
}

els.docxFileInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    showStatus("جاري استيراد النص والمعادلات من ملف Word...");
    if (els.lessonExplanationInput) {
      els.lessonExplanationInput.value = await convertDocxFileToHtml(file);
    }
    showStatus("تم استيراد محتوى ملف Word إلى شرح الدرس.");
  } catch (err) {
    showStatus(err.message || "تعذر قراءة ملف Word.", "error");
  }
});

els.saveLessonBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const bookId = els.admBook?.value || "";
  const bookTitle = currentBooks.find((b) => b.id === bookId)?.title || "جبر";
  const unitId = els.admUnit?.value;
  const title = els.lessonTitleInput?.value.trim();

  if (!gradeId || !unitId || !title) {
    showStatus("يرجى اختيار الوحدة وإدخال عنوان الدرس.", "error");
    return;
  }

  const savedId = await saveLesson(
    gradeId,
    unitId,
    {
      title,
      bookId: bookId.startsWith("legacy_") ? "" : bookId,
      bookType: bookTitle,
      order: els.lessonOrderInput?.value || 1,
      explanationHtml: els.lessonExplanationInput?.value || "",
      examplesHtml: ""
    },
    editingLessonId
  );

  editingLessonId = null;
  if (els.lessonTitleInput) els.lessonTitleInput.value = "";
  if (els.lessonExplanationInput) els.lessonExplanationInput.value = "";
  if (els.docxFileInput) els.docxFileInput.value = "";
  await refreshLessons();
  if (els.admLesson) els.admLesson.value = savedId;
  await refreshLessonBank();
  showStatus("تم حفظ الدرس بنجاح.");
});

els.clearLessonFormBtn?.addEventListener("click", () => {
  editingLessonId = null;
  if (els.lessonTitleInput) els.lessonTitleInput.value = "";
  if (els.lessonExplanationInput) els.lessonExplanationInput.value = "";
  if (els.docxFileInput) els.docxFileInput.value = "";
});

/* ================= بنك أسئلة الدرس ================= */

function resetQuestionForm() {
  editingQuestionId = null;
  if (els.qFormHeading) els.qFormHeading.textContent = "إضافة سؤال للدرس المحدد";
  if (els.qTextInput) els.qTextInput.value = "";
  if (els.qImageUrlInput) els.qImageUrlInput.value = "";
  if (els.qOptionsInput) els.qOptionsInput.value = "";
  if (els.qCorrectInput) els.qCorrectInput.value = "";
  if (els.addQuestionBtn) els.addQuestionBtn.textContent = "حفظ السؤال في بنك الدرس";
  els.cancelEditQuestionBtn?.classList.add("hidden");
  els.questionPreviewBox?.classList.add("hidden");
}

async function refreshLessonBank() {
  if (!els.questionsList) return;
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;

  if (!gradeId || !unitId || !lessonId) {
    setHtmlSafe(els.questionsList, "<p>اختر درساً لعرض بنك الأسئلة الخاص به.</p>");
    return;
  }

  currentQuestions = await getLessonQuestions(gradeId, unitId, lessonId);
  setHtmlSafe(
    els.questionsList,
    currentQuestions.length
      ? currentQuestions
          .map(
            (q) => `
          <div class="list-item">
            <div>
              <strong>${q.questionText}</strong>
              <span class="badge">${escapeHtml(q.difficulty || "متوسط")}</span>
              <span class="badge">${escapeHtml(q.source || "manual")}</span>
              ${q.imageUrl ? `<div style="margin:6px 0"><img src="${escapeHtml(q.imageUrl)}" alt="" style="max-width:200px;border-radius:6px" /></div>` : ""}
              <div><small>الإجابة: ${escapeHtml(q.correctAnswer)}</small></div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm edit-q-btn" data-id="${q.id}">تعديل</button>
              <button class="btn btn-sm btn-danger del-q-btn" data-id="${q.id}">حذف</button>
            </div>
          </div>`
          )
          .join("")
      : "<p>لا توجد أسئلة في بنك هذا الدرس بعد.</p>"
  );

  await renderMath(els.questionsList);

  els.questionsList.querySelectorAll(".edit-q-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = currentQuestions.find((x) => x.id === btn.dataset.id);
      if (!q) return;
      editingQuestionId = q.id;
      if (els.qFormHeading) els.qFormHeading.textContent = "تعديل السؤال المحدد";
      if (els.qTextInput) els.qTextInput.value = q.questionText || "";
      if (els.qImageUrlInput) els.qImageUrlInput.value = q.imageUrl || "";
      if (els.qOptionsInput) els.qOptionsInput.value = (q.options || []).join("\n");
      if (els.qCorrectInput) els.qCorrectInput.value = q.correctAnswer || "";
      if (els.qDifficultyInput) els.qDifficultyInput.value = q.difficulty || "متوسط";
      if (els.addQuestionBtn) els.addQuestionBtn.textContent = "حفظ تعديل السؤال";
      els.cancelEditQuestionBtn?.classList.remove("hidden");
      els.qTextInput?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });

  els.questionsList.querySelectorAll(".del-q-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا السؤال؟")) return;
      await deleteLessonQuestion(gradeId, unitId, lessonId, btn.dataset.id);
      if (editingQuestionId === btn.dataset.id) resetQuestionForm();
      await refreshLessonBank();
      showStatus("تم حذف السؤال من بنك الدرس.");
    });
  });
}

els.previewQuestionBtn?.addEventListener("click", async () => {
  if (!els.questionPreviewBox) return;
  const text = els.qTextInput?.value.trim() || "";
  const img = els.qImageUrlInput?.value.trim() || "";
  const opts = (els.qOptionsInput?.value || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const correct = els.qCorrectInput?.value.trim() || "";

  els.questionPreviewBox.classList.remove("hidden");
  els.questionPreviewBox.innerHTML = `
    <div><strong>معاينة السؤال:</strong> ${text || "—"}</div>
    ${img ? `<div style="margin:8px 0"><img src="${escapeHtml(img)}" alt="معاينة" style="max-width:280px;border-radius:6px" /></div>` : ""}
    ${opts.length ? `<ul>${opts.map((o) => `<li>${escapeHtml(o)}</li>`).join("")}</ul>` : ""}
    <div><small>الإجابة الصحيحة: ${escapeHtml(correct || "—")}</small></div>
  `;
  await renderMath(els.questionPreviewBox);
});

els.cancelEditQuestionBtn?.addEventListener("click", resetQuestionForm);

els.addQuestionBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;
  const questionText = els.qTextInput?.value.trim();
  const imageUrl = els.qImageUrlInput?.value.trim() || "";
  const options = (els.qOptionsInput?.value || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const correctAnswer = els.qCorrectInput?.value.trim();

  if (!lessonId || !questionText || !correctAnswer) {
    showStatus("اختر الدرس وأدخل نص السؤال والإجابة الصحيحة.", "error");
    return;
  }

  const payload = {
    questionText,
    imageUrl,
    type: "mcq",
    options,
    correctAnswer,
    difficulty: els.qDifficultyInput?.value || "متوسط",
    source: "manual"
  };

  if (editingQuestionId) {
    await updateLessonQuestion(gradeId, unitId, lessonId, editingQuestionId, payload);
    showStatus("تم تحديث السؤال بنجاح.");
  } else {
    await addLessonQuestion(gradeId, unitId, lessonId, payload);
    showStatus("تم حفظ السؤال في بنك أسئلة الدرس.");
  }

  resetQuestionForm();
  await refreshLessonBank();
});

function isQuestionStartLine(line = "") {
  return /^(تمرين\s*\d+|سؤال\s*\d+|مسألة\s*\d+|تدريب\s*\d+|\d+\s*[\)\.\:\-]|[\u2460-\u2473])/i.test(
    line.trim()
  );
}

function parseQuestionsFromDocxHtml(htmlStr = "", defaultDifficulty = "متوسط") {
  const temp = document.createElement("div");
  temp.innerHTML = fixParallelSymbols(htmlStr || "");

  const rawBlocks = [...temp.querySelectorAll("p, li")].filter((el) => {
    const hasContent = (el.textContent || "").trim().length > 0 || Boolean(el.querySelector("img"));
    return hasContent;
  });

  const seenNorm = new Set();
  const uniqueBlocks = [];
  for (const b of rawBlocks) {
    const norm = (b.textContent || "").replace(/\s+/g, " ").trim();
    const hasImg = Boolean(b.querySelector("img"));
    if (norm && !hasImg && seenNorm.has(norm)) {
      continue;
    }
    if (norm) seenNorm.add(norm);
    uniqueBlocks.push(b);
  }

  const rawItems = uniqueBlocks.map((b) => {
    const imgs = [...b.querySelectorAll("img")]
      .map((img) => img.getAttribute("src") || "")
      .filter(Boolean);
    const clone = b.cloneNode(true);
    clone.querySelectorAll("img").forEach((img) => img.remove());
    return {
      html: clone.innerHTML.trim(),
      text: (clone.textContent || "").replace(/\s+/g, " ").trim(),
      imgs
    };
  });

  const parsed = [];
  let current = null;
  let waitingForAnswerNextLine = false;

  function stripOptionPrefix(str = "") {
    return str.replace(/^(?:[أابجدهـ]|option)\s*[\)\.\:\-]\s*/i, "").trim();
  }

  function pushCurrent() {
    if (!current || (!current.questionText && !current.imageUrl)) return;
    const cleanOpts = [...new Set(current.options.map((o) => o.trim()).filter(Boolean))];
    let correct = (current.explicitCorrect || "").trim();

    if (!correct && cleanOpts.length) {
      const marked = cleanOpts.find((o) => /[✓✔\*]$/.test(o) || /^[✓✔\*]/.test(o));
      correct = marked ? marked.replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "").trim() : cleanOpts[0];
    }

    const normalizedOpts = cleanOpts.map((o) =>
      o.replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "").trim()
    );

    parsed.push({
      questionText: current.questionText,
      imageUrl: current.imageUrl || "",
      type: "mcq",
      options: normalizedOpts,
      correctAnswer: correct || normalizedOpts[0] || "",
      difficulty: defaultDifficulty,
      source: "docx_bank"
    });
  }

  for (const item of rawItems) {
    const line = item.text;
    const htmlLine = item.html;

    if (waitingForAnswerNextLine) {
      if (line && current) {
        current.explicitCorrect = stripOptionPrefix(line)
          .replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "")
          .trim();
        waitingForAnswerNextLine = false;
        continue;
      }
    }

    if (item.imgs.length && current) {
      if (!current.imageUrl) {
        current.imageUrl = item.imgs[0];
      }
      if (!line) continue;
    }

    const ansMatch = line.match(
      /^(?:الإجابة\s*(?:الصحيحة)?|الجواب\s*(?:الصحيح)?|الحل|الصح)\s*[:：\-]?\s*(.*)$/i
    );
    if (ansMatch) {
      if (!current) {
        current = { questionText: "", options: [], imageUrl: "", explicitCorrect: "" };
      }
      const val = (ansMatch[1] || "").trim();
      if (val) {
        current.explicitCorrect = stripOptionPrefix(val)
          .replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "")
          .trim();
        waitingForAnswerNextLine = false;
      } else {
        waitingForAnswerNextLine = true;
      }
      continue;
    }

    if (isQuestionStartLine(line)) {
      pushCurrent();
      waitingForAnswerNextLine = false;
      current = {
        questionText: htmlLine,
        options: [],
        imageUrl: item.imgs[0] || "",
        explicitCorrect: ""
      };
      continue;
    }

    if (!current) {
      current = {
        questionText: htmlLine,
        options: [],
        imageUrl: item.imgs[0] || "",
        explicitCorrect: ""
      };
      continue;
    }

    const isOption = /^(?:[أابجدهـ]|option)\s*[\)\.\:\-]/i.test(line);
    if (isOption) {
      current.options.push(stripOptionPrefix(line));
    } else if (!current.questionText) {
      current.questionText = htmlLine;
    } else if (current.options.length === 0) {
      current.questionText = `${current.questionText}<br/>${htmlLine}`;
    }
  }

  pushCurrent();
  return parsed;
}

els.importBankDocxBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;
  const file = els.bankDocxFileInput?.files?.[0];

  if (!gradeId || !unitId || !lessonId || !file) {
    showStatus("اختر الدرس وملف Word (.docx) أولاً.", "error");
    return;
  }

  try {
    showStatus("جاري استيراد التمارين والصور والرموز من ملف Word...", "info");
    const html = await convertDocxFileToHtml(file);
    const parsed = parseQuestionsFromDocxHtml(html, els.qDifficultyInput?.value || "متوسط");
    if (!parsed.length) {
      showStatus("لم يتم العثور على تمارين واضحة داخل الملف.", "error");
      return;
    }

    let savedCount = 0;
    let skippedCount = 0;
    for (const q of parsed) {
      try {
        await addLessonQuestion(gradeId, unitId, lessonId, q);
        savedCount++;
      } catch (docErr) {
        skippedCount++;
        console.warn("تعذر حفظ سؤال (قد يكون حجم الصورة كبيراً في Firestore):", docErr);
      }
    }

    els.bankDocxFileInput.value = "";
    await refreshLessonBank();
    if (skippedCount > 0) {
      showStatus(
        `تم استيراد ${savedCount} تمارين، وتخطي ${skippedCount} بسبب حجم الصور في Firestore.`,
        "info"
      );
    } else {
      showStatus(`تم استيراد ${savedCount} تمارين إلى بنك الدرس بنجاح.`);
    }
  } catch (err) {
    showStatus(err?.message || "تعذر استيراد التمارين.", "error");
  }
});

els.generateGeminiBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;
  const lesson = currentLessons.find((l) => l.id === lessonId);
  if (!lesson) {
    showStatus("اختر درساً أولاً.", "error");
    return;
  }
  try {
    showStatus("جاري توليد الأسئلة عبر Gemini...");
    const plainText = (lesson.explanationHtml || "").replace(/<[^>]+>/g, " ");
    const generated = await generateQuestionsOptional({
      apiKey: els.geminiKeyInput?.value || "",
      lessonTitle: lesson.title,
      lessonText: plainText,
      count: Number(els.geminiCountInput?.value) || 5
    });
    for (const q of generated) {
      await addLessonQuestion(gradeId, unitId, lessonId, q);
    }
    await refreshLessonBank();
    showStatus(`تمت إضافة ${generated.length} أسئلة إلى بنك الدرس.`);
  } catch (err) {
    showStatus(err.message, "error");
  }
});

/* ================= المستخدمون والإعدادات ================= */

async function loadUsersSection() {
  if (!els.usersList) return;
  const users = await getAllUsers();
  setHtmlSafe(
    els.usersList,
    users.length
      ? users
          .map(
            (u) => `
          <div class="list-item">
            <div>
              <strong>${escapeHtml(u.name || "مستخدم")}</strong> — <span>${escapeHtml(u.email || "")}</span>
              <span class="badge">${escapeHtml(u.role || "student")}</span>
              ${u.role !== "admin" ? `<span class="badge">${escapeHtml(formatGradeLabel(u.gradeId))}</span>` : ""}
              <span class="badge">${u.approved ? "مفعّل" : "بانتظار الموافقة"}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${
                u.role !== "admin"
                  ? `<button class="btn btn-sm ${u.approved ? "btn-secondary" : "btn-accent"} toggle-user-btn" data-id="${u.id}" data-approved="${!u.approved}">
                      ${u.approved ? "إلغاء التفعيل" : "تفعيل الحساب"}
                     </button>
                     <button class="btn btn-sm btn-danger delete-user-btn" data-id="${u.id}" data-name="${escapeHtml(u.name || u.email || "المستخدم")}">
                      حذف الطلب
                     </button>`
                  : ""
              }
            </div>
          </div>`
          )
          .join("")
      : "<p>لا يوجد مستخدمون مسجلون بعد.</p>"
  );

  els.usersList.querySelectorAll(".toggle-user-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await setUserApproval(btn.dataset.id, btn.dataset.approved === "true");
      await loadUsersSection();
      showStatus("تم تحديث حالة حساب الطالب.");
    });
  });

  els.usersList.querySelectorAll(".delete-user-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const name = btn.dataset.name || "هذا الطالب";
      if (!confirm(`هل أنت متأكد من حذف طلب/حساب (${name})؟`)) return;
      await deleteUser(btn.dataset.id);
      await loadUsersSection();
      showStatus("تم حذف طلب الطالب بنجاح.");
    });
  });
}

async function loadSettingsSection() {
  const settings = await getSettings();
  if (els.siteTitleInput) {
    els.siteTitleInput.value = settings.siteTitle || "منصة الأستاذ طه للرياضيات";
  }
}

els.saveSettingsBtn?.addEventListener("click", async () => {
  await saveSettings({
    siteTitle: els.siteTitleInput?.value || "منصة الأستاذ طه للرياضيات",
    allowRegistration: true
  });
  showStatus("تم حفظ الإعدادات.");
});

els.saveGeminiKeyBtn?.addEventListener("click", () => {
  saveGeminiKey(els.geminiKeyInput?.value || "");
  showStatus("تم تحديث إعداد مفتاح Gemini الاختياري.");
});

/* ================= نماذج امتحانية ودورات الصف التاسع ================= */

function resetExamForm() {
  editingExamId = null;
  if (els.examTitleInput) els.examTitleInput.value = "";
  if (els.examCategoryInput) els.examCategoryInput.value = "دورة امتحانية";
  if (els.examOrderInput) els.examOrderInput.value = 1;
  if (els.examContentInput) els.examContentInput.value = "";
  if (els.examDocxFileInput) els.examDocxFileInput.value = "";
}

async function refreshExamQuestions() {
  if (!els.examQuestionsList) return;
  const examId = els.examSelectAdm?.value;
  if (!examId) {
    setHtmlSafe(els.examQuestionsList, "<p>اختر نموذجاً لعرض أسئلته.</p>");
    return;
  }

  currentExamQuestions = await getExamQuestions("grade_9", examId);
  setHtmlSafe(
    els.examQuestionsList,
    currentExamQuestions.length
      ? currentExamQuestions
          .map(
            (q) => `
          <div class="list-item">
            <div>
              <strong>${q.questionText}</strong>
              <div><small>الإجابة: ${escapeHtml(q.correctAnswer || "")}</small></div>
            </div>
            <button class="btn btn-sm btn-danger del-exam-q-btn" data-id="${q.id}">حذف</button>
          </div>`
          )
          .join("")
      : "<p>لا توجد أسئلة مضافة لهذا النموذج بعد.</p>"
  );

  await renderMath(els.examQuestionsList);

  els.examQuestionsList.querySelectorAll(".del-exam-q-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا السؤال؟")) return;
      await deleteExamQuestion("grade_9", examId, btn.dataset.id);
      await refreshExamQuestions();
      showStatus("تم حذف سؤال النموذج.");
    });
  });
}

async function refreshGrade9Exams() {
  currentExams = await getGradeExams("grade_9");

  if (els.examSelectAdm) {
    els.examSelectAdm.innerHTML = currentExams.length
      ? currentExams.map((e) => `<option value="${e.id}">${escapeHtml(e.title)}</option>`).join("")
      : `<option value="">أضف نموذجاً أولاً</option>`;
  }

  if (els.examsList) {
    setHtmlSafe(
      els.examsList,
      currentExams.length
        ? currentExams
            .map(
              (e) => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(e.title)}</strong>
                <span class="badge">${escapeHtml(e.category || "نموذج")}</span>
              </div>
              <div style="display:flex;gap:6px">
                <button class="btn btn-sm edit-exam-btn" data-id="${e.id}">تعديل</button>
                <button class="btn btn-sm btn-danger del-exam-btn" data-id="${e.id}">حذف</button>
              </div>
            </div>`
            )
            .join("")
        : "<p>لا توجد نماذج أو دورات مضافة للصف التاسع بعد.</p>"
    );

    els.examsList.querySelectorAll(".edit-exam-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const exam = currentExams.find((x) => x.id === btn.dataset.id);
        if (!exam) return;
        editingExamId = exam.id;
        if (els.examTitleInput) els.examTitleInput.value = exam.title || "";
        if (els.examCategoryInput) els.examCategoryInput.value = exam.category || "دورة امتحانية";
        if (els.examOrderInput) els.examOrderInput.value = exam.order || 1;
        if (els.examContentInput) els.examContentInput.value = exam.contentHtml || "";
        showStatus("تم تحميل النموذج للتعديل.");
      });
    });

    els.examsList.querySelectorAll(".del-exam-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("هل أنت متأكد من حذف هذا النموذج؟")) return;
        await deleteGradeExam("grade_9", btn.dataset.id);
        if (editingExamId === btn.dataset.id) resetExamForm();
        await refreshGrade9Exams();
        showStatus("تم حذف النموذج.");
      });
    });
  }

  await refreshExamQuestions();
}

els.examDocxFileInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    showStatus("جاري استيراد ملف Word للنموذج...");
    if (els.examContentInput) {
      els.examContentInput.value = await convertDocxFileToHtml(file);
    }
    showStatus("تم استيراد محتوى النموذج من ملف Word.");
  } catch (err) {
    showStatus(err.message || "تعذر قراءة ملف Word.", "error");
  }
});

els.saveExamBtn?.addEventListener("click", async () => {
  const title = els.examTitleInput?.value.trim();
  if (!title) {
    showStatus("أدخل عنوان النموذج أو الدورة أولاً.", "error");
    return;
  }

  const savedId = await saveGradeExam(
    "grade_9",
    {
      title,
      category: els.examCategoryInput?.value || "دورة امتحانية",
      order: els.examOrderInput?.value || 1,
      contentHtml: els.examContentInput?.value || ""
    },
    editingExamId
  );

  resetExamForm();
  await refreshGrade9Exams();
  if (els.examSelectAdm) els.examSelectAdm.value = savedId;
  await refreshExamQuestions();
  showStatus("تم حفظ النموذج بنجاح.");
});

els.clearExamFormBtn?.addEventListener("click", resetExamForm);

els.addExamQuestionBtn?.addEventListener("click", async () => {
  const examId = els.examSelectAdm?.value;
  const questionText = els.examQTextInput?.value.trim();
  const options = (els.examQOptionsInput?.value || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const correctAnswer = els.examQCorrectInput?.value.trim();

  if (!examId || !questionText || !correctAnswer) {
    showStatus("اختر النموذج وأدخل نص السؤال والإجابة الصحيحة.", "error");
    return;
  }

  await addExamQuestion("grade_9", examId, {
    questionText,
    type: "mcq",
    options,
    correctAnswer,
    difficulty: "متوسط",
    source: "manual"
  });

  if (els.examQTextInput) els.examQTextInput.value = "";
  if (els.examQOptionsInput) els.examQOptionsInput.value = "";
  if (els.examQCorrectInput) els.examQCorrectInput.value = "";
  await refreshExamQuestions();
  showStatus("تمت إضافة السؤال إلى النموذج.");
});

els.examSelectAdm?.addEventListener("change", refreshExamQuestions);

els.admGrade?.addEventListener("change", refreshBooks);
els.admBook?.addEventListener("change", refreshUnits);
els.admUnit?.addEventListener("change", refreshLessons);
els.admLesson?.addEventListener("change", refreshLessonBank);
