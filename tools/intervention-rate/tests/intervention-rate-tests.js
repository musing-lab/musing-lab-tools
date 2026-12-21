// AIエージェント介入率の測定ツール ロジックテスト
// ツールHTML内の「集計ロジック（テスト対象）」ブロックを抽出して検証する。
// 実行: node intervention-rate-tests.js   （INTERVENTION_RATE_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../../../site/tools/intervention-rate/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.INTERVENTION_RATE_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== 集計ロジック（テスト対象） =====";
const endMarker = "// ===== 集計ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { DEFAULT_PATTERNS, parsePatternText, compilePatterns, validManualToolCalls, analyzeLog, reductionRate, formatRate, SAMPLE_BEFORE, SAMPLE_AFTER };")();
const { DEFAULT_PATTERNS, parsePatternText, validManualToolCalls, analyzeLog, reductionRate, formatRate, SAMPLE_BEFORE, SAMPLE_AFTER } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function eq(name, got, want) { check(name + " (got=" + got + ", want=" + want + ")", got === want); }
function near(name, got, want, eps) {
  check(name + " (got=" + got + ", want~" + want + ")", got !== null && Math.abs(got - want) < (eps || 1e-9));
}

/* ---------- 空・基本 ---------- */
(() => {
  const r = analyzeLog("", DEFAULT_PATTERNS, "");
  eq("空: 行", r.lines, 0);
  eq("空: 介入合計", r.interventions, 0);
  eq("空: ツール検出", r.toolDetected, 0);
  eq("空: 率はnull", r.rate, null);
  eq("空: 形式はnone", r.toolSource, "none");
  const w = analyzeLog("  \n\t\n", DEFAULT_PATTERNS, null);
  eq("空白のみ: 行", w.lines, 0);
  eq("空白のみ: 率はnull", w.rate, null);
})();

/* ---------- サンプルログ（数え方の固定） ---------- */
(() => {
  const b = analyzeLog(SAMPLE_BEFORE, DEFAULT_PATTERNS, "");
  eq("サンプル前: 質問", b.question, 2);
  eq("サンプル前: 承認", b.approval, 1);
  eq("サンプル前: 中断", b.interrupt, 1);
  eq("サンプル前: 介入合計", b.interventions, 4);
  eq("サンプル前: ツール", b.toolDetected, 12);
  near("サンプル前: 率", b.rate, 1000 / 3, 1e-9);
  eq("サンプル前: 率表示", formatRate(b.rate), "333.33");
  const a = analyzeLog(SAMPLE_AFTER, DEFAULT_PATTERNS, "");
  eq("サンプル後: 質問", a.question, 1);
  eq("サンプル後: 承認", a.approval, 1);
  eq("サンプル後: 中断", a.interrupt, 0);
  eq("サンプル後: ツール", a.toolDetected, 12);
  near("サンプル後: 率", a.rate, 500 / 3, 1e-9);
  near("サンプル: 削減率50%", reductionRate(b.rate, a.rate), 50, 1e-9);
})();

/* ---------- 分類と優先順位 ---------- */
(() => {
  // 承認＋疑問符の行は承認にだけ数える（二重計上しない）
  const r = analyzeLog("承認をお願いします：実行してよいですか？", DEFAULT_PATTERNS, 100);
  eq("優先順位: 承認", r.approval, 1);
  eq("優先順位: 質問は0", r.question, 0);
  eq("優先順位: 合計1", r.interventions, 1);
  // 質問＋エラーの行は質問に数える（質問 ＞ 中断）
  const r2 = analyzeLog("エラーが出ました。どうしますか？", DEFAULT_PATTERNS, 100);
  eq("優先順位2: 質問", r2.question, 1);
  eq("優先順位2: 中断は0", r2.interrupt, 0);
  // 英語パターン（大文字小文字を区別しない）
  const r3 = analyzeLog("ERROR: connection failed\nApproval required\ntool_use: read", DEFAULT_PATTERNS, "");
  eq("英語: 中断", r3.interrupt, 1);
  eq("英語: 承認", r3.approval, 1);
  eq("英語: ツール", r3.toolDetected, 1);
  // 「承認されました」は承認要求として数えない
  const r4 = analyzeLog("承認されました。処理を続けます", DEFAULT_PATTERNS, 10);
  eq("承認済みは数えない", r4.approval, 0);
  // exit code 0 は中断でない、1 は中断
  eq("exit code 0", analyzeLog("exit code 0", DEFAULT_PATTERNS, 10).interrupt, 0);
  eq("exit code 1", analyzeLog("exit code 1", DEFAULT_PATTERNS, 10).interrupt, 1);
})();

/* ---------- ツール呼び出しと手入力 ---------- */
(() => {
  const log = "[tool] a\n[tool] b\n質問：どちらですか？";
  const det = analyzeLog(log, DEFAULT_PATTERNS, "");
  eq("検出: ツール2", det.toolDetected, 2);
  eq("検出: 形式", det.toolSource, "detected");
  near("検出: 率500", det.rate, 500);
  const man = analyzeLog(log, DEFAULT_PATTERNS, 1000);
  eq("手入力: 形式", man.toolSource, "manual");
  eq("手入力: 回数", man.toolCalls, 1000);
  near("手入力: 率1", man.rate, 1);
  // 不正な手入力は無効として検出値を使う
  for (const bad of [0, -5, 1.5, "abc", NaN, Infinity]) {
    eq("不正手入力 " + bad, validManualToolCalls(bad), null);
    eq("不正手入力時は検出値 " + bad, analyzeLog(log, DEFAULT_PATTERNS, bad).toolCalls, 2);
  }
  eq("手入力 文字列の正整数", validManualToolCalls("250"), 250);
  // ツール0回・介入あり：率はnull、内訳は出る
  const noTool = analyzeLog("質問：どちらですか？\nエラーが発生", DEFAULT_PATTERNS, "");
  eq("ツールなし: 率null", noTool.rate, null);
  eq("ツールなし: 介入2", noTool.interventions, 2);
  eq("ツールなし: 表示—", formatRate(noTool.rate), "—");
  // 介入0件・ツールあり：率0.00
  const zero = analyzeLog("[tool] a\n[tool] b", DEFAULT_PATTERNS, "");
  eq("介入0: 率0", zero.rate, 0);
  eq("介入0: 表示", formatRate(zero.rate), "0.00");
})();

/* ---------- 削減率 ---------- */
(() => {
  near("削減 7.32→4.18", reductionRate(7.32, 4.18), 42.896, 0.001);
  eq("削減 表示42.9", reductionRate(7.32, 4.18).toFixed(1), "42.9");
  near("増加は負", reductionRate(4, 6), -50);
  eq("改善前0はnull", reductionRate(0, 0), null);
  eq("改善前nullはnull", reductionRate(null, 1), null);
  eq("改善後nullはnull", reductionRate(1, null), null);
  near("同率は0%", reductionRate(5, 5), 0);
  near("改善後0は100%", reductionRate(5, 0), 100);
})();

/* ---------- パターン編集・不正パターン ---------- */
(() => {
  eq("パターン解析: 空行除去", parsePatternText("a\n\n b \r\n").join(","), "a,b");
  eq("パターン解析: 空", parsePatternText("").length, 0);
  const custom = { question: ["^ASK:"], approval: [], interrupt: [], tool: ["^RUN "] };
  const r = analyzeLog("ASK: which?\nRUN test\n質問：どちらですか？", custom, "");
  eq("カスタム: 質問1", r.question, 1);
  eq("カスタム: ツール1", r.toolDetected, 1);
  const bad = { question: ["[invalid", "^ASK:"], approval: ["("], interrupt: [], tool: [] };
  const r2 = analyzeLog("ASK: which?", bad, 10);
  eq("不正パターン: 件数", r2.invalidPatterns, 2);
  eq("不正パターン: 有効分は働く", r2.question, 1);
  const none = analyzeLog("質問：どちらですか？", { question: [], approval: [], interrupt: [], tool: [] }, 10);
  eq("パターン空: 介入0", none.interventions, 0);
})();

/* ---------- 改行コード・大規模 ---------- */
(() => {
  const crlf = analyzeLog("[tool] a\r\n質問：どちらですか？\r[tool] b", DEFAULT_PATTERNS, "");
  eq("CRLF/CR混在: ツール", crlf.toolDetected, 2);
  eq("CRLF/CR混在: 質問", crlf.question, 1);
  const lines = [];
  for (let i = 0; i < 100000; i++) lines.push("[tool] step " + i);
  lines.push("質問：どちらですか？");
  const big = analyzeLog(lines.join("\n"), DEFAULT_PATTERNS, "");
  eq("10万行: ツール", big.toolDetected, 100000);
  near("10万行: 率0.01", big.rate, 0.01, 1e-12);
})();

/* ---------- 静的チェック（公開ルール・安全設計） ---------- */
(() => {
  check("個人名を含まない", !/\u5b89\u658e|\u5065\u5fd7/.test(html));
  check("禁止文字列を含まない", !html.includes("Cla" + "ude"));
  check("外部スクリプトを読み込まない", !/<script[^>]+src=/.test(html));
  check("外部スタイルを読み込まない", !/<link[^>]+rel="stylesheet"/.test(html));
  check("localStorageは運営印ml-operatorのみ", (html.match(/localStorage\.(getItem|setItem|removeItem)\("([^"]+)"/g) || []).every(m => m.includes("ml-operator")));
  check("計測パス use", html.includes("/count/intervention-rate/"));
  check("GitHubスター導線", html.includes("github.com/musing-lab/musing-lab-tools"));
  check("フォロー導線", html.includes("github.com/musing-lab\""));
  check("限界の明記", html.includes("意味を理解しているわけではありません"));
  check("ログ送信なしの明記", html.includes("サーバーに送られることはありません"));
})();

console.log("\n" + pass + " passed, " + fail + " failed (" + htmlPath + ")");
process.exit(fail === 0 ? 0 : 1);
