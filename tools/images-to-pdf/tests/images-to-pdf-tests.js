// 画像→PDF変換ツール ロジックテスト
// ツールHTML内の「処理ロジック（テスト対象）」ブロックを抽出して検証する。
// PDFの組み立ては、同梱の pdf-lib（サイト内 tools/images-to-pdf/pdf-lib.min.js）を読み込んで使う。
// フィクスチャ画像は PIL で生成した小さな JPEG（120x80）/ PNG（60x200）を Base64 で埋め込んでいる。
// 実行: node images-to-pdf-tests.js   （IMAGES_TO_PDF_HTML で対象HTMLを変更可）
"use strict";
const fs = require("fs");
const path = require("path");

const candidates = [
  path.join(__dirname, "../site/tools/images-to-pdf/index.html"),
  path.join(__dirname, "../index.html"),
  path.join(__dirname, "index.html")
];
const htmlPath = process.env.IMAGES_TO_PDF_HTML ||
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
const api = new Function(logic + "\nreturn { imageKind, jpegSize, pngSize, imageSize, fitRect, planPage, buildPdfFromImages };")();
const { imageKind, jpegSize, pngSize, imageSize, fitRect, planPage, buildPdfFromImages } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function approx(a, b) { return Math.abs(a - b) < 0.6; }

const JPEG_B64 = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCABQAHgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDs6KKK/Ij+kwooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD//2Q==";
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAADwAAADICAIAAAA7nRUqAAAA4ElEQVR4nO3OQQ3AIAAAMUDQLOINZfOwx5ElrYLOZ5/xN+t24AvpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFuvICzaUC/wnZEboAAAAASUVORK5CYII=";
const jpegBytes = new Uint8Array(Buffer.from(JPEG_B64, "base64"));
const pngBytes = new Uint8Array(Buffer.from(PNG_B64, "base64"));

(async () => {
  /* ---------- 画像の判定と寸法 ---------- */
  (() => {
    check("判定: JPEG", imageKind(jpegBytes) === "jpeg");
    check("判定: PNG", imageKind(pngBytes) === "png");
    check("判定: 不明なデータはnull", imageKind(new Uint8Array([1, 2, 3, 4])) === null);
    check("判定: 空はnull", imageKind(new Uint8Array(0)) === null);
    const js = jpegSize(jpegBytes);
    check("JPEG寸法: 120x80", js && js.width === 120 && js.height === 80);
    const ps = pngSize(pngBytes);
    check("PNG寸法: 60x200", ps && ps.width === 60 && ps.height === 200);
    const is1 = imageSize(jpegBytes);
    check("寸法ディスパッチ: JPEG", is1 && is1.width === 120 && is1.height === 80);
    const is2 = imageSize(pngBytes);
    check("寸法ディスパッチ: PNG", is2 && is2.width === 60 && is2.height === 200);
    check("寸法: 壊れたJPEGはnull", jpegSize(new Uint8Array([0xFF, 0xD8, 0xFF, 0x00])) === null);
    check("寸法: 短いPNGはnull", pngSize(new Uint8Array([0x89, 0x50])) === null);
  })();

  /* ---------- 配置計算 ---------- */
  (() => {
    const r = fitRect(100, 50, 200, 200, 0);
    check("fit: 横長は幅いっぱい", approx(r.width, 200) && approx(r.height, 100));
    check("fit: 中央寄せ", approx(r.x, 0) && approx(r.y, 50));
    const r2 = fitRect(50, 100, 200, 200, 10);
    check("fit: 余白を引く", approx(r2.height, 180) && approx(r2.width, 90) && approx(r2.x, 55) && approx(r2.y, 10));

    const fit1 = planPage(120, 80, "fit");
    check("plan(fit): ページ=画像寸法", fit1.pageW === 120 && fit1.pageH === 80 && fit1.x === 0 && fit1.y === 0 && fit1.width === 120 && fit1.height === 80);
    const a4p = planPage(60, 200, "a4");
    check("plan(a4): 縦長はA4縦", approx(a4p.pageW, 595.28) && approx(a4p.pageH, 841.89));
    check("plan(a4): 余白内に収まる", a4p.width <= 595.28 - 72 + 0.6 && a4p.height <= 841.89 - 72 + 0.6);
    check("plan(a4): 縦横比を保つ", approx(a4p.width / a4p.height, 60 / 200));
    const a4l = planPage(200, 60, "a4");
    check("plan(a4): 横長はA4横", approx(a4l.pageW, 841.89) && approx(a4l.pageH, 595.28));
    const a4s = planPage(100, 100, "a4");
    check("plan(a4): 正方形はA4縦", approx(a4s.pageW, 595.28) && approx(a4s.pageH, 841.89));
  })();

  /* ---------- PDFの組み立て ---------- */
  const images = [
    { bytes: jpegBytes, kind: "jpeg", width: 120, height: 80 },
    { bytes: pngBytes, kind: "png", width: 60, height: 200 }
  ];
  const built = await buildPdfFromImages(images, "fit", lib);
  check("作成(fit): ok", built.ok === true);
  check("作成(fit): ページ数", built.ok && built.pageCount === 2);
  if (built.ok) {
    const doc = await lib.PDFDocument.load(built.bytes);
    const pages = doc.getPages();
    check("作成(fit): 実際のページ数", pages.length === 2);
    const s0 = pages[0].getSize();
    const s1 = pages[1].getSize();
    check("作成(fit): 1ページ目は画像寸法", approx(s0.width, 120) && approx(s0.height, 80));
    check("作成(fit): 2ページ目は画像寸法", approx(s1.width, 60) && approx(s1.height, 200));
    const asText = Buffer.from(built.bytes).toString("latin1");
    check("作成(fit): JPEGがDCTDecodeで直接埋め込み", asText.includes("/DCTDecode"));
  }
  const builtA4 = await buildPdfFromImages(images, "a4", lib);
  check("作成(a4): ok", builtA4.ok === true);
  if (builtA4.ok) {
    const docA = await lib.PDFDocument.load(builtA4.bytes);
    const pa = docA.getPages();
    const sa0 = pa[0].getSize();
    const sa1 = pa[1].getSize();
    check("作成(a4): 横長画像はA4横", approx(sa0.width, 841.89) && approx(sa0.height, 595.28));
    check("作成(a4): 縦長画像はA4縦", approx(sa1.width, 595.28) && approx(sa1.height, 841.89));
  }
  check("作成: 空はエラー", (await buildPdfFromImages([], "fit", lib)).ok === false);
  const badBuilt = await buildPdfFromImages([{ bytes: new Uint8Array([1, 2, 3]), kind: "jpeg", width: 10, height: 10 }], "fit", lib);
  check("作成: 壊れた画像はエラー", badBuilt.ok === false && badBuilt.index === 0);

  /* ---------- ページの静的チェック ---------- */
  check("計測パスの基底がある", html.includes("/count/images-to-pdf/"));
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
  check("メタデータ残存の注意がある", html.includes("位置情報"));

  console.log("\nimages-to-pdf tests: " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("ERROR", e); process.exit(1); });
