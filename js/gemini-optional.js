const STORAGE_KEY = "taha_math_optional_gemini_key_v2";

export function getSavedGeminiKey() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function saveGeminiKey(key) {
  try {
    const clean = (key || "").trim();
    if (clean) {
      localStorage.setItem(STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // تجاهل أخطاء التخزين المحلي دون تعطيل المنصة
  }
}

export async function generateQuestionsOptional({ apiKey, lessonTitle, lessonText, count = 5 }) {
  const key = (apiKey || getSavedGeminiKey() || "").trim();
  if (!key) {
    throw new Error("ميزة Gemini اختيارية وغير مفعّلة (لا يوجد مفتاح). يمكنك إضافة الأسئلة يدوياً بكل سهولة.");
  }

  const prompt = `أنت مساعد لمعلم رياضيات للمرحلة الإعدادية في سوريا (الصفوف 7-9).
أنشئ ${count} أسئلة اختيار من متعدد باللغة العربية للدرس: "${lessonTitle}".
اعتمد فقط على النص التالي دون الخروج عن المنهج:
"""${(lessonText || lessonTitle).slice(0, 3000)}"""

أعد النتيجة بصيغة JSON فقط كمصفوفة كائنات بهذا الشكل:
[
  {
    "questionText": "نص السؤال",
    "options": ["خيار 1", "خيار 2", "خيار 3", "خيار 4"],
    "correctAnswer": "الخيار الصحيح",
    "difficulty": "سهل"
  }
]`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    }
  );

  if (!response.ok) {
    throw new Error("تعذر الاتصال بـ Gemini حالياً. المنصة مستمرة بالعمل ويمكنك إضافة الأسئلة يدوياً.");
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error("لم يتمكن Gemini من إرجاع أسئلة منسقة. يمكنك إدخال الأسئلة يدوياً.");
  }

  const parsed = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("قائمة الأسئلة الناتجة فارغة.");
  }

  return parsed.map((q) => ({
    questionText: String(q.questionText || "").trim(),
    type: "mcq",
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    correctAnswer: String(q.correctAnswer || "").trim(),
    difficulty: ["سهل", "متوسط", "صعب"].includes(q.difficulty) ? q.difficulty : "متوسط",
    source: "gemini"
  })).filter((q) => q.questionText);
}
