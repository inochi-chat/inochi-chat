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
// 花火はパーツ分けモデル（assets/hanabi-natural.inochi.json）を
// 標準で読み込み、全身・自然な動きで表示する。
// 画像全体をメッシュ変形するので、範囲マスク方式のような
// 二重像・口の残りが出ない。まばたきと閉じ口だけ
// 縁をぼかした肌色パッチで表現する。
const CHARACTERS = {
  es: {
    type: "hq",
    src: "es_hq.png?v=1127",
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
    src: "hanabi_hq.jpg?v=1127",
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

let characterName =
  new URLSearchParams(location.search).get("char")
  || localStorage.getItem("inochiCharacter")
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
  const order = parts.filter(part =>
    !isOverlay(part)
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
  localStorage.setItem("inochiCharacter", name);
  location.reload();
};

// ---------- 自作キャラ（スタジオ書き出し）の保存・読み込み ----------
// 画像入りJSONは大きいので localStorage ではなく IndexedDB に保存する
function openCharacterDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("inochi-characters", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("characters");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet(key) {
  const db = await openCharacterDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("characters")
      .objectStore("characters").get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function idbSet(key, value) {
  const db = await openCharacterDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("characters", "readwrite")
      .objectStore("characters").put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function idbDelete(key) {
  const db = await openCharacterDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("characters", "readwrite")
      .objectStore("characters").delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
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
  // スタジオの範囲プリセット付き（大きな1枚絵＋範囲リグ）の場合
  if (data.chat?.rig?.base) {
    const rig = data.chat.rig;
    const basePart = data.parts.find(part =>
      part && data.assets[part.assetIndex]?.data
      && part.width === rig.base.w && part.height === rig.base.h)
      || data.parts.filter(part => part && data.assets[part.assetIndex]?.data)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (basePart) {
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
        parts: []
      };
    }
  }

  const visibleParts = data.parts.filter(part =>
    !String(part?.name || "").startsWith("region:") &&
    part && part.visible !== false
    && data.assets[part.assetIndex]?.data
    && part.width > 0 && part.height > 0
  );
  if (visibleParts.length === 0) {
    throw new Error("表示できるパーツがありませんでした");
  }

  // 表情差分（非表示で入っている口・閉じ目）も読み込む。
  // 既知の名前だけを拾い、顔より大きいもの（表情ヘッド等）は
  // 誤って重ねないよう除外する
  const facePart = visibleParts.find(part =>
    canonicalPartName(part) === "face");
  const expressionKinds = {
    "expression:smile": "expr-smile",
    "expression:closed-mouth": "expr-closed-mouth",
    "expression:closed-l": "expr-eye-l",
    "expression:closed-r": "expr-eye-r"
  };
  const expressionParts = data.parts.filter(part => {
    const kind = expressionKinds[
      String(part?.name || "").trim().toLowerCase()];
    if (!kind || !data.assets[part.assetIndex]?.data
        || !(part.width > 0) || !(part.height > 0)) return false;
    if (facePart && (part.width > facePart.width * 0.75
        || part.height > facePart.height * 0.65)) return false;
    return true;
  }).map(part => ({
    ...part,
    expressionName: expressionKinds[
      String(part.name).trim().toLowerCase()]
  }));
  const allParts = [...visibleParts, ...expressionParts];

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
    name: part.expressionName || canonicalPartName(part),
    x: (part.x || 0) - minX,
    y: (part.y || 0) - minY,
    w: part.width,
    h: part.height,
    opacity: part.opacity ?? 1,
    rotation: part.rotation || 0,
    scaleX: part.scaleX ?? 1,
    scaleY: part.scaleY ?? 1,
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
  const atlas = document.createElement("canvas");
  atlas.width = atlasW;
  atlas.height = cursorY + shelfH + 4;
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
const clamp01 = value => Math.max(0, Math.min(1, value));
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
      const response = await fetch(
        "assets/hanabi-natural.inochi.json?v=2300");
      if (!response.ok) throw new Error("花火モデルを取得できませんでした");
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
      // 読み込めないときは今までの立ち絵表示のまま
      console.warn("キャラ画像を読み込めませんでした:", error);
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
    localStorage.getItem(`inochiCharacterName_${nextName}`)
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
    window.open(STUDIO_URL, "_blank");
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
      const text = await file.text();
      const data = JSON.parse(text);
      // 先に組み立てて、動くファイルか確かめてから保存する
      await buildCustomCharacter(data);
      await idbSet("customCharacter", text);
      const name = String(data.project?.name || "").trim();
      if (name && name !== "Untitled Model") {
        localStorage.setItem("inochiCharacterName_custom", name);
      }
      localStorage.setItem("inochiCharacter", "custom");
      alert("自作キャラを読み込みました！");
      location.reload();
    } catch (error) {
      console.error(error);
      alert("読み込めませんでした: " + error.message
        + "\nスタジオの「チャット用に書き出し」で作った"
        + "ファイルを選んでね。");
    }
  });

  // 自作キャラの削除（保存されているときだけ）
  if (hasCustom) {
    const deleteButton = makeSideButton("🗑️", "削除", "delete");
    deleteButton.addEventListener("click", async () => {
      if (!confirm("保存した自作キャラを削除しますか？")) return;
      try {
        await idbDelete("customCharacter");
      } catch (error) {
        console.warn(error);
      }
      if (characterName === "custom") {
        localStorage.setItem("inochiCharacter", "es");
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
    localStorage.getItem(`inochiCharacterName_${characterName}`)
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
    const saved = JSON.parse(localStorage.getItem(transformKey) || "null");
    if (saved) {
      userTransform.dx = Math.max(-0.6, Math.min(0.6, +saved.dx || 0));
      userTransform.dy = Math.max(-0.5, Math.min(0.5, +saved.dy || 0));
      userTransform.zoom =
        Math.max(0.4, Math.min(2.5, +saved.zoom || 1));
    }
  } catch (error) { /* 保存が壊れていたら初期位置 */ }
  const saveTransform = () => {
    try {
      localStorage.setItem(transformKey, JSON.stringify(userTransform));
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

  // 口パク用：音声再生側から window.setEsSpeaking(true/false)
  let speaking = false;
  window.setEsSpeaking = value => { speaking = !!value; };

  // 状態：idle / thinking / speaking
  let state = "idle";
  // 表情：normal / smile / sad / surprise（features-all.jsから）
  let expression = "normal";
  let expressionUntil = 0;
  window.setExpression = value => {
    expression = ["smile", "sad", "surprise"].includes(value)
      ? value : "normal";
    expressionUntil = performance.now() + 6000;
  };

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
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  resize();
  window.addEventListener("resize", resize);

  // ---------- メッシュ描画 ----------
  // パーツを格子に割り、各マスを2つの三角形として
  // アフィン変換で貼る（Live2Dのメッシュ描画と同じ考え方）

  // 三角形 src(3点) → dst(3点) に画像を貼る
  function drawTriangle(sx, sy, dst, image = atlas) {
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

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ga[0], ga[1]);
    ctx.lineTo(gb[0], gb[1]);
    ctx.lineTo(gc[0], gc[1]);
    ctx.closePath();
    ctx.clip();
    // src三角形の直角を dst へ写すアフィン変換
    // src点: (sx[0],sy[0]) (sx[1],sy[0]) (sx[0],sy[1])
    const m00 = (b[0] - a[0]) / (sx[1] - sx[0]);
    const m01 = (b[1] - a[1]) / (sx[1] - sx[0]);
    const m10 = (c[0] - a[0]) / (sy[1] - sy[0]);
    const m11 = (c[1] - a[1]) / (sy[1] - sy[0]);
    ctx.transform(
      m00, m01, m10, m11,
      a[0] - m00 * sx[0] - m10 * sy[0],
      a[1] - m01 * sx[0] - m11 * sy[0]
    );
    ctx.drawImage(image, 0, 0);
    ctx.restore();
  }

  // 1パーツをメッシュ変形して描く
  // warp(x, y, part) が頂点の移動量 [dx, dy] を返す
  function drawPartMesh(part, warp, alpha = 1, srcAx = null, srcAy = null) {
    const cols = Math.max(1, Math.min(6, Math.round(part.w / 34)));
    const rows = Math.max(1, Math.min(8, Math.round(part.h / 34)));
    const ax = srcAx ?? part.ax;
    const ay = srcAy ?? part.ay;

    // 頂点グリッド（変形後の座標）を先に計算
    const grid = [];
    for (let row = 0; row <= rows; row++) {
      grid.push([]);
      for (let col = 0; col <= cols; col++) {
        const x = part.x + part.w * col / cols;
        const y = part.y + part.h * row / rows;
        const [dx, dy] = warp(x, y, part);
        // スタジオ側で付けた回転・拡縮も反映する
        let px = x + dx;
        let py = y + dy;
        if (part.rotation || (part.scaleX ?? 1) !== 1 || (part.scaleY ?? 1) !== 1) {
          const cx = part.x + part.w / 2;
          const cy = part.y + part.h / 2;
          const rx = (px - cx) * (part.scaleX ?? 1);
          const ry = (py - cy) * (part.scaleY ?? 1);
          const cos = Math.cos(part.rotation || 0);
          const sin = Math.sin(part.rotation || 0);
          px = cx + rx * cos - ry * sin;
          py = cy + rx * sin + ry * cos;
        }
        grid[row].push([px, py]);
      }
    }

    ctx.save();
    ctx.globalAlpha = alpha * (part.opacity ?? 1);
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
        drawTriangle([sx0, sx1], [sy0, sy1], [tl, tr, bl]);
        // 右下・左下・右上 の三角形（srcの向きを合わせる）
        drawTriangle(
          [sx1, sx0], [sy1, sy0], [br, bl, tr]
        );
      }
    }
    ctx.restore();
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
      // なめらかに変わるので、あごと首の間に隙間が出ない
      const headWeight = smoothstep(neckY + 55, neckY - 35, y);
      if (headWeight > 0) {
        const angle = headAngle * headWeight;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const rx = x - centerX;
        const ry = y - neckY;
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

      // 眉：話し中は少し上がり、考え中は少し寄る
      if (name.startsWith("eyebrow")) {
        dy += state === "speaking" ? -0.8
          : state === "thinking" ? 0.5 : 0;
      }

      // 虹彩：白目の中で視線方向へ
      if (name.startsWith("irides")) {
        dx += param.eyeBallX * 1.9;
        dy += param.eyeBallY * 1.1;
      }

      // まばたき：目の中心へ向けて縦に潰れる（まつ毛も一緒に残る）
      if (
        name.startsWith("eyelash") || name.startsWith("eyewhite")
        || name.startsWith("irides") || name.startsWith("expr-eye-")
      ) {
        const eyeCenterY = part.y + part.h / 2;
        dy += (eyeCenterY - y) * (1 - param.eyeOpen) * 0.92;
      }

      // 口：上唇を固定して下側だけ少し開く
      if (name === "mouth" || name === "expr-smile") {
        dy += Math.max(0, y - (part.y + 2)) * param.mouthOpen * 0.34;
      }

      return [dx, dy];
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);

    // VRM表示中は隠す
    const vrmMode = img.style.display === "none";
    canvas.style.display = vrmMode ? "none" : "";
    if (vrmMode || document.hidden) return;

    const t = now / 1000;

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
      + tilt.angle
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
    // 表情差分：笑顔は目を細め、驚きは目を見開く
    if (performance.now() < expressionUntil) {
      if (expression === "smile") {
        param.eyeOpen = Math.min(param.eyeOpen, 0.18);
      } else if (expression === "sad") {
        param.eyeOpen = Math.min(param.eyeOpen, 0.55);
      } else if (expression === "surprise") {
        param.eyeOpen = 1;
      }
    }

    // 口：普段は閉じ口、話すときだけ開き口へ
    const mouthTarget =
      (speaking || state === "speaking") && !reduced
        ? 0.5 + 0.5 * Math.sin(t * 10)
        : 0;
    param.mouthOpen += (mouthTarget - param.mouthOpen) * 0.35;
    const formTarget = (speaking || state === "speaking") ? 1 : 0;
    param.mouthForm += (formTarget - param.mouthForm) * 0.18;
    const smileTarget =
      expression === "smile" && performance.now() < expressionUntil
        ? 1 : 0;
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
    // 全体の揺れ（足元を軸に）＋跳ね
    ctx.translate(CFG.centerX, CFG.feetY + bounce);
    ctx.rotate(param.bodySway);
    ctx.translate(-CFG.centerX, -CFG.feetY);

    if (CFG.type === "hq") {
      drawHqCharacter(now);
      ctx.restore();
      return;
    }
    const warp = makeWarp(now);
    const exprPart = name => PARTS.find(part => part.name === name);
    for (const part of DRAW_ORDER) {
      if (part.name.startsWith("expr-eye-")) {
        // 閉じ目差分：まばたき・笑顔で目が閉じるほど濃く出す
        const closed = clamp01((0.55 - param.eyeOpen) / 0.55);
        if (closed > 0.01) drawPartMesh(part, warp, closed);
      } else if (part.name === "mouth") {
        // 普段は閉じ口、笑顔では笑顔の口、話すときは開き口。
        // 本物の差分があればそれを使い、無ければ手描きの閉じ口
        const closedPart = exprPart("expr-closed-mouth");
        const smilePart = exprPart("expr-smile");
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
    if (!PARTS.some(part => part.name === "mouth")) {
      const closedPart = exprPart("expr-closed-mouth");
      const smilePart = exprPart("expr-smile");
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
export { buildCustomCharacter, canonicalPartName };
