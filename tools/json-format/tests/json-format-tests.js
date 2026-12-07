// JSON整形・検証ツール ロジックテスト
// ツールHTML内の「変換ロジック（テスト対象）」ブロックを抽出して検証する。
// 実行: node json-format-tests.js   （JSON_FORMAT_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/json-format/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.JSON_FORMAT_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== 変換ロジック（テスト対象） =====";
const endMarker = "// ===== 変換ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { formatJson, minifyJson, validateJson, locateJsonError };")();
const { formatJson, minifyJson, validateJson, locateJsonError } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

/* ---------- 整形 ---------- */
(() => {
  const src = '{"a":1,"b":[1,2],"c":{"d":"x"}}';
  const r = formatJson(src, 2);
  check("整形(2): ok", r.ok === true);
  check("整形(2): 出力一致", r.output === '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ],\n  "c": {\n    "d": "x"\n  }\n}');
  const r4 = formatJson(src, 4);
  check("整形(4): 4スペース", r4.ok && r4.output.includes('\n    "a": 1'));
  const rt = formatJson(src, "tab");
  check("整形(タブ): タブインデント", rt.ok && rt.output.includes('\n\t"a": 1'));
  // 往復一致：整形しても値が変わらない
  check("整形の往復: 値が同じ", deepEq(JSON.parse(formatJson(src, 2).output), JSON.parse(src)));
  // 日本語がそのまま残る
  const jp = formatJson('{"名前":"ちいかわ","公開":true}', 2);
  check("日本語キーが保持される", jp.ok && jp.output.includes('"名前": "ちいかわ"'));
})();

/* ---------- 圧縮 ---------- */
(() => {
  const pretty = '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}';
  const r = minifyJson(pretty);
  check("圧縮: ok", r.ok === true);
  check("圧縮: 1行になる", r.output === '{"a":1,"b":[1,2]}');
  check("圧縮の往復: 値が同じ", deepEq(JSON.parse(r.output), JSON.parse(pretty)));
})();

/* ---------- 検証とエラー位置 ---------- */
(() => {
  check("検証: 正しいJSONはok", validateJson('{"a":[1,2,{"b":null}],"c":"x"}').ok === true);
  check("検証: 数値のみもok", validateJson("42").ok === true);
  check("検証: 空入力はエラー", validateJson("   ").ok === false);

  const e1 = formatJson('{"a":}');
  check("エラー: ok=false", e1.ok === false);
  check("エラー: 位置が特定できる", e1.error && e1.error.position === 5);
  check("エラー: 1行目6文字目", e1.error && e1.error.line === 1 && e1.error.column === 6);

  const e2 = formatJson('{\n  "a": 1,\n  "b": }');
  check("エラー(複数行): 位置が特定できる", e2.ok === false && e2.error.position === 19);
  check("エラー(複数行): 3行目", e2.ok === false && e2.error.line === 3 && e2.error.column === 8);

  check("エラー: 末尾カンマはエラー", validateJson('{"a":1,}').ok === false);
  check("エラー: シングルクォートはエラー", validateJson("{'a':1}").ok === false);
  check("エラー: 末尾の余分な文字はエラー", validateJson('{"a":1} xyz').ok === false);
  check("エラー: 閉じ括弧不足はエラー", validateJson('{"a":[1,2').ok === false);
  check("エラー: 文字列の閉じ忘れはエラー", validateJson('{"a":"x}').ok === false);
  check("エラー: 不正なエスケープはエラー", validateJson('{"a":"\\q"}').ok === false);
  check("正常: エスケープと\\uはok", validateJson('{"a":"\\n\\u3042"}').ok === true);
  check("正常: 指数表記はok", validateJson('{"a":-1.5e+10}').ok === true);
  check("エラー: 先行ゼロはエラー", validateJson('{"a":01}').ok === false);
  check("スキャナ: 正しいJSONはnull", locateJsonError('{"a":[1,{"b":"c"},null]}') === null);
  check("圧縮でもエラー位置が出る", minifyJson('{"a":}').error.position === 5);
})();

/* ---------- ページの静的チェック ---------- */
check("計測パスの基底がある", html.includes("/count/json-format/"));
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

console.log("\njson-format tests: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
