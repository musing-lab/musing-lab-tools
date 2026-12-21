// 文字数カウンター ロジックテスト
// ツールHTML内の「集計ロジック（テスト対象）」ブロックを抽出して検証する。
// 実行: node char-counter-tests.js   （CHAR_COUNTER_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/char-counter/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.CHAR_COUNTER_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== 集計ロジック（テスト対象） =====";
const endMarker = "// ===== 集計ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { analyzeText, xWeightedLength, countLines, countParagraphs, countWords, codePointCount, X_LIMIT };")();
const { analyzeText, xWeightedLength, countLines, countParagraphs, countWords, codePointCount, X_LIMIT } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function eq(name, got, want) { check(name + " (got=" + got + ", want=" + want + ")", got === want); }

/* ---------- 空・基本 ---------- */
(() => {
  const r = analyzeText("");
  eq("空: 全体", r.chars, 0);
  eq("空: 空白除く", r.noWhitespace, 0);
  eq("空: 改行除く", r.noNewlines, 0);
  eq("空: 単語", r.words, 0);
  eq("空: 行", r.lines, 0);
  eq("空: 段落", r.paragraphs, 0);
  eq("空: 原稿用紙ceil", r.genkoCeil, 0);
  eq("空: X重み", r.xWeighted, 0);
  const w = analyzeText(" 　\n\t");
  eq("空白のみ: 全体", w.chars, 4);
  eq("空白のみ: 空白除く", w.noWhitespace, 0);
  eq("空白のみ: 単語", w.words, 0);
  eq("空白のみ: 段落", w.paragraphs, 0);
})();

/* ---------- 日本語・コードポイント ---------- */
(() => {
  eq("日本語5文字", analyzeText("あいうえお").chars, 5);
  eq("サロゲートペア漢字は1文字", codePointCount("𐮷"), 1); // U+20BB7
  eq("絵文字は1文字", codePointCount("😀"), 1);
  eq("絵文字3つ", codePointCount("😀😀😀"), 3);
  eq("結合文字はコードポイント分", codePointCount("が"), 2); // か + U+3099
  eq("ZWJ絵文字はコードポイント分", codePointCount("👨‍👩‍👧"), 5); // 3人 + ZWJ×2
  eq("国旗絵文字はコードポイント分", codePointCount("🇯🇵"), 2); // 地域指示子×2
})();

/* ---------- 内訳 ---------- */
(() => {
  const r = analyzeText("a b　c\nd"); // 半角・全角スペース混在
  eq("内訳: 全体", r.chars, 7);
  eq("内訳: 空白・改行除く", r.noWhitespace, 4);
  eq("内訳: 改行のみ除く", r.noNewlines, 6);
  const r2 = analyzeText("a b\nc");
  eq("改行のみ除く: スペースは残る", r2.noNewlines, 4);
  eq("空白除く: 改行も除く", r2.noWhitespace, 3);
})();

/* ---------- 単語数 ---------- */
(() => {
  eq("単語: 英文2語", countWords("hello world"), 2);
  eq("単語: 前後の空白", countWords("  a  b  "), 2);
  eq("単語: 改行区切り", countWords("a\nb\tc"), 3);
  eq("単語: 日本語は1塊", countWords("あいうえお"), 1);
  eq("単語: 空", countWords(""), 0);
})();

/* ---------- 行数（改行コード混在） ---------- */
(() => {
  eq("行: 1行", countLines("abc"), 1);
  eq("行: LF", countLines("a\nb"), 2);
  eq("行: CRLF混在", countLines("a\r\nb\rc\nd"), 4);
  eq("行: 末尾改行は数えない", countLines("a\n"), 1);
  eq("行: 末尾空行", countLines("a\n\n"), 2);
  eq("行: 空行あり", countLines("a\n\nb"), 3);
  eq("行: 空", countLines(""), 0);
  eq("行: 改行のみ", countLines("\n"), 1);
})();

/* ---------- 段落数 ---------- */
(() => {
  eq("段落: 1段落", countParagraphs("a\nb"), 1);
  eq("段落: 空行区切り", countParagraphs("a\n\nb"), 2);
  eq("段落: 空白行も空行", countParagraphs("a\n \nb"), 2);
  eq("段落: 連続空行", countParagraphs("a\n\n\n\nb"), 2);
  eq("段落: 前後の空行", countParagraphs("\n\na\n\n"), 1);
  eq("段落: CRLF", countParagraphs("a\r\n\r\nb"), 2);
  eq("段落: 空", countParagraphs(""), 0);
})();

/* ---------- 原稿用紙換算 ---------- */
(() => {
  eq("原稿: 400字=1枚", analyzeText("あ".repeat(400)).genkoCeil, 1);
  eq("原稿: 401字=2枚(切り上げ)", analyzeText("あ".repeat(401)).genkoCeil, 2);
  eq("原稿: 800字=2.0枚", analyzeText("あ".repeat(800)).genko, 2);
  eq("原稿: 200字=0.5枚", analyzeText("あ".repeat(200)).genko, 0.5);
})();

/* ---------- X重み付け ---------- */
(() => {
  eq("X: 英字5", xWeightedLength("hello"), 5);
  eq("X: 日本語3=6", xWeightedLength("あいう"), 6);
  eq("X: 絵文字=2", xWeightedLength("😀"), 2);
  eq("X: URLは23", xWeightedLength("https://example.com/abcdef"), 23);
  eq("X: URL2件", xWeightedLength("https://a.example https://b.example"), 23 + 1 + 23);
  eq("X: 混在", xWeightedLength("見て https://example.com あ"), 2 + 2 + 1 + 23 + 1 + 2);
  eq("X: 上限は280", X_LIMIT, 280);
  const at = analyzeText("あ".repeat(140));
  eq("X境界: 日本語140字で残り0", at.sns[0].remaining, 0);
  check("X境界: 140字は超過でない", at.sns[0].over === false);
  const over = analyzeText("あ".repeat(141));
  eq("X境界: 141字で残り-2", over.sns[0].remaining, -2);
  check("X境界: 141字は超過", over.sns[0].over === true);
  const en = analyzeText("a".repeat(280));
  eq("X境界: 英字280で残り0", en.sns[0].remaining, 0);
  eq("X境界: 英字281で残り-1", analyzeText("a".repeat(281)).sns[0].remaining, -1);
})();

/* ---------- SNS上限 ---------- */
(() => {
  const r = analyzeText("あ".repeat(500));
  eq("Threads: 500字で残り0", r.sns[2].remaining, 0);
  eq("Threads: 501字で残り-1", analyzeText("あ".repeat(501)).sns[2].remaining, -1);
  eq("Instagram: 500字で残り1700", r.sns[1].remaining, 1700);
  eq("Instagram: 2200字で残り0", analyzeText("あ".repeat(2200)).sns[1].remaining, 0);
})();

/* ---------- 長文 ---------- */
(() => {
  const big = "あいうえお".repeat(20000); // 100,000文字
  const r = analyzeText(big);
  eq("長文: 10万文字", r.chars, 100000);
  eq("長文: 原稿用紙250枚", r.genkoCeil, 250);
  const lines = analyzeText(("行です\n").repeat(10000));
  eq("長文: 1万行", lines.lines, 10000);
})();

/* ---------- ページの静的チェック ---------- */
(() => {
  check("静的: 外部スクリプトを読み込んでいない", !/<script[^>]+src=/.test(html));
  check("静的: 外部CSSを読み込んでいない", !/<link[^>]+rel="stylesheet"/.test(html));
  check("静的: 計測パス use がある", html.includes("/count/char-counter/\" + step") || html.includes("/count/char-counter/"));
  check("静的: 計測パスが char-counter", html.includes('"/count/char-counter/"'));
  check("静的: ビーコン開示がある", html.includes("cloudflareinsights.com"));
  check("静的: 絶対に安全と言っていない", !html.includes("絶対に安全です"));
  check("静的: 個人名・禁止文字列がない", !html.includes("Claude") && !html.includes("安斎") && !html.includes("健志"));
  check("静的: localStorageは運営印ml-operatorのみ", (html.match(/localStorage\.(getItem|setItem|removeItem)\("([^"]+)"/g) || []).every(m => m.includes("ml-operator")));
  check("静的: OGP画像が char-counter", html.includes("https://musing-lab.com/ogp/char-counter.png"));
  check("静的: 戻りリンクが /tools/", html.includes('href="/tools/"'));
})();

console.log("char-counter tests: " + pass + " passed, " + fail + " failed");
process.exit(fail > 0 ? 1 : 0);
