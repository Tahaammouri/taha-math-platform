import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { db } from "./firebase-config.js";

export async function ensureDefaultGrades() {
  const defaults = [
    { id: "grade_7", name: "الصف السابع الأساسي", order: 1 },
    { id: "grade_8", name: "الصف الثامن الأساسي", order: 2 },
    { id: "grade_9", name: "الصف التاسع الأساسي", order: 3 }
  ];
  for (const g of defaults) {
    const ref = doc(db, "grades", g.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { name: g.name, order: g.order });
    }
  }
}

export async function getGrades() {
  const q = query(collection(db, "grades"), orderBy("order", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ================= الكتب التابعة للصف ================= */

export async function getBooks(gradeId) {
  const q = query(collection(db, "grades", gradeId, "books"), orderBy("order", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addBook(gradeId, title, order = 1) {
  const ref = await addDoc(collection(db, "grades", gradeId, "books"), {
    title: title.trim(),
    order: Number(order) || 1,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateBook(gradeId, bookId, title, order = 1) {
  await updateDoc(doc(db, "grades", gradeId, "books", bookId), {
    title: title.trim(),
    order: Number(order) || 1,
    updatedAt: serverTimestamp()
  });
}

export async function deleteBook(gradeId, bookId) {
  await deleteDoc(doc(db, "grades", gradeId, "books", bookId));
}

/* ================= الوحدات ================= */

export async function getUnits(gradeId) {
  const q = query(collection(db, "grades", gradeId, "units"), orderBy("order", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addUnit(gradeId, title, order = 1, bookId = "", bookTitle = "") {
  const ref = await addDoc(collection(db, "grades", gradeId, "units"), {
    title: title.trim(),
    order: Number(order) || 1,
    bookId: bookId || "",
    bookTitle: bookTitle || "",
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateUnit(gradeId, unitId, title, order = 1, bookId = "", bookTitle = "") {
  const payload = {
    title: title.trim(),
    order: Number(order) || 1,
    updatedAt: serverTimestamp()
  };
  if (bookId) payload.bookId = bookId;
  if (bookTitle) payload.bookTitle = bookTitle;
  await updateDoc(doc(db, "grades", gradeId, "units", unitId), payload);
}

export async function deleteUnit(gradeId, unitId) {
  await deleteDoc(doc(db, "grades", gradeId, "units", unitId));
}

/* ================= الدروس ================= */

export async function getLessons(gradeId, unitId) {
  const q = query(
    collection(db, "grades", gradeId, "units", unitId, "lessons"),
    orderBy("order", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveLesson(gradeId, unitId, lessonData, lessonId = null) {
  const payload = {
    title: lessonData.title.trim(),
    bookId: lessonData.bookId || "",
    bookType: lessonData.bookType || "جبر",
    order: Number(lessonData.order) || 1,
    explanationHtml: lessonData.explanationHtml || "",
    examplesHtml: lessonData.examplesHtml || "",
    updatedAt: serverTimestamp()
  };

  if (lessonId) {
    await updateDoc(doc(db, "grades", gradeId, "units", unitId, "lessons", lessonId), payload);
    return lessonId;
  } else {
    payload.createdAt = serverTimestamp();
    const ref = await addDoc(
      collection(db, "grades", gradeId, "units", unitId, "lessons"),
      payload
    );
    return ref.id;
  }
}

export async function deleteLesson(gradeId, unitId, lessonId) {
  await deleteDoc(doc(db, "grades", gradeId, "units", unitId, "lessons", lessonId));
}

/* ================= بنك أسئلة الدرس ================= */

export async function getLessonQuestions(gradeId, unitId, lessonId) {
  const snap = await getDocs(
    collection(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "questions")
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addLessonQuestion(gradeId, unitId, lessonId, questionData) {
  const ref = await addDoc(
    collection(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "questions"),
    {
      questionText: questionData.questionText.trim(),
      imageUrl: (questionData.imageUrl || "").trim(),
      type: questionData.type || "mcq",
      options: Array.isArray(questionData.options) ? questionData.options : [],
      correctAnswer: (questionData.correctAnswer || "").trim(),
      difficulty: questionData.difficulty || "متوسط",
      source: questionData.source || "manual",
      createdAt: serverTimestamp()
    }
  );
  return ref.id;
}

export async function updateLessonQuestion(gradeId, unitId, lessonId, questionId, questionData) {
  await updateDoc(
    doc(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "questions", questionId),
    {
      questionText: questionData.questionText.trim(),
      imageUrl: (questionData.imageUrl || "").trim(),
      type: questionData.type || "mcq",
      options: Array.isArray(questionData.options) ? questionData.options : [],
      correctAnswer: (questionData.correctAnswer || "").trim(),
      difficulty: questionData.difficulty || "متوسط",
      updatedAt: serverTimestamp()
    }
  );
}

export async function deleteLessonQuestion(gradeId, unitId, lessonId, questionId) {
  await deleteDoc(
    doc(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "questions", questionId)
  );
}

/* ================= نماذج امتحانية ودورات الصف التاسع ================= */

export async function getGradeExams(gradeId = "grade_9") {
  const q = query(collection(db, "grades", gradeId, "exams"), orderBy("order", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveGradeExam(gradeId = "grade_9", examData, examId = null) {
  const payload = {
    title: (examData.title || "").trim(),
    category: (examData.category || "دورة امتحانية").trim(),
    yearOrTerm: (examData.yearOrTerm || "").trim(),
    order: Number(examData.order) || 1,
    contentHtml: examData.contentHtml || "",
    updatedAt: serverTimestamp()
  };

  if (examId) {
    await updateDoc(doc(db, "grades", gradeId, "exams", examId), payload);
    return examId;
  }
  payload.createdAt = serverTimestamp();
  const ref = await addDoc(collection(db, "grades", gradeId, "exams"), payload);
  return ref.id;
}

export async function deleteGradeExam(gradeId = "grade_9", examId) {
  await deleteDoc(doc(db, "grades", gradeId, "exams", examId));
}

export async function getExamQuestions(gradeId = "grade_9", examId) {
  const snap = await getDocs(collection(db, "grades", gradeId, "exams", examId, "questions"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addExamQuestion(gradeId = "grade_9", examId, questionData) {
  const ref = await addDoc(
    collection(db, "grades", gradeId, "exams", examId, "questions"),
    {
      questionText: (questionData.questionText || "").trim(),
      imageUrl: (questionData.imageUrl || "").trim(),
      type: questionData.type || "mcq",
      options: Array.isArray(questionData.options) ? questionData.options : [],
      correctAnswer: (questionData.correctAnswer || "").trim(),
      difficulty: questionData.difficulty || "متوسط",
      source: questionData.source || "manual",
      createdAt: serverTimestamp()
    }
  );
  return ref.id;
}

export async function deleteExamQuestion(gradeId = "grade_9", examId, questionId) {
  await deleteDoc(doc(db, "grades", gradeId, "exams", examId, "questions", questionId));
}

/* ================= المستخدمون والإعدادات ================= */

export async function getAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function setUserApproval(userId, approved) {
  await updateDoc(doc(db, "users", userId), { approved: Boolean(approved) });
}

export async function deleteUser(userId) {
  await deleteDoc(doc(db, "users", userId));
}

export async function getSettings() {
  const snap = await getDoc(doc(db, "settings", "general"));
  return snap.exists()
    ? snap.data()
    : { siteTitle: "منصة الأستاذ طه للرياضيات", allowRegistration: true };
}

export async function saveSettings(data) {
  await setDoc(
    doc(db, "settings", "general"),
    {
      siteTitle: (data.siteTitle || "منصة الأستاذ طه للرياضيات").trim(),
      allowRegistration: Boolean(data.allowRegistration),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}
