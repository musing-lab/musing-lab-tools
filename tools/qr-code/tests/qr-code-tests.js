// QRコード作成ツール ロジックテスト
// ツールHTML内の「変換ロジック（テスト対象）」ブロックを抽出し、同梱の qrcodegen.js とあわせて検証する。
// デコード検証には jsQR（テスト専用・ツールには同梱しない）を使う。jsQRが無い環境では、その項目だけスキップする。
// 実行: node qr-code-tests.js   （QR_CODE_HTML で対象HTMLを変更可、NODE_PATH に jsQR の場所を指定可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/qr-code/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.QR_CODE_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const toolDir = path.dirname(htmlPath);
const html = fs.readFileSync(htmlPath, "utf8");

// qrcodegen ライブラリ本体（同梱ファイル）を読み込む
const libPath = path.join(toolDir, "qrcodegen.js");
const libSrc = fs.readFileSync(libPath, "utf8");
const qrcodegen = new Function(libSrc + "\nreturn qrcodegen;")();

const startMarker = "// ===== 変換ロジック（テスト対象） =====";
const endMarker = "// ===== 変換ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { generateQr, parseHexColor, relativeLuminance, contrastRatio, contrastLevel, planOutput, utf8ByteLength, ECL_LIST };")();
const { generateQr, parseHexColor, contrastRatio, contrastLevel, planOutput, utf8ByteLength } = api;

let pass = 0, fail = 0, skip = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function skipped(name) { skip++; console.log("SKIP: " + name); }

/* ---------- 生成の基本 ---------- */
(() => {
  const r = generateQr("HELLO WORLD", "M", qrcodegen);
  check("生成: HELLO WORLD/M は ok", r.ok === true);
  check("生成: HELLO WORLD/M はバージョン1", r.ok && r.version === 1);
  check("生成: size は 21", r.ok && r.size === 21);
  check("生成: modules の長さは size*size", r.ok && r.modules.length === 21 * 21);

  const rH = generateQr("HELLO WORLD", "H", qrcodegen);
  check("ECL分岐: HELLO WORLD/H はバージョン2（Hは容量が小さい）", rH.ok && rH.version === 2 && rH.size === 25);
  const rL = generateQr("HELLO WORLD", "L", qrcodegen);
  check("ECL分岐: HELLO WORLD/L はバージョン1", rL.ok && rL.version === 1);
  const rQ = generateQr("HELLO WORLD", "Q", qrcodegen);
  check("ECL分岐: HELLO WORLD/Q はバージョン1", rQ.ok && rQ.version === 1);

  // ECLを上げると、同じ内容でもモジュール配置が変わる（形式情報が異なるため）
  check("ECL分岐: LとHで配置が異なる",
    JSON.stringify(generateQr("HELLO WORLD", "L", qrcodegen).modules) !==
    JSON.stringify(generateQr("HELLO WORLD", "H", qrcodegen).modules));

  // 決定的であること（同じ入力→同じ出力）
  const a = generateQr("https://musing-lab.com/", "M", qrcodegen);
  const b = generateQr("https://musing-lab.com/", "M", qrcodegen);
  check("生成: 決定的（同じ入力で同じ配置）",
    a.ok && b.ok && a.version === b.version && JSON.stringify(a.modules) === JSON.stringify(b.modules));
})();

/* ---------- ファインダパターン等の構造 ---------- */
(() => {
  const r = generateQr("HELLO WORLD", "M", qrcodegen);
  const m = r.modules, n = r.size;
  const at = (x, y) => m[y * n + x];
  // 左上ファインダ: 外周は黒、内側3x3は黒、その間は白
  check("構造: 左上ファインダ左上角は黒", at(0, 0) === true);
  check("構造: 左上ファインダ上辺は黒", at(3, 0) === true);
  check("構造: 左上ファインダ内側リングは白", at(1, 1) === false);
  check("構造: 左上ファインダ中心は黒", at(3, 3) === true);
  // 右上・左下ファインダ
  check("構造: 右上ファインダ角は黒", at(n - 1, 0) === true && at(n - 7, 0) === true);
  check("構造: 左下ファインダ角は黒", at(0, n - 1) === true && at(0, n - 7) === true);
  // セパレータ（ファインダ周囲の白）
  check("構造: セパレータは白", at(7, 0) === false && at(0, 7) === false && at(7, 7) === false);
  // タイミングパターン（6行目・6列目は交互）
  let timingOk = true;
  for (let i = 8; i < n - 8; i++) {
    if (at(i, 6) !== (i % 2 === 0)) timingOk = false;
    if (at(6, i) !== (i % 2 === 0)) timingOk = false;
  }
  check("構造: タイミングパターンは交互", timingOk);
  // ダークモジュール（バージョン1では (8, 4*1+9)=(8,13)）
  check("構造: ダークモジュールは黒", at(8, 4 * r.version + 9) === true);
  // 形式情報: 配置順（ビット番号0〜14）に読み、値に組み立てる
  const coords1 = [];
  for (let i = 0; i <= 5; i++) coords1.push([8, i]);
  coords1.push([8, 7], [8, 8], [7, 8]);
  for (let i = 5; i >= 0; i--) coords1.push([i, 8]);
  let fmt = 0;
  coords1.forEach(([x, y], idx) => { if (at(x, y)) fmt |= (1 << idx); });
  // マスク(0x5412)を外した上位5ビットがデータ（ECLの形式ビット＋マスク番号）。ECL M の形式ビットは 00
  const dataBits = (fmt ^ 0x5412) >>> 10;
  check("構造: 形式情報のECLビットがM(00)", (dataBits >>> 3) === 0);
  // BCH符号の検査: マスク(0x5412)を外して生成多項式(0x537)で割ると余り0
  let v = fmt ^ 0x5412;
  for (let i = 14; i >= 10; i--) { if ((v >>> i) & 1) v ^= 0x537 << (i - 10); }
  check("構造: 形式情報のBCH検査が通る", v === 0);
  // 2つ目のコピー（右上と左下に分かれた配置）も同じ値になること
  let fmt2 = 0;
  for (let i = 0; i < 8; i++) { if (at(n - 1 - i, 8)) fmt2 |= (1 << i); }
  for (let i = 8; i < 15; i++) { if (at(8, n - 15 + i)) fmt2 |= (1 << i); }
  check("構造: 形式情報の2コピーが一致", fmt2 === fmt);
})();

/* ---------- 日本語と長さ ---------- */
(() => {
  check("バイト数: ASCII", utf8ByteLength("HELLO") === 5);
  check("バイト数: 日本語は3バイト/字", utf8ByteLength("あいう") === 9);
  check("バイト数: 絵文字は4バイト", utf8ByteLength("🎉") === 4);
  check("バイト数: 混在", utf8ByteLength("aあ🎉") === 1 + 3 + 4);

  const jp = generateQr("こんにちは、世界！", "M", qrcodegen);
  check("日本語: 生成できる", jp.ok === true);
  check("日本語: バイトモード分の大きさ（バージョン3以上）", jp.ok && jp.version >= 3);

  check("エラー: 空入力", generateQr("", "M", qrcodegen).ok === false);
  check("エラー: 空白だけ", generateQr("   ", "M", qrcodegen).ok === false);
  check("エラー: 不正なECL", generateQr("abc", "X", qrcodegen).ok === false);
  const tooLong = generateQr("a".repeat(3000), "L", qrcodegen);
  check("エラー: 長すぎる入力", tooLong.ok === false && /収まりません/.test(tooLong.error.message));
  const longOk = generateQr("a".repeat(1000), "L", qrcodegen);
  check("長文: 1000文字は生成できる", longOk.ok === true);
})();

/* ---------- 色とコントラスト ---------- */
(() => {
  check("色: #000000 を読める", JSON.stringify(parseHexColor("#000000")) === JSON.stringify({ r: 0, g: 0, b: 0 }));
  check("色: #FF8000 を読める", JSON.stringify(parseHexColor("#FF8000")) === JSON.stringify({ r: 255, g: 128, b: 0 }));
  check("色: 不正な形式は null", parseHexColor("red") === null && parseHexColor("#12345") === null);
  check("コントラスト: 黒/白は21", Math.abs(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }) - 21) < 0.01);
  check("コントラスト: 同色は1", Math.abs(contrastRatio({ r: 10, g: 20, b: 30 }, { r: 10, g: 20, b: 30 }) - 1) < 0.001);
  check("判定: 黒/白は ok", contrastLevel("#000000", "#ffffff").level === "ok");
  check("判定: 白/黒（反転）は bad", contrastLevel("#ffffff", "#000000").level === "bad");
  check("判定: 同色は bad", contrastLevel("#808080", "#808080").level === "bad");
  check("判定: 薄いグレー/白は warn", contrastLevel("#bbbbbb", "#ffffff").level === "warn");
  check("判定: 濃い青/白は ok", contrastLevel("#003399", "#ffffff").level === "ok");
})();

/* ---------- 出力寸法の計画 ---------- */
(() => {
  const p1 = planOutput(21, 512);
  check("寸法: v1/512px は scale 17・493px", p1.scale === 17 && p1.px === 493 && p1.totalModules === 29);
  const p2 = planOutput(21, 256);
  check("寸法: v1/256px は scale 8・232px", p2.scale === 8 && p2.px === 232);
  const p3 = planOutput(177, 256);
  check("寸法: 大きいQRでは scale 1 に張り付く", p3.scale === 1 && p3.px === 185);
  check("寸法: 余白は片側4モジュール", planOutput(21, 512).quiet === 4);
})();

/* ---------- デコード往復（jsQR、あれば） ---------- */
(() => {
  let jsQR = null;
  try { jsQR = require("jsqr"); } catch (e) { /* NODE_PATH 未指定など */ }
  if (!jsQR) { skipped("デコード往復（jsQRが見つからない）"); return; }

  function decode(text, ecl) {
    const r = generateQr(text, ecl, qrcodegen);
    if (!r.ok) return null;
    const plan = planOutput(r.size, 512);
    const px = plan.px, scale = plan.scale;
    const data = new Uint8ClampedArray(px * px * 4);
    for (let i = 0; i < data.length; i += 4) { data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255; }
    for (let y = 0; y < r.size; y++) {
      for (let x = 0; x < r.size; x++) {
        if (!r.modules[y * r.size + x]) continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const pxX = (x + plan.quiet) * scale + dx;
            const pxY = (y + plan.quiet) * scale + dy;
            const idx = (pxY * px + pxX) * 4;
            data[idx] = 0; data[idx + 1] = 0; data[idx + 2] = 0;
          }
        }
      }
    }
    const res = jsQR(data, px, px);
    return res ? res.data : null;
  }

  check("デコード: URLが一致", decode("https://musing-lab.com/", "M") === "https://musing-lab.com/");
  check("デコード: 日本語が一致", decode("こんにちは、世界！", "M") === "こんにちは、世界！");
  check("デコード: 日本語＋絵文字が一致", decode("仕事のメモ🎉テスト", "Q") === "仕事のメモ🎉テスト");
  check("デコード: ECL L でも一致", decode("HELLO WORLD", "L") === "HELLO WORLD");
  check("デコード: ECL H でも一致", decode("HELLO WORLD", "H") === "HELLO WORLD");
  check("デコード: 長めの文章が一致",
    decode("Musing Labのツールは、ブラウザの中だけで処理します。", "M") === "Musing Labのツールは、ブラウザの中だけで処理します。");
})();

/* ---------- ライブラリ自体の確認 ---------- */
(() => {
  check("ライブラリ: MIT表記がある", libSrc.includes("Project Nayuki") && libSrc.includes("MIT License"));
  check("ライブラリ: バージョン表記（1.8.0系のAPI）", typeof qrcodegen.QrCode.encodeText === "function" && typeof qrcodegen.QrSegment.makeSegments === "function");
})();

/* ---------- ページの静的チェック ---------- */
check("計測パスの基底がある", html.includes("/count/qr-code/"));
check("use を数える", html.includes('count("use")'));
check("share を数える", html.includes('count("share")'));
check("同梱ライブラリを読み込んでいる", html.includes('<script src="qrcodegen.js"></script>'));
check("外部スクリプトを読み込んでいない", !/<script[^>]+src=["']https?:/.test(html));
check("外部CSSを読み込んでいない", !/<link[^>]+stylesheet/.test(html));
check("外部フォントを読み込んでいない", !html.includes("fonts.googleapis") && !html.includes("fonts.gstatic"));
check("「Claude」の混入がない", !html.includes("Claude"));
check("個人名の混入がない", !html.includes("安斎") && !html.includes("健志"));
check("安全の節がある", html.includes("安全の仕組みと、確かめ方"));
check("ビーコンの開示がある", html.includes("cloudflareinsights.com"));
check("ライブラリの開示がある", html.includes("qrcodegen") && html.includes("Project Nayuki"));
check("登録なし・期限なしの明記がある", html.includes("有効期限なし") && html.includes("会員登録なし"));
check("サンプルボタンがある", html.includes("sampleBtn"));
check("ダウンロードボタンがある", html.includes("downloadBtn"));
check("色の注意表示がある", html.includes("contrastBox"));

console.log("\nqr-code tests: " + pass + " passed, " + fail + " failed, " + skip + " skipped");
process.exit(fail ? 1 : 0);
