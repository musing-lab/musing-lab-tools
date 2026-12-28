// 医療費控除 判定チェッカー ロジックテスト
// 実行: node medical-expense-tests.js （MEDICAL_EXPENSE_HTML で対象変更可）
"use strict";
const fs = require("fs"), path = require("path");
const candidates = [path.join(__dirname, "../index.html"), path.join(__dirname, "../../site/tools/medical-expense/index.html")];
const htmlPath = process.env.MEDICAL_EXPENSE_HTML || candidates.find(p => fs.existsSync(p)) || candidates[0];
const html = fs.readFileSync(htmlPath, "utf8");
const s = html.indexOf("// ===== 集計ロジック（テスト対象） =====");
const e = html.indexOf("// ===== 集計ロジックここまで =====");
if (s < 0 || e <= s) { console.error("FAIL: ロジックブロックなし"); process.exit(1); }
const api = new Function(html.slice(s, e) + "\nreturn { num, threshold, deduction, judge, shareText };")();
let pass = 0, fail = 0;
const eq = (n, g, w) => { if (g === w) pass++; else { fail++; console.log(`FAIL ${n} got=${g} want=${w}`); } };
const ok = (n, c) => eq(n, !!c, true);

// 足切り
eq("所得400万は10万", api.threshold(4000000), 100000);
eq("所得200万ちょうどは10万", api.threshold(2000000), 100000);
eq("所得100万は5万", api.threshold(1000000), 50000);
eq("所得0は10万", api.threshold(0), 100000);
eq("所得空は10万", api.threshold(""), 100000);
// 控除額
eq("基本", api.deduction(180000, 0, 4000000), 80000);
eq("補てん差し引き", api.deduction(180000, 30000, 4000000), 50000);
eq("補てん超過は0", api.deduction(50000, 80000, 4000000), 0);
eq("足切り未満は0", api.deduction(99999, 0, 4000000), 0);
eq("上限200万", api.deduction(5000000, 0, 4000000), 2000000);
eq("低所得は5%", api.deduction(180000, 0, 1000000), 130000);
eq("負数は0扱い", api.deduction(-5, -5, -5), 0);
eq("非数値は0扱い", api.deduction("abc", "x", "y"), 0);
// judge
let r = api.judge({ medical: 180000, comp: 0, incomeA: 4000000, incomeB: 1000000, onestop: true });
eq("Bが有利", r.better, "B"); eq("best", r.best, 130000); eq("onestop", r.onestop, true); eq("shortfall0", r.shortfall, 0);
r = api.judge({ medical: 180000, comp: 0, incomeA: 4000000, incomeB: 5000000 });
eq("同額", r.better, "same");
r = api.judge({ medical: 90000, comp: 0, incomeA: 4000000, incomeB: "" });
eq("Bなし", r.b, null); eq("あと10001円", r.shortfall, 10001); eq("best0", r.best, 0);
r = api.judge({ medical: 90000, comp: 0, incomeA: 4000000, incomeB: 1000000 });
eq("低所得Bなら届く", r.best, 40000);
// シェア文に金額・入力値なし
const st = api.shareText(r);
ok("シェア文に数字なし", !/[0-9０-９]/.test(st));
// 静的確認
ok("外部スクリプトなし", !/<script[^>]+src=/.test(html));
ok("ビーコン方式", html.includes("/count/medical-expense/") && html.includes("ml-operator"));
ok("個人名なし", !/安斎|健志/.test(html));
ok("禁止文字列なし", !html.includes("Claude"));
ok("公式リンク", html.includes("nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1120.htm"));
ok("canonical", html.includes('rel="canonical" href="https://musing-lab.com/tools/medical-expense/"'));
r = api.judge({ medical: 50000, comp: 80000, incomeA: 4000000, incomeB: "" });
eq("補てん超過時の不足額", r.shortfall, 130001);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
