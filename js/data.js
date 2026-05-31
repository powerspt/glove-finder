// gloves.json 로더 + 공용 상수
const DB = {
  raw: null,
  gloves: [],
  enums: null,
  meta: null,
};

// 환율 상수 (운영 시 갱신) — 비교를 위한 근사값
const FX_TO_KRW = { KRW: 1, USD: 1380, JPY: 9 }; // 1 JPY ≈ 9 KRW

const POSITION_LABEL = {
  infield: "내야수", pitcher: "투수", outfield: "외야수",
  first_base: "1루수(미트)", catcher: "포수(미트)",
};
const MARKET_LABEL = { KR: "한국", US: "미국", JP: "일본" };
const POCKET_LABEL = { shallow: "얕음", regular: "보통", deep: "깊음" };
const LEATHER_LABEL = { kip: "킵(부드럽고 가벼움)", steerhide: "스테어하이드(단단·내구)" };

function toKRW(price) {
  if (!price || price.amount == null || !FX_TO_KRW[price.currency]) return null;
  return price.amount * FX_TO_KRW[price.currency];
}

function formatPrice(price) {
  if (!price || price.amount == null || price.amount === 0) return "가격 미확인";
  const sym = { KRW: "₩", USD: "$", JPY: "¥" }[price.currency] || "";
  return sym + price.amount.toLocaleString();
}

async function loadDB() {
  if (DB.raw) return DB;
  const res = await fetch("gloves.json");
  if (!res.ok) throw new Error("gloves.json 로드 실패 (" + res.status + ")");
  const json = await res.json();
  DB.raw = json;
  DB.gloves = json.gloves || [];
  DB.enums = json.enums || {};
  DB.meta = json.meta || {};
  // 빠른 조회용 id 인덱스
  DB.byId = {};
  DB.gloves.forEach(g => { DB.byId[g.id] = g; });
  return DB;
}
