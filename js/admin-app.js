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
  saveLessonBtn: document.getElementById("saveLessonBtn"),
  clearLessonFormBtn: document.getElementById("clearLessonFormBtn"),
  lessonsList: document.getElementById("lessonsList"),
  qTextInput: document.getElementById("qTextInput"),
  qOptionsInput: document.getElementById("qOptionsInput"),
  qCorrectInput: document.getElementById("qCorrectInput"),
  qDifficultyInput: document.getElementById("qDifficultyInput"),
  addQuestionBtn: document.getElementById("addQuestionBtn"),
  bankDocxFileInput: document.getElementById("bankDocxFileInput"),
  importBankDocxBtn: document.getElementById("importBankDocxBtn"),
  geminiCountInput: document.getElementById("geminiCountInput"),
  generateGeminiBtn: document.getElementById("generateGeminiBtn"),
  questionsList: document.getElementById("questionsList"),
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

function setHtmlSafe(el, html) {
  if (el) {
    el.innerHTML = html;
  }
}

function ensureBookSelectorAndUnitsUi() {
  const bar = document.getElementById("curriculumBar");
  if (bar && els.admGrade && !document.getElementById("admBook")) {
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
    const gradeParent = els.admGrade.parentElement;
    if (gradeParent && gradeParent.nextSibling) {
      bar.insertBefore(bookDiv, gradeParent.nextSibling);
    } else {
      bar.appendChild(bookDiv);
    }

    document.getElementById("admBook").addEventListener("change", () => {
      const bookVal = document.getElementById("admBook").value;
      if (els.lessonBookInput && (bookVal === "جبر" || bookVal === "هندسة")) {
        els.lessonBookInput.value = bookVal;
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
  if (!els.status) return;
  els.status.textContent = msg;
  els.status.className = `status-msg show ${type}`;
}

function isQuestionStartLine(line = "") {
  return /^(تمرين\s*\d+|سؤال\s*\d+|مسألة\s*\d+|تدريب\s*\d+|\d+\s*[\)\.\:\-]|[\u2460-\u2473])/i.test(
    line.trim()
  );
}

function parseQuestionsFromDocxHtml(htmlStr = "", defaultDifficulty = "متوسط") {
  const temp = document.createElement("div");
  temp.innerHTML = htmlStr || "";

  const blocks = [...temp.querySelectorAll("p, li, div")].filter((el) => {
    const childrenBlocks = el.querySelectorAll("p, li, div");
    return childrenBlocks.length === 0 && (el.textContent || "").trim().length > 0;
  });

  const rawItems = blocks.length
    ? blocks.map((b) => ({
        html: b.innerHTML.trim(),
        text: (b.textContent || "").trim()
      }))
    : (temp.textContent || "")
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => ({ html: t, text: t }));

  const parsedQuestions = [];
  let current = null;

  function pushCurrent() {
    if (!current || !current.questionText) return;
    const cleanOptions = current.options.filter(Boolean);
    let correct = (current.explicitCorrect || "").trim();

    if (!correct && cleanOptions.length) {
      const marked = cleanOptions.find((o) => /[✓✔\*]$/.test(o) || /^[✓✔\*]/.test(o));
      correct = marked ? marked.replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "").trim() : cleanOptions[0];
    }

    const normalizedOptions = cleanOptions.map((o) =>
      o.replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "").trim()
    );

    parsedQuestions.push({
      questionText: current.questionText,
      type: "mcq",
      options: normalizedOptions,
      correctAnswer: correct || normalizedOptions[0] || "",
      difficulty: current.difficulty || defaultDifficulty,
      source: "docx_bank"
    });
  }

  for (const item of rawItems) {
    const line = item.text;
    const htmlLine = item.html;

    const answerMatch = line.match(/^(?:الإجابة\s*(?:الصحيحة)?|الجواب\s*(?:الصحيح)?|الحل|الصح)\s*[:：\-]\s*(.+)$/i);
    if (answerMatch) {
      if (!current) {
        current = {
          questionText: "",
          options: [],
          explicitCorrect: "",
          difficulty: defaultDifficulty
        };
      }
      current.explicitCorrect = answerMatch[1]
        .replace(/^[✓✔\*]\s*|\s*[✓✔\*]$/g, "")
        .trim();
      continue;
    }

    if (isQuestionStartLine(line)) {
      pushCurrent();
      current = {
        questionText: htmlLine,
        options: [],
        explicitCorrect: "",
        difficulty: defaultDifficulty
      };
      continue;
    }

    if (!current) {
      current = {
        questionText: htmlLine,
        options: [],
        explicitCorrect: "",
        difficulty: defaultDifficulty
      };
      continue;
    }

    const optionPrefixMatch = line.match(/^(?:[أابجدهـ]|option)\s*[\)\.\:\-]\s*(.+)$/i);
    if (optionPrefixMatch) {
      current.options.push(optionPrefixMatch[1].trim());
    } else if (!current.questionText) {
      current.questionText = htmlLine;
    } else {
      current.options.push(line);
    }
  }

  pushCurrent();
  return parsedQuestions;
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    const targetPanel = document.getElementById(btn.dataset.tab);
    if (targetPanel) targetPanel.classList.remove("hidden");
  });
});

els.adminLoginBtn?.addEventListener("click", async () => {
  try {
    showStatus("جاري التحقق من بيانات الدخول...", "info");
    await loginUser(els.adminEmail?.value || "", els.adminPassword?.value || "");
  } catch (err) {
    const code = err?.code || "unknown-error";
    showStatus(`تعذر تسجيل الدخول (${code}): ${err?.message || "تحقق من البريد وكلمة المرور."}`, "error");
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
  if (els.admGrade) {
    els.admGrade.innerHTML = grades.map((g) => `<option value="${g.id}">${g.name}</option>`).join("");
  }
  await refreshUnits();
}

function renderUnitsList() {
  const container = document.getElementById("unitsList");
  if (!container) return;
  const gradeId = els.admGrade?.value;

  setHtmlSafe(
    container,
    currentUnits.length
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
      : "<p>لا توجد وحدات مضافة لهذا الصف بعد.</p>"
  );

  container.querySelectorAll(".edit-unit-btn").forEach((btn) => {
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

  container.querySelectorAll(".del-unit-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("هل أنت متأكد من حذف هذه الوحدة؟")) return;
      try {
        await deleteUnit(gradeId, btn.dataset.id);
        if (editingUnitId === btn.dataset.id) {
          editingUnitId = null;
          if (els.newUnitTitle) els.newUnitTitle.value = "";
          if (els.newUnitOrder) els.newUnitOrder.value = 1;
          if (els.addUnitBtn) els.addUnitBtn.textContent = "إضافة وحدة";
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
  const gradeId = els.admGrade?.value;
  editingUnitId = null;
  if (els.addUnitBtn) els.addUnitBtn.textContent = "إضافة وحدة";
  currentUnits = gradeId ? await getUnits(gradeId) : [];

  if (els.admUnit) {
    els.admUnit.innerHTML = currentUnits.length
      ? currentUnits.map((u) => `<option value="${u.id}">${u.title}</option>`).join("")
      : `<option value="">أضف وحدة أولاً</option>`;
  }

  renderUnitsList();
  await refreshLessons();
}

async function refreshLessons() {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const selectedBook = getSelectedBookFilter();

  const allLessons = gradeId && unitId ? await getLessons(gradeId, unitId) : [];
  currentLessons =
    selectedBook === "all"
      ? allLessons
      : allLessons.filter((l) => (l.bookType || "جبر") === selectedBook);

  if (els.admLesson) {
    els.admLesson.innerHTML = currentLessons.length
      ? currentLessons.map((l) => `<option value="${l.id}">${l.title}</option>`).join("")
      : `<option value="">اختر أو أضف درساً</option>`;
  }

  renderLessonsList();
  await refreshLessonBank();
}

function renderLessonsList() {
  if (!els.lessonsList) return;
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
      : "<p>لا توجد دروس مطابقة للاختيار الحالي.</p>"
  );

  els.lessonsList.querySelectorAll(".edit-lesson-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lesson = currentLessons.find((x) => x.id === btn.dataset.id);
      if (!lesson) return;
      editingLessonId = lesson.id;
      if (els.admLesson) els.admLesson.value = lesson.id;
      if (els.lessonTitleInput) els.lessonTitleInput.value = lesson.title;
      if (els.lessonBookInput) els.lessonBookInput.value = lesson.bookType || "جبر";
      if (els.lessonOrderInput) els.lessonOrderInput.value = lesson.order || 1;
      if (els.lessonExplanationInput) els.lessonExplanationInput.value = lesson.explanationHtml || "";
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

els.addUnitBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const title = els.newUnitTitle?.value.trim();
  if (!gradeId || !title) {
    showStatus("أدخل اسم الوحدة أولاً.", "error");
    return;
  }

  try {
    if (editingUnitId) {
      const targetId = editingUnitId;
      await updateUnit(gradeId, targetId, title, els.newUnitOrder?.value || 1);
      editingUnitId = null;
      if (els.newUnitTitle) els.newUnitTitle.value = "";
      if (els.newUnitOrder) els.newUnitOrder.value = 1;
      if (els.addUnitBtn) els.addUnitBtn.textContent = "إضافة وحدة";
      await refreshUnits();
      if (els.admUnit) els.admUnit.value = targetId;
      await refreshLessons();
      showStatus("تم تعديل الوحدة بنجاح.");
    } else {
      const newUnitId = await addUnit(gradeId, title, els.newUnitOrder?.value || 1);
      if (els.newUnitTitle) els.newUnitTitle.value = "";
      await refreshUnits();
      if (els.admUnit) els.admUnit.value = newUnitId;
      await refreshLessons();
      showStatus("تمت إضافة الوحدة بنجاح.");
    }
  } catch (err) {
    showStatus("حدث خطأ أثناء حفظ الوحدة.", "error");
  }
});

els.docxFileInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    showStatus("جاري استيراد النص والمعادلات من ملف Word...");
    const html = await convertDocxFileToHtml(file);
    if (els.lessonExplanationInput) els.lessonExplanationInput.value = html;
    showStatus("تم استيراد محتوى ملف Word والكسور والرموز إلى حقل شرح الدرس.");
  } catch (err) {
    showStatus(err.message || "تعذر قراءة ملف Word.", "error");
  }
});

els.saveLessonBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const title = els.lessonTitleInput?.value.trim();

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
        bookType: els.lessonBookInput?.value || "جبر",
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
  } catch (err) {
    showStatus("حدث خطأ أثناء حفظ الدرس.", "error");
  }
});

els.clearLessonFormBtn?.addEventListener("click", () => {
  editingLessonId = null;
  if (els.lessonTitleInput) els.lessonTitleInput.value = "";
  if (els.lessonExplanationInput) els.lessonExplanationInput.value = "";
  if (els.docxFileInput) els.docxFileInput.value = "";
});

async function refreshLessonBank() {
  if (!els.questionsList) return;
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;

  if (!gradeId || !unitId || !lessonId) {
    setHtmlSafe(els.questionsList, "<p>اختر درساً لعرض بنك الأسئلة الخاص به.</p>");
    return;
  }

  const questions = await getLessonQuestions(gradeId, unitId, lessonId);
  setHtmlSafe(
    els.questionsList,
    questions.length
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
      : "<p>لا توجد أسئلة في بنك هذا الدرس بعد.</p>"
  );

  await renderMath(els.questionsList);

  els.questionsList.querySelectorAll(".del-q-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteLessonQuestion(gradeId, unitId, lessonId, btn.dataset.id);
      await refreshLessonBank();
      showStatus("تم حذف السؤال من بنك الدرس.");
    });
  });
}

els.addQuestionBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;
  const questionText = els.qTextInput?.value.trim();
  const options = (els.qOptionsInput?.value || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const correctAnswer = els.qCorrectInput?.value.trim();

  if (!lessonId || !questionText || !correctAnswer) {
    showStatus("اختر الدرس وأدخل نص السؤال والإجابة الصحيحة.", "error");
    return;
  }

  await addLessonQuestion(gradeId, unitId, lessonId, {
    questionText,
    type: "mcq",
    options,
    correctAnswer,
    difficulty: els.qDifficultyInput?.value || "متوسط",
    source: "manual"
  });

  if (els.qTextInput) els.qTextInput.value = "";
  if (els.qOptionsInput) els.qOptionsInput.value = "";
  if (els.qCorrectInput) els.qCorrectInput.value = "";
  await refreshLessonBank();
  showStatus("تم حفظ السؤال في بنك أسئلة الدرس.");
});

els.importBankDocxBtn?.addEventListener("click", async () => {
  const gradeId = els.admGrade?.value;
  const unitId = els.admUnit?.value;
  const lessonId = els.admLesson?.value;
  const file = els.bankDocxFileInput?.files?.[0];

  if (!gradeId || !unitId || !lessonId) {
    showStatus("اختر الصف والوحدة والدرس أولاً.", "error");
    return;
  }
  if (!file) {
    showStatus("اختر ملف Word (.docx) يحتوي على التمارين أولاً.", "error");
    return;
  }

  try {
    showStatus("جاري قراءة ملف Word واستخراج التمارين وخياراتها...", "info");
    const html = await convertDocxFileToHtml(file);
    const parsedQuestions = parseQuestionsFromDocxHtml(html, els.qDifficultyInput?.value || "متوسط");

    if (!parsedQuestions.length) {
      showStatus("لم يتم العثور على تمارين واضحة داخل الملف.", "error");
      return;
    }

    for (const q of parsedQuestions) {
      await addLessonQuestion(gradeId, unitId, lessonId, q);
    }

    if (els.bankDocxFileInput) els.bankDocxFileInput.value = "";
    await refreshLessonBank();
    showStatus(`تم استيراد ${parsedQuestions.length} تمارين إلى بنك أسئلة الدرس بنجاح.`);
  } catch (err) {
    showStatus(err?.message || "تعذر استيراد التمارين من ملف Word.", "error");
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
    showStatus("جاري توليد الأسئلة عبر Gemini (ميزة اختيارية)...");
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
      : "<p>لا يوجد مستخدمون مسجلون بعد.</p>"
  );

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

els.admGrade?.addEventListener("change", refreshUnits);
els.admUnit?.addEventListener("change", refreshLessons);
els.admLesson?.addEventListener("change", refreshLessonBank);
