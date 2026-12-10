function decodeXmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function escapeHtml(str = "") {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeArabicText(str = "") {
  return str
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function extractMathTextNodes(xmlFragment) {
  const matches = [...xmlFragment.matchAll(/<m:t[^>]*>([\s\S]*?)<\/m:t>/g)];
  return matches.map((m) => decodeXmlEntities(m[1])).join("").trim();
}

function convertOmmlNodeToLatex(ommlXml) {
  let out = ommlXml;

  // تحويل الكسور m:f -> \frac{num}{den}
  out = out.replace(/<m:f>([\s\S]*?)<\/m:f>/g, (_, body) => {
    const numMatch = body.match(/<m:num>([\s\S]*?)<\/m:num>/);
    const denMatch = body.match(/<m:den>([\s\S]*?)<\/m:den>/);
    const num = convertOmmlNodeToLatex(numMatch ? numMatch[1] : "");
    const den = convertOmmlNodeToLatex(denMatch ? denMatch[1] : "");
    return ` \\frac{${num}}{${den}} `;
  });

  // تحويل الجذور m:rad -> \sqrt[deg]{base} أو \sqrt{base}
  out = out.replace(/<m:rad>([\s\S]*?)<\/m:rad>/g, (_, body) => {
    const degMatch = body.match(/<m:deg>([\s\S]*?)<\/m:deg>/);
    const eMatch = body.match(/<m:e>([\s\S]*?)<\/m:e>/);
    const degText = degMatch ? convertOmmlNodeToLatex(degMatch[1]).trim() : "";
    const baseText = convertOmmlNodeToLatex(eMatch ? eMatch[1] : "").trim();
    return degText ? ` \\sqrt[${degText}]{${baseText}} ` : ` \\sqrt{${baseText}} `;
  });

  // تحويل الأسس m:sSup -> {base}^{exp}
  out = out.replace(/<m:sSup>([\s\S]*?)<\/m:sSup>/g, (_, body) => {
    const eMatch = body.match(/<m:e>([\s\S]*?)<\/m:e>/);
    const supMatch = body.match(/<m:sup>([\s\S]*?)<\/m:sup>/);
    const base = convertOmmlNodeToLatex(eMatch ? eMatch[1] : "").trim();
    const sup = convertOmmlNodeToLatex(supMatch ? supMatch[1] : "").trim();
    return `{${base}}^{${sup}}`;
  });

  // تحويل الأدلة السفلية m:sSub -> {base}_{sub}
  out = out.replace(/<m:sSub>([\s\S]*?)<\/m:sSub>/g, (_, body) => {
    const eMatch = body.match(/<m:e>([\s\S]*?)<\/m:e>/);
    const subMatch = body.match(/<m:sub>([\s\S]*?)<\/m:sub>/);
    const base = convertOmmlNodeToLatex(eMatch ? eMatch[1] : "").trim();
    const sub = convertOmmlNodeToLatex(subMatch ? subMatch[1] : "").trim();
    return `{${base}}_{${sub}}`;
  });

  out = out.replace(/<[^>]+>/g, " ");
  return decodeXmlEntities(out)
    .replace(/\s+/g, " ")
    .replace(/\{\s+/g, "{")
    .replace(/\s+\}/g, "}")
    .trim();
}

function buildOrderedParagraphHtml(pXml) {
  // استخراج العناصر بالترتيب الحقيقي داخل الفقرة: إما نص عادي (<w:r>) أو معادلة (<m:oMathPara> / <m:oMath>)
  const tokenRegex = /<m:oMathPara>[\s\S]*?<\/m:oMathPara>|<m:oMath>[\s\S]*?<\/m:oMath>|<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
  const tokens = [...pXml.matchAll(tokenRegex)];
  if (!tokens.length) return null;

  let hasMath = false;
  let plainBuffer = "";
  const parts = [];

  function flushPlainBuffer() {
    if (plainBuffer.length > 0) {
      parts.push(escapeHtml(plainBuffer));
      plainBuffer = "";
    }
  }

  for (const match of tokens) {
    const raw = match[0];

    if (raw.startsWith("<m:oMathPara>") || raw.startsWith("<m:oMath>")) {
      flushPlainBuffer();
      const inner = raw
        .replace(/^<m:oMathPara>|<\/m:oMathPara>$/g, "")
        .replace(/^<m:oMath>|<\/m:oMath>$/g, "");
      const latex = convertOmmlNodeToLatex(inner) || extractMathTextNodes(inner);
      if (latex) {
        hasMath = true;
        const isDisplay = raw.startsWith("<m:oMathPara>");
        parts.push(
          isDisplay
            ? `<div class="math-eq-inline-block" dir="ltr">$$${latex}$$</div>`
            : `<span class="math-eq-inline" dir="ltr">$${latex}$</span>`
        );
      }
    } else if (raw.startsWith("<w:r")) {
      const texts = [...raw.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
        .map((t) => decodeXmlEntities(t[1]))
        .join("");
      const hasTab = /<w:tab\b/.test(raw);
      const hasBreak = /<w:br\b/.test(raw);
      const combined = texts + (hasTab ? " " : "") + (hasBreak ? "\n" : "");
      if (combined) {
        plainBuffer += combined;
      }
    }
  }

  flushPlainBuffer();

  if (!hasMath) return null;

  const plainText = parts
    .join("")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    html: parts.join(""),
    plainText,
    normText: normalizeArabicText(plainText)
  };
}

async function extractOrderedMathParagraphs(file) {
  if (typeof window.JSZip === "undefined") return [];
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) return [];

  const xmlText = await docXmlFile.async("string");
  const paragraphs = [...xmlText.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)];
  const ordered = [];

  for (const pMatch of paragraphs) {
    const built = buildOrderedParagraphHtml(pMatch[1]);
    if (built && built.html.trim()) {
      ordered.push(built);
    }
  }

  return ordered;
}

export async function convertDocxFileToHtml(file) {
  if (!file) return "";
  if (typeof window.mammoth === "undefined") {
    throw new Error("مكتبة قراءة ملفات Word غير متوفرة حالياً.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  const container = document.createElement("div");
  container.innerHTML = result.value || "";

  const orderedMathParagraphs = await extractOrderedMathParagraphs(file);
  const htmlBlocks = [...container.querySelectorAll("p, li, h1, h2, h3, h4, td, th")];
  const usedIndices = new Set();

  for (const blockEl of htmlBlocks) {
    const normBlock = normalizeArabicText(blockEl.textContent || "");
    if (!normBlock) continue;

    // البحث عن الفقرة المطابقة بالترتيب المتسلسل دون تقديم أو تأخير
    const matchIdx = orderedMathParagraphs.findIndex((item, idx) => {
      if (usedIndices.has(idx) || !item.normText) return false;
      const wordsBlock = normBlock.split(" ").filter(Boolean);
      const wordsDoc = item.normText.split(" ").filter(Boolean);
      const commonWords = wordsBlock.filter((w) => w.length >= 2 && wordsDoc.includes(w));
      return (
        normBlock.includes(item.normText) ||
        item.normText.includes(normBlock) ||
        commonWords.length >= Math.min(3, Math.max(1, Math.min(wordsBlock.length, wordsDoc.length)))
      );
    });

    if (matchIdx !== -1) {
      usedIndices.add(matchIdx);
      blockEl.innerHTML = `<span dir="rtl">${orderedMathParagraphs[matchIdx].html}</span>`;
    }
  }

  // إذا وُجدت فقرات معادلات لم تُطابق كتلة HTML، ندرج كل واحدة في فقرة مستقلة بترتيبها الأصلي
  orderedMathParagraphs.forEach((item, idx) => {
    if (!usedIndices.has(idx)) {
      const p = document.createElement("p");
      p.setAttribute("dir", "rtl");
      p.innerHTML = item.html;
      container.appendChild(p);
    }
  });

  return `<div class="math-rtl-doc" dir="rtl">${container.innerHTML}</div>`;
}

export async function renderMath(element = null) {
  if (!window.MathJax) return;

  try {
    if (typeof window.MathJax.typesetPromise === "function") {
      if (element) {
        if (typeof window.MathJax.typesetClear === "function") {
          window.MathJax.typesetClear([element]);
        }
        await window.MathJax.typesetPromise([element]);
      } else {
        await window.MathJax.typesetPromise();
      }
    }
  } catch (err) {
    console.warn("تنبيه MathJax:", err);
  }
}
