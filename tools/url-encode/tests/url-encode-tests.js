// URLエンコード／デコードツール ロジックテスト
// ツールHTML内の「変換ロジック（テスト対象）」ブロックを抽出して検証する。
// 実行: node url-encode-tests.js   （URL_ENCODE_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/url-encode/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.URL_ENCODE_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== 変換ロジック（テスト対象） =====";
const endMarker = "// ===== 変換ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { urlEncodeText, urlDecodeText };")();
const { urlEncodeText, urlDecodeText } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function throws(fn) { try { fn(); return false; } catch (e) { return true; } }

/* ---------- encodeURIComponent方式 ---------- */
check("component: 予約文字を全部変換", urlEncodeText("a/b?c=d&e", "component") === "a%2Fb%3Fc%3Dd%26e");
check("component: 日本語", urlEncodeText("ちいかわ", "component") === "%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F");
check("component: 空白は %20", urlEncodeText("a b", "component") === "a%20b");
check("component: # も変換", urlEncodeText("a#b", "component") === "a%23b");

/* ---------- encodeURI方式 ---------- */
check("uri: 区切り文字は残る", urlEncodeText("https://example.com/?q=a&x=1", "uri") === "https://example.com/?q=a&x=1");
check("uri: 日本語と空白だけ変換", urlEncodeText("https://example.com/検索?q=a b", "uri") === "https://example.com/%E6%A4%9C%E7%B4%A2?q=a%20b");
check("uri と component で結果が違う", urlEncodeText("a/b", "uri") !== urlEncodeText("a/b", "component"));

/* ---------- デコードと往復 ---------- */
const samples = [
  "こんにちは世界",
  "https://example.com/パス?クエリ=値&もう一つ=2",
  "記号 !~*'() と 空白",
  "絵文字🎉テスト"
];
for (const mode of ["component", "uri"]) {
  for (const smp of samples) {
    check("往復(" + mode + "): " + smp.slice(0, 10), urlDecodeText(urlEncodeText(smp, mode), mode) === smp);
  }
}
check("デコード: 日本語", urlDecodeText("%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F", "component") === "ちいかわ");
check("デコード(uri): %2F は残る（decodeURIの仕様）", urlDecodeText("a%2Fb", "uri") === "a%2Fb");
check("デコード(component): %2F は / に戻る", urlDecodeText("a%2Fb", "component") === "a/b");

/* ---------- エラーケース ---------- */
check("エラー: %zz はデコードできない", throws(() => urlDecodeText("%zz", "component")));
check("エラー: 途中で切れたUTF-8", throws(() => urlDecodeText("%E3%81", "component")));
check("エラー: % が単独で残る", throws(() => urlDecodeText("100%", "component")));

/* ---------- ページの静的チェック ---------- */
check("計測パスの基底がある", html.includes("/count/url-encode/"));
check("use を数える", html.includes('count("use")'));
check("share を数える", html.includes('count("share")'));
check("外部スクリプトを読み込んでいない", !/<script[^>]+src=/.test(html));
check("外部CSSを読み込んでいない", !/<link[^>]+stylesheet/.test(html));
check("外部フォントを読み込んでいない", !html.includes("fonts.googleapis") && !html.includes("fonts.gstatic"));
check("「Claude」の混入がない", !html.includes("Claude"));
check("安全の節がある", html.includes("安全の仕組みと、確かめ方"));
check("ビーコンの開示がある", html.includes("cloudflareinsights.com"));
check("方式の説明がある", html.includes("encodeURIComponent") && html.includes("encodeURI"));
check("サンプルボタンがある", html.includes("sampleBtn"));
check("コピーボタンがある", html.includes("copyBtn"));

console.log("\nurl-encode tests: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
