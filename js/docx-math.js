function decodeXmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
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

async function extractParagraphEquationsFromDocx(file) {
  if (typeof window.JSZip === "undefined") return [];
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) return [];

  const xmlText = await docXmlFile.async("string");
  const paragraphs = [...xmlText.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)];
  const result = [];

  for (const pMatch of paragraphs) {
    const pXml = pMatch[1];
    const pText = [...pXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
      .map((t) => decodeXmlEntities(t[1]))
      .join("")
      .replace(/\s+/g, " ")
      .trim();

    const eqs = [];
    const paraEqs = [...pXml.matchAll(/<m:oMathPara>([\s\S]*?)<\/m:oMathPara>/g)];
    for (const pe of paraEqs) {
      const latex = convertOmmlNodeToLatex(pe[1]);
      if (latex) eqs.push({ display: true, latex });
    }

    const inlineEqs = [...pXml.matchAll(/<m:oMath>([\s\S]*?)<\/m:oMath>/g)];
    for (const ie of inlineEqs) {
      const insidePara = paraEqs.some((pe) => pe[0].includes(ie[0]));
      if (insidePara) continue;
      const latex = convertOmmlNodeToLatex(ie[1]) || extractMathTextNodes(ie[1]);
      if (latex) eqs.push({ display: false, latex });
    }

    if (eqs.length > 0) {
      result.push({
        text: pText,
        normText: normalizeArabicText(pText),
        equations: eqs
      });
    }
  }

  return result;
}

function buildEquationsHtml(equations) {
  return equations
    .map((eq) =>
      eq.display
        ? `<div class="math-eq-inline-block" dir="ltr">$$${eq.latex}$$</div>`
        : `<span class="math-eq-inline" dir="ltr">$${eq.latex}$</span>`
    )
    .join(" ");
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

  const docEqParagraphs = await extractParagraphEquationsFromDocx(file);
  const htmlBlocks = [...container.querySelectorAll("p, li, h1, h2, h3, h4, td, th")];
  const matchedEqIndices = new Set();

  for (const blockEl of htmlBlocks) {
    const normBlock = normalizeArabicText(blockEl.textContent || "");
    if (!normBlock) continue;

    const matchIdx = docEqParagraphs.findIndex((item, idx) => {
      if (matchedEqIndices.has(idx) || !item.normText) return false;
      const shortBlock = normBlock.slice(0, 24);
      const shortDoc = item.normText.slice(0, 24);
      return (
        normBlock.includes(item.normText) ||
        item.normText.includes(normBlock) ||
        (shortBlock.length >= 6 && item.normText.includes(shortBlock)) ||
        (shortDoc.length >= 6 && normBlock.includes(shortDoc))
      );
    });

    if (matchIdx !== -1) {
      matchedEqIndices.add(matchIdx);
      const span = document.createElement("span");
      span.innerHTML = ` ${buildEquationsHtml(docEqParagraphs[matchIdx].equations)}`;
      blockEl.appendChild(span);
    }
  }

  // توزيع أي معادلات متبقية على الفقرات غير الفارغة بالترتيب داخل الدرس دون عنوان مجمّع في الأسفل
  const remainingEqs = docEqParagraphs
    .filter((_, idx) => !matchedEqIndices.has(idx))
    .flatMap((x) => x.equations);

  if (remainingEqs.length > 0) {
    const nonEmptyBlocks = htmlBlocks.filter((el) => (el.textContent || "").trim().length > 0);
    if (nonEmptyBlocks.length > 0) {
      const step = Math.max(1, Math.floor(nonEmptyBlocks.length / remainingEqs.length));
      let eqIndex = 0;
      for (let i = 0; i < nonEmptyBlocks.length && eqIndex < remainingEqs.length; i += step) {
        const span = document.createElement("span");
        span.innerHTML = ` ${buildEquationsHtml([remainingEqs[eqIndex]])}`;
        nonEmptyBlocks[i].appendChild(span);
        eqIndex++;
      }
      while (eqIndex < remainingEqs.length) {
        const span = document.createElement("span");
        span.innerHTML = ` ${buildEquationsHtml([remainingEqs[eqIndex]])}`;
        nonEmptyBlocks[nonEmptyBlocks.length - 1].appendChild(span);
        eqIndex++;
      }
    } else {
      const p = document.createElement("p");
      p.innerHTML = buildEquationsHtml(remainingEqs);
      container.appendChild(p);
    }
  }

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
