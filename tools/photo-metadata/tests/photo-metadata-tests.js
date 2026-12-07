// 写真の位置情報を消すツール ロジックテスト
// ツールHTML内の「メタデータ処理ロジック（テスト対象）」ブロックを抽出して検証する。
// 合成JPEG/PNGフィクスチャ（自作TIFF/Exifビルダー）で、GPS検出・除去・画像データ不変を確認する。
// 実行: node photo-metadata-tests.js   （PHOTO_META_HTML で対象HTMLを変更可）
// 対象HTMLの解決順: 環境変数 PHOTO_META_HTML → 1つ上のフォルダの index.html
// （リポジトリ配置）→ サイトのソース（開発用配置）
"use strict";
const fs = require("fs");
const path = require("path");

const repoHtml = path.join(__dirname, "../index.html");
const htmlPath = process.env.PHOTO_META_HTML ||
  (fs.existsSync(repoHtml) ? repoHtml
    : path.join(__dirname, "../site/tools/photo-metadata/index.html"));
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "// ===== メタデータ処理ロジック（テスト対象） =====";
const endMarker = "// ===== メタデータ処理ロジックここまで =====";
const s = html.indexOf(startMarker);
const e = html.indexOf(endMarker);
if (s < 0 || e < 0 || e <= s) { console.error("FAIL: ロジックブロックが見つからない"); process.exit(1); }
const logic = html.slice(s, e + endMarker.length);
const api = new Function(logic + "\nreturn { detectFormat, inspectImage, stripImage, parseTiff };")();
const { detectFormat, inspectImage, stripImage } = api;

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL: " + name); }
}
function approx(a, b, tol) { return Math.abs(a - b) <= tol; }
function bytesEq(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function containsBytes(hay, needle) {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/* ---------- TIFF（Exif）ビルダー（little-endian） ---------- */
function buildTiff(opts) {
  const ascii = (str) => {
    const out = [];
    for (let i = 0; i < str.length; i++) out.push(str.charCodeAt(i));
    out.push(0);
    return out;
  };
  const ifd0 = [];
  if (opts.make) ifd0.push({ tag: 0x010F, type: 2, data: ascii(opts.make) });
  if (opts.model) ifd0.push({ tag: 0x0110, type: 2, data: ascii(opts.model) });
  if (opts.orientation) ifd0.push({ tag: 0x0112, type: 3, data: [opts.orientation & 0xff, (opts.orientation >> 8) & 0xff] });
  if (opts.dateTime) ifd0.push({ tag: 0x0132, type: 2, data: ascii(opts.dateTime) });
  const exifEntry = { tag: 0x8769, type: 4, data: null };
  const gpsEntry = { tag: 0x8825, type: 4, data: null };
  if (opts.dateTimeOriginal) ifd0.push(exifEntry);
  if (opts.gps) ifd0.push(gpsEntry);
  ifd0.sort((a, b2) => a.tag - b2.tag);

  const ifdSize = (n) => 2 + n * 12 + 4;
  const ifd0Off = 8;
  let cur = ifd0Off + ifdSize(ifd0.length);
  for (const en of ifd0) {
    if (en.data && en.data.length > 4) { en.off = cur; cur += en.data.length; if (cur % 2) cur++; }
  }
  let after = cur;

  let exifIfd = null, exifOff = 0;
  if (opts.dateTimeOriginal) {
    exifOff = after;
    const e1 = { tag: 0x9003, type: 2, data: ascii(opts.dateTimeOriginal) };
    exifIfd = [e1];
    let c2 = exifOff + ifdSize(1);
    if (e1.data.length > 4) { e1.off = c2; c2 += e1.data.length; }
    after = c2;
    exifEntry.data = [exifOff & 0xff, (exifOff >> 8) & 0xff, (exifOff >> 16) & 0xff, (exifOff >> 24) & 0xff];
  }
  let gpsIfd = null, gpsOff = 0;
  if (opts.gps) {
    gpsOff = after;
    const dms = (v) => {
      const d = Math.floor(v);
      const m = Math.floor((v - d) * 60);
      const sec = Math.round((((v - d) * 60) - m) * 60 * 10000);
      return [[d, 1], [m, 1], [sec, 10000]];
    };
    const rat = (pairs) => {
      const out = [];
      for (const [n, d] of pairs) {
        out.push(n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff,
                 d & 0xff, (d >> 8) & 0xff, (d >> 16) & 0xff, (d >> 24) & 0xff);
      }
      return out;
    };
    gpsIfd = [
      { tag: 1, type: 2, data: ascii("N") },
      { tag: 2, type: 5, data: rat(dms(opts.gps.lat)) },
      { tag: 3, type: 2, data: ascii("E") },
      { tag: 4, type: 5, data: rat(dms(opts.gps.lon)) }
    ];
    let c3 = gpsOff + ifdSize(4);
    for (const en of gpsIfd) { if (en.data.length > 4) { en.off = c3; c3 += en.data.length; } }
    after = c3;
    gpsEntry.data = [gpsOff & 0xff, (gpsOff >> 8) & 0xff, (gpsOff >> 16) & 0xff, (gpsOff >> 24) & 0xff];
  }

  const buf = new Uint8Array(after);
  const w16 = (o, v) => { buf[o] = v & 0xff; buf[o + 1] = (v >> 8) & 0xff; };
  const w32 = (o, v) => { buf[o] = v & 0xff; buf[o + 1] = (v >> 8) & 0xff; buf[o + 2] = (v >> 16) & 0xff; buf[o + 3] = (v >> 24) & 0xff; };
  buf[0] = 0x49; buf[1] = 0x49; w16(2, 42); w32(4, ifd0Off);
  function writeIfd(entries, off) {
    w16(off, entries.length);
    entries.forEach((en, i) => {
      const eo = off + 2 + i * 12;
      w16(eo, en.tag); w16(eo + 2, en.type);
      const count = en.type === 2 ? en.data.length : en.type === 5 ? en.data.length / 8 : en.type === 3 ? en.data.length / 2 : en.data.length / 4;
      w32(eo + 4, count);
      if (en.data.length <= 4) {
        for (let j = 0; j < en.data.length; j++) buf[eo + 8 + j] = en.data[j];
        for (let j = en.data.length; j < 4; j++) buf[eo + 8 + j] = 0;
      } else {
        w32(eo + 8, en.off);
        for (let j = 0; j < en.data.length; j++) buf[en.off + j] = en.data[j];
      }
    });
    w32(off + 2 + entries.length * 12, 0);
  }
  writeIfd(ifd0, ifd0Off);
  if (exifIfd) writeIfd(exifIfd, exifOff);
  if (gpsIfd) writeIfd(gpsIfd, gpsOff);
  return buf;
}

/* ---------- JPEGビルダー ---------- */
function seg(marker, data) {
  const len = data.length + 2;
  const out = new Uint8Array(2 + len);
  out[0] = 0xFF; out[1] = marker;
  out[2] = (len >> 8) & 0xff; out[3] = len & 0xff;
  out.set(data, 4);
  return out;
}
function concat(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const strBytes = (str) => Uint8Array.from(str, (c) => c.charCodeAt(0));

const GPS = { lat: 35.681236, lon: 139.767125 };
const tiffFull = buildTiff({
  make: "TestCam", model: "TC-100",
  dateTime: "2026:11:30 09:00:00", dateTimeOriginal: "2026:12:01 10:30:00",
  gps: GPS
});
const scanData = new Uint8Array([0x00, 0x11, 0x22, 0xFF, 0x00, 0x33, 0x44, 0xFF, 0xD9]); // 走査データ＋EOI
const jpegFull = concat([
  new Uint8Array([0xFF, 0xD8]),
  seg(0xE0, concat([strBytes("JFIF\0"), new Uint8Array([1, 1, 0, 0, 1, 0, 1, 0, 0])])),
  seg(0xE1, concat([strBytes("Exif\0\0"), tiffFull])),
  seg(0xE1, strBytes("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta></x:xmpmeta>")),
  seg(0xFE, strBytes("secret comment")),
  seg(0xDB, new Uint8Array(65).fill(16)),
  seg(0xC0, new Uint8Array([8, 0, 16, 0, 16, 1, 1, 0x11, 0])),
  seg(0xDA, new Uint8Array([1, 1, 0, 0, 63, 0])),
  scanData
]);
const jpegBare = concat([
  new Uint8Array([0xFF, 0xD8]),
  seg(0xE0, concat([strBytes("JFIF\0"), new Uint8Array([1, 1, 0, 0, 1, 0, 1, 0, 0])])),
  seg(0xDB, new Uint8Array(65).fill(16)),
  seg(0xDA, new Uint8Array([1, 1, 0, 0, 63, 0])),
  scanData
]);

/* ---------- PNGビルダー ---------- */
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(strBytes(type), 4);
  out.set(data, 8);
  return out; // CRCは検証対象外なので0のまま
}
const pngSig = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const ihdr = chunk("IHDR", new Uint8Array([0, 0, 0, 16, 0, 0, 0, 16, 8, 2, 0, 0, 0]));
const idatData = new Uint8Array([0x78, 0x9C, 1, 2, 3, 4, 5]);
const idat = chunk("IDAT", idatData);
const textChunk = chunk("tEXt", strBytes("Author\0Test Author"));
const timeChunk = chunk("tIME", new Uint8Array([0x07, 0xEA, 12, 1, 10, 30, 0])); // 2026-12-01 10:30:00
const pngFull = concat([pngSig, ihdr, chunk("eXIf", tiffFull), textChunk, timeChunk, idat, chunk("IEND", new Uint8Array(0))]);
const pngBare = concat([pngSig, ihdr, idat, chunk("IEND", new Uint8Array(0))]);

/* ---------- 形式判定 ---------- */
check("JPEGを判定できる", detectFormat(jpegFull) === "jpeg");
check("PNGを判定できる", detectFormat(pngFull) === "png");
check("GIFは未対応（null）", detectFormat(strBytes("GIF89a")) === null);
check("未対応形式は inspect で例外", (() => { try { inspectImage(strBytes("GIF89a....")); return false; } catch (e) { return true; } })());
check("未対応形式は strip で例外", (() => { try { stripImage(strBytes("GIF89a....")); return false; } catch (e) { return true; } })());

/* ---------- JPEG 読み取り ---------- */
const ji = inspectImage(jpegFull);
check("JPEG: 形式は jpeg", ji.format === "jpeg");
check("JPEG: GPSを検出する", ji.hasGps === true && !!ji.gps);
check("JPEG: 緯度が一致（" + (ji.gps && ji.gps.lat) + "）", ji.gps && approx(ji.gps.lat, GPS.lat, 1e-5));
check("JPEG: 経度が一致（" + (ji.gps && ji.gps.lon) + "）", ji.gps && approx(ji.gps.lon, GPS.lon, 1e-5));
check("JPEG: 撮影日時は DateTimeOriginal 優先", ji.dateTime === "2026:12:01 10:30:00");
check("JPEG: 機種が読める", ji.make === "TestCam" && ji.model === "TC-100");
check("JPEG: メタブロックに Exif/XMP/コメント",
  ji.metaBlocks.includes("Exif") && ji.metaBlocks.includes("XMP") && ji.metaBlocks.includes("コメント"));
check("JPEG: コメント本文が items に出る", ji.items.some((it) => it.value.includes("secret comment")));

const bi = inspectImage(jpegBare);
check("JPEG（素）: GPSなし・メタブロックなし", bi.hasGps === false && bi.metaBlocks.length === 0);

/* ---------- JPEG 除去 ---------- */
const js = stripImage(jpegFull);
check("JPEG除去: Exifセグメントが消える", !containsBytes(js.bytes, strBytes("Exif\0\0")));
check("JPEG除去: XMPが消える", !containsBytes(js.bytes, strBytes("xmpmeta")));
check("JPEG除去: コメントが消える", !containsBytes(js.bytes, strBytes("secret comment")));
check("JPEG除去: GPS文字列（TestCam）が消える", !containsBytes(js.bytes, strBytes("TestCam")));
check("JPEG除去: サイズが小さくなる", js.bytes.length < jpegFull.length);
check("JPEG除去: removed に Exif/XMP/コメント",
  js.removed.includes("Exif") && js.removed.includes("XMP") && js.removed.includes("コメント"));
(function () {
  // SOS以降（走査データ＋EOI）がバイト単位で同一
  function sosTail(b) {
    for (let i = 0; i + 1 < b.length; i++) if (b[i] === 0xFF && b[i + 1] === 0xDA) return b.slice(i);
    return null;
  }
  check("JPEG除去: SOS以降の画像データが不変", bytesEq(sosTail(js.bytes), sosTail(jpegFull)));
  check("JPEG除去: DQTが残る", containsBytes(js.bytes, new Uint8Array([0xFF, 0xDB])));
  check("JPEG除去: JFIF(APP0)が残る", containsBytes(js.bytes, strBytes("JFIF\0")));
  const re = inspectImage(js.bytes);
  check("JPEG除去: 再読込でGPSなし・メタブロックなし", re.hasGps === false && re.metaBlocks.length === 0);
})();
const jb = stripImage(jpegBare);
check("JPEG（素）除去: バイト列が完全一致（無傷）", bytesEq(jb.bytes, jpegBare) && jb.removed.length === 0);

/* ---------- PNG 読み取り ---------- */
const pi = inspectImage(pngFull);
check("PNG: 形式は png", pi.format === "png");
check("PNG: eXIf からGPSを検出する", pi.hasGps === true && pi.gps && approx(pi.gps.lat, GPS.lat, 1e-5) && approx(pi.gps.lon, GPS.lon, 1e-5));
check("PNG: 撮影日時が読める", pi.dateTime === "2026:12:01 10:30:00");
check("PNG: メタブロックに Exif/テキスト情報/保存日時",
  pi.metaBlocks.includes("Exif") && pi.metaBlocks.includes("テキスト情報") && pi.metaBlocks.includes("保存日時"));
check("PNG: tEXt の中身が items に出る", pi.items.some((it) => it.value.includes("Test Author")));

/* ---------- PNG 除去 ---------- */
const ps = stripImage(pngFull);
check("PNG除去: eXIfチャンクが消える", !containsBytes(ps.bytes, strBytes("eXIf")));
check("PNG除去: tEXtチャンクが消える", !containsBytes(ps.bytes, strBytes("Test Author")));
check("PNG除去: tIMEチャンクが消える", !containsBytes(ps.bytes, strBytes("tIME")));
check("PNG除去: IDATデータが不変に残る", containsBytes(ps.bytes, idatData) && containsBytes(ps.bytes, strBytes("IDAT")));
check("PNG除去: IHDRが残る", containsBytes(ps.bytes, strBytes("IHDR")));
check("PNG除去: removed に Exif/テキスト情報/保存日時",
  ps.removed.includes("Exif") && ps.removed.includes("テキスト情報") && ps.removed.includes("保存日時"));
(function () {
  const re = inspectImage(ps.bytes);
  check("PNG除去: 再読込でGPSなし・メタブロックなし", re.hasGps === false && re.metaBlocks.length === 0);
})();
const pb = stripImage(pngBare);
check("PNG（素）除去: バイト列が完全一致（無傷）", bytesEq(pb.bytes, pngBare) && pb.removed.length === 0);

/* ---------- 壊れた入力への耐性 ---------- */
check("途中で切れたJPEGでも例外なく処理できる", (() => {
  try {
    const t = jpegFull.slice(0, 40);
    inspectImage(t); stripImage(t);
    return true;
  } catch (e) { return false; }
})());
check("途中で切れたPNGでも例外なく処理できる", (() => {
  try {
    const t = pngFull.slice(0, 30);
    inspectImage(t); stripImage(t);
    return true;
  } catch (e) { return false; }
})());
check("ExifシグネチャだけのJPEGでも落ちない", (() => {
  try {
    const t = concat([new Uint8Array([0xFF, 0xD8]), seg(0xE1, strBytes("Exif\0\0II*\0")), scanData]);
    const inf = inspectImage(t);
    return inf.hasGps === false;
  } catch (e) { return false; }
})());

/* ---------- Orientation（向きの情報）の保持 ---------- */
function sosTailOf(b) {
  for (let i = 0; i + 1 < b.length; i++) if (b[i] === 0xFF && b[i + 1] === 0xDA) return b.slice(i);
  return null;
}
const jfifSeg = seg(0xE0, concat([strBytes("JFIF\0"), new Uint8Array([1, 1, 0, 0, 1, 0, 1, 0, 0])]));
const dqtSeg = seg(0xDB, new Uint8Array(65).fill(16));
const sofSeg = seg(0xC0, new Uint8Array([8, 0, 16, 0, 16, 1, 1, 0x11, 0]));
const sosSeg = seg(0xDA, new Uint8Array([1, 1, 0, 0, 63, 0]));
const tiffOrient = buildTiff({
  make: "TestCam", model: "TC-100",
  dateTimeOriginal: "2026:12:01 10:30:00", gps: GPS, orientation: 6
});
const jpegOrient = concat([
  new Uint8Array([0xFF, 0xD8]), jfifSeg,
  seg(0xE1, concat([strBytes("Exif\0\0"), tiffOrient])),
  dqtSeg, sofSeg, sosSeg, scanData
]);
const tiffOrient1 = buildTiff({ gps: GPS, orientation: 1 });
const jpegOrient1 = concat([
  new Uint8Array([0xFF, 0xD8]), jfifSeg,
  seg(0xE1, concat([strBytes("Exif\0\0"), tiffOrient1])),
  dqtSeg, sofSeg, sosSeg, scanData
]);
const pngOrient = concat([pngSig, ihdr, chunk("eXIf", tiffOrient), textChunk, idat, chunk("IEND", new Uint8Array(0))]);

const oi = inspectImage(jpegOrient);
check("JPEG: Orientation=6 が読める", oi.orientation === 6);
check("JPEG: Orientation付きでもGPSを検出する", oi.hasGps === true);
check("JPEG: Orientation付きは onlyOrientation ではない", oi.onlyOrientation === false);

const os = stripImage(jpegOrient);
check("JPEG除去(Orientation): removed に Exif", os.removed.includes("Exif"));
check("JPEG除去(Orientation): kept に向きの情報", !!os.kept && os.kept.includes("向きの情報"));
check("JPEG除去(Orientation): GPS・機種名が消える", !containsBytes(os.bytes, strBytes("TestCam")));
check("JPEG除去(Orientation): 最小Exifが残る", containsBytes(os.bytes, strBytes("Exif\0\0")));
check("JPEG除去(Orientation): SOS以降の画像データが不変", bytesEq(sosTailOf(os.bytes), sosTailOf(jpegOrient)));
(function () {
  const re = inspectImage(os.bytes);
  check("JPEG除去(Orientation): 再読込でGPSなし", re.hasGps === false);
  check("JPEG除去(Orientation): 再読込で Orientation=6 が残る", re.orientation === 6);
  check("JPEG除去(Orientation): 再読込で onlyOrientation", re.onlyOrientation === true);
  check("JPEG除去(Orientation): 再読込で items が空", re.items.length === 0);
  // 残った最小Exifをもう一度除去しても、向きは保持され続ける（冪等）
  const os2 = stripImage(os.bytes);
  const re2 = inspectImage(os2.bytes);
  check("JPEG除去(Orientation): 再除去でも Orientation=6 が残る", re2.orientation === 6 && re2.hasGps === false);
})();

const o1 = stripImage(jpegOrient1);
check("JPEG除去(Orientation=1): kept は空（何も残さない）", !!o1.kept && o1.kept.length === 0);
(function () {
  const re = inspectImage(o1.bytes);
  check("JPEG除去(Orientation=1): 再読込でメタブロックなし・GPSなし", re.metaBlocks.length === 0 && re.hasGps === false);
})();

const poi = inspectImage(pngOrient);
check("PNG: Orientation=6 が読める", poi.orientation === 6);
check("PNG: Orientation付きでもGPSを検出する", poi.hasGps === true);
const pos = stripImage(pngOrient);
check("PNG除去(Orientation): removed に Exif", pos.removed.includes("Exif"));
check("PNG除去(Orientation): kept に向きの情報", !!pos.kept && pos.kept.includes("向きの情報"));
check("PNG除去(Orientation): IDATデータが不変に残る", containsBytes(pos.bytes, idatData));
(function () {
  const re = inspectImage(pos.bytes);
  check("PNG除去(Orientation): 再読込でGPSなし", re.hasGps === false);
  check("PNG除去(Orientation): 再読込で Orientation=6 が残る", re.orientation === 6);
  check("PNG除去(Orientation): 再読込で onlyOrientation", re.onlyOrientation === true);
  // 残した最小eXIfチャンクのCRCが正しいこと
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable.push(c >>> 0);
  }
  const crc32Of = (arr) => {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < arr.length; i++) crc = crcTable[(crc ^ arr[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  };
  let p = 8, crcOk = false, exifCount = 0;
  while (p + 8 <= pos.bytes.length) {
    const len = pos.bytes[p] * 16777216 + (pos.bytes[p + 1] << 16) + (pos.bytes[p + 2] << 8) + pos.bytes[p + 3];
    const type = String.fromCharCode(pos.bytes[p + 4], pos.bytes[p + 5], pos.bytes[p + 6], pos.bytes[p + 7]);
    if (type === "eXIf") {
      exifCount++;
      const stored = pos.bytes[p + 8 + len] * 16777216 + (pos.bytes[p + 9 + len] << 16) + (pos.bytes[p + 10 + len] << 8) + pos.bytes[p + 11 + len];
      crcOk = crc32Of(pos.bytes.slice(p + 4, p + 8 + len)) === stored;
    }
    p += 12 + len;
    if (type === "IEND") break;
  }
  check("PNG除去(Orientation): eXIfは1つだけ残りCRCが正しい", exifCount === 1 && crcOk);
})();

/* ---------- ページの静的チェック ---------- */
check("ページにOrientationの説明がある", html.includes("Orientation"));
check("計測パスの基底がある", html.includes("/count/photo-metadata/"));
check("use を数える", html.includes('count("use")'));
check("share を数える", html.includes('count("share")'));
check("外部スクリプトを読み込んでいない", !/<script[^>]+src=/.test(html));
check("外部CSSを読み込んでいない", !/<link[^>]+stylesheet/.test(html));
check("外部フォントを読み込んでいない", !html.includes("fonts.googleapis") && !html.includes("fonts.gstatic"));
check("「Claude」の混入がない", !html.includes("Claude"));
check("安全の節がある", html.includes("安全の仕組みと、確かめ方"));

console.log("\nphoto-metadata tests: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
