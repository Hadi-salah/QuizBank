const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json({ limit: "1mb" }));

const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(PUBLIC_DIR, "data");

app.use(express.static(PUBLIC_DIR));

const ALLOWED_CATEGORIES = new Set(["general", "sports", "technology", "history", "medical"]);

function safeCategory(cat) {
  const c = String(cat || "general").toLowerCase().trim();
  return ALLOWED_CATEGORIES.has(c) ? c : "general";
}

function validateQuestionPayload(body) {
  const type = String(body.type || "").toUpperCase();
  const category = safeCategory(body.category);

  const question = String(body.question || "").trim();
  if (question.length < 3) return { ok: false, message: "نص السؤال غير صالح." };

  if (type !== "MCQ" && type !== "TF") return { ok: false, message: "type يجب أن يكون MCQ أو TF." };

  let options = body.options;
  let correctIndex = Number(body.correctIndex);

  if (type === "TF") {
    options = ["True", "False"];
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 1) {
      return { ok: false, message: "correctIndex في TF يجب أن يكون 0 أو 1." };
    }
  } else {
    if (!Array.isArray(options) || options.length < 2) {
      return { ok: false, message: "options يجب أن تكون Array وفيها خيارات." };
    }
    options = options.map(x => String(x).trim());
    if (options.some(o => o.length < 1)) {
      return { ok: false, message: "يوجد خيار فارغ ضمن options." };
    }
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      return { ok: false, message: "correctIndex خارج نطاق الخيارات." };
    }
  }

  return {
    ok: true,
    data: { type, category, question, options, correctIndex }
  };
}

function readJsonArray(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf8");
  if (!raw.trim()) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed;
}

function writeJsonArray(filePath, arr) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), "utf8");
}

app.post("/api/add-question", (req, res) => {
  try {
    const check = validateQuestionPayload(req.body);
    if (!check.ok) return res.status(400).json({ message: check.message });

    const { type, category, question, options, correctIndex } = check.data;

    const fileName = `questions.${category}.json`;
    const filePath = path.join(DATA_DIR, fileName);

    const arr = readJsonArray(filePath);

    const exists = arr.some(q =>
      String(q.type || "").toUpperCase() === type &&
      String(q.question || "").trim() === question
    );
    if (exists) {
      return res.status(409).json({ message: "هذا السؤال موجود مسبقًا في نفس الفئة." });
    }

    const maxId = arr.reduce((m, q) => Math.max(m, Number(q.id) || 0), 0);
    const id = maxId + 1;

    const added = { id, type, question, options, correctIndex };

    arr.push(added);
    writeJsonArray(filePath, arr);

    return res.json({ message: "تمت إضافة السؤال بنجاح", added: { ...added, category } });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "خطأ في السيرفر", error: String(err.message || err) });
  }
});

const PORT = Number(process.env.PORT || 3000);

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
  console.log(`📁 Serving: ${PUBLIC_DIR}`);
});
