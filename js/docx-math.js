export async function convertDocxFileToHtml(file) {
  if (!file) return "";
  if (typeof window.mammoth === "undefined") {
    throw new Error("مكتبة قراءة ملفات Word غير متوفرة حالياً.");
  }
  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  return `<div dir="rtl">${result.value || ""}</div>`;
}

export async function renderMath(element = null) {
  if (!window.MathJax || typeof window.MathJax.typesetPromise !== "function") {
    return;
  }
  try {
    const targets = element ? [element] : undefined;
    await window.MathJax.typesetPromise(targets);
  } catch (err) {
    console.warn("تنبيه MathJax:", err);
  }
}
