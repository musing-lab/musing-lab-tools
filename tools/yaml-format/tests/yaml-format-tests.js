// YAML整形・JSON変換ツール ロジックテスト
// ツールHTML内の「変換ロジック（テスト対象）」ブロックを抽出して検証する。
// YAMLの読み書きは、同梱の js-yaml（サイト内 tools/yaml-format/js-yaml.min.js）を読み込んで使う。
// 実行: node yaml-format-tests.js   （YAML_FORMAT_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/yaml-format/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.YAML_FORMAT_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const toolDir = path.dirname(htmlPath);
const html = fs.readFileSync(htmlPath, "utf8");
const lib = require(path.join(toolDir, "js-yaml.min.js"));

const startMarker = "// ===== 変換ロジック（テスト対象） =====";
const endMarker = "// ===== 変換ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { formatYaml, validateYaml, yamlToJson, jsonToYaml };")();
const { formatYaml, validateYaml, yamlToJson, jsonToYaml } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

const SAMPLE = "name: Musing Lab\n説明: ブラウザの中だけで処理します\ntools:\n    - JSON整形\n    - YAML整形\ncount: 4\n公開: true\nnote: null\n";

/* ---------- 整形 ---------- */
(() => {
  const r = formatYaml(SAMPLE, 2, lib);
  check("整形: ok", r.ok === true);
  check("整形: インデント2にそろう", r.ok && r.output.includes("tools:\n  - JSON整形"));
  check("整形の往復: 値が同じ", r.ok && deepEq(lib.load(r.output), lib.load(SAMPLE)));
  const r4 = formatYaml(SAMPLE, 4, lib);
  check("整形(4): ok", r4.ok === true && deepEq(lib.load(r4.output), lib.load(SAMPLE)));
  check("整形: 冪等（整形→整形で同じ）", formatYaml(r.output, 2, lib).output === r.output);
})();

/* ---------- 検証とエラー位置 ---------- */
(() => {
  check("検証: 正しいYAMLはok", validateYaml(SAMPLE, lib).ok === true);
  check("検証: 空入力はエラー", validateYaml("  \n", lib).ok === false);
  const bad = formatYaml("a: [1, 2", 2, lib);
  check("エラー: 閉じていないフローはエラー", bad.ok === false);
  check("エラー: 行番号が出る", bad.ok === false && bad.error.line === 2);
  const badJson = jsonToYaml("{not json", lib);
  check("エラー: JSONとして読めない入力", badJson.ok === false);
})();

/* ---------- YAML ⇔ JSON ---------- */
(() => {
  const toJ = yamlToJson(SAMPLE, lib);
  check("YAML→JSON: ok", toJ.ok === true);
  check("YAML→JSON: 値が同じ", toJ.ok && deepEq(JSON.parse(toJ.output), lib.load(SAMPLE)));
  const back = jsonToYaml(toJ.output, lib);
  check("JSON→YAML: ok", back.ok === true);
  check("JSON→YAML: 値が同じ", back.ok && deepEq(lib.load(back.output), lib.load(SAMPLE)));
  // 往復の安定性： YAML→JSON→YAML→JSON が一致
  const toJ2 = yamlToJson(back.output, lib);
  check("往復の安定性", toJ.ok && toJ2.ok && toJ.output === toJ2.output);
  // 型の扱い
  const typed = yamlToJson("n: 42\nf: 1.5\nb: true\ns: 文字列\nlist:\n  - 1\n  - 2\n", lib);
  check("型: 数値・真偽値・配列", typed.ok && deepEq(JSON.parse(typed.output),
    { n: 42, f: 1.5, b: true, s: "文字列", list: [1, 2] }));
  // 日本語キー
  const jp = jsonToYaml('{"名前":"ちいかわ","公開":false}', lib);
  check("日本語キーの変換", jp.ok && deepEq(lib.load(jp.output), { "名前": "ちいかわ", "公開": false }));
})();

/* ---------- ページの静的チェック ---------- */
check("計測パスの基底がある", html.includes("/count/yaml-format/"));
check("use を数える", html.includes('count("use")'));
check("share を数える", html.includes('count("share")'));
check("js-yamlは相対パスで読み込む", html.includes('<script src="js-yaml.min.js"></script>'));
check("外部スクリプトを読み込んでいない", !/<script[^>]+src="https?:/.test(html));
check("外部CSSを読み込んでいない", !/<link[^>]+stylesheet/.test(html));
check("外部フォントを読み込んでいない", !html.includes("fonts.googleapis") && !html.includes("fonts.gstatic"));
check("「Claude」の混入がない", !html.includes("Claude"));
check("安全の節がある", html.includes("安全の仕組みと、確かめ方"));
check("ビーコンの開示がある", html.includes("cloudflareinsights.com"));
check("js-yamlの開示がある", html.includes("js-yaml") && html.includes("4.1.0"));
check("サンプルボタンがある", html.includes("sampleBtn"));
check("コピーボタンがある", html.includes("copyBtn"));

/* ---------- 同梱ライブラリの確認 ---------- */
const libSrc = fs.readFileSync(path.join(toolDir, "js-yaml.min.js"), "utf8");
check("js-yamlの版が4.1.0", libSrc.startsWith("/*! js-yaml 4.1.0"));
check("js-yamlがload/dumpを持つ", typeof lib.load === "function" && typeof lib.dump === "function");

console.log("\nyaml-format tests: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
