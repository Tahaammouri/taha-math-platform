import { watchAuth, loginUser, logoutUser, ADMIN_EMAIL } from "./auth.js";
import {
  ensureDefaultGrades,
  getGrades,
  getUnits,
  addUnit,
  updateUnit,
  deleteUnit,
  getLessons,
  saveLesson,
  deleteLesson,
  getLessonQuestions,
  addLessonQuestion,
  deleteLessonQuestion,
  getLessonQuizzes,
  createLessonQuiz,
  deleteLessonQuiz,
  getAllUsers,
  setUserApproval,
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
  admGrade: document.getElementById("admGrade"),
  admUnit: document.getElementById("admUnit"),
  admLesson: document.getElementById("admLesson"),
  newUnitTitle: document.getElementById("newUnitTitle"),
  newUnitOrder: document.getElementById("newUnitOrder"),
  addUnitBtn: document.getElementById("addUnitBtn"),
  lessonTitleInput: document.getElementById("lessonTitleInput"),
  lessonBookInput: document.getElementById("lessonBookInput"),
  lessonOrderInput: document.getElementById("lessonOrderInput"),
  docxFileInput: document.getElementById("docxFileInput"),
  lessonExplanationInput: document.getElementById("lessonExplanationInput"),
  examplesDocxFileInput: document.getElementById("examplesDocxFileInput"),
  lessonExamplesInput: document.getElementById("lessonExamplesInput"),
  exercisesFileInput: document.getElementById("exercisesFileInput"),
  lessonExercisesInput: document.getElementById("lessonExercisesInput"),
  saveLessonBtn: document.getElementById("saveLessonBtn"),
  clearLessonFormBtn: document.getElementById("clearLessonFormBtn"),
  lessonsList: document.getElementById("lessonsList"),
  qTextInput: document.getElementById("qTextInput"),
  qOptionsInput: document.getElementById("qOptionsInput"),
  qCorrectInput: document.getElementById("qCorrectInput"),
  qDifficultyInput: document.getElementById("qDifficultyInput"),
  addQuestionBtn: document.getElementById("addQuestionBtn"),
  geminiCountInput: document.getElementById("geminiCountInput"),
  generateGeminiBtn: document.getElementById("generateGeminiBtn"),
  questionsList: document.getElementById("questionsList"),
  quizTitleInput: document.getElementById("quizTitleInput"),
  quizCountInput: document.getElementById("quizCountInput"),
  createQuizBtn: document.getElementById("createQuizBtn"),
  quizzesList: document.getElementById("quizzesList"),
  usersList: document.getElementById("usersList"),
  siteTitleInput: document.getElementById("siteTitleInput"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  geminiKeyInput: document.getElementById("geminiKeyInput"),
  saveGeminiKeyBtn: document.getElementById("saveGeminiKeyBtn")
};

let editingLessonId = null;
let editingUnitId = null;
let currentUnits = [];
let currentLessons = [];

function ensureBookSelectorAndUnitsUi() {
  const bar = document.getElementById("curriculumBar");
  if (bar && !document.getElementById("admBook")) {
    bar.classList.remove("grid-3");
    bar.classList.add("grid-4");

    const bookDiv = document.createElement("div");
    bookDiv.innerHTML = `
      <label for="admBook">الكتاب</label>
      <select id="admBook">
        <option value="all">جميع الكتب (جبر وهندسة)</option>
        <option value="جبر">جبر</option>
        <option value="هندسة">هندسة</option>
      </select>
    `;
    const gradeParent = els.admGrade?.parentElement;
    if (gradeParent && gradeParent.nextSibling) {
      bar.insertBefore(bookDiv, gradeParent.nextSibling);
    } else {
      bar.appendChild(bookDiv);
    }

    document.getElementById("admBook").addEventListener("change", () => {
      if (
        els.lessonBookInput &&
        (document.getElementById("admBook").value === "جبر" ||
          document.getElementById("admBook").value === "هندسة")
      ) {
        els.lessonBookInput.value = document.getElementById("admBook").value;
      }
      refreshLessons();
    });
  }

  if (!document.getElementById("unitsManagerCard")) {
    const lessonsTab = document.getElementById("lessonsTab");
    if (lessonsTab) {
      const card = document.createElement("div");
      card.id = "unitsManagerCard";
      card.className = "card";
      card.innerHTML = `
        <h3>إدارة وحدات الصف الحالي (تعديل / حذف)</h3>
        <div id="unitsList"></div>
      `;
      const lessonsCard = els.lessonsList?.closest(".card");
      if (lessonsCard) {
        lessonsTab.insertBefore(card, lessonsCard);
      } else {
        lessonsTab.appendChild(card);
      }
    }
  }
}

function getSelectedBookFilter() {
  return document.getElementById("admBook")?.value || "all";
}

function showStatus(msg, type = "info") {
  els.status.textContent = msg;
  els.status.className = `status-msg show ${type}`;
}

function escapeHtmlBasic(str = "") {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function parseExerciseUploadFile(file) {
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".docx")) {
    return convertDocxFileToHtml(file);
  }
  const rawText = await file.text();
  if (name.endsWith(".html") || name.endsWith(".htm")) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawText, "text/html");
    return doc.body?.innerHTML?.trim() || rawText;
  }
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtmlBasic(line)}</p>`)
    .join("\n");
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.remove("hidden");
  });
});

els.adminLoginBtn.addEventListener("click", async () => {
  try {
    showStatus("جاري التحقق من بيانات الدخول...", "info");
    await loginUser(els.adminEmail.value, els.adminPassword.value);
  } catch (err) {
    const code = err?.code || "unknown-error";
    showStatus(`تعذر تسجيل الدخول (${code}): ${err?.message || "تحقق من البريد وكلمة المرور."}`, "error");
  }
});

els.adminLogoutBtn.addEventListener("click", async () => {
  await logoutUser();
  window.location.reload();
});

watchAuth(async (user, profile) => {
  if (!user) {
    els.loginCard.classList.remove("hidden");
    els.panel.classList.add("hidden");
    els.adminLogoutBtn.classList.add("hidden");
    return;
  }

  const isAdmin =
    profile?.role === "admin" || (user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();

  if (!isAdmin) {
    showStatus("هذا الحساب لا يملك صلاحية الإدارة.", "error");
    await logoutUser();
    return;
  }

  els.loginCard.classList.add("hidden");
  els.panel.classList.remove("hidden");
  els.adminLogoutBtn.classList.remove("hidden");
  els.geminiKeyInput.value = getSavedGeminiKey();
  ensureBookSelectorAndUnitsUi();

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
  els.admGrade.innerHTML = grades.map((g) => `<option value="${g.id}">${g.name}</option>`).join("");
  await refreshUnits();
}

function renderUnitsList() {
  const container = document.getElementById("unitsList");
  if (!container) return;
  const gradeId = els.admGrade.value;

  container.innerHTML = currentUnits.length
    ? currentUnits
        .map(
          (u) => `
        <div class="list-item">
          <div>
            <strong>${u.title}</strong>
            <span class="badge">الترتيب: ${u.order || 1}</span>
          </div>
          <div>
            <button class="btn btn-sm edit-unit-btn" data-id="${u.id}">تعديل</button>
            <button class="btn btn-sm btn-danger del-unit-btn" data-id="${u.id}">حذف</button>
          </div>
        </div>`
        )
        .join("")
    : "<p>لا توجد وحدات مضافة لهذا الصف بعد.</p>";

  container.querySelectorAll(".edit-unit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const unit = currentUnits.find((x) => x.id === btn.dataset.id);
      if (!unit) return;
      editingUnitId = unit.id;
      els.newUnitTitle.value = unit.title || "";
      els.newUnitOrder.value = unit.order || 1;
      els.addUnitBtn.textContent = "حفظ تعديل الوحدة";
      showStatus("تم تحميل بيانات الوحدة للتعديل.");
    });
  });

  container.querySelectorAll(".del-unit-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذه الوحدة؟")) return;
      try {
        await deleteUnit(gradeId, btn.dataset.id);
        if (editingUnitId === btn.dataset.id) {
          editingUnitId = null;
          els.newUnitTitle.value = "";
          els.newUnitOrder.value = 1;
          els.addUnitBtn.textContent = "إضافة وحدة";
        }
        await refreshUnits();
        showStatus("تم حذف الوحدة.");
      } catch (err) {
        showStatus("تعذر حذف الوحدة.", "error");
      }
    });
  });
}

async function refreshUnits() {
  const gradeId = els.admGrade.value;
  editingUnitId = null;
  els.addUnitBtn.textContent = "إضافة وحدة";
  currentUnits = gradeId ? await getUnits(gradeId) : [];

  els.admUnit.innerHTML = currentUnits.length
    ? currentUnits.map((u) => `<option value="${u.id}">${u.title}</option>`).join("")
    : `<option value="">أضف وحدة أولاً</option>`;

  renderUnitsList();
  await refreshLessons();
}

async function refreshLessons() {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;
  const selectedBook = getSelectedBookFilter();

  const allLessons = gradeId && unitId ? await getLessons(gradeId, unitId) : [];
  currentLessons =
    selectedBook === "all"
      ? allLessons
      : allLessons.filter((l) => (l.bookType || "جبر") === selectedBook);

  els.admLesson.innerHTML = currentLessons.length
    ? currentLessons.map((l) => `<option value="${l.id}">${l.title}</option>`).join("")
    : `<option value="">اختر أو أضف درساً</option>`;

  renderLessonsList();
  await refreshLessonBankAndQuizzes();
}

function renderLessonsList() {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;

  els.lessonsList.innerHTML = currentLessons.length
    ? currentLessons
        .map(
          (l) => `
        <div class="list-item">
          <div>
            <strong>${l.title}</strong>
            <span class="badge">${l.bookType || "جبر"}</span>
          </div>
          <div>
            <button class="btn btn-sm edit-lesson-btn" data-id="${l.id}">تعديل</button>
            <button class="btn btn-sm btn-danger del-lesson-btn" data-id="${l.id}">حذف</button>
          </div>
        </div>`
        )
        .join("")
    : "<p>لا توجد دروس مطابقة للاختيار الحالي.</p>";

  els.lessonsList.querySelectorAll(".edit-lesson-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lesson = currentLessons.find((x) => x.id === btn.dataset.id);
      if (!lesson) return;
      editingLessonId = lesson.id;
      els.admLesson.value = lesson.id;
      els.lessonTitleInput.value = lesson.title;
      els.lessonBookInput.value = lesson.bookType || "جبر";
      els.lessonOrderInput.value = lesson.order || 1;
      els.lessonExplanationInput.value = lesson.explanationHtml || "";
      els.lessonExamplesInput.value = lesson.examplesHtml || "";
      if (els.lessonExercisesInput) els.lessonExercisesInput.value = lesson.exercisesHtml || "";
      showStatus("تم تحميل الدرس للتعديل.");
    });
  });

  els.lessonsList.querySelectorAll(".del-lesson-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذا الدرس؟")) return;
      await deleteLesson(gradeId, unitId, btn.dataset.id);
      if (editingLessonId === btn.dataset.id) editingLessonId = null;
      await refreshLessons();
      showStatus("تم حذف الدرس.");
    });
  });
}

els.addUnitBtn.addEventListener("click", async () => {
  const gradeId = els.admGrade.value;
  const title = els.newUnitTitle.value.trim();
  if (!gradeId || !title) {
    showStatus("أدخل اسم الوحدة أولاً.", "error");
    return;
  }

  try {
    if (editingUnitId) {
      const targetId = editingUnitId;
      await updateUnit(gradeId, targetId, title, els.newUnitOrder.value);
      editingUnitId = null;
      els.newUnitTitle.value = "";
      els.newUnitOrder.value = 1;
      els.addUnitBtn.textContent = "إضافة وحدة";
      await refreshUnits();
      els.admUnit.value = targetId;
      await refreshLessons();
      showStatus("تم تعديل الوحدة بنجاح.");
    } else {
      const newUnitId = await addUnit(gradeId, title, els.newUnitOrder.value);
      els.newUnitTitle.value = "";
      await refreshUnits();
      els.admUnit.value = newUnitId;
      await refreshLessons();
      showStatus("تمت إضافة الوحدة بنجاح.");
    }
  } catch (err) {
    showStatus("حدث خطأ أثناء حفظ الوحدة.", "error");
  }
});

els.docxFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    showStatus("جاري استيراد النص والمعادلات من ملف Word...");
    const html = await convertDocxFileToHtml(file);
    els.lessonExplanationInput.value = html;
    showStatus("تم استيراد محتوى ملف Word والكسور والرموز إلى حقل شرح الدرس.");
  } catch (err) {
    showStatus(err.message || "تعذر قراءة ملف Word.", "error");
  }
});

els.examplesDocxFileInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    showStatus("جاري استيراد التمارين والأمثلة المحلولة من ملف Word...");
    const html = await convertDocxFileToHtml(file);
    els.lessonExamplesInput.value = html;
    showStatus("تم استيراد ملف التمارين المحلولة إلى حقل الأمثلة المحلولة.");
  } catch (err) {
    showStatus(err.message || "تعذر قراءة ملف التمارين المحلولة.", "error");
  }
});

els.exercisesFileInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    showStatus("جاري استيراد ملف التمارين وتجهيز الحلول...");
    const html = await parseExerciseUploadFile(file);
    els.lessonExercisesInput.value = html;
    showStatus("تم استيراد ملف التمارين بنجاح. عند الحفظ سيظهر زر «إظهار الحل» لكل تمرين في واجهة الطالب.");
  } catch (err) {
    showStatus(err.message || "تعذر قراءة ملف التمارين.", "error");
  }
});

els.saveLessonBtn.addEventListener("click", async () => {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;
  const title = els.lessonTitleInput.value.trim();

  if (!gradeId || !unitId || !title) {
    showStatus("يرجى اختيار الوحدة وإدخال عنوان الدرس.", "error");
    return;
  }

  try {
    const savedId = await saveLesson(
      gradeId,
      unitId,
      {
        title,
        bookType: els.lessonBookInput.value,
        order: els.lessonOrderInput.value,
        explanationHtml: els.lessonExplanationInput.value,
        examplesHtml: els.lessonExamplesInput.value,
        exercisesHtml: els.lessonExercisesInput?.value || ""
      },
      editingLessonId
    );
    editingLessonId = null;
    els.lessonTitleInput.value = "";
    els.lessonExplanationInput.value = "";
    els.lessonExamplesInput.value = "";
    if (els.lessonExercisesInput) els.lessonExercisesInput.value = "";
    els.docxFileInput.value = "";
    if (els.examplesDocxFileInput) els.examplesDocxFileInput.value = "";
    if (els.exercisesFileInput) els.exercisesFileInput.value = "";
    await refreshLessons();
    els.admLesson.value = savedId;
    await refreshLessonBankAndQuizzes();
    showStatus("تم حفظ الدرس بنجاح.");
  } catch (err) {
    showStatus("حدث خطأ أثناء حفظ الدرس.", "error");
  }
});

els.clearLessonFormBtn.addEventListener("click", () => {
  editingLessonId = null;
  els.lessonTitleInput.value = "";
  els.lessonExplanationInput.value = "";
  els.lessonExamplesInput.value = "";
  if (els.lessonExercisesInput) els.lessonExercisesInput.value = "";
  els.docxFileInput.value = "";
  if (els.examplesDocxFileInput) els.examplesDocxFileInput.value = "";
  if (els.exercisesFileInput) els.exercisesFileInput.value = "";
});

async function refreshLessonBankAndQuizzes() {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;
  const lessonId = els.admLesson.value;

  if (!gradeId || !unitId || !lessonId) {
    els.questionsList.innerHTML = "<p>اختر درساً لعرض بنك الأسئلة الخاص به.</p>";
    els.quizzesList.innerHTML = "<p>اختر درساً لعرض الاختبارات الخاصة به.</p>";
    return;
  }

  const questions = await getLessonQuestions(gradeId, unitId, lessonId);
  els.questionsList.innerHTML = questions.length
    ? questions
        .map(
          (q) => `
        <div class="list-item">
          <div>
            <strong>${q.questionText}</strong>
            <span class="badge">${q.difficulty || "متوسط"}</span>
            <span class="badge">${q.source || "manual"}</span>
            <div><small>الإجابة: ${q.correctAnswer}</small></div>
          </div>
          <button class="btn btn-sm btn-danger del-q-btn" data-id="${q.id}">حذف</button>
        </div>`
        )
        .join("")
    : "<p>لا توجد أسئلة في بنك هذا الدرس بعد.</p>";

  await renderMath(els.questionsList);

  els.questionsList.querySelectorAll(".del-q-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteLessonQuestion(gradeId, unitId, lessonId, btn.dataset.id);
      await refreshLessonBankAndQuizzes();
      showStatus("تم حذف السؤال من بنك الدرس.");
    });
  });

  const quizzes = await getLessonQuizzes(gradeId, unitId, lessonId);
  els.quizzesList.innerHTML = quizzes.length
    ? quizzes
        .map(
          (qz) => `
        <div class="list-item">
          <div>
            <strong>${qz.title}</strong>
            <span class="badge">عدد الأسئلة: ${qz.questionCount}</span>
          </div>
          <button class="btn btn-sm btn-danger del-qz-btn" data-id="${qz.id}">حذف</button>
        </div>`
        )
        .join("")
    : "<p>لا توجد اختبارات لهذا الدرس بعد.</p>";

  els.quizzesList.querySelectorAll(".del-qz-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteLessonQuiz(gradeId, unitId, lessonId, btn.dataset.id);
      await refreshLessonBankAndQuizzes();
      showStatus("تم حذف الاختبار.");
    });
  });
}

els.addQuestionBtn.addEventListener("click", async () => {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;
  const lessonId = els.admLesson.value;
  const questionText = els.qTextInput.value.trim();
  const options = els.qOptionsInput.value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const correctAnswer = els.qCorrectInput.value.trim();

  if (!lessonId || !questionText || !correctAnswer) {
    showStatus("اختر الدرس وأدخل نص السؤال والإجابة الصحيحة.", "error");
    return;
  }

  await addLessonQuestion(gradeId, unitId, lessonId, {
    questionText,
    type: "mcq",
    options,
    correctAnswer,
    difficulty: els.qDifficultyInput.value,
    source: "manual"
  });

  els.qTextInput.value = "";
  els.qOptionsInput.value = "";
  els.qCorrectInput.value = "";
  await refreshLessonBankAndQuizzes();
  showStatus("تم حفظ السؤال في بنك أسئلة الدرس.");
});

els.generateGeminiBtn.addEventListener("click", async () => {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;
  const lessonId = els.admLesson.value;
  const lesson = currentLessons.find((l) => l.id === lessonId);

  if (!lesson) {
    showStatus("اختر درساً أولاً.", "error");
    return;
  }

  try {
    showStatus("جاري توليد الأسئلة عبر Gemini (ميزة اختيارية)...");
    const plainText = (lesson.explanationHtml || "").replace(/<[^>]+>/g, " ");
    const generated = await generateQuestionsOptional({
      apiKey: els.geminiKeyInput.value,
      lessonTitle: lesson.title,
      lessonText: plainText,
      count: Number(els.geminiCountInput.value) || 5
    });

    for (const q of generated) {
      await addLessonQuestion(gradeId, unitId, lessonId, q);
    }

    await refreshLessonBankAndQuizzes();
    showStatus(`تمت إضافة ${generated.length} أسئلة إلى بنك الدرس.`);
  } catch (err) {
    showStatus(err.message, "error");
  }
});

els.createQuizBtn.addEventListener("click", async () => {
  const gradeId = els.admGrade.value;
  const unitId = els.admUnit.value;
  const lessonId = els.admLesson.value;
  const title = els.quizTitleInput.value.trim();
  const questionCount = Number(els.quizCountInput.value) || 5;

  if (!lessonId || !title) {
    showStatus("اختر الدرس وأدخل عنوان الاختبار.", "error");
    return;
  }

  const bank = await getLessonQuestions(gradeId, unitId, lessonId);
  if (!bank.length) {
    showStatus("أضف أسئلة إلى بنك الدرس أولاً قبل إنشاء الاختبار.", "error");
    return;
  }

  const shuffledIds = [...bank].sort(() => Math.random() - 0.5).map((q) => q.id);
  await createLessonQuiz(gradeId, unitId, lessonId, {
    title,
    questionCount: Math.min(questionCount, shuffledIds.length),
    questionIds: shuffledIds
  });

  els.quizTitleInput.value = "";
  await refreshLessonBankAndQuizzes();
  showStatus("تم إنشاء الاختبار العشوائي للدرس بنجاح.");
});

async function loadUsersSection() {
  const users = await getAllUsers();
  els.usersList.innerHTML = users.length
    ? users
        .map(
          (u) => `
        <div class="list-item">
          <div>
            <strong>${u.name || "مستخدم"}</strong> — <span>${u.email || ""}</span>
            <span class="badge">${u.role || "student"}</span>
            <span class="badge">${u.approved ? "مفعّل" : "بانتظار الموافقة"}</span>
          </div>
          <div>
            ${
              u.role !== "admin"
                ? `<button class="btn btn-sm ${u.approved ? "btn-secondary" : "btn-accent"} toggle-user-btn" data-id="${u.id}" data-approved="${!u.approved}">
                    ${u.approved ? "إلغاء التفعيل" : "تفعيل الحساب"}
                   </button>`
                : ""
            }
          </div>
        </div>`
        )
        .join("")
    : "<p>لا يوجد مستخدمون مسجلون بعد.</p>";

  els.usersList.querySelectorAll(".toggle-user-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await setUserApproval(btn.dataset.id, btn.dataset.approved === "true");
      await loadUsersSection();
      showStatus("تم تحديث حالة حساب الطالب.");
    });
  });
}

async function loadSettingsSection() {
  const settings = await getSettings();
  els.siteTitleInput.value = settings.siteTitle || "منصة الأستاذ طه للرياضيات";
}

els.saveSettingsBtn.addEventListener("click", async () => {
  await saveSettings({
    siteTitle: els.siteTitleInput.value,
    allowRegistration: true
  });
  showStatus("تم حفظ الإعدادات.");
});

els.saveGeminiKeyBtn.addEventListener("click", () => {
  saveGeminiKey(els.geminiKeyInput.value);
  showStatus("تم تحديث إعداد مفتاح Gemini الاختياري.");
});

els.admGrade.addEventListener("change", refreshUnits);
els.admUnit.addEventListener("change", refreshLessons);
els.admLesson.addEventListener("change", refreshLessonBankAndQuizzes);
