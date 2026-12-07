// PDFの結合・分割ツール ロジックテスト
// ツールHTML内の「処理ロジック（テスト対象）」ブロックを抽出して検証する。
// PDFの読み書きは、同梱の pdf-lib（サイト内 tools/pdf-merge/pdf-lib.min.js）を読み込んで使う。
// 実行: node pdf-merge-tests.js   （PDF_MERGE_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/pdf-merge/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.PDF_MERGE_HTML ||
  candidates.find((p) => fs.existsSync(p)) || candidates[0];
const toolDir = path.dirname(htmlPath);
const html = fs.readFileSync(htmlPath, "utf8");
const lib = require(path.join(toolDir, "pdf-lib.min.js"));

const startMarker = "// ===== 処理ロジック（テスト対象） =====";
const endMarker = "// ===== 処理ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { normalizeRangeText, parsePageRange, inspectPdf, mergePdfList, extractPdfPages };")();
const { normalizeRangeText, parsePageRange, inspectPdf, mergePdfList, extractPdfPages } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function approx(a, b) { return Math.abs(a - b) < 0.5; }

async function makePdf(sizes) {
  const doc = await lib.PDFDocument.create();
  sizes.forEach(([w, h]) => doc.addPage([w, h]));
  return await doc.save();
}
async function pageSizes(bytes) {
  const doc = await lib.PDFDocument.load(bytes);
  return doc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; });
}

(async () => {
  /* ---------- ページ範囲のパース ---------- */
  (() => {
    check("範囲: 空は全ページ", deepEq(parsePageRange("", 5), { ok: true, pages: [0, 1, 2, 3, 4] }));
    check("範囲: 単一", deepEq(parsePageRange("3", 5).pages, [2]));
    check("範囲: ハイフン", deepEq(parsePageRange("1-3", 5).pages, [0, 1, 2]));
    check("範囲: 混在", deepEq(parsePageRange("1-3,5", 5).pages, [0, 1, 2, 4]));
    check("範囲: 空白を許容", deepEq(parsePageRange(" 1 - 2 , 4 ", 5).pages, [0, 1, 3]));
    check("範囲: 順番を保持", deepEq(parsePageRange("5,1-2", 5).pages, [4, 0, 1]));
    check("範囲: 重複を保持", deepEq(parsePageRange("2,2", 5).pages, [1, 1]));
    check("範囲: 全角数字を正規化", deepEq(parsePageRange("１-３，５", 5).pages, [0, 1, 2, 4]));
    check("正規化: 全角→半角", normalizeRangeText("１-３，５") === "1-3,5");
    check("範囲: 0はエラー", parsePageRange("0", 5).ok === false);
    check("範囲: 範囲外はエラー", parsePageRange("6", 5).ok === false);
    check("範囲: 範囲外(終端)はエラー", parsePageRange("1-6", 5).ok === false);
    check("範囲: 逆転はエラー", parsePageRange("3-1", 5).ok === false);
    check("範囲: 文字はエラー", parsePageRange("a", 5).ok === false);
    check("範囲: 空要素はエラー", parsePageRange("1,,2", 5).ok === false);
    check("範囲: 末尾カンマはエラー", parsePageRange("1,", 5).ok === false);
    check("範囲: ハイフンのみはエラー", parsePageRange("-", 5).ok === false);
    check("範囲: エラーに理由が入る", typeof parsePageRange("9", 5).error === "string");
  })();

  /* ---------- 検査・結合・取り出し ---------- */
  const pdfA = await makePdf([[100, 200], [110, 210], [120, 220]]); // 3ページ
  const pdfB = await makePdf([[300, 400], [310, 410]]);               // 2ページ

  const insp = await inspectPdf(pdfA, lib);
  check("検査: ページ数", insp.ok === true && insp.pageCount === 3);
  const inspBad = await inspectPdf(new Uint8Array([1, 2, 3, 4, 5]), lib);
  check("検査: 壊れた入力はエラー", inspBad.ok === false);

  const merged = await mergePdfList([pdfA, pdfB], lib);
  check("結合: ok", merged.ok === true);
  check("結合: ページ数", merged.ok && merged.pageCount === 5);
  const mSizes = merged.ok ? await pageSizes(merged.bytes) : [];
  check("結合: 順番と寸法", merged.ok &&
    approx(mSizes[0][0], 100) && approx(mSizes[2][0], 120) && approx(mSizes[3][0], 300) && approx(mSizes[4][0], 310));
  const mergedRev = await mergePdfList([pdfB, pdfA], lib);
  const mrSizes = mergedRev.ok ? await pageSizes(mergedRev.bytes) : [];
  check("結合: 入れ替えると順番も変わる", mergedRev.ok && approx(mrSizes[0][0], 300) && approx(mrSizes[2][0], 100));
  const mergedOne = await mergePdfList([pdfA], lib);
  check("結合: 1つだけでも作れる", mergedOne.ok === true && mergedOne.pageCount === 3);
  check("結合: 空はエラー", (await mergePdfList([], lib)).ok === false);
  const mergedBad = await mergePdfList([pdfA, new Uint8Array([9, 9, 9])], lib);
  check("結合: 壊れた混在はエラー", mergedBad.ok === false);
  check("結合: エラーの index が返る", mergedBad.ok === false && mergedBad.index === 1);

  const ext = await extractPdfPages(pdfA, [0, 2], lib);
  check("取り出し: ok", ext.ok === true && ext.pageCount === 2);
  const eSizes = ext.ok ? await pageSizes(ext.bytes) : [];
  check("取り出し: 寸法が一致", ext.ok && approx(eSizes[0][0], 100) && approx(eSizes[1][0], 120));
  const extOrder = await extractPdfPages(pdfA, [2, 0], lib);
  const eoSizes = extOrder.ok ? await pageSizes(extOrder.bytes) : [];
  check("取り出し: 指定順を保持", extOrder.ok && approx(eoSizes[0][0], 120) && approx(eoSizes[1][0], 100));
  const extBad = await extractPdfPages(new Uint8Array([1, 2, 3]), [0], lib);
  check("取り出し: 壊れた入力はエラー", extBad.ok === false);

  // ページ範囲→取り出しの連携
  const parsed = parsePageRange("2-3", 3);
  const ext2 = parsed.ok ? await extractPdfPages(pdfA, parsed.pages, lib) : { ok: false };
  const e2Sizes = ext2.ok ? await pageSizes(ext2.bytes) : [];
  check("連携: 範囲指定で取り出し", ext2.ok && ext2.pageCount === 2 && approx(e2Sizes[0][0], 110) && approx(e2Sizes[1][0], 120));

  /* ---------- ページの静的チェック ---------- */
  check("計測パスの基底がある", html.includes("/count/pdf-merge/"));
  check("use を数える", html.includes('count("use")'));
  check("share を数える", html.includes('count("share")'));
  check("pdf-libは相対パスで読み込む", html.includes('<script src="pdf-lib.min.js"></script>'));
  check("外部スクリプトを読み込んでいない", !/<script[^>]+src="https?:/.test(html));
  check("外部CSSを読み込んでいない", !/<link[^>]+stylesheet/.test(html));
  check("外部フォントを読み込んでいない", !html.includes("fonts.googleapis") && !html.includes("fonts.gstatic"));
  check("「Claude」の混入がない", !html.includes("Claude"));
  check("個人名の混入がない", !html.includes("安斎"));
  check("安全の節がある", html.includes("安全の仕組みと、確かめ方"));
  check("ビーコンの開示がある", html.includes("cloudflareinsights.com"));
  check("pdf-libの開示がある", html.includes("pdf-lib") && html.includes("1.17.1"));
  check("暗号化PDFの注意がある", html.includes("暗号化"));

  /* ---------- 同梱ライブラリの確認 ---------- */
  const libSrc = fs.readFileSync(path.join(toolDir, "pdf-lib.min.js"), "utf8");
  check("pdf-libがPDFDocumentを持つ", typeof lib.PDFDocument === "function");
  check("pdf-libのサイズが想定内", libSrc.length > 400000 && libSrc.length < 700000);

  console.log("\npdf-merge tests: " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("ERROR", e); process.exit(1); });
