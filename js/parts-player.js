// =========================
// Live2D方式パーツ再生（メッシュ変形）エス／花火共通
// PSDで分けたパーツを格子メッシュに割り、頂点を
// なめらかな変形フィールドで動かして描く。
// 範囲マスク方式と違い、動いても下の絵が二重に見えない。
//
// 仕組み（inochi-studio の用語に合わせた簡易版）:
//   パーツ = メッシュ（頂点グリッド）
//   変形   = デフォーマ（呼吸・首かしげ・髪の曲げ等）
//   動き   = パラメータ（ParamBreath, ParamAngleZ など）
// 画像は今までの es_parts_2x.png / maru_parts_2x.png をそのまま使う。
// キャラ切替: 「会話」ボタンの下のボタン / URLに ?char=maru
//
// 自作キャラ対応:
//   「スタジオで作る」ボタンから inochi-studio のLive2Dエディタを開き、
//   そこで書き出した .inochi.json を「キャラ読込」で読み込むと、
//   自作キャラとして同じメッシュ変形で動く（IndexedDBに保存）。
// =========================

const STUDIO_URL = "https://inochi-chat.github.io/inochi-studio/live2d/";

// エスは大きなイラストを土台にする（1枚絵＋範囲リグ）。
// 花火はメインキャラのパーツ分けモデル（assets/hanabi-main.inochi.json）を
// 標準で読み込み、全身・自然な動きで表示する。
// 画像全体をメッシュ変形するので、範囲マスク方式のような
// 二重像・口の残りが出ない。まばたきと閉じ口だけ
// 縁をぼかした肌色パッチで表現する。
const CHARACTERS = {
  es: {
    type: "hq",
    src: "es_hq.png?v=2900",
    viewW: 1229, viewH: 2048,
    centerX: 616, neckY: 520, feetY: 1980, headTopY: 16,
    waistY: 1100,
    displayScale: 1.38, displayX: 0, bottomY: 1420,
    stage: { widthFrac: 0.96, topFrac: 0.12, bottomFrac: 0.86, bottomModelY: 1420, xFrac: 0.03 },
    skin: "#f3ddd8",
    hair: { x: 272, y: 32, w: 832, h: 520 },
    ears: [],
    eyes: [
      { x: 480, y: 328, w: 120, h: 62 },
      { x: 688, y: 328, w: 120, h: 62 }
    ],
    mouth: { x: 640, y: 456, w: 96, h: 64 },
    smile: false,
    // エス: 落ち着いた動き（耳は動かさない）
    motion: { earTwitch: false, earSway: 0, tilt: 0.5, wander: 0.6, tail: false },
    parts: []
  },
  // 花火モデルの読み込みに失敗したときの予備（大きなイラスト）
  maru: {
    type: "hq",
    src: "hanabi_hq.jpg?v=2900",
    featherEdges: true, // 花の背景込みの四角い絵なので四辺をぼかす
    viewW: 1546, viewH: 2554,
    centerX: 784, neckY: 1330, feetY: 2450, headTopY: 0,
    waistY: 1750,
    displayScale: 1.34, displayX: 0, bottomY: 1780,
    stage: { widthFrac: 0.94, topFrac: 0.12, bottomFrac: 0.86, bottomModelY: 1780, xFrac: 0.03 },
    skin: "#f7e3dc",
    hair: { x: 420, y: 112, w: 1190, h: 980 },
    ears: [
      { x: 322, y: 0, w: 462, h: 504 },
      { x: 1064, y: 126, w: 482, h: 476 }
    ],
    eyes: [
      { x: 588, y: 966, w: 190, h: 110 },
      { x: 1008, y: 966, w: 190, h: 110 }
    ],
    mouth: { x: 777, y: 1225, w: 84, h: 52 },
    smile: true,
    // 花火: 猫らしく耳がぴくぴくする
    motion: { earTwitch: true, earSway: 0.012, tilt: 1, wander: 1, tail: false },
    parts: []
  }
};

function storageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 続行 */ }
}

let characterName =
  new URLSearchParams(location.search).get("char")
  || storageGet("inochiCharacter")
  || "es";
if (!CHARACTERS[characterName] && characterName !== "custom") {
  characterName = "es";
}
let CFG = CHARACTERS[characterName] || CHARACTERS.es;
let PARTS = CFG.parts;
let DRAW_ORDER = [];

// まつ毛は白目・虹彩の上に描く（見えなくならないように）
// 表情差分の口（expr-smile / expr-closed-mouth）は口パーツと
// 一緒に描くので通常の順番には入れず、閉じ目差分だけ
// まつ毛と同じ位置（前髪の下）に入れる
function buildDrawOrder(parts) {
  const isOverlay = part => part.name.startsWith("eyelash")
    || part.name.startsWith("expr-eye-");
  // 笑顔・閉じ口の差分は口と一緒に描く。クリップ用マスク専用
  // パーツは描かない。その他の表情差分（expr-angry 等）は
  // 元の重なり順のまま、感情が合うときだけ出す
  const order = parts.filter(part =>
    !part.maskOnly
    && !isOverlay(part)
    && part.name !== "expr-smile"
    && part.name !== "expr-closed-mouth");
  const index = order.findIndex(part => part.name === "front hair");
  order.splice(
    index < 0 ? order.length : index,
    0,
    ...parts.filter(isOverlay)
  );
  return order;
}

// キャラ切替（保存して再読み込み）
window.setCharacter = name => {
  if (!CHARACTERS[name] && name !== "custom") return;
  storageSet("inochiCharacter", name);
  location.reload();
};

// ---------- 自作キャラ（スタジオ書き出し）の保存・読み込み ----------
// 画像入りJSONは大きいので localStorage ではなく IndexedDB に保存する
function openCharacterDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("このブラウザでは保存できません"));
      return;
    }
    const request = indexedDB.open("inochi-characters", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("characters")) {
        request.result.createObjectStore("characters");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("保存領域が他のタブで使われています"));
  });
}

// 書き込みはトランザクション完了まで待つ
// （容量不足などで後から失敗する分を取りこぼさない）
async function idbRun(mode, operation) {
  const db = await openCharacterDb();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("characters", mode);
      const request = operation(
        transaction.objectStore("characters"));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(result ?? null);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () =>
        reject(transaction.error
          || new Error("保存が中断されました（容量不足かも）"));
    });
  } finally {
    db.close();
  }
}

const idbGet = key => idbRun("readonly", store => store.get(key));
const idbSet = (key, value) =>
  idbRun("readwrite", store => store.put(value, key));
const idbDelete = key =>
  idbRun("readwrite", store => store.delete(key));

// ---------- 表情・口パクの共有状態 ----------
// features-all.js / voice.js から呼ばれる。プレイヤー初期化前に
// 呼ばれても取りこぼさないよう、モジュール読み込み時に公開する。
const clamp01 = value => Math.max(0, Math.min(1, value));
const EMOTION_NAMES = [
  "normal", "smile", "sad", "surprise", "angry", "shy", "love"
];

function normalizeExpression(value) {
  const raw = String(value || "").trim().toLowerCase();
  const aliases = {
    happy: "smile", joy: "smile", joyful: "smile",
    "笑顔": "smile", "喜び": "smile", "嬉しい": "smile",
    sadness: "sad", cry: "sad", crying: "sad",
    "悲しみ": "sad", "悲しい": "sad",
    surprised: "surprise", shock: "surprise", shocked: "surprise",
    "驚き": "surprise", "びっくり": "surprise",
    anger: "angry", mad: "angry", "怒り": "angry", "怒": "angry",
    embarrassed: "shy", blush: "shy", bashful: "shy",
    "照れ": "shy", "恥ずかしい": "shy",
    heart: "love", affection: "love",
    "愛": "love", "大好き": "love",
    neutral: "normal", none: "normal", "通常": "normal"
  };
  if (EMOTION_NAMES.includes(raw)) return raw;
  return aliases[raw] || "normal";
}

let expression = "normal";
let expressionStartedAt = 0;
let expressionUntil = 0;
let speaking = false;
// 音声解析からの口の開き具合 0..1。null = 解析なし（従来の口パク）
let mouthLevel = null;
let mouthLevelAt = 0;

window.setExpression = value => {
  expression = normalizeExpression(value);
  const now = performance.now();
  expressionStartedAt = now;
  expressionUntil = expression === "normal" ? 0 : now + 6000;
};
window.setEsSpeaking = value => { speaking = !!value; };
window.setMouthLevel = value => {
  if (value === null || value === undefined
      || !Number.isFinite(Number(value))) {
    mouthLevel = null;
    return;
  }
  mouthLevel = clamp01(Number(value));
  mouthLevelAt = performance.now();
};

// 動きプリセット用の減衰エンベロープ（約2.8秒で消える）
function emotionEnvelope(now) {
  if (expression === "normal" || now >= expressionUntil) return 0;
  const elapsed = now - expressionStartedAt;
  if (elapsed < 0 || elapsed > 2800) return 0;
  return Math.min(1, elapsed / 160) * Math.exp(-elapsed / 950);
}

// 表情差分・目の形用の強さ（表情が続く間は保ち、最後にフェード）
function emotionFaceStrength(now) {
  if (expression === "normal" || now >= expressionUntil) return 0;
  const fadeIn = (now - expressionStartedAt) / 200;
  const fadeOut = (expressionUntil - now) / 600;
  return clamp01(Math.min(fadeIn, fadeOut));
}

// 感情ごとの動きプリセット。env は emotionEnvelope の値。
// dx/dy/headTilt/bodyTilt はモデル座標、browDy/browDx は眉の移動量。
function emotionPreset(name, elapsed, env) {
  const preset = {
    dx: 0, dy: 0, headTilt: 0, bodyTilt: 0,
    browDy: 0, browDx: 0, eyeOpenCap: null,
    gazeY: null, mouthOpen: 0
  };
  if (!env) return preset;
  const hop = Math.sin(Math.min(1, elapsed / 650) * Math.PI);
  switch (name) {
    case "smile":
      preset.dy = -hop * 8 * env;
      preset.headTilt = 0.035 * env;
      preset.bodyTilt = 0.012 * env;
      preset.browDy = -1.2 * env;
      preset.eyeOpenCap = 0.18;
      break;
    case "sad":
      preset.dy = 5 * env;
      preset.headTilt = -0.03 * env;
      preset.bodyTilt = -0.01 * env;
      preset.browDy = -1.4 * env; // 眉尻が下がり眉頭が上がる近似
      preset.browDx = 0.8 * env;
      preset.eyeOpenCap = 0.55;
      preset.gazeY = 0.45;
      break;
    case "surprise":
      preset.dy = -hop * 11 * env;
      preset.headTilt = -0.02 * env;
      preset.browDy = -2.6 * env;
      preset.eyeOpenCap = 1;
      preset.mouthOpen = 0.45 * env;
      break;
    case "angry":
      preset.dx = Math.sin(elapsed / 45) * 1.6 * env; // 小刻みな震え
      preset.dy = 2.5 * env;
      preset.headTilt = 0.025 * env;
      preset.bodyTilt = 0.014 * env;
      preset.browDy = 2.2 * env; // 眉を下げる
      preset.browDx = 1.6 * env; // 眉を寄せる
      preset.eyeOpenCap = 0.62;
      break;
    case "shy":
      preset.dx = Math.sin(elapsed / 420) * 3 * env;
      preset.dy = 4 * env;
      preset.headTilt = 0.07 * env;
      preset.bodyTilt = 0.02 * env;
      preset.browDy = -0.8 * env;
      preset.eyeOpenCap = 0.45;
      preset.gazeY = 0.7;
      break;
    case "love":
      preset.dy = -Math.abs(Math.sin(elapsed / 300)) * 6 * env;
      preset.headTilt = Math.sin(elapsed / 520) * 0.05 * env;
      preset.bodyTilt = Math.sin(elapsed / 520) * 0.016 * env;
      preset.browDy = -1.2 * env;
      preset.eyeOpenCap = 0.3;
      break;
    default:
      break;
  }
  return preset;
}

// パーツ名 "expression:angry" / "expr-angry" 等から表情の種類を取り出す
function expressionKindFromName(name) {
  const raw = String(name || "").trim().toLowerCase();
  const match = raw.match(/^(?:expression|expr)[:\-_](.+)$/);
  if (!match) return null;
  const kind = match[1].trim().replace(/\s+/g, "-");
  const aliases = {
    happy: "smile", joy: "smile",
    closedmouth: "closed-mouth", "closed-mouth": "closed-mouth",
    "closed-eye-l": "closed-l", "closed-eye-r": "closed-r",
    sadness: "sad", crying: "sad",
    surprised: "surprise", shock: "surprise",
    anger: "angry", mad: "angry",
    embarrassed: "shy", blush: "shy",
    heart: "love", neutral: "normal"
  };
  return aliases[kind] || kind;
}

// ---------- スタジオのアニメーション再生 ----------
// inochi-studio の書き出し（animations / parameters / bindings /
// meshes / deformers / physics / expressions）をチャット側でも再生する。
// 値は「書き出し時の姿（base）からの差分」としてパーツへ適用するので、
// 既存のアイドルモーション（呼吸・首かしげ等）と重ねて使える。
// 回転はスタジオ側の単位（度）をラジアンへ直してから使う。

function cloneStudioValue(value) {
  try {
    return JSON.parse(JSON.stringify(value ?? null));
  } catch (error) {
    return null;
  }
}

function studioCollection(data, key) {
  const top = data?.[key];
  const chat = data?.chat?.[key];
  if (Array.isArray(top) && top.length) return top;
  if (Array.isArray(chat) && chat.length) return chat;
  if (Array.isArray(top)) return top;
  if (Array.isArray(chat)) return chat;
  if (top && typeof top === "object") return [top];
  if (chat && typeof chat === "object") return [chat];
  return [];
}

// ---------- リグのアンカー／ピボット（スタジオ ?v=5600 と同じ意味） ----------
// 口パクで口が移動する・まばたきが真っ直ぐ・首かしげで体が傾く、の再発防止。
//  - 口: 拡縮の中心 (anchor) を上唇 (anchorY 0.12) に固定 → 開いても場所が動かない
//  - 目: 拡縮の中心を下まぶた側 (anchorY 0.88) に固定 → 上まぶたが降りて閉じる
//  - 頭: 回転の中心 (pivot) を首に固定し、頭パーツ全部が同じ軸で傾く。
//        体パーツには顔の傾き (ParamAngleZ/X/Y) の連動を効かせない。
// 手で付けたアンカー／ピボット（中心以外）は上書きしない。
// 判定はスタジオ側 rig-anchors.js と同じカテゴリ／名前の規則を使う。
const RIG_HEAD_CATS = new Set([
  "顔", "鼻", "口", "眉", "目", "虹彩", "瞳孔", "まつ毛", "白目",
  "前髪", "横髪", "後ろ髪", "髪", "耳", "帽子", "頭飾り", "花飾り"
]);
const RIG_BODY_CATS = new Set([
  "体", "上半身の服", "下半身の服", "袖", "腕", "手", "脚", "靴",
  "スカート", "首", "猫", "しっぽ"
]);
const RIG_HEAD_NAME =
  /face|head|nose|mouth|brow|eye|iris|irides|lash|hair|ear|headwear|顔|鼻|口|眉|目|瞳|虹彩|まつ毛|白目|髪|耳|帽子|花飾り/i;
const RIG_BODY_NAME =
  /body|topwear|bottomwear|legwear|footwear|handwear|sleeve|arm|hand|leg|foot|skirt|neck|cat|tail|体|服|袖|腕|手|脚|靴|首|猫|しっぽ/i;

function rigRawName(part) {
  return String(part?.rawName || part?.name || "");
}
function isRigEyePart(part) {
  const name = rigRawName(part);
  const canonical = String(part?.name || "");
  if (/眉|brow/i.test(name) || canonical.startsWith("eyebrow")) return false;
  return ["目", "虹彩", "瞳孔", "まつ毛", "白目"].includes(part?.category)
    || /eye|iris|irides|lash|目|瞳|虹彩|まつ毛|白目/i.test(name)
    || /^(eyelash|eyewhite|irides|eye)(-|$)/.test(canonical);
}
function isRigMouthPart(part) {
  const canonical = String(part?.name || "");
  return part?.category === "口"
    || canonical === "mouth" || canonical === "expr-smile"
    || canonical === "expr-closed-mouth"
    || /(^|[\s:_-])mouth($|[\s:_-])|口/i.test(rigRawName(part));
}
function isRigHeadPart(part) {
  if (RIG_HEAD_CATS.has(part?.category)) return true;
  if (RIG_BODY_CATS.has(part?.category)) return false;
  const name = rigRawName(part);
  if (/^expression:/.test(name)) return true;
  const text = `${name} ${part?.name || ""}`;
  return RIG_HEAD_NAME.test(text) && !RIG_BODY_NAME.test(text);
}
function isRigBodyPart(part) {
  if (RIG_BODY_CATS.has(part?.category)) return true;
  if (RIG_HEAD_CATS.has(part?.category)) return false;
  const text = `${rigRawName(part)} ${part?.name || ""}`;
  return RIG_BODY_NAME.test(text) && !RIG_HEAD_NAME.test(text);
}

// パーツの矩形（チャット側 x/y/w/h と書き出し側 x/y/width/height の両対応）
function rigRect(part) {
  return {
    x: Number(part?.x) || 0,
    y: Number(part?.y) || 0,
    w: Number(part?.w ?? part?.width) || 0,
    h: Number(part?.h ?? part?.height) || 0
  };
}

// 首の回転軸の推定: 首パーツ中心 → 顔の下端中央 → 全体範囲の上寄り
// （スタジオ側 estimateNeckPivot と同じ）
function estimateRigNeckPivot(parts) {
  const usable = (parts || []).map(part => ({ part, rect: rigRect(part) }))
    .filter(({ rect }) => rect.w > 0 && rect.h > 0);
  const neck = usable.find(({ part }) => part.category === "首"
    || String(part.name || "") === "neck"
    || /(^|[\s:_-])neck($|[\s:_-])/i.test(rigRawName(part)));
  if (neck) {
    return {
      x: neck.rect.x + neck.rect.w / 2,
      y: neck.rect.y + neck.rect.h * 0.98
    };
  }
  const face = usable.find(({ part }) => part.category === "顔"
    || String(part.name || "") === "face"
    || /(^|[\s:_-])face($|[\s:_-])/i.test(rigRawName(part)));
  if (face) {
    return {
      x: face.rect.x + face.rect.w / 2,
      y: face.rect.y + face.rect.h * 0.98
    };
  }
  if (!usable.length) return null;
  const minX = Math.min(...usable.map(({ rect }) => rect.x));
  const maxX = Math.max(...usable.map(({ rect }) => rect.x + rect.w));
  const minY = Math.min(...usable.map(({ rect }) => rect.y));
  const maxY = Math.max(...usable.map(({ rect }) => rect.y + rect.h));
  return { x: (minX + maxX) / 2, y: minY + (maxY - minY) * 0.34 };
}

function rigUnsetOrCenter(value) {
  return !Number.isFinite(value) || Math.abs(value - 0.5) < 0.001;
}

// 拡縮の中心（モデル座標）。口=上唇 0.12、目=下まぶた 0.88。
// 手で付けた値（中心以外）があればそれを尊重する。
function rigAnchorPoint(part) {
  const rect = rigRect(part);
  const anchorX = Number.isFinite(part?.anchorX) ? part.anchorX : 0.5;
  let anchorY = part?.anchorY;
  if (rigUnsetOrCenter(anchorY)) {
    anchorY = isRigMouthPart(part) ? 0.12
      : isRigEyePart(part) ? 0.88 : 0.5;
  }
  return [rect.x + rect.w * anchorX, rect.y + rect.h * anchorY];
}

// 回転の中心（モデル座標）。頭パーツは首、それ以外はアンカー。
// 手で付けたピボット（中心以外）があればそれを尊重する。
function rigPivotPoint(part, parts) {
  const rect = rigRect(part);
  if (!rigUnsetOrCenter(part?.pivotX) || !rigUnsetOrCenter(part?.pivotY)) {
    const [anchorX, anchorY] = rigAnchorPoint(part);
    return [
      Number.isFinite(part?.pivotX) ? rect.x + rect.w * part.pivotX : anchorX,
      Number.isFinite(part?.pivotY) ? rect.y + rect.h * part.pivotY : anchorY
    ];
  }
  if (isRigHeadPart(part)) {
    const pivot = estimateRigNeckPivot(parts || [part]);
    if (pivot) return [pivot.x, pivot.y];
  }
  return rigAnchorPoint(part);
}

// パラメータの種類（標準IDでも、名前で付けたカスタムIDでも拾う）
function rigParameterKind(parameterId, parametersById) {
  const parameter = parametersById?.get(parameterId);
  const key = `${parameterId || ""} ${parameter?.name || ""}`.toLowerCase();
  // ParamBodyAngleX/Z（体重移動・体の反傾き）は意図的な体の動きなので対象外
  if (/bodyangle|体の傾き|体の左右|体重移動/.test(key)) return null;
  if (/mouthopen|口の開閉|口開/.test(key)) return "mouthOpen";
  if (/eye[lr]open|左目の開閉|右目の開閉|目[lr]開閉/.test(key)) {
    return "eyeOpen";
  }
  if (/paramangle[xyz]|angle[xyz]|首かしげ|頭の傾き|角度[xyz]/.test(key)) {
    return "angle";
  }
  return null;
}

// 既存の悪い連動を再生時にだけ無効化する（保存データは書き換えない。
// ここで触る bindings は buildStudioData が複製したもの）。
// スタジオ側 repairRigBindings と同じ規則:
//  - 体パーツに付いた顔の傾き連動を外す (首かしげで体が傾く原因)
//  - 口／目の開閉に付いた位置移動 (x/y) を外す (場所が動く原因)
//  - 口・目の拡縮範囲を穏やかな値へ寄せる (旧既定 0.25〜1.3 等)
function repairStudioRigBindings(studio, rawParts) {
  if (!studio || !Array.isArray(studio.bindings)) return 0;
  const parts = Array.isArray(rawParts) ? rawParts : [];
  const byId = new Map(parts.filter(part => part?.id)
    .map(part => [part.id, part]));
  const parametersById = new Map((studio.parameters || [])
    .filter(parameter => parameter?.id)
    .map(parameter => [parameter.id, parameter]));
  const deformersById = new Map((studio.deformers || [])
    .filter(deformer => deformer?.id)
    .map(deformer => [deformer.id, deformer]));
  // 連動の対象パーツ（デフォーマ経由なら割り当てられたパーツ全部）
  const assignedParts = binding => {
    if (byId.has(binding.targetId)) return [byId.get(binding.targetId)];
    const deformer = deformersById.get(binding.targetId);
    if (!deformer && binding.targetType !== "deformer") return [];
    return parts.filter(part => part.id === deformer?.partId
      || part.deformerId === binding.targetId
      || (Array.isArray(part.deformerIds)
        && part.deformerIds.includes(binding.targetId)));
  };
  const outputRange = binding => [
    Number(binding.outputMin ?? binding.output?.[0] ?? 0),
    Number(binding.outputMax ?? binding.output?.[1] ?? 1)
  ];
  const setOutputRange = (binding, outputMin, outputMax) => {
    if (Array.isArray(binding.output)
        && binding.outputMin === undefined
        && binding.outputMax === undefined) {
      binding.output = [outputMin, outputMax];
    } else {
      binding.outputMin = outputMin;
      binding.outputMax = outputMax;
    }
  };
  const before = studio.bindings.length;
  studio.bindings = studio.bindings.filter(binding => {
    if (!binding) return false;
    const kind = rigParameterKind(binding.parameterId, parametersById);
    if (!kind) return true;
    const assigned = assignedParts(binding);
    if (!assigned.length) return true;
    if (kind === "angle" && assigned.every(isRigBodyPart)) return false;
    if (kind === "mouthOpen" && ["x", "y"].includes(binding.property)
        && assigned.some(isRigMouthPart)) return false;
    if (kind === "eyeOpen" && ["x", "y"].includes(binding.property)
        && assigned.some(isRigEyePart)) return false;
    return true;
  });
  let changed = before - studio.bindings.length;
  for (const binding of studio.bindings) {
    if (binding.property !== "scaleY") continue;
    const kind = rigParameterKind(binding.parameterId, parametersById);
    const assigned = assignedParts(binding);
    const [outputMin, outputMax] = outputRange(binding);
    if (!Number.isFinite(outputMin) || !Number.isFinite(outputMax)) continue;
    if (kind === "mouthOpen" && assigned.some(isRigMouthPart)) {
      // 口分割パーツ（上唇・口内など、元から小さい倍率）は
      // 手調整の値なので寄せ直さない（寄せると口内が巨大化する）
      const splitMouth = assigned.some(part =>
        /mouth-(upper|lower|inner)/.test(part.name || "")
        || (Number.isFinite(part.scaleY) && Math.abs(part.scaleY) < 0.45));
      if (splitMouth) continue;
      const base = Math.sign(outputMax || 1) || 1;
      const lo = Math.min(Math.abs(outputMin), Math.abs(outputMax));
      const hi = Math.max(Math.abs(outputMin), Math.abs(outputMax));
      // 旧既定のように振れ幅が大きいものだけ寄せる (手調整の小さい値は残す)
      if (lo < 0.45 || hi > 1.35) {
        setOutputRange(binding, base * 0.55, base * 1.25);
        changed++;
      }
    }
    if (kind === "eyeOpen" && assigned.some(isRigEyePart)) {
      const base = Math.sign(outputMax || 1) || 1;
      if (Math.abs(outputMin) > 0.2) {
        setOutputRange(binding, base * 0.05, outputMax);
        changed++;
      }
    }
  }
  return changed;
}

// data（と data.chat.*）からスタジオ再生用データをそろえる。
// physics はスタジオではパーツごとの part.physics に入るので、
// トップレベルに無ければそこから集める。
function buildStudioData(data, origin = { minX: 0, minY: 0 }) {
  const pick = key => cloneStudioValue(studioCollection(data, key)) || [];

  let physics = pick("physics");
  // { partId: {...} } 形式のマップにも対応する
  if (physics.length === 1 && physics[0] && !physics[0].partId
      && !physics[0].targetId
      && Object.values(physics[0]).some(
        value => value && typeof value === "object")) {
    physics = Object.entries(physics[0])
      .filter(([, value]) => value && typeof value === "object")
      .map(([partId, value]) => ({ partId, ...value }));
  }
  physics = physics
    .filter(entry => entry && typeof entry === "object")
    .map(entry => ({
      ...entry,
      partId: entry.partId || entry.targetId || null
    }));
  const physicsPartIds = new Set(physics.map(entry => entry.partId));
  for (const part of data?.parts || []) {
    if (part?.id && part.physics && typeof part.physics === "object"
        && !physicsPartIds.has(part.id)) {
      physics.push({
        partId: part.id,
        ...(cloneStudioValue(part.physics) || {})
      });
      physicsPartIds.add(part.id);
    }
  }

  const studio = {
    animations: pick("animations"),
    parameters: pick("parameters"),
    bindings: pick("bindings"),
    meshes: pick("meshes"),
    deformers: pick("deformers"),
    physics,
    expressions: pick("expressions"),
    origin: { minX: origin.minX || 0, minY: origin.minY || 0 }
  };
  // 悪い連動（体への顔の傾き・口／目の位置移動）は再生時にだけ外す。
  // bindings は複製済みなので、保存済みキャラのデータは変わらない。
  repairStudioRigBindings(studio, data?.parts || []);
  return studio;
}

// キーフレーム補間（スタジオの linear/hold/bezier/ease 系＋
// step/smooth という別名にも対応）
function interpolateTrackValue(track, time, fallback = 0) {
  const frames = (track?.keyframes || [])
    .filter(frame => frame
      && Number.isFinite(Number(frame.time))
      && Number.isFinite(Number(frame.value)))
    .map(frame => ({
      time: Number(frame.time),
      value: Number(frame.value),
      interpolation: frame.interpolation
    }))
    .sort((a, b) => a.time - b.time);
  if (!frames.length) return fallback;
  if (time <= frames[0].time) return frames[0].value;
  const last = frames[frames.length - 1];
  if (time >= last.time) return last.value;
  for (let i = 0; i < frames.length - 1; i++) {
    const start = frames[i];
    const end = frames[i + 1];
    if (time < start.time || time > end.time) continue;
    const span = end.time - start.time;
    if (span <= 0) return end.value;
    const t = clamp01((time - start.time) / span);
    const type = String(
      start.interpolation || track.interpolation || "linear"
    ).toLowerCase();
    let eased = t;
    if (type === "step" || type === "hold") eased = 0;
    else if (type === "smooth" || type === "bezier"
        || type === "ease-in-out" || type === "ease") {
      eased = t * t * (3 - 2 * t);
    } else if (type === "ease-in") eased = t * t;
    else if (type === "ease-out") eased = 1 - (1 - t) * (1 - t);
    return start.value + (end.value - start.value) * eased;
  }
  return fallback;
}

// パラメータ→プロパティの対応付け（input/output の範囲変換）
function studioBindingValue(binding, parameterValue) {
  if (!binding || !Number.isFinite(parameterValue)) return null;
  const inputMin = Number(binding.inputMin ?? binding.input?.[0]
    ?? binding.min);
  const inputMax = Number(binding.inputMax ?? binding.input?.[1]
    ?? binding.max);
  const outputMin = Number(binding.outputMin ?? binding.output?.[0] ?? 0);
  const outputMax = Number(binding.outputMax ?? binding.output?.[1] ?? 1);
  if (![inputMin, inputMax, outputMin, outputMax].every(Number.isFinite)
      || inputMax <= inputMin) {
    return null;
  }
  const ratio = clamp01((parameterValue - inputMin) / (inputMax - inputMin));
  return outputMin + ratio * (outputMax - outputMin);
}

// チャット側のアイドル状態を、よくある標準パラメータへ流し込む。
// これでスタジオで付けた ParamBreath 等の連動がそのまま生きる。
function standardParameterDrive(parameter, drive) {
  if (!drive) return undefined;
  const key = `${parameter.id || ""} ${parameter.name || ""}`.toLowerCase();
  if (/mouthopen|口の開閉|口開/.test(key)) return drive.mouthOpen;
  if (/mouthform|口角|口の形/.test(key)) return drive.mouthForm;
  if (/eyeballx|視線x|視線横/.test(key)) return drive.eyeBallX;
  if (/eyebally|視線y|視線縦/.test(key)) return drive.eyeBallY;
  if (/eyelopen|eye.*left|左目/.test(key)) return drive.eyeOpen;
  if (/eyeropen|eye.*right|右目/.test(key)) return drive.eyeOpen;
  if (/breath|呼吸/.test(key)) return drive.breath;
  if (/anglez|首かしげ|角度z|頭の傾き/.test(key)) return drive.angleZDeg;
  if (/hairsway|髪/.test(key)) return drive.hairSway;
  if (/eartwitch|耳/.test(key)) return drive.earTwitch;
  if (/tailsway|しっぽ|尻尾/.test(key)) return drive.tailSway;
  if (/sleevesway|袖/.test(key)) return drive.sleeveSway;
  return undefined;
}

function studioPivotForPart(part) {
  const name = part.name || "";
  if (name === "tail") return [part.x, part.y + part.h / 2];
  if (name.startsWith("ears")) return [part.x + part.w / 2, part.y + part.h];
  if (name.includes("hair") || name.startsWith("handwear")
      || name === "bottomwear" || name.startsWith("headwear")) {
    return [part.x + part.w / 2, part.y];
  }
  return [part.x + part.w / 2, part.y + part.h / 2];
}

// 頂点オフセットの場（メッシュ／ワープ）を作る。
// 格子として読めれば双線形、読めなければ距離重みで補間する。
function makeVertexField(rect, points, columns = 0, rows = 0) {
  const usable = points.filter(point =>
    Number.isFinite(point.u) && Number.isFinite(point.v));
  if (!usable.length) return null;
  const maxOffset = Math.max(
    ...usable.map(point => Math.hypot(point.dx, point.dy)));
  if (maxOffset < 0.01) return null;

  let grid = null;
  let cols = columns;
  let rowsCount = rows;
  if (cols > 0 && rowsCount > 0
      && usable.length === (cols + 1) * (rowsCount + 1)) {
    grid = usable;
  } else {
    const us = [...new Set(usable.map(
      point => Math.round(point.u * 10000) / 10000))].sort((a, b) => a - b);
    const vs = [...new Set(usable.map(
      point => Math.round(point.v * 10000) / 10000))].sort((a, b) => a - b);
    if (us.length > 1 && vs.length > 1
        && us.length * vs.length === usable.length) {
      cols = us.length - 1;
      rowsCount = vs.length - 1;
      grid = new Array(usable.length);
      for (const point of usable) {
        const xi = us.indexOf(Math.round(point.u * 10000) / 10000);
        const yi = vs.indexOf(Math.round(point.v * 10000) / 10000);
        grid[yi * us.length + xi] = point;
      }
      if (grid.some(point => !point)) grid = null;
    }
  }
  return { ...rect, points: usable, grid, cols, rows: rowsCount };
}

function studioFieldOffset(field, x, y) {
  const u = clamp01((x - field.x) / Math.max(1, field.w));
  const v = clamp01((y - field.y) / Math.max(1, field.h));
  if (field.grid) {
    const gx = Math.min(field.cols, u * field.cols);
    const gy = Math.min(field.rows, v * field.rows);
    const x0 = Math.min(field.cols - 1, Math.floor(gx));
    const y0 = Math.min(field.rows - 1, Math.floor(gy));
    const tx = gx - x0;
    const ty = gy - y0;
    const at = (xi, yi) => field.grid[yi * (field.cols + 1) + xi];
    const tl = at(x0, y0), tr = at(x0 + 1, y0);
    const bl = at(x0, y0 + 1), br = at(x0 + 1, y0 + 1);
    return [
      (tl.dx * (1 - tx) + tr.dx * tx) * (1 - ty)
        + (bl.dx * (1 - tx) + br.dx * tx) * ty,
      (tl.dy * (1 - tx) + tr.dy * tx) * (1 - ty)
        + (bl.dy * (1 - tx) + br.dy * tx) * ty
    ];
  }
  let weightSum = 0, dx = 0, dy = 0;
  for (const point of field.points) {
    const dist2 = (point.u - u) ** 2 + (point.v - v) ** 2;
    const weight = 1 / (dist2 + 0.0001);
    weightSum += weight;
    dx += point.dx * weight;
    dy += point.dy * weight;
  }
  return weightSum ? [dx / weightSum, dy / weightSum] : [0, 0];
}

const STUDIO_PROPERTIES = [
  "x", "y", "rotation", "scaleX", "scaleY", "opacity", "width", "height"
];

// スタジオ再生を1フレーム分評価し、パーツID→変換の Map を返す。
// 変換は { ops, opacity, fields, dx, dy, rotation, scaleX, scaleY }。
// ops は translate / rotateScale の列で、描画時に順に適用する。
function evaluateStudioFrame(studio, parts, timeSec, options = {}) {
  const result = new Map();
  result.parameterValues = new Map();
  if (!studio || !Array.isArray(parts) || !parts.length) return result;
  const origin = studio.origin || { minX: 0, minY: 0 };
  const reduced = !!options.reduced;

  // --- パラメータ値：初期値 → チャットの標準駆動 → アニメーション
  //     → 表情プリセット（studio.expressions）の順に上書き／ブレンド
  const parameters = new Map();
  for (const parameter of studio.parameters || []) {
    if (!parameter?.id) continue;
    const min = Number.isFinite(parameter.min) ? parameter.min : -Infinity;
    const max = Number.isFinite(parameter.max) ? parameter.max : Infinity;
    const clampParam = value =>
      Math.max(min, Math.min(max, value));
    let value = Number(parameter.defaultValue ?? parameter.value ?? 0);
    if (!Number.isFinite(value)) value = 0;
    const driven = standardParameterDrive(parameter, options.drive);
    if (Number.isFinite(driven)) value = driven;
    parameters.set(parameter.id, {
      parameter, value: clampParam(value), clampParam
    });
  }

  const partTrackValues = new Map();
  if (!reduced) {
    for (const animation of studio.animations || []) {
      if (!animation || animation.enabled === false
          || !Array.isArray(animation.tracks)) continue;
      const duration = Number(animation.duration);
      if (!Number.isFinite(duration) || duration <= 0) continue;
      const localTime = animation.loop === false
        ? Math.min(timeSec, duration)
        : ((timeSec % duration) + duration) % duration;
      for (const track of animation.tracks) {
        if (!track || track.enabled === false) continue;
        if (track.targetType === "part"
            || (track.partId && track.property)) {
          if (!track.partId
              || !STUDIO_PROPERTIES.includes(track.property)) continue;
          const part = parts.find(item => item.id === track.partId);
          const fallback = part?.base?.[track.property] ?? 0;
          partTrackValues.set(
            `${track.partId}:${track.property}`,
            interpolateTrackValue(track, localTime, fallback)
          );
        } else {
          const parameterId = track.parameterId || track.targetId;
          const entry = parameters.get(parameterId);
          if (!entry) continue;
          entry.value = entry.clampParam(interpolateTrackValue(
            track, localTime, entry.value));
        }
      }
    }
  }

  // 表情プリセット（パラメータ値の集合）を現在の感情でブレンド
  const expressionStrength = clamp01(options.expressionStrength || 0);
  if (expressionStrength > 0 && options.expression
      && options.expression !== "normal") {
    const japanese = {
      smile: "笑顔", sad: "悲し", surprise: "驚き",
      angry: "怒り", shy: "照れ", love: "愛"
    }[options.expression];
    const preset = (studio.expressions || []).find(entry => {
      const label = `${entry?.id || ""} ${entry?.name || ""}`.toLowerCase();
      return label.includes(options.expression)
        || (japanese && label.includes(japanese));
    });
    if (preset?.values && typeof preset.values === "object") {
      for (const [key, rawValue] of Object.entries(preset.values)) {
        const entry = parameters.get(key)
          || [...parameters.values()].find(
            item => item.parameter.name === key);
        const value = Number(rawValue);
        if (!entry || !Number.isFinite(value)) continue;
        entry.value = entry.clampParam(
          entry.value + (value - entry.value) * expressionStrength);
      }
    }
  }
  for (const [id, entry] of parameters) {
    result.parameterValues.set(id, entry.value);
  }

  // --- バインディング：対象プロパティの現在値を決める
  const basePropsOf = (item, fallback) => {
    const base = item?.base || fallback || {};
    return {
      x: Number(base.x ?? item?.x ?? 0),
      y: Number(base.y ?? item?.y ?? 0),
      width: Number(base.width ?? item?.width ?? 0),
      height: Number(base.height ?? item?.height ?? 0),
      rotation: Number(base.rotation ?? item?.rotation ?? 0),
      scaleX: Number(base.scaleX ?? item?.scaleX ?? 1),
      scaleY: Number(base.scaleY ?? item?.scaleY ?? 1),
      opacity: Number(base.opacity ?? item?.opacity ?? 1)
    };
  };
  const partBase = new Map();
  const partCurrent = new Map();
  for (const part of parts) {
    if (!part.id) continue;
    const base = basePropsOf(part, {
      x: part.x + origin.minX, y: part.y + origin.minY,
      width: part.w, height: part.h
    });
    partBase.set(part.id, base);
    partCurrent.set(part.id, { ...base });
  }
  const deformers = (studio.deformers || []).filter(item => item?.id);
  const deformerBase = new Map();
  const deformerCurrent = new Map();
  for (const deformer of deformers) {
    const base = basePropsOf(deformer);
    deformerBase.set(deformer.id, base);
    deformerCurrent.set(deformer.id, { ...base });
  }
  const meshes = (studio.meshes || []).filter(item => item?.id);
  const meshShifts = new Map();

  for (const binding of studio.bindings || []) {
    if (!binding || binding.enabled === false) continue;
    if (!STUDIO_PROPERTIES.includes(binding.property)) continue;
    const entry = parameters.get(binding.parameterId);
    if (!entry) continue;
    const value = studioBindingValue(binding, entry.value);
    if (value === null) continue;
    const targetId = binding.targetId;
    let targetType = binding.targetType;
    if (!targetType) {
      targetType = deformerCurrent.has(targetId) ? "deformer"
        : meshes.some(mesh => mesh.id === targetId) ? "mesh" : "part";
    }
    if (targetType === "part" && partCurrent.has(targetId)) {
      partCurrent.get(targetId)[binding.property] = value;
    } else if (targetType === "deformer"
        && deformerCurrent.has(targetId)) {
      deformerCurrent.get(targetId)[binding.property] = value;
    } else if (targetType === "mesh"
        && (binding.property === "x" || binding.property === "y")) {
      const shift = meshShifts.get(targetId) || { x: 0, y: 0 };
      const baseValue = Number(
        binding.meshBaseValue ?? binding.outputMin ?? 0);
      shift[binding.property] += value - (Number.isFinite(baseValue)
        ? baseValue : 0);
      meshShifts.set(targetId, shift);
    }
  }
  // パーツ直接のアニメーショントラックが最優先
  for (const [key, value] of partTrackValues) {
    const separator = key.lastIndexOf(":");
    const partId = key.slice(0, separator);
    const property = key.slice(separator + 1);
    if (partCurrent.has(partId) && Number.isFinite(value)) {
      partCurrent.get(partId)[property] = value;
    }
  }

  // --- 物理（ばね揺れ）の準備
  const physicsEntries = (studio.physics || []).filter(
    entry => entry && entry.enabled !== false);
  const physicsByPart = new Map();
  for (const entry of physicsEntries) {
    if (entry.partId) physicsByPart.set(entry.partId, entry);
  }
  const physicsState = options.physicsState instanceof Map
    ? options.physicsState : new Map();
  const dt = Math.max(0.001, Math.min(0.05, options.dt || 1 / 60));

  const ratio = (current, base) =>
    Number.isFinite(current) && Number.isFinite(base) && base !== 0
      ? current / base : 1;

  for (const part of parts) {
    if (!part.id) continue;
    const transform = {
      ops: [], fields: [], opacity: 1,
      dx: 0, dy: 0, rotation: 0, scaleX: 1, scaleY: 1
    };
    const pushTranslate = (dx, dy) => {
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return;
      transform.ops.push({ type: "translate", dx, dy });
      transform.dx += dx;
      transform.dy += dy;
    };
    const pushRotateScale = (pivotX, pivotY, rotation, scaleX, scaleY) => {
      if (Math.abs(rotation) < 0.00001
          && Math.abs(scaleX - 1) < 0.00001
          && Math.abs(scaleY - 1) < 0.00001) return;
      transform.ops.push({
        type: "rotateScale", pivotX, pivotY, rotation, scaleX, scaleY
      });
      transform.rotation += rotation;
      transform.scaleX *= scaleX;
      transform.scaleY *= scaleY;
    };

    // パーツ自身のプロパティ差分
    const base = partBase.get(part.id);
    const current = partCurrent.get(part.id);
    if (base && current) {
      // 拡縮はアンカー中心（口=上唇・目=下まぶた。場所が動かない）、
      // 回転はピボット中心（頭パーツは首。体は連動自体を外してある）
      const [anchorX, anchorY] = rigAnchorPoint(part);
      pushRotateScale(
        anchorX, anchorY, 0,
        ratio(current.scaleX, base.scaleX)
          * ratio(current.width, base.width),
        ratio(current.scaleY, base.scaleY)
          * ratio(current.height, base.height)
      );
      const rotationDelta =
        (current.rotation - base.rotation) * Math.PI / 180;
      if (Math.abs(rotationDelta) >= 0.00001) {
        const [pivotX, pivotY] = rigPivotPoint(part, parts);
        pushRotateScale(pivotX, pivotY, rotationDelta, 1, 1);
      }
      pushTranslate(current.x - base.x, current.y - base.y);
      transform.opacity = base.opacity > 0
        ? current.opacity / base.opacity : current.opacity;
    }

    // デフォーマ（親子階層をたどり、祖先から順に適用）
    const assignedIds = [...new Set([
      part.deformerId,
      ...(Array.isArray(part.deformerIds) ? part.deformerIds : []),
      ...deformers.filter(item => item.partId === part.id)
        .map(item => item.id)
    ].filter(Boolean))];
    const appliedDeformers = new Set();
    for (const assignedId of assignedIds) {
      const chain = [];
      let cursor = deformers.find(item => item.id === assignedId);
      const seen = new Set();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        chain.unshift(cursor);
        cursor = cursor.parentId
          ? deformers.find(item => item.id === cursor.parentId)
          : null;
      }
      for (const deformer of chain) {
        if (appliedDeformers.has(deformer.id)) continue;
        appliedDeformers.add(deformer.id);
        const dBase = deformerBase.get(deformer.id);
        const dCurrent = deformerCurrent.get(deformer.id);
        if (!dBase || !dCurrent) continue;
        const pivotX = (deformer.type === "rotation"
          ? dBase.x : dBase.x + dBase.width / 2) - origin.minX;
        const pivotY = (deformer.type === "rotation"
          ? dBase.y : dBase.y + dBase.height / 2) - origin.minY;
        pushRotateScale(
          pivotX, pivotY,
          (dCurrent.rotation - dBase.rotation) * Math.PI / 180,
          ratio(dCurrent.scaleX, dBase.scaleX)
            * ratio(dCurrent.width, dBase.width),
          ratio(dCurrent.scaleY, dBase.scaleY)
            * ratio(dCurrent.height, dBase.height)
        );
        pushTranslate(dCurrent.x - dBase.x, dCurrent.y - dBase.y);

        // ワープ格子の頂点オフセット
        const warp = deformer.warp;
        if (warp && Array.isArray(warp.vertices)) {
          const warpW = Number(warp.width ?? dBase.width) || part.w;
          const warpH = Number(warp.height ?? dBase.height) || part.h;
          const columns = Number(warp.columns) || 0;
          const rows = Number(warp.rows) || 0;
          const points = warp.vertices.map((vertex, index) => {
            const col = columns > 0 ? index % (columns + 1) : 0;
            const row = columns > 0
              ? Math.floor(index / (columns + 1)) : 0;
            const originalX = Number(vertex?.originalX ?? vertex?.baseX
              ?? (columns ? col / columns * warpW : vertex?.x ?? 0));
            const originalY = Number(vertex?.originalY ?? vertex?.baseY
              ?? (rows ? row / rows * warpH : vertex?.y ?? 0));
            return {
              u: columns ? col / columns : originalX / warpW,
              v: rows ? row / rows : originalY / warpH,
              dx: Number(vertex?.x ?? originalX) - originalX,
              dy: Number(vertex?.y ?? originalY) - originalY
            };
          });
          const field = makeVertexField({
            x: dBase.x - origin.minX, y: dBase.y - origin.minY,
            w: warpW, h: warpH
          }, points, columns, rows);
          if (field) transform.fields.push(field);
        }
      }
    }

    // メッシュ頂点オフセット（mesh.partId / part.meshId）
    for (const mesh of meshes) {
      if (mesh.partId !== part.id && mesh.id !== part.meshId) continue;
      if (!Array.isArray(mesh.vertices)) continue;
      const shift = meshShifts.get(mesh.id) || { x: 0, y: 0 };
      const points = mesh.vertices.map(vertex => {
        const originalX = Number(vertex?.originalX ?? vertex?.baseX
          ?? (Number.isFinite(vertex?.u) ? vertex.u * part.w : vertex?.x ?? 0));
        const originalY = Number(vertex?.originalY ?? vertex?.baseY
          ?? (Number.isFinite(vertex?.v) ? vertex.v * part.h : vertex?.y ?? 0));
        return {
          u: Number.isFinite(vertex?.u) ? vertex.u : originalX / part.w,
          v: Number.isFinite(vertex?.v) ? vertex.v : originalY / part.h,
          dx: Number(vertex?.x ?? originalX) - originalX + shift.x,
          dy: Number(vertex?.y ?? originalY) - originalY + shift.y
        };
      });
      const field = makeVertexField(
        { x: part.x, y: part.y, w: part.w, h: part.h }, points);
      if (field) transform.fields.push(field);
    }

    // 物理：エントリがあればそれを、無ければ髪・しっぽ系へ
    // 控えめなフォールバック揺れを付ける
    if (!reduced) {
      let entry = physicsByPart.get(part.id);
      if (!entry && physicsEntries.length === 0
          && (/hair|tail/.test(part.name || ""))) {
        entry = { partId: part.id, fallback: true };
      }
      if (entry) {
        const isTail = part.name === "tail";
        const isHair = (part.name || "").includes("hair");
        const strength = Number(entry.strength
          ?? (entry.fallback ? 0.35 : 1));
        const speed = Math.max(0.1, Number(entry.speed
          ?? (isTail ? 2.2 : isHair ? 1.6 : 1.8)));
        const damping = Math.max(0, Math.min(0.99,
          Number(entry.damping ?? 0.85)));
        const limit = Math.max(0, Number(entry.angleLimit ?? entry.limit
          ?? (entry.fallback ? 2.5 : isTail ? 6 : isHair ? 3.5 : 4)));
        const phase = Number.isFinite(entry.phase) ? entry.phase
          : [...String(part.id)].reduce(
            (sum, char) => sum + char.charCodeAt(0), 0) % 628 / 100;
        let state = physicsState.get(part.id);
        if (!state) {
          state = { angle: 0, velocity: 0 };
          physicsState.set(part.id, state);
        }
        const wave = Math.sin(timeSec * speed + phase);
        const secondary = Math.sin(timeSec * speed * 0.5 + phase);
        const target = Math.max(-limit, Math.min(limit,
          (wave * 5 + secondary * 2) * strength
            + (options.swayDrive || 0) * strength * 0.6));
        const acceleration = (target - state.angle) * speed * speed;
        state.velocity += acceleration * dt;
        state.velocity *= Math.pow(damping, dt * 60);
        state.angle += state.velocity * dt;
        state.angle = Math.max(-limit, Math.min(limit, state.angle));
        const [pivotX, pivotY] = studioPivotForPart(part);
        pushRotateScale(
          pivotX, pivotY, state.angle * Math.PI / 180, 1, 1);
        pushTranslate(
          wave * Number(entry.horizontal || 0) * strength,
          secondary * Number(entry.vertical || 0) * strength
        );
      }
    }

    if (transform.ops.length || transform.fields.length
        || transform.opacity !== 1) {
      result.set(part.id, transform);
    }
  }
  return result;
}

// スタジオのパーツ名・カテゴリを、動き付けに使う名前へそろえる
function canonicalPartName(part) {
  const raw = String(part.name || "").split("/").pop().trim().toLowerCase();
  const category = String(part.category || "");
  const side = /(-l|_l| left|左)$/.test(raw) ? "-l"
    : /(-r|_r| right|右)$/.test(raw) ? "-r" : "";
  const rules = [
    ["front hair", ["front hair", "fronthair", "bang", "fringe", "前髪"]],
    ["back hair", ["back hair", "backhair", "後ろ髪", "後髪"]],
    ["side hair", ["side hair", "sidehair", "横髪"]],
    ["tail", ["tail", "しっぽ", "尻尾"]],
    ["eyebrow", ["eyebrow", "brow", "眉"]],
    ["eyewhite", ["eyewhite", "sclera", "白目"]],
    ["irides", ["irides", "iris", "虹彩"]],
    ["eyelash", ["eyelash", "まつ毛", "まつげ"]],
    ["nose", ["nose", "鼻"]],
    ["mouth", ["mouth", "lip", "口"]],
    ["handwear", ["handwear", "glove", "手袋", "袖"]],
    ["bottomwear", ["bottomwear", "スカート", "下半身の服"]],
    ["legwear", ["legwear", "靴下", "タイツ", "leg", "脚"]],
    ["footwear", ["footwear", "shoe", "靴"]],
    ["headwear", ["headwear", "earwear", "neckwear", "hat", "帽子", "髪飾り"]],
    ["topwear", ["topwear", "cloth", "dress", "shirt", "上半身の服", "服"]],
    ["ears", ["ears", "ear", "耳"]],
    ["cat", ["cat", "猫", "ねこ"]],
    ["neck", ["neck", "首"]],
    ["face", ["face", "skin", "顔"]]
  ];
  for (const [name, words] of rules) {
    if (words.some(word => raw.includes(word) || category.includes(word))) {
      return name + side;
    }
  }
  return raw || "part";
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("画像を読み込めませんでした"));
    image.src = dataUrl;
  });
}

// スタジオ書き出しJSON → このプレイヤー用の設定に変換する
// パーツ画像は1枚のアトラスに詰め直す（描画を速くするため）
async function buildCustomCharacter(data, overrides = {}) {
  if (!data || data.format !== "inochi-live2d"
      || !Array.isArray(data.assets) || !Array.isArray(data.parts)) {
    throw new Error("スタジオで書き出したファイルではないようです");
  }
  if (data.parts.length > 600 || data.assets.length > 600) {
    throw new Error("パーツが多すぎます（600まで）。軽量書き出しを試してね。");
  }
  // スタジオの範囲プリセット付き（大きな1枚絵＋範囲リグ）の場合
  if (data.chat?.rig?.base) {
    const rig = data.chat.rig;
    const basePart = data.parts.find(part =>
      part && data.assets[part.assetIndex]?.data
      && part.width === rig.base.w && part.height === rig.base.h)
      || data.parts.filter(part => part && data.assets[part.assetIndex]?.data)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const rigNumbersOk = basePart
      && [basePart.width, basePart.height, rig.centerX, rig.neckY,
        rig.bottomY].every(value => Number.isFinite(Number(value)))
      && basePart.width <= 8192 && basePart.height <= 8192
      && String(data.assets[basePart.assetIndex].data)
        .startsWith("data:image/");
    if (rigNumbersOk) {
      const image = await loadImageFromDataUrl(
        data.assets[basePart.assetIndex].data);
      const canvas = document.createElement("canvas");
      canvas.width = basePart.width;
      canvas.height = basePart.height;
      canvas.getContext("2d").drawImage(
        image, 0, 0, basePart.width, basePart.height);
      const rel = region => region ? {
        x: region.x - (basePart.x || 0),
        y: region.y - (basePart.y || 0),
        w: region.w, h: region.h
      } : null;
      const eyes = (rig.eyes || []).map(eye => ({
        x: eye.x - (basePart.x || 0) + eye.w / 2,
        y: eye.y - (basePart.y || 0) + eye.h / 2,
        w: eye.w, h: eye.h
      }));
      const mouthRegion = rel(rig.mouth);
      return {
        type: "hq",
        atlasCanvas: canvas,
        atlasScale: 1,
        viewW: basePart.width, viewH: basePart.height,
        centerX: rig.centerX - (basePart.x || 0),
        neckY: rig.neckY - (basePart.y || 0),
        headTopY: 0,
        feetY: basePart.height - 8,
        waistY: basePart.height * 0.55,
        displayScale: rig.displayScale || 1.25,
        displayX: 0.04,
        bottomY: rig.bottomY - (basePart.y || 0),
        skin: rig.skin || "#f6e0da",
        hair: rel(rig.hair),
        ears: (rig.ears || []).map(rel),
        eyes,
        mouth: mouthRegion ? {
          x: mouthRegion.x + mouthRegion.w / 2,
          y: mouthRegion.y + mouthRegion.h / 2,
          w: mouthRegion.w, h: mouthRegion.h
        } : null,
        smile: !!rig.smile,
        motion: rig.motion || {
          earTwitch: false, earSway: 0, tilt: 0.7, wander: 0.8, tail: false
        },
        studio: buildStudioData(data, {
          minX: basePart.x || 0, minY: basePart.y || 0
        }),
        parts: []
      };
    }
  }

  // 画像は埋め込みデータだけ受け付ける（外部URL読込・巨大寸法防止）
  const hasUsableImage = part => part
    && typeof data.assets[part.assetIndex]?.data === "string"
    && data.assets[part.assetIndex].data.startsWith("data:image/")
    && Number.isFinite(part.width) && Number.isFinite(part.height)
    && part.width > 0 && part.height > 0
    && part.width <= 8192 && part.height <= 8192
    && Number.isFinite(part.x ?? 0) && Number.isFinite(part.y ?? 0);
  const visibleParts = data.parts.filter(part =>
    !String(part?.name || "").startsWith("region:")
    && !expressionKindFromName(part?.name)
    && part.visible !== false
    && hasUsableImage(part)
  );
  if (visibleParts.length === 0) {
    throw new Error("表示できるパーツがありませんでした");
  }

  // 表情差分（非表示で入っている口・閉じ目）も読み込む。
  // 既知の名前だけを拾い、顔より大きいもの（表情ヘッド等）は
  // 誤って重ねないよう除外する
  const facePart = visibleParts.find(part =>
    canonicalPartName(part) === "face");
  // expression:smile / expression:angry 等、種類を問わず拾う
  // （表示・非表示どちらで入っていても表情差分として扱う）
  const expressionParts = data.parts.filter(part => {
    const kind = expressionKindFromName(part?.name);
    if (!kind || !hasUsableImage(part)) return false;
    if (facePart && (part.width > facePart.width * 0.75
        || part.height > facePart.height * 0.65)) return false;
    return true;
  }).map(part => ({
    ...part,
    expressionName: `expr-${expressionKindFromName(part.name)}`
  }));
  // クリップ先が非表示パーツ（マスク専用）の場合も読み込む
  const clipTargetIds = new Set(
    [...visibleParts, ...expressionParts]
      .map(part => part.clipToPartId)
      .filter(Boolean)
  );
  const loadedIds = new Set(
    [...visibleParts, ...expressionParts].map(part => part.id));
  const maskParts = data.parts
    .filter(part => part?.id && clipTargetIds.has(part.id)
      && !loadedIds.has(part.id) && hasUsableImage(part))
    .map(part => ({ ...part, maskOnly: true }));
  const allParts = [...visibleParts, ...expressionParts, ...maskParts];

  const images = await Promise.all(allParts.map(part =>
    loadImageFromDataUrl(data.assets[part.assetIndex].data)
  ));

  // 全パーツの範囲を求めて、左上を (0,0) にそろえる
  const minX = Math.min(...visibleParts.map(part => part.x || 0));
  const minY = Math.min(...visibleParts.map(part => part.y || 0));
  const maxX = Math.max(...visibleParts.map(
    part => (part.x || 0) + part.width));
  const maxY = Math.max(...visibleParts.map(
    part => (part.y || 0) + part.height));
  const viewW = Math.max(1, Math.round(maxX - minX));
  const viewH = Math.max(1, Math.round(maxY - minY));

  const parts = allParts.map((part, index) => ({
    id: part.id || `part_${index + 1}`,
    name: part.expressionName || canonicalPartName(part),
    rawName: part.name || "",
    // リグ判定・アンカー／ピボット（スタジオで付けた値をそのまま使う）
    category: part.category || "",
    anchorX: Number.isFinite(part.anchorX) ? part.anchorX : null,
    anchorY: Number.isFinite(part.anchorY) ? part.anchorY : null,
    pivotX: Number.isFinite(part.pivotX) ? part.pivotX : null,
    pivotY: Number.isFinite(part.pivotY) ? part.pivotY : null,    x: (part.x || 0) - minX,
    y: (part.y || 0) - minY,
    w: part.width,
    h: part.height,
    opacity: Number.isFinite(part.opacity)
      ? Math.max(0, Math.min(1, part.opacity)) : 1,
    rotation: Number.isFinite(part.rotation) ? part.rotation : 0,
    scaleX: Number.isFinite(part.scaleX) ? part.scaleX : 1,
    scaleY: Number.isFinite(part.scaleY) ? part.scaleY : 1,
    // スタジオ再生・クリッピング用の参照をそのまま残す
    clipToPartId: part.clipToPartId || null,
    clipMode: part.clipMode || "alpha",
    deformerId: part.deformerId || null,
    deformerIds: Array.isArray(part.deformerIds)
      ? [...part.deformerIds] : [],
    meshId: part.meshId || null,
    parentId: part.parentId || null,
    physics: part.physics && typeof part.physics === "object"
      ? cloneStudioValue(part.physics) : null,
    maskOnly: !!part.maskOnly,
    // 書き出し時の姿。スタジオ再生はここからの差分で動かす
    base: {
      x: part.x || 0,
      y: part.y || 0,
      width: part.width,
      height: part.height,
      rotation: part.rotation || 0,
      scaleX: part.scaleX ?? 1,
      scaleY: part.scaleY ?? 1,
      opacity: part.opacity ?? 1
    },
    image: images[index],
    ax: 0, ay: 0
  }));

  // アトラスへ棚詰め（本物の閉じ口差分が無いときだけ
  // 手描きの閉じ口の絵も一緒に描く）
  const mouth = parts.some(part => part.name === "expr-closed-mouth")
    ? null
    : parts.find(part => part.name === "mouth");
  const items = parts.map(part => ({
    w: Math.ceil(part.w), h: Math.ceil(part.h), part
  }));
  if (mouth) {
    items.push({ w: Math.ceil(mouth.w), h: Math.ceil(mouth.h), mouth: true });
  }
  const atlasW = 2048;
  let cursorX = 0, cursorY = 0, shelfH = 0;
  for (const item of items) {
    if (cursorX + item.w + 4 > atlasW) {
      cursorX = 0;
      cursorY += shelfH + 4;
      shelfH = 0;
    }
    item.ax = cursorX;
    item.ay = cursorY;
    cursorX += item.w + 4;
    shelfH = Math.max(shelfH, item.h);
  }
  if (cursorY + shelfH + 4 > 16384) {
    throw new Error(
      "パーツ画像が大きすぎます。軽量書き出しで小さくしてね。");
  }
  const atlas = document.createElement("canvas");
  atlas.width = atlasW;
  atlas.height = Math.max(1, cursorY + shelfH + 4);
  const actx = atlas.getContext("2d");
  let closedMouth = null;
  for (const item of items) {
    if (item.mouth) {
      closedMouth = [item.ax, item.ay];
      // 閉じ口：薄いピンクの線（しっぽがある子はやさしい微笑み）
      const smile = parts.some(part => part.name === "tail");
      actx.strokeStyle = "rgba(214,130,145,.95)";
      actx.lineWidth = Math.max(1.5, item.h * 0.14);
      actx.lineCap = "round";
      actx.beginPath();
      if (smile) {
        actx.moveTo(item.ax + item.w * 0.16, item.ay + item.h * 0.36);
        actx.quadraticCurveTo(
          item.ax + item.w * 0.5, item.ay + item.h * 0.78,
          item.ax + item.w * 0.84, item.ay + item.h * 0.36
        );
      } else {
        actx.moveTo(item.ax + item.w * 0.14, item.ay + item.h * 0.5);
        actx.lineTo(item.ax + item.w * 0.86, item.ay + item.h * 0.5);
      }
      actx.stroke();
    } else {
      item.part.ax = item.ax;
      item.part.ay = item.ay;
      actx.drawImage(item.part.image, item.ax, item.ay, item.w, item.h);
    }
  }
  parts.forEach(part => delete part.image);

  const face = parts.find(part => part.name === "face");
  const neck = parts.find(part => part.name === "neck");
  const hasTail = parts.some(part => part.name === "tail");
  // 全身表示: chat.display.fullBody が付いているか、足元に猫パーツが
  // あるキャラは、上半身構図だと猫が画面の下に切れてしまうので
  // 全身が入る構図で表示する（既に読み込み済みのキャラにも効く）。
  // スタジオで書き出し直すと fullBody が落ちることがあるので、
  // 縦長で顔が小さい（＝全身が入っている）キャラや、足パーツが
  // 一番下まであるキャラも全身として扱う
  const faceForScale = parts.find(part => part.name === "face");
  const looksFullBody = viewH / viewW >= 1.6
    && faceForScale && faceForScale.h / viewH <= 0.16;
  const hasFeetAndLegs =
    parts.some(part => part.name.startsWith("footwear"))
    && parts.some(part => part.name.startsWith("legwear"));
  const fullBody = !overrides.upperBody
    && (data.chat?.display?.fullBody === true
    || parts.some(part => part.name === "cat")
    || looksFullBody
    || (hasFeetAndLegs && viewH / viewW >= 1.35));
  const centerX = face ? face.x + face.w / 2 : viewW / 2;
  const neckY = neck ? neck.y + neck.h * 0.25
    : face ? face.y + face.h : viewH * 0.22;
  const headParts = parts.filter(part =>
    /hair|ears|headwear/.test(part.name));
  const headTopY = headParts.length
    ? Math.min(...headParts.map(part => part.y))
    : 0;

  return {
    atlasCanvas: atlas,
    atlasScale: 1,
    viewW, viewH,
    centerX, neckY, headTopY,
    feetY: viewH - 8,
    waistY: viewH * 0.55,
    displayScale: overrides.displayScale
      ?? Math.max(1, Math.min(2.2, 1280 / viewH)),
    displayX: overrides.displayX ?? 0,
    stage: overrides.stage ?? (fullBody ? null : {
      widthFrac: 0.9, topFrac: 0.13, bottomFrac: 0.86,
      bottomModelY: viewH * 0.62, xFrac: 0.02
    }),
    fullBodyScale: overrides.fullBodyScale ?? 0.88,
    bottomY: overrides.bottomY ?? viewH * 0.58,
    fullBody,
    closedMouth,
    studio: buildStudioData(data, { minX, minY }),
    motion: {
      earTwitch: hasTail,
      earSway: hasTail ? 0.012 : 0,
      tilt: hasTail ? 1 : 0.7,
      wander: 0.8,
      tail: hasTail
    },
    parts
  };
}

// ---------- 小さな数学道具 ----------
// edge0→edge1 で 0→1 になめらかに変わる
function smoothstep(edge0, edge1, value) {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export async function initPartsPlayer() {
  const img = document.getElementById("characterImage");
  if (!img || document.getElementById("partsCanvas")) return;

  // 自作キャラが選ばれていれば、保存済みJSONから組み立てる
  let hasCustom = false;
  try {
    hasCustom = !!(await idbGet("customCharacter"));
  } catch (error) {
    console.warn("自作キャラの保存を確認できませんでした:", error);
  }
  if (characterName === "maru") {
    // 花火は標準でパーツ分けモデルを表示する。
    // 育成ゲーム風に中央のステージへ大きく出す
    // （ボタンは下部メニューなので顔に被らない）。
    try {
      // 一度失敗しても、キャッシュを避けて1回だけ取り直す
      let response = null;
      for (const url of [
        "assets/hanabi-main.inochi.json?v=2900",
        "assets/hanabi-main.inochi.json?v=2900&r=1"
      ]) {
        try {
          const controller = new AbortController();
          const timeoutId =
            setTimeout(() => controller.abort(), 15000);
          try {
            response = await fetch(url, { signal: controller.signal });
          } finally {
            clearTimeout(timeoutId);
          }
          if (response.ok) break;
        } catch (error) {
          response = null;
        }
      }
      if (!response?.ok) throw new Error("花火モデルを取得できませんでした");
      // 花火は大きく右寄せ・上半身構図（黒猫は画面外でOK）
      CFG = await buildCustomCharacter(await response.json(), {
        upperBody: true,
        // 大きく右寄せの上半身。ただし顔（耳の先）が
        // HUDの下に必ず収まる大きさに抑える
        stage: {
          widthFrac: 0.88, topFrac: 0.13, bottomFrac: 0.87,
          bottomModelY: 660, xFrac: 0.04
        }
      });
    } catch (error) {
      console.warn("花火モデルを読み込めませんでした:", error);
      CFG = CHARACTERS.maru;
    }
  }
  if (characterName === "custom") {
    try {
      const saved = await idbGet("customCharacter");
      if (!saved) throw new Error("自作キャラが保存されていません");
      CFG = await buildCustomCharacter(JSON.parse(saved));
    } catch (error) {
      console.warn("自作キャラを読み込めませんでした:", error);
      characterName = "es";
      CFG = CHARACTERS.es;
    }
  }
  PARTS = CFG.parts;
  DRAW_ORDER = buildDrawOrder(PARTS);

  let atlas;
  if (CFG.atlasCanvas) {
    atlas = CFG.atlasCanvas;
  } else {
    const loaded = new Image();
    loaded.src = CFG.src;
    try {
      await loaded.decode();
    } catch (error) {
      // 動かせなくても、立ち絵だけは表示してキャラを消さない
      console.warn("キャラ画像を読み込めませんでした:", error);
      img.src = CFG.src;
      img.style.opacity = "1";
      return;
    }
    atlas = loaded;
    if (CFG.featherEdges) {
      // 背景込みの四角い絵は四辺をぼかして風景に溶け込ませる
      const feathered = document.createElement("canvas");
      feathered.width = CFG.viewW;
      feathered.height = CFG.viewH;
      const fctx = feathered.getContext("2d");
      fctx.drawImage(loaded, 0, 0, CFG.viewW, CFG.viewH);
      fctx.globalCompositeOperation = "destination-in";
      const side = fctx.createLinearGradient(0, 0, CFG.viewW, 0);
      side.addColorStop(0, "rgba(0,0,0,0)");
      side.addColorStop(0.10, "rgba(0,0,0,1)");
      side.addColorStop(0.90, "rgba(0,0,0,1)");
      side.addColorStop(1, "rgba(0,0,0,0)");
      fctx.fillStyle = side;
      fctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
      const vertical = fctx.createLinearGradient(0, 0, 0, CFG.viewH);
      vertical.addColorStop(0, "rgba(0,0,0,0)");
      vertical.addColorStop(0.05, "rgba(0,0,0,1)");
      vertical.addColorStop(0.88, "rgba(0,0,0,1)");
      vertical.addColorStop(1, "rgba(0,0,0,0)");
      fctx.fillStyle = vertical;
      fctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
      atlas = feathered;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.id = "partsCanvas";
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;" +
    "pointer-events:none;z-index:1;";
  img.parentElement.appendChild(canvas);
  img.style.opacity = "0"; // 立ち絵は隠してパーツ描画に切り替え
  document.body.classList.add("parts-active");

  // 下部メニュー（game-ui.js が作る #gameMenu）へ
  // 丸アイコンボタンとして入れる。無いときは従来の右列。
  const gameMenu = document.getElementById("gameMenu");
  const buttonColumn = gameMenu || document.createElement("div");
  if (!gameMenu) {
    buttonColumn.style.cssText =
      "position:fixed;right:12px;top:120px;z-index:40;" +
      "display:flex;flex-direction:column;gap:8px;align-items:flex-end;";
    document.body.appendChild(buttonColumn);
  }

  function makeSideButton(icon, label, menuKey) {
    const button = document.createElement("button");
    button.type = "button";
    if (gameMenu) {
      button.className = "game-menu-button";
      button.dataset.menuKey = menuKey;
      button.innerHTML =
        `<span class="game-menu-icon">${icon}</span>` +
        `<span class="game-menu-label">${label}</span>`;
      button.setAttribute("aria-label", label);
    } else {
      button.textContent = label;
      button.style.cssText =
        "padding:8px 12px;border-radius:999px;" +
        "border:1px solid rgba(255,95,210,.55);" +
        "background:rgba(255,255,255,.78);color:#4a3560;" +
        "font-size:13px;backdrop-filter:blur(10px);" +
        "box-shadow:0 0 12px rgba(255,95,210,.25);min-height:44px;";
    }
    buttonColumn.appendChild(button);
    return button;
  }

  // キャラ切替（エス→花火→自作キャラ→エス…）
  const cycle = hasCustom ? ["es", "maru", "custom"] : ["es", "maru"];
  const nextName = cycle[(cycle.indexOf(characterName) + 1) % cycle.length];
  const nextLabel =
    storageGet(`inochiCharacterName_${nextName}`)
    || (nextName === "maru" ? "花火"
      : nextName === "custom" ? "自作キャラ" : "エス");
  const switchButton = makeSideButton("🔁", "切替", "switch");
  switchButton.title = `${nextLabel}に切替`;
  switchButton.addEventListener("click", () => {
    window.setCharacter(nextName);
  });

  // スタジオで作る（Live2Dエディタを新しいタブで開く）
  const studioButton = makeSideButton("🎨", "スタジオ", "studio");
  studioButton.addEventListener("click", () => {
    window.open(STUDIO_URL, "_blank", "noopener");
  });

  // スタジオで書き出したキャラを読み込む
  const importButton = makeSideButton("📥", "キャラ読込", "import");
  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = ".json,.inochi.json,application/json";
  importInput.hidden = true;
  document.body.appendChild(importInput);
  importButton.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (!file) return;
    try {
      if (file.size > 50 * 1024 * 1024) {
        throw new Error(
          "ファイルが大きすぎます（50MBまで）。" +
          "スタジオの軽量書き出しを試してね。");
      }
      const text = await file.text();
      const data = JSON.parse(text);
      // 先に組み立てて、動くファイルか確かめてから保存する
      await buildCustomCharacter(data);
      await idbSet("customCharacter", text);
      const name = String(data.project?.name || "").trim().slice(0, 20);
      if (name && name !== "Untitled Model") {
        storageSet("inochiCharacterName_custom", name);
      }
      storageSet("inochiCharacter", "custom");
      const { showNotice } =
        await import("./confirm-dialog.js?v=2900");
      await showNotice("自作キャラを読み込みました！");
      location.reload();
    } catch (error) {
      console.error(error);
      const { showNotice } =
        await import("./confirm-dialog.js?v=2900")
          .catch(() => ({ showNotice: null }));
      const message = "読み込めませんでした: "
        + (error?.message || error)
        + "\nスタジオの「チャット用に書き出し」で作った"
        + "ファイルを選んでね。";
      if (showNotice) await showNotice(message);
      else alert(message);
    }
  });

  // 自作キャラの削除（保存されているときだけ）
  if (hasCustom) {
    const deleteButton = makeSideButton("🗑️", "削除", "delete");
    deleteButton.addEventListener("click", async () => {
      const { showConfirm } =
        await import("./confirm-dialog.js?v=2900")
          .catch(() => ({ showConfirm: null }));
      const confirmed = showConfirm
        ? await showConfirm(
          "保存した自作キャラを削除しますか？\n会話履歴は残ります。",
          { confirmLabel: "削除する" })
        : confirm("保存した自作キャラを削除しますか？");
      if (!confirmed) return;
      try {
        await idbDelete("customCharacter");
      } catch (error) {
        console.warn(error);
      }
      if (characterName === "custom") {
        storageSet("inochiCharacter", "es");
      }
      location.reload();
    });
  }

  // 「会話」ボタンの真下に配置する（下部メニュー時は不要）
  function placeSwitchButton() {
    if (gameMenu) return;
    const historyButton = document.getElementById("historyOpen");
    if (!historyButton) return;
    const rect = historyButton.getBoundingClientRect();
    if (rect.width === 0) return;
    buttonColumn.style.left =
      `${Math.max(8, rect.right - buttonColumn.offsetWidth)}px`;
    buttonColumn.style.top = `${rect.bottom + 8}px`;
    buttonColumn.style.right = "auto";
  }
  placeSwitchButton();
  requestAnimationFrame(placeSwitchButton);
  window.addEventListener("resize", placeSwitchButton);

  // キャラ名に合わせて入力欄などの表示を変える
  const charLabel =
    storageGet(`inochiCharacterName_${characterName}`)
    || (characterName === "maru" ? "花火"
      : characterName === "custom" ? "自作キャラ" : "エス");
  const inputElement = document.getElementById("input");
  if (inputElement) {
    inputElement.placeholder = `${charLabel}に話しかけてね…`;
  }
  const thinkingElement = document.getElementById("thinking");
  if (thinkingElement) {
    thinkingElement.textContent = `${charLabel}が考えています…`;
  }
  img.alt = charLabel;

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // ---------- パラメータ（動きの値） ----------
  const param = {
    breath: 0,        // ParamBreath 呼吸 0..1
    angleZ: 0,        // ParamAngleZ 首かしげ
    eyeBallX: 0,      // ParamEyeBallX 視線
    eyeBallY: 0,      // ParamEyeBallY
    eyeOpen: 1,       // ParamEyeOpen まばたき 1=開 0=閉
    mouthOpen: 0,     // ParamMouthOpenY 口の開き
    mouthForm: 0,     // 閉じ口→開き口の切り替え 0..1
    smileForm: 0,     // 笑顔の口差分への切り替え 0..1
    hairSway: 0,      // 髪の遅れ（ばね）
    backHairSway: 0,
    bodySway: 0,      // 体重移動
    lean: 0           // 話し中の前のめり
  };

  const pointer = { x: 0, y: 0 };
  let lastPointerAt = 0;
  window.addEventListener("pointermove", event => {
    pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
    pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
    lastPointerAt = performance.now();
  }, { passive: true });

  const wander = { x: 0, y: 0, nextAt: 0 };
  const tilt = { angle: 0, target: 0, nextAt: 0 };
  const earTwitch = { side: "", until: 0, nextAt: 0 };

  // タップで小さく跳ねる／ドラッグでキャラを移動／
  // 2本指ピンチで拡大縮小。位置と大きさはキャラごとに保存
  let bounce = 0;
  let bounceVelocity = 0;
  const transformKey = `inochiCharTransform_${characterName}`;
  const userTransform = { dx: 0, dy: 0, zoom: 1 };
  try {
    const saved = JSON.parse(storageGet(transformKey) || "null");
    if (saved) {
      userTransform.dx = Math.max(-0.6, Math.min(0.6, +saved.dx || 0));
      userTransform.dy = Math.max(-0.5, Math.min(0.5, +saved.dy || 0));
      userTransform.zoom =
        Math.max(0.4, Math.min(2.5, +saved.zoom || 1));
    }
  } catch (error) { /* 保存が壊れていたら初期位置 */ }
  const saveTransform = () => {
    try {
      storageSet(transformKey, JSON.stringify(userTransform));
    } catch (error) { /* 保存できなくても表示は続ける */ }
  };
  window.resetCharacterTransform = () => {
    userTransform.dx = 0;
    userTransform.dy = 0;
    userTransform.zoom = 1;
    saveTransform();
  };
  window.scaleCharacterTransform = factor => {
    userTransform.zoom =
      Math.max(0.4, Math.min(2.5, userTransform.zoom * factor));
    saveTransform();
  };
  // 設定画面のボタン（あれば）
  document.getElementById("charPosResetButton")
    ?.addEventListener("click", () => window.resetCharacterTransform());
  document.getElementById("charScaleUpButton")
    ?.addEventListener("click", () => window.scaleCharacterTransform(1.12));
  document.getElementById("charScaleDownButton")
    ?.addEventListener("click", () => window.scaleCharacterTransform(1 / 1.12));

  const dragArea = img.parentElement;
  dragArea.style.touchAction = "none";
  const activePointers = new Map();
  let dragMoved = false;
  let dragStartAt = 0;
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  dragArea.addEventListener("pointerdown", event => {
    if (event.target.closest("button, input, textarea, a")) return;
    activePointers.set(event.pointerId,
      { x: event.clientX, y: event.clientY });
    dragStartAt = performance.now();
    dragMoved = false;
    if (activePointers.size === 2) {
      const [a, b] = [...activePointers.values()];
      pinchStartDistance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      pinchStartZoom = userTransform.zoom;
      dragMoved = true;
    }
    try { dragArea.setPointerCapture(event.pointerId); } catch (e) {}
  });
  dragArea.addEventListener("pointermove", event => {
    const prev = activePointers.get(event.pointerId);
    if (!prev) return;
    const dxPx = event.clientX - prev.x;
    const dyPx = event.clientY - prev.y;
    activePointers.set(event.pointerId,
      { x: event.clientX, y: event.clientY });
    if (activePointers.size === 2) {
      const [a, b] = [...activePointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      userTransform.zoom = Math.max(0.4, Math.min(2.5,
        pinchStartZoom * distance / pinchStartDistance));
      dragMoved = true;
      return;
    }
    if (Math.abs(dxPx) + Math.abs(dyPx) > 0) {
      // 小さな震えはタップとして扱う（8px以上でドラッグ開始）
      if (!dragMoved
          && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < 1
          && performance.now() - dragStartAt < 60) return;
      dragMoved = dragMoved
        || Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3;
      if (dragMoved) {
        userTransform.dx = Math.max(-0.6, Math.min(0.6,
          userTransform.dx + dxPx / Math.max(1, window.innerWidth)));
        userTransform.dy = Math.max(-0.5, Math.min(0.5,
          userTransform.dy + dyPx / Math.max(1, window.innerHeight)));
      }
    }
  });
  const endPointer = event => {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.delete(event.pointerId);
    if (activePointers.size === 0) {
      if (!dragMoved && performance.now() - dragStartAt < 500) {
        bounceVelocity = -2.4; // タップ反応
      } else {
        saveTransform();
      }
      dragMoved = false;
    }
  };
  dragArea.addEventListener("pointerup", endPointer);
  dragArea.addEventListener("pointercancel", endPointer);

  // 髪のばね（頭の動きに遅れて揺れる）
  const hair = { angle: 0, velocity: 0 };
  const backHair = { angle: 0, velocity: 0 };

  // まばたき
  let blinkStart = -1;
  let nextBlink = performance.now() + 1800;
  let blinkQueued = false;

  // 口パク・表情はモジュール先頭の共有状態を使う
  // （window.setEsSpeaking / setExpression / setMouthLevel）

  // 状態：idle / thinking / speaking
  let state = "idle";
  // 感情モーションプリセットの現在値（frame で毎回計算）
  let emotionMotion = emotionPreset("normal", 0, 0);
  // スタジオ再生の状態
  const studioStartedAt = performance.now();
  const physicsState = new Map();
  let currentStudioTransforms = new Map();
  let lastFrameAt = performance.now();

  window.setEsState = value => {
    state = ["idle", "thinking", "speaking"].includes(value)
      ? value
      : "idle";
  };

  // キーボード表示時にキャラを少し上へ
  let keyboardLift = 0;
  let keyboardTarget = 0;
  if (window.visualViewport) {
    const updateLift = () => {
      const vv = window.visualViewport;
      keyboardTarget = Math.max(
        0,
        Math.min(260, window.innerHeight - vv.height - vv.offsetTop)
      );
    };
    window.visualViewport.addEventListener("resize", updateLift);
    window.visualViewport.addEventListener("scroll", updateLift);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  resize();
  window.addEventListener("resize", resize);

  // ---------- メッシュ描画 ----------
  // パーツを格子に割り、各マスを2つの三角形として
  // アフィン変換で貼る（Live2Dのメッシュ描画と同じ考え方）

  // 三角形 src(3点) → dst(3点) に画像を貼る
  function drawTriangle(sx, sy, dst, image = atlas, targetCtx = ctx) {
    const [a, b, c] = dst;
    // 継ぎ目が出ないよう三角形を中心から少しだけ膨らませる
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const grow = point => {
      const dx = point[0] - cx;
      const dy = point[1] - cy;
      const length = Math.hypot(dx, dy) || 1;
      return [point[0] + dx / length * 0.7, point[1] + dy / length * 0.7];
    };
    const [ga, gb, gc] = [grow(a), grow(b), grow(c)];

    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.moveTo(ga[0], ga[1]);
    targetCtx.lineTo(gb[0], gb[1]);
    targetCtx.lineTo(gc[0], gc[1]);
    targetCtx.closePath();
    targetCtx.clip();
    // src三角形の直角を dst へ写すアフィン変換
    // src点: (sx[0],sy[0]) (sx[1],sy[0]) (sx[0],sy[1])
    const m00 = (b[0] - a[0]) / (sx[1] - sx[0]);
    const m01 = (b[1] - a[1]) / (sx[1] - sx[0]);
    const m10 = (c[0] - a[0]) / (sy[1] - sy[0]);
    const m11 = (c[1] - a[1]) / (sy[1] - sy[0]);
    targetCtx.transform(
      m00, m01, m10, m11,
      a[0] - m00 * sx[0] - m10 * sy[0],
      a[1] - m01 * sx[0] - m11 * sy[0]
    );
    targetCtx.drawImage(image, 0, 0);
    targetCtx.restore();
  }

  // 1パーツをメッシュ変形して描く
  // warp(x, y, part) が頂点の移動量 [dx, dy] を返す
  let clipCanvas = null;
  function getClipCanvas() {
    if (!clipCanvas) clipCanvas = document.createElement("canvas");
    if (clipCanvas.width !== canvas.width
        || clipCanvas.height !== canvas.height) {
      clipCanvas.width = canvas.width;
      clipCanvas.height = canvas.height;
    }
    return clipCanvas;
  }

  // クリッピング：別キャンバスへ描いてから、クリップ先パーツの
  // アルファ形状で destination-in（反転時は destination-out）する
  function drawClippedPart(part, warp, alpha, srcAx, srcAy, clipPart) {
    const offscreen = getClipCanvas();
    const octx = offscreen.getContext("2d");
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalAlpha = 1;
    octx.globalCompositeOperation = "source-over";
    octx.clearRect(0, 0, offscreen.width, offscreen.height);
    octx.setTransform(ctx.getTransform());
    drawPartMesh(part, warp, alpha, srcAx, srcAy,
      { noClip: true, targetCtx: octx });
    octx.globalCompositeOperation =
      /invert|outside|destination-out/i.test(part.clipMode || "")
        ? "destination-out" : "destination-in";
    octx.setTransform(ctx.getTransform());
    // マスク形状だけ使うので、クリップ先自身の不透明度は打ち消す
    drawPartMesh(clipPart, warp,
      1 / Math.max(0.01, clipPart.opacity ?? 1),
      null, null, { noClip: true, targetCtx: octx });
    octx.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(offscreen, 0, 0);
    ctx.restore();
  }

  function drawPartMesh(part, warp, alpha = 1, srcAx = null, srcAy = null,
      internal = {}) {
    if (!internal.noClip && part.clipToPartId) {
      const clipPart = PARTS.find(item =>
        item.id === part.clipToPartId && item !== part);
      if (clipPart) {
        drawClippedPart(part, warp, alpha, srcAx, srcAy, clipPart);
        return;
      }
    }
    const targetCtx = internal.targetCtx || ctx;
    const studioTransform = currentStudioTransforms.get(part.id);
    const cols = Math.max(1, Math.min(6, Math.round(part.w / 34)));
    const rows = Math.max(1, Math.min(8, Math.round(part.h / 34)));
    const ax = srcAx ?? part.ax;
    const ay = srcAy ?? part.ay;
    // 付けた回転・拡縮もアンカー／ピボット中心（中心拡縮にしない）
    const [rigAnchorX, rigAnchorY] = rigAnchorPoint(part);
    const [rigPivotX, rigPivotY] = rigPivotPoint(part, PARTS);

    // 頂点グリッド（変形後の座標）を先に計算
    const grid = [];
    for (let row = 0; row <= rows; row++) {
      grid.push([]);
      for (let col = 0; col <= cols; col++) {
        const x = part.x + part.w * col / cols;
        const y = part.y + part.h * row / rows;
        const [dx, dy] = warp(x, y, part);
        let px = x + dx;
        let py = y + dy;
        // スタジオ再生：メッシュ／ワープ頂点のオフセット
        if (studioTransform?.fields?.length) {
          for (const field of studioTransform.fields) {
            const [fx, fy] = studioFieldOffset(field, x, y);
            px += fx;
            py += fy;
          }
        }
        // スタジオ再生：パーツ／デフォーマ／物理の変換列
        if (studioTransform?.ops?.length) {
          for (const op of studioTransform.ops) {
            if (op.type === "translate") {
              px += op.dx;
              py += op.dy;
            } else if (op.type === "rotateScale") {
              const rx = (px - op.pivotX) * op.scaleX;
              const ry = (py - op.pivotY) * op.scaleY;
              const cos = Math.cos(op.rotation);
              const sin = Math.sin(op.rotation);
              px = op.pivotX + rx * cos - ry * sin;
              py = op.pivotY + rx * sin + ry * cos;
            }
          }
        }
        // スタジオ側で付けた回転（度）・拡縮も反映する
        if (part.rotation || (part.scaleX ?? 1) !== 1 || (part.scaleY ?? 1) !== 1) {
          // スタジオ側と同じ: アンカー中心に拡縮してから
          // ピボット（頭パーツは首）中心に回す
          const scaledX = rigAnchorX + (px - rigAnchorX) * (part.scaleX ?? 1);
          const scaledY = rigAnchorY + (py - rigAnchorY) * (part.scaleY ?? 1);
          const rotationRad = (part.rotation || 0) * Math.PI / 180;
          const cos = Math.cos(rotationRad);
          const sin = Math.sin(rotationRad);
          px = rigPivotX + (scaledX - rigPivotX) * cos
            - (scaledY - rigPivotY) * sin;
          py = rigPivotY + (scaledX - rigPivotX) * sin
            + (scaledY - rigPivotY) * cos;
        }
        grid[row].push([px, py]);
      }
    }

    targetCtx.save();
    targetCtx.globalAlpha = Math.max(0, Math.min(1,
      alpha * (part.opacity ?? 1) * (studioTransform?.opacity ?? 1)));
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        // パーツの縁では少し内側を参照し、隣のパーツ絵が
        // 継ぎ目からはみ出さないようにする
        const inset = 2;
        const sx0 = ax + part.w * CFG.atlasScale * col / cols
          + (col === 0 ? inset : 0);
        const sx1 = ax + part.w * CFG.atlasScale * (col + 1) / cols
          - (col === cols - 1 ? inset : 0);
        const sy0 = ay + part.h * CFG.atlasScale * row / rows
          + (row === 0 ? inset : 0);
        const sy1 = ay + part.h * CFG.atlasScale * (row + 1) / rows
          - (row === rows - 1 ? inset : 0);
        const tl = grid[row][col];
        const tr = grid[row][col + 1];
        const bl = grid[row + 1][col];
        const br = grid[row + 1][col + 1];
        // 左上・右上・左下 の三角形
        drawTriangle([sx0, sx1], [sy0, sy1], [tl, tr, bl],
          atlas, targetCtx);
        // 右下・左下・右上 の三角形（srcの向きを合わせる）
        drawTriangle(
          [sx1, sx0], [sy1, sy0], [br, bl, tr], atlas, targetCtx
        );
      }
    }
    targetCtx.restore();
  }

  // ---------- 大きなイラスト用（1枚絵メッシュ変形） ----------
  // 画像全体を格子に割って変形するので二重像が出ない。
  // 動きは小さめにして、平らな絵でも違和感が出ないようにする。
  function drawHqCharacter(now) {
    const unit = CFG.viewH / 768;
    const warp = (x, y) => {
      let dx = 0, dy = 0;
      const upper = smoothstep(CFG.waistY + 120 * unit, CFG.neckY, y);
      dy -= param.breath * 2.0 * unit * upper;
      const headWeight = smoothstep(
        CFG.neckY + 55 * unit, CFG.neckY - 35 * unit, y);
      if (headWeight > 0) {
        const angle = param.angleZ * headWeight;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const rx = x - CFG.centerX, ry = y - CFG.neckY;
        dx += rx * cos - ry * sin - rx;
        dy += rx * sin + ry * cos - ry;
        dx += param.eyeBallX * 1.6 * unit * headWeight;
        dy += param.eyeBallY * 0.8 * unit * headWeight;
      }
      // 髪の遅れ（髪の範囲の下ほど流れる）
      if (CFG.hair) {
        const hx = (x - CFG.hair.x) / CFG.hair.w;
        const hy = (y - CFG.hair.y) / CFG.hair.h;
        if (hx > -0.2 && hx < 1.2 && hy > -0.2 && hy < 1.2) {
          const falloff = Math.max(0,
            1 - Math.abs(hx - 0.5) * 1.4)
            * Math.max(0, 1 - Math.abs(hy - 0.45) * 1.1);
          dx += param.hairSway * (y - CFG.headTopY)
            * Math.max(0, hy) * falloff;
        }
      }
      // 耳のぴくぴく（花火だけ、耳の範囲をなめらかに）
      if (CFG.motion.earTwitch && CFG.ears?.length) {
        CFG.ears.forEach((ear, index) => {
          const cx = ear.x + ear.w / 2, cy = ear.y + ear.h / 2;
          const dist = Math.hypot(
            (x - cx) / (ear.w / 2), (y - cy) / (ear.h / 2));
          const weight = Math.max(0, 1 - dist) ** 2;
          if (weight <= 0) return;
          let amount = reduced ? 0
            : Math.sin(now / 1000 * 1.4 + index * 2)
              * CFG.motion.earSway;
          const sideName = index === 0 ? "ears-r" : "ears-l";
          if (sideName === earTwitch.side && now < earTwitch.until) {
            amount += Math.sin(
              (earTwitch.until - now) / 260 * Math.PI) * 0.05;
          }
          const tip = Math.max(0, (ear.y + ear.h - y) / ear.h);
          dx += amount * (ear.y + ear.h - y) * tip * weight
            * (index === 0 ? -1 : 1);
        });
      }
      return [dx, dy];
    };

    const cols = 18, rows = 26;
    const grid = [];
    for (let row = 0; row <= rows; row++) {
      grid.push([]);
      for (let col = 0; col <= cols; col++) {
        const x = CFG.viewW * col / cols;
        const y = CFG.viewH * row / rows;
        const [dx, dy] = warp(x, y);
        grid[row].push([x + dx, y + dy]);
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const sx0 = CFG.viewW * col / cols;
        const sx1 = CFG.viewW * (col + 1) / cols;
        const sy0 = CFG.viewH * row / rows;
        const sy1 = CFG.viewH * (row + 1) / rows;
        drawTriangle([sx0, sx1], [sy0, sy1],
          [grid[row][col], grid[row][col + 1], grid[row + 1][col]]);
        drawTriangle([sx1, sx0], [sy1, sy0],
          [grid[row + 1][col + 1], grid[row + 1][col],
           grid[row][col + 1]]);
      }
    }

    // 頭の動きに合わせたパッチ描画の共通変換
    const headDx = param.eyeBallX * 1.6 * unit;
    const headDy = -param.breath * 2.0 * unit;
    function withHeadTransform(draw) {
      ctx.save();
      ctx.translate(CFG.centerX + headDx, CFG.neckY + headDy);
      ctx.rotate(param.angleZ);
      ctx.translate(-CFG.centerX, -CFG.neckY);
      draw();
      ctx.restore();
    }

    // まばたき：縁をぼかした肌色パッチ＋まつ毛ライン
    const blink = 1 - param.eyeOpen;
    if (blink > 0.02 && CFG.eyes?.length) {
      withHeadTransform(() => {
        for (const eye of CFG.eyes) {
          ctx.save();
          ctx.globalAlpha = blink;
          const grad = ctx.createRadialGradient(
            eye.x, eye.y, eye.h * 0.2, eye.x, eye.y, eye.w * 0.62);
          grad.addColorStop(0, CFG.skin);
          grad.addColorStop(0.75, CFG.skin);
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(eye.x, eye.y, eye.w * 0.62, eye.h * 0.72,
            0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(70,40,45,.85)";
          ctx.lineWidth = Math.max(3, eye.h * 0.07);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(eye.x - eye.w * 0.42, eye.y);
          ctx.quadraticCurveTo(eye.x, eye.y + eye.h * 0.22,
            eye.x + eye.w * 0.42, eye.y);
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    // 口：普段は閉じ口パッチ、話すときだけ元の口が見える
    if (CFG.mouth && param.mouthForm < 0.98) {
      const m = CFG.mouth;
      withHeadTransform(() => {
        ctx.save();
        ctx.globalAlpha = 1 - param.mouthForm;
        const grad = ctx.createRadialGradient(
          m.x, m.y, m.h * 0.25, m.x, m.y, m.w * 0.78);
        grad.addColorStop(0, CFG.skin);
        grad.addColorStop(0.72, CFG.skin);
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.w * 0.78, m.h * 0.85,
          0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(214,130,145,.95)";
        ctx.lineWidth = Math.max(3, m.h * 0.07);
        ctx.lineCap = "round";
        ctx.beginPath();
        if (CFG.smile) {
          ctx.moveTo(m.x - m.w * 0.34, m.y - m.h * 0.08);
          ctx.quadraticCurveTo(m.x, m.y + m.h * 0.22,
            m.x + m.w * 0.34, m.y - m.h * 0.08);
        } else {
          ctx.moveTo(m.x - m.w * 0.36, m.y);
          ctx.lineTo(m.x + m.w * 0.36, m.y);
        }
        ctx.stroke();
        ctx.restore();
      });
    }
  }

  // ---------- 変形フィールド（デフォーマ） ----------
  // 全パーツ共通の変形を1つの関数にまとめ、
  // パーツ同士の境目がずれないようにする
  function makeWarp(now) {
    const t = now / 1000;
    const { centerX, neckY, waistY, headTopY } = CFG;
    const breath = param.breath;
    const headAngle = param.angleZ;
    // 首かしげの軸はスタジオ再生と同じ首ピボットにそろえる
    const neckPivot = estimateRigNeckPivot(PARTS)
      || { x: centerX, y: neckY };

    return (x, y, part) => {
      const name = part.name;
      let dx = 0;
      let dy = 0;

      // 呼吸：腰から上ほど持ち上がり、胸まわりが少し広がる
      const upper = smoothstep(waistY + 120, neckY, y);
      dy -= breath * 2.2 * upper;
      const chest = smoothstep(waistY, neckY + 60, y)
        * (1 - smoothstep(neckY + 60, neckY - 20, y));
      dx += (x - centerX) * breath * 0.016 * chest;

      // 首かしげ：首を軸に回転。重みは首まわりで
      // なめらかに変わるので、あごと首の間に隙間が出ない。
      // ただし体パーツ（服・腕・首・猫・しっぽ等）は
      // 顔の傾きでは一切動かさない（首かしげで体が傾く原因だった）
      const headWeight = isRigBodyPart(part)
        ? 0
        : smoothstep(neckY + 55, neckY - 35, y);
      if (headWeight > 0) {
        const angle = headAngle * headWeight;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const rx = x - neckPivot.x;
        const ry = y - neckPivot.y;
        dx += rx * cos - ry * sin - rx;
        dy += rx * sin + ry * cos - ry;
        // 視線方向へ頭全体が少し寄る（顔の中心ほど大きく＝奥行き感）
        const centerFalloff =
          1 - Math.min(1, Math.abs(x - centerX) / 95);
        dx += param.eyeBallX * (0.7 + 1.5 * centerFalloff) * headWeight;
        dy += param.eyeBallY * 0.8 * headWeight;
      }

      // 髪の曲げ：根元は頭と一緒、毛先ほど遅れて大きく揺れる
      if (name.includes("hair")) {
        const lag = name !== "back hair"
          ? param.hairSway : param.backHairSway;
        const tip = clamp01((y - headTopY) / 150);
        dx += lag * (y - headTopY) * tip;
        if (!reduced) {
          dx += Math.sin(t * 1.25 - y * 0.022) * 0.55 * tip * tip;
        }
      }

      // 袖：肩を軸に、袖口ほど揺れる
      if (name === "handwear-r" || name === "handwear-l") {
        const swayAngle = reduced ? 0
          : Math.sin(t * 0.9 + (name.endsWith("-r") ? 0 : 1.4)) * 0.016
            + param.bodySway * 0.8;
        const hang = clamp01((y - part.y - 10) / part.h);
        dx += swayAngle * (y - part.y - 10) * hang;
      }

      // スカート等の裾：下ほど小さく揺れる
      if (name === "bottomwear" && !reduced) {
        const hem = clamp01((y - part.y) / part.h);
        dx += Math.sin(t * 0.85 + 0.6) * 1.3 * hem * hem;
      }

      // 耳（花火だけ）：付け根を軸に、耳先ほど動く
      if (name.startsWith("ears") && CFG.motion.earSway > 0) {
        let earAngle = reduced ? 0
          : Math.sin(t * 1.4 + (name.endsWith("-r") ? 0 : 2))
            * CFG.motion.earSway;
        if ((name === earTwitch.side || name === "ears")
            && now < earTwitch.until) {
          earAngle += Math.sin(
            (earTwitch.until - now) / 260 * Math.PI
          ) * 0.09;
        }
        const baseY = part.y + part.h;
        const tipWeight = clamp01((baseY - y) / part.h);
        dx += earAngle * (baseY - y) * tipWeight
          * (name.endsWith("-r") ? -1 : 1);
        dy -= Math.abs(earAngle) * (baseY - y) * tipWeight * 0.4;
      }

      // 尻尾（花火）：付け根から先へ波が伝わる
      if (name === "tail" && CFG.motion.tail && !reduced) {
        const along = clamp01((x - part.x) / part.w);
        const wave = Math.sin(t * 1.15 - along * 2.4) * 5
          + Math.sin(t * 2.3 + 0.8 - along * 3.5) * 2;
        dy += wave * along * along;
        dx += Math.cos(t * 1.15 - along * 2.4) * 2.2 * along;
      }

      // 黒猫：座ったまま小さく呼吸して、たまに首をかしげる程度に
      if (name === "cat" && !reduced) {
        const baseY = part.y + part.h;
        const up = clamp01((baseY - y) / part.h);
        dy -= Math.sin(t * 1.6) * 1.1 * up;
        dx += Math.sin(t * 0.55 + 1.2) * 1.6 * up * up;
      }

      // 眉：話し中は少し上がり、考え中は少し寄る。
      // 感情プリセットでは上げ下げ・寄せも加える
      if (name.startsWith("eyebrow")) {
        dy += state === "speaking" ? -0.8
          : state === "thinking" ? 0.5 : 0;
        dy += emotionMotion.browDy;
        const towardCenter =
          part.x + part.w / 2 < centerX ? 1 : -1;
        dx += towardCenter * emotionMotion.browDx;
      }

      // 虹彩：白目の中で視線方向へ
      if (name.startsWith("irides")) {
        dx += param.eyeBallX * 1.9;
        dy += param.eyeBallY * 1.1;
      }

      // まばたき：下まぶた（アンカー 0.88）を固定して上まぶたが
      // 降りる。閉じた線は真ん中が少し下がる曲線にし、
      // 真っ直ぐな線に潰れないようにする（まつ毛も一緒に残る）。
      // パーツに付けた回転は描画時に後から掛かるので、
      // 目の傾きにもそのまま沿う。
      if (
        name.startsWith("eyelash") || name.startsWith("eyewhite")
        || name.startsWith("irides") || name.startsWith("expr-eye-")
        || (name.startsWith("eye") && !name.startsWith("eyebrow"))
      ) {
        const blinkAmount = (1 - param.eyeOpen) * 0.92;
        const [, anchorY] = rigAnchorPoint(part);
        const u = clamp01((x - part.x) / Math.max(1, part.w));
        const lidCurve = Math.sin(Math.PI * u);
        dy += (anchorY - y) * blinkAmount
          + part.h * 0.07 * blinkAmount * lidCurve;
      }

      // 口：上唇（アンカー 0.12）を固定して下側だけ少し開く。
      // 口パクで口の場所自体は上下しない
      if (name === "mouth" || name === "expr-smile") {
        const [, anchorY] = rigAnchorPoint(part);
        dy += Math.max(0, y - anchorY) * param.mouthOpen * 0.34;
      }

      return [dx, dy];
    };
  }

  const characterAreaEl = document.getElementById("characterArea");
  const closedMouthPart =
    PARTS.find(part => part.name === "expr-closed-mouth") || null;
  const smileMouthPart =
    PARTS.find(part => part.name === "expr-smile") || null;
  const hasMouthPart = PARTS.some(part => part.name === "mouth");
  let lastDisplay = "";
  let lastReducedDrawAt = 0;

  function frame(now) {
    requestAnimationFrame(frame);

    // VRM表示中は隠して描画も止める
    const vrmMode =
      characterAreaEl?.classList.contains("vrm-mode") === true;
    const display = vrmMode ? "none" : "";
    if (display !== lastDisplay) {
      canvas.style.display = display;
      lastDisplay = display;
    }
    if (vrmMode || document.hidden) return;
    // 動きを減らす設定では描画頻度を落とす
    if (reduced && now - lastReducedDrawAt < 100) return;
    lastReducedDrawAt = now;

    const t = now / 1000;
    const frameDt = Math.max(0.001,
      Math.min(0.05, (now - lastFrameAt) / 1000));
    lastFrameAt = now;

    // 感情モーションプリセット（2〜3秒で減衰）
    const emotionElapsed = now - expressionStartedAt;
    const emotionEnv = reduced ? 0 : emotionEnvelope(now);
    const faceStrength = emotionFaceStrength(now);
    emotionMotion = emotionPreset(expression, emotionElapsed, emotionEnv);

    // 呼吸：吸うのは短く、吐くのは長く（自然なリズム）
    const breathPhase = (t % 4.4) / 4.4;
    param.breath = reduced ? 0 :
      breathPhase < 0.38
        ? Math.sin(breathPhase / 0.38 * Math.PI / 2)
        : Math.cos((breathPhase - 0.38) / 0.62 * Math.PI / 2);
    // 体重移動のようなゆっくりした揺れ（2つの周期の合成）
    param.bodySway = reduced ? 0 :
      Math.sin(t * 0.42) * 0.005 + Math.sin(t * 0.17 + 1.3) * 0.004;

    // 視線：考え中は斜め上、待機中はときどきさまよう
    if (!reduced && now >= wander.nextAt) {
      wander.x = (Math.random() - 0.5) * 0.9 * CFG.motion.wander;
      wander.y = (Math.random() - 0.5) * 0.5 * CFG.motion.wander;
      wander.nextAt = now + 2200 + Math.random() * 2600;
    }
    if (!reduced && now >= tilt.nextAt) {
      tilt.target = (Math.random() - 0.5) * 0.045 * CFG.motion.tilt;
      tilt.nextAt = now + 5000 + Math.random() * 6000;
    }
    tilt.angle += (tilt.target - tilt.angle) * 0.02;
    if (CFG.motion.earTwitch && !reduced && now >= earTwitch.nextAt) {
      earTwitch.side = Math.random() < 0.5 ? "ears-r" : "ears-l";
      earTwitch.until = now + 260;
      earTwitch.nextAt = now + 3500 + Math.random() * 6000;
    }
    const pointerActive = now - lastPointerAt < 5000;
    const gazeTargetX = state === "thinking" ? -0.65
      : pointerActive ? pointer.x : wander.x;
    const gazeTargetY = state === "thinking" ? -0.55
      : emotionMotion.gazeY !== null && emotionEnv > 0.05
        ? emotionMotion.gazeY
        : pointerActive ? pointer.y : wander.y;
    // 視線は少し速く、頭は遅れてついていく
    param.eyeBallX += (gazeTargetX - param.eyeBallX) * 0.09;
    param.eyeBallY += (gazeTargetY - param.eyeBallY) * 0.09;

    param.lean += ((state === "speaking" ? 1 : 0) - param.lean) * 0.05;
    keyboardLift += (keyboardTarget - keyboardLift) * 0.12;

    // 跳ねのばね
    bounceVelocity += (-bounce * 0.18 - bounceVelocity * 0.12);
    bounce += bounceVelocity;

    // 首かしげと髪の遅れ
    param.angleZ = param.bodySway * 1.6 + param.eyeBallX * 0.016
      + tilt.angle + emotionMotion.headTilt
      + (state === "thinking" ? 0.035 : 0)
      + (state === "speaking" && !reduced
        ? Math.sin(t * 2.2) * 0.008
        : 0);
    hair.velocity += ((param.angleZ * 1.8 - hair.angle) * 0.045
      - hair.velocity * 0.10);
    hair.angle += hair.velocity;
    backHair.velocity += ((param.angleZ * 2.4 - backHair.angle) * 0.03
      - backHair.velocity * 0.08);
    backHair.angle += backHair.velocity;
    // 髪の曲げ量＝頭との角度差（遅れ分だけ毛先が流れる）
    param.hairSway = hair.angle - param.angleZ;
    param.backHairSway = backHair.angle - param.angleZ;

    // まばたきの進行
    let blink = 0;
    if (!reduced && blinkStart < 0 && now >= nextBlink) {
      blinkStart = now;
    }
    if (blinkStart >= 0) {
      const p = (now - blinkStart) / 220; // 220msで閉じて開く
      if (p >= 1) {
        blinkStart = -1;
        if (!blinkQueued && Math.random() < 0.18) {
          blinkQueued = true;
          nextBlink = now + 240; // 二重まばたき
        } else {
          blinkQueued = false;
          nextBlink = now + 2400 + Math.random() * 2800;
        }
      } else {
        blink = Math.sin(p * Math.PI);
      }
    }
    param.eyeOpen = 1 - blink;
    // 表情：笑顔・照れ・愛は目を細め、驚きは見開く、怒りは鋭く
    if (faceStrength > 0 && emotionMotion.eyeOpenCap !== null) {
      const cap = emotionMotion.eyeOpenCap;
      const target = expression === "surprise"
        ? cap : Math.min(param.eyeOpen, cap);
      param.eyeOpen += (target - param.eyeOpen) * faceStrength;
    }

    // 口：普段は閉じ口、話すときだけ開き口へ。
    // 音声解析の口レベル（setMouthLevel）が新しければそれに合わせ、
    // 無ければ従来のサイン波／タイプライター連動で口パクする
    const speakingNow = speaking || state === "speaking";
    const freshMouthLevel = mouthLevel !== null
      && now - mouthLevelAt < 600 ? mouthLevel : null;
    const mouthTarget = reduced ? 0
      : speakingNow && freshMouthLevel !== null ? freshMouthLevel
      : speakingNow ? 0.5 + 0.5 * Math.sin(t * 10)
      : emotionMotion.mouthOpen;
    param.mouthOpen += (mouthTarget - param.mouthOpen)
      * (freshMouthLevel !== null ? 0.55 : 0.35);
    const formTarget = speakingNow
      ? (freshMouthLevel !== null
        ? clamp01(0.08 + freshMouthLevel * 1.5) : 1)
      : expression === "surprise" ? 0.7 * emotionEnv : 0;
    param.mouthForm += (formTarget - param.mouthForm) * 0.18;
    const smileTarget =
      (expression === "smile" || expression === "love")
        ? faceStrength : 0;
    param.smileForm += (smileTarget - param.smileForm) * 0.12;

    // 描画範囲（通常は上半身・右寄せ、全身キャラは足元まで入れる）
    let scale =
      Math.min(canvas.width / CFG.viewW, canvas.height / CFG.viewH)
      * CFG.displayScale
      * (1 + param.lean * 0.025);
    let offsetX =
      (canvas.width - CFG.viewW * scale) / 2
      + canvas.width * CFG.displayX;
    let offsetY =
      canvas.height * 0.86 - CFG.bottomY * scale
      - keyboardLift * (canvas.height / window.innerHeight);
    if (!CFG.fullBody && CFG.stage) {
      // 上半身構図: 頭のてっぺんが画面上部（HUDの下）に来るよう
      // 幅と高さの両方から大きさを決める。顔が切れない
      const stage = CFG.stage;
      const modelH = Math.max(1,
        (stage.bottomModelY ?? CFG.viewH) - (CFG.headTopY || 0));
      scale = Math.min(
        canvas.width * (stage.widthFrac ?? 0.9) / CFG.viewW,
        canvas.height * ((stage.bottomFrac ?? 0.86)
          - (stage.topFrac ?? 0.13)) / modelH
      ) * (1 + param.lean * 0.025);
      offsetX = (canvas.width - CFG.viewW * scale) / 2
        + canvas.width * (stage.xFrac ?? CFG.displayX ?? 0);
      offsetY = canvas.height * (stage.topFrac ?? 0.13)
        - (CFG.headTopY || 0) * scale
        - keyboardLift * (canvas.height / window.innerHeight);
    }
    if (CFG.fullBody) {
      // 育成ゲーム風ステージ: HUDの下からセリフ窓の上までに
      // 全身（足元・黒猫まで）が収まる中央構図
      const stageH = canvas.height * 0.62;
      scale =
        Math.min(canvas.width * 0.98 / CFG.viewW,
          stageH / CFG.viewH)
        * ((CFG.fullBodyScale ?? 0.88) / 0.88)
        * (1 + param.lean * 0.025);
      offsetX = (canvas.width - CFG.viewW * scale) / 2
        + canvas.width * CFG.displayX;
      offsetY = canvas.height * 0.76 - CFG.viewH * scale
        - keyboardLift * (canvas.height / window.innerHeight);
    }

    // ユーザーがドラッグ／ピンチで決めた位置と大きさ
    if (userTransform.zoom !== 1) {
      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.45;
      offsetX = cx - (cx - offsetX) * userTransform.zoom;
      offsetY = cy - (cy - offsetY) * userTransform.zoom;
      scale *= userTransform.zoom;
    }
    offsetX += userTransform.dx * canvas.width;
    offsetY += userTransform.dy * canvas.height;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    // 全体の揺れ（足元を軸に）＋跳ね＋感情プリセットの動き
    ctx.translate(CFG.centerX, CFG.feetY + bounce);
    ctx.rotate(param.bodySway + emotionMotion.bodyTilt);
    ctx.translate(-CFG.centerX, -CFG.feetY);
    ctx.translate(emotionMotion.dx, emotionMotion.dy);

    if (CFG.type === "hq") {
      drawHqCharacter(now);
      ctx.restore();
      return;
    }
    const warp = makeWarp(now);
    // スタジオのアニメーション／パラメータ連動／デフォーマ／
    // メッシュ／物理を評価し、アイドルモーションへ重ねる
    currentStudioTransforms = CFG.studio
      ? evaluateStudioFrame(
        CFG.studio, PARTS, (now - studioStartedAt) / 1000, {
          dt: frameDt,
          reduced,
          expression,
          expressionStrength: faceStrength,
          physicsState,
          swayDrive: param.angleZ * 180 / Math.PI,
          drive: {
            breath: param.breath,
            angleZDeg: param.angleZ * 180 / Math.PI,
            eyeBallX: param.eyeBallX,
            eyeBallY: param.eyeBallY,
            eyeOpen: param.eyeOpen,
            mouthOpen: param.mouthOpen,
            mouthForm: param.smileForm,
            hairSway: Math.max(-1, Math.min(1, param.hairSway * 16)),
            earTwitch: earTwitch.side && now < earTwitch.until
              ? Math.sin((earTwitch.until - now) / 260 * Math.PI) * 0.6
              : 0,
            tailSway: Math.sin(t * 1.15) * 0.5,
            sleeveSway: Math.max(-1, Math.min(1, param.bodySway * 45))
          }
        })
      : new Map();
    for (const part of DRAW_ORDER) {
      if (part.name.startsWith("expr-eye-")) {
        // 閉じ目差分：まばたき・笑顔で目が閉じるほど濃く出す
        const closed = clamp01((0.55 - param.eyeOpen) / 0.55);
        if (closed > 0.01) drawPartMesh(part, warp, closed);
      } else if (part.name.startsWith("expr-")) {
        // 表情差分（expr-angry / expr-shy / expr-love 等）：
        // 現在の感情と合うときだけ、元の重なり順で出す
        const kind = part.name.slice("expr-".length);
        if (kind === expression && faceStrength > 0.01) {
          drawPartMesh(part, warp, faceStrength);
        }
      } else if (part.name === "mouth") {
        // 普段は閉じ口、笑顔では笑顔の口、話すときは開き口。
        // 本物の差分があればそれを使い、無ければ手描きの閉じ口
        const closedPart = closedMouthPart;
        const smilePart = smileMouthPart;
        const smileAlpha = smilePart
          ? param.smileForm * (1 - param.mouthForm) : 0;
        const closedAlpha =
          (1 - param.mouthForm) * (1 - (smilePart ? param.smileForm : 0));
        if (closedAlpha > 0.01) {
          if (closedPart) {
            drawPartMesh(closedPart, warp, closedAlpha);
          } else if (CFG.closedMouth) {
            drawPartMesh(
              part, warp, closedAlpha,
              CFG.closedMouth[0], CFG.closedMouth[1]
            );
          }
        }
        if (smileAlpha > 0.01) {
          drawPartMesh(smilePart, warp, smileAlpha);
        }
        if (param.mouthForm > 0.01 || (!closedPart && !CFG.closedMouth)) {
          drawPartMesh(part, warp, Math.max(param.mouthForm, 0.01));
        }
      } else {
        drawPartMesh(part, warp);
      }
    }
    // 口パーツ自体が無いキャラでも、差分だけあれば出す
    if (!hasMouthPart) {
      const closedPart = closedMouthPart;
      const smilePart = smileMouthPart;
      if (smilePart && param.smileForm > 0.01) {
        drawPartMesh(smilePart, warp, param.smileForm);
      }
      if (closedPart && param.smileForm < 0.99) {
        drawPartMesh(closedPart, warp, 1 - param.smileForm);
      }
    }

    ctx.restore();
  }

  requestAnimationFrame(frame);
}

// テスト・確認用（通常の再生では使わない）
export {
  buildCustomCharacter,
  canonicalPartName,
  buildStudioData,
  evaluateStudioFrame,
  repairStudioRigBindings,
  rigAnchorPoint,
  rigPivotPoint,
  estimateRigNeckPivot,
  isRigHeadPart,
  isRigBodyPart,
  interpolateTrackValue,
  studioBindingValue,
  expressionKindFromName,
  normalizeExpression,
  emotionPreset
};
