// Base64変換ツール ロジックテスト
// ツールHTML内の「変換ロジック（テスト対象）」ブロックを抽出して検証する。
// 実行: node base64-tests.js   （BASE64_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/base64/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.BASE64_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== 変換ロジック（テスト対象） =====";
const endMarker = "// ===== 変換ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { base64Encode, base64Decode };")();
const { base64Encode, base64Decode } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function throws(fn) { try { fn(); return false; } catch (e) { return true; } }

/* ---------- エンコード ---------- */
check("英字: Hello", base64Encode("Hello", false) === "SGVsbG8=");
check("日本語: こんにちは", base64Encode("こんにちは", false) === "44GT44KT44Gr44Gh44Gv");
check("空文字", base64Encode("", false) === "");
check("標準では + を含む", base64Encode(">>>", false) === "Pj4+");
check("標準では / を含む", base64Encode("???", false) === "Pz8/");
check("URL-safeでは - に置換", base64Encode(">>>", true) === "Pj4-");
check("URL-safeでは _ に置換し = を付けない", base64Encode("???", true) === "Pz8_");
check("URL-safe: パディングなし", !base64Encode("Hello", true).includes("="));

/* ---------- デコードと往復 ---------- */
check("デコード: Hello", base64Decode("SGVsbG8=", false) === "Hello");
check("デコード: 日本語", base64Decode("44GT44KT44Gr44Gh44Gv", false) === "こんにちは");
check("往復: 日本語＋絵文字", base64Decode(base64Encode("ちいかわ🎉テスト", false), false) === "ちいかわ🎉テスト");
check("往復: URL-safe", base64Decode(base64Encode("仕事のメモ>>>???", true), true) === "仕事のメモ>>>???");
check("往復: 長文（チャンク境界）", (() => {
  const long = "あ".repeat(20000) + "end";
  return base64Decode(base64Encode(long, false), false) === long;
})());
check("デコード: パディングなしでも読める", base64Decode("SGVsbG8", false) === "Hello");
check("デコード: URL-safe文字列を標準指定でも読める", base64Decode("Pj4-", false) === ">>>");
check("デコード: 改行・空白が混ざっても読める", base64Decode("SGVs\nbG8= ", false) === "Hello");

/* ---------- エラーケース ---------- */
check("エラー: 使えない文字", throws(() => base64Decode("SGVsbG8!", false)));
check("エラー: 日本語そのものはBase64ではない", throws(() => base64Decode("こんにちは", false)));
check("エラー: 長さが不正（%4==1）", throws(() => base64Decode("A", false)));
check("エラー: 空入力", throws(() => base64Decode("   ", false)));
check("エラー: UTF-8でないバイト列", throws(() => base64Decode("//8=", false)));

/* ---------- ページの静的チェック ---------- */
check("計測パスの基底がある", html.includes("/count/base64/"));
check("use を数える", html.includes('count("use")'));
check("share を数える", html.includes('count("share")'));
check("外部スクリプトを読み込んでいない", !/<script[^>]+src=/.test(html));
check("外部CSSを読み込んでいない", !/<link[^>]+stylesheet/.test(html));
check("外部フォントを読み込んでいない", !html.includes("fonts.googleapis") && !html.includes("fonts.gstatic"));
check("「Claude」の混入がない", !html.includes("Claude"));
check("安全の節がある", html.includes("安全の仕組みと、確かめ方"));
check("ビーコンの開示がある", html.includes("cloudflareinsights.com"));
check("サンプルボタンがある", html.includes("sampleBtn"));
check("コピーボタンがある", html.includes("copyBtn"));

console.log("\nbase64 tests: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
