function decodeXmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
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

  // استخراج أي نصوص رياضية متبقية
  out = out.replace(/<[^>]+>/g, " ");
  return decodeXmlEntities(out)
    .replace(/\s+/g, " ")
    .replace(/\{\s+/g, "{")
    .replace(/\s+\}/g, "}")
    .trim();
}

async function extractOmmlEquationsFromDocx(file) {
  if (typeof window.JSZip === "undefined") return [];
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) return [];

  const xmlText = await docXmlFile.async("string");
  const equations = [];

  // المعادلات المستقلة m:oMathPara والمعادلات المضمّنة m:oMath
  const paraMatches = [...xmlText.matchAll(/<m:oMathPara>([\s\S]*?)<\/m:oMathPara>/g)];
  for (const m of paraMatches) {
    const latex = convertOmmlNodeToLatex(m[1]);
    if (latex) equations.push({ display: true, latex });
  }

  const inlineMatches = [...xmlText.matchAll(/<m:oMath>([\s\S]*?)<\/m:oMath>/g)];
  for (const m of inlineMatches) {
    if (xmlText.includes(`<m:oMathPara>`)) {
      // تجنب التكرار إذا كانت مضمّنة داخل oMathPara
      const insidePara = paraMatches.some((p) => p[0].includes(m[0]));
      if (insidePara) continue;
    }
    const latex = convertOmmlNodeToLatex(m[1]);
    const fallbackText = extractMathTextNodes(m[1]);
    const finalExpr = latex || fallbackText;
    if (finalExpr) equations.push({ display: false, latex: finalExpr });
  }

  return equations;
}

export async function convertDocxFileToHtml(file) {
  if (!file) return "";
  if (typeof window.mammoth === "undefined") {
    throw new Error("مكتبة قراءة ملفات Word غير متوفرة حالياً.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  let html = result.value || "";

  // استخراج معادلات Word وتضمينها بصيغة MathJax إذا لم تظهر تلقائياً
  const equations = await extractOmmlEquationsFromDocx(file);
  let equationsSection = "";
  if (equations.length > 0) {
    const itemsHtml = equations
      .map((eq, idx) =>
        eq.display
          ? `<div class="math-eq-item"><strong>معادلة ${idx + 1}:</strong> $$${eq.latex}$$</div>`
          : `<span class="math-eq-inline">$${eq.latex}$</span>`
      )
      .join(" ");

    equationsSection = `
      <div class="imported-docx-equations" dir="rtl">
        <h4>المعادلات والكسور المستخرجة من ملف Word:</h4>
        <div>${itemsHtml}</div>
      </div>
    `;
  }

  return `<div class="math-rtl-doc" dir="rtl">${html}${equationsSection}</div>`;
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
