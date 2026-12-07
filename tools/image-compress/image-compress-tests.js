// 画像の圧縮・リサイズ ツール ロジックテスト
// ツールHTML内の「圧縮計算ロジック（テスト対象）」ブロックを抽出して検証する。
// サイズ計算・形式決定・削減率・ファイル名・形式判定を確認する。
// 実行: node image-compress-tests.js
// 対象HTMLの解決順: 環境変数 IMAGE_COMPRESS_HTML → 同じフォルダの index.html
// （リポジトリ配置）→ サイトのソース（開発用配置）
"use strict";
const fs = require("fs");
const path = require("path");

const sameDirHtml = path.join(__dirname, "index.html");
const htmlPath = process.env.IMAGE_COMPRESS_HTML ||
  (fs.existsSync(sameDirHtml) ? sameDirHtml
    : path.join(__dirname, "../site/tools/image-compress/index.html"));
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== 圧縮計算ロジック（テスト対象） =====";
const endMarker = "// ===== 圧縮計算ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { detectFormat, formatFromMime, resolveFormat, planSize, qualityValue, reductionPct, reductionText, fmtSize, outputName, FORMAT_INFO };")();
const { detectFormat, formatFromMime, resolveFormat, planSize, qualityValue, reductionPct, reductionText, fmtSize, outputName } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function approx(a, b, tol) { return Math.abs(a - b) <= tol; }

/* ---------- detectFormat ---------- */
const jpegBytes = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 0]);
const pngBytes = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]);
const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]); // RIFF....WEBP
const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
check("detect jpeg", detectFormat(jpegBytes) === "jpeg");
check("detect png", detectFormat(pngBytes) === "png");
check("detect webp", detectFormat(webpBytes) === "webp");
check("detect gif -> null", detectFormat(gifBytes) === null);
check("detect empty -> null", detectFormat(new Uint8Array(0)) === null);
check("detect null -> null", detectFormat(null) === null);
check("detect RIFF only -> null", detectFormat(new Uint8Array([0x52, 0x49, 0x46, 0x46])) === null);

/* ---------- formatFromMime ---------- */
check("mime jpeg", formatFromMime("image/jpeg") === "jpeg");
check("mime png", formatFromMime("image/png") === "png");
check("mime webp", formatFromMime("image/webp") === "webp");
check("mime gif -> null", formatFromMime("image/gif") === null);

/* ---------- resolveFormat ---------- */
check("keep jpeg", resolveFormat("jpeg", "keep") === "jpeg");
check("keep png", resolveFormat("png", "keep") === "png");
check("keep webp", resolveFormat("webp", "keep") === "webp");
check("keep unknown -> jpeg", resolveFormat(null, "keep") === "jpeg");
check("explicit png from jpeg", resolveFormat("jpeg", "png") === "png");
check("explicit webp from png", resolveFormat("png", "webp") === "webp");
check("explicit jpeg from webp", resolveFormat("webp", "jpeg") === "jpeg");
check("bogus choice -> keep behavior", resolveFormat("png", "bogus") === "png");

/* ---------- planSize ---------- */
let p = planSize(4000, 3000, 0);
check("no limit keeps size", p.width === 4000 && p.height === 3000 && p.scaled === false);
p = planSize(4000, 3000, 1920);
check("landscape to 1920", p.width === 1920 && p.height === 1440 && p.scaled === true);
p = planSize(3000, 4000, 1280);
check("portrait to 1280", p.width === 960 && p.height === 1280 && p.scaled === true);
p = planSize(1000, 500, 1920);
check("smaller than limit not enlarged", p.width === 1000 && p.height === 500 && p.scaled === false);
p = planSize(1920, 1080, 1920);
check("exactly at limit not scaled", p.width === 1920 && p.height === 1080 && p.scaled === false);
p = planSize(10000, 1, 800);
check("extreme aspect keeps min 1px height", p.width === 800 && p.height === 1);
p = planSize(3333, 2222, 800);
check("rounding", p.width === 800 && p.height === 533);
p = planSize(0, 0, 800);
check("zero size guarded", p.width === 1 && p.height === 1);
p = planSize(2000, 1000, -5);
check("negative limit means no limit", p.width === 2000 && p.height === 1000 && p.scaled === false);

/* ---------- qualityValue ---------- */
check("quality 80 -> 0.8", approx(qualityValue(80), 0.8, 1e-9));
check("quality 100 -> 1.0", approx(qualityValue(100), 1.0, 1e-9));
check("quality 0 clamps to 0.05", approx(qualityValue(0), 0.05, 1e-9));
check("quality 200 clamps to 1.0", approx(qualityValue(200), 1.0, 1e-9));
check("quality NaN -> 0.8", approx(qualityValue("abc"), 0.8, 1e-9));
check("quality string 50 -> 0.5", approx(qualityValue("50"), 0.5, 1e-9));

/* ---------- reductionPct / reductionText ---------- */
check("reduction half", approx(reductionPct(1000, 500), 50, 1e-9));
check("reduction none", approx(reductionPct(1000, 1000), 0, 1e-9));
check("reduction increase negative", approx(reductionPct(1000, 1500), -50, 1e-9));
check("reduction before 0 -> 0", reductionPct(0, 100) === 0);
check("reduction text down", reductionText(1000, 500) === "50.0% 小さくなりました");
check("reduction text up", reductionText(1000, 1500) === "50.0% 大きくなりました");
check("reduction text same", reductionText(1000, 1000) === "サイズは変わりませんでした");
check("reduction text decimal", reductionText(3000, 1000) === "66.7% 小さくなりました");

/* ---------- fmtSize ---------- */
check("fmt B", fmtSize(500) === "500 B");
check("fmt KB", fmtSize(2048) === "2.0 KB");
check("fmt MB", fmtSize(3 * 1024 * 1024) === "3.00 MB");

/* ---------- outputName ---------- */
check("name jpeg", outputName("photo.png", "jpeg") === "photo-compressed.jpg");
check("name png", outputName("photo.jpg", "png") === "photo-compressed.png");
check("name webp", outputName("a.b.webp", "webp") === "a.b-compressed.webp");
check("name no ext", outputName("photo", "jpeg") === "photo-compressed.jpg");
check("name empty", outputName("", "png") === "image-compressed.png");

/* ---------- ページ全体の静的チェック ---------- */
check("no external script", !/<script[^>]+src=/i.test(html));
check("no external stylesheet", !/<link[^>]+rel=["']stylesheet/i.test(html));
check("no Claude string", !html.includes("Claude"));
check("beacon count path present", html.includes("/count/image-compress/"));
check("github link present", html.includes("github.com/musing-lab/musing-lab-tools"));
check("honest re-encode note present", html.includes("再エンコード"));
check("metadata note present", html.includes("メタデータは取り除かれます") || html.includes("メタデータは、再エンコード") || html.includes("取り除かれます"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
