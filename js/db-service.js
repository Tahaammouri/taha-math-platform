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

export async function getUnits(gradeId) {
  const q = query(collection(db, "grades", gradeId, "units"), orderBy("order", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addUnit(gradeId, title, order = 1) {
  const ref = await addDoc(collection(db, "grades", gradeId, "units"), {
    title: title.trim(),
    order: Number(order) || 1,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateUnit(gradeId, unitId, title, order = 1) {
  await updateDoc(doc(db, "grades", gradeId, "units", unitId), {
    title: title.trim(),
    order: Number(order) || 1,
    updatedAt: serverTimestamp()
  });
}

export async function deleteUnit(gradeId, unitId) {
  await deleteDoc(doc(db, "grades", gradeId, "units", unitId));
}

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
    bookType: lessonData.bookType || "جبر",
    order: Number(lessonData.order) || 1,
    explanationHtml: lessonData.explanationHtml || "",
    examplesHtml: lessonData.examplesHtml || "",
    exercisesHtml: lessonData.exercisesHtml || "",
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

export async function deleteLessonQuestion(gradeId, unitId, lessonId, questionId) {
  await deleteDoc(
    doc(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "questions", questionId)
  );
}

export async function getLessonQuizzes(gradeId, unitId, lessonId) {
  const snap = await getDocs(
    collection(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "quizzes")
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createLessonQuiz(gradeId, unitId, lessonId, quizData) {
  const ref = await addDoc(
    collection(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "quizzes"),
    {
      title: quizData.title.trim(),
      questionCount: Number(quizData.questionCount) || 5,
      questionIds: quizData.questionIds || [],
      createdAt: serverTimestamp()
    }
  );
  return ref.id;
}

export async function deleteLessonQuiz(gradeId, unitId, lessonId, quizId) {
  await deleteDoc(
    doc(db, "grades", gradeId, "units", unitId, "lessons", lessonId, "quizzes", quizId)
  );
}

export async function getAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function setUserApproval(userId, approved) {
  await updateDoc(doc(db, "users", userId), { approved: Boolean(approved) });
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
