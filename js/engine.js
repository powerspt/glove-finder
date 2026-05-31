// 추천 엔진 — 추천규칙정의서 v0.2 구현
// 규칙 기반: 하드 필터 + 가중 점수(가죽·형태·웹·무게 주요)

const WEIGHTS = {
  leatherLineFit: 0.22,
  patternFit: 0.20,
  webFit: 0.18,
  weightFit: 0.15,
  sizeFit: 0.10,
  pocketFit: 0.06,
  budgetFit: 0.05,
  colorFit: 0.04,
};

const COLOR_KEYWORDS = {
  black: ["블랙", "black"],
  tan: ["탄", "tan", "camel", "blonde", "블론드", "캐멀"],
  orange: ["오렌지", "orange", "레몬", "lemon"],
  green: ["그린", "green", "lime", "라임"],
  blue: ["블루", "blue"],
  brown: ["브라운", "brown", "brick", "plum", "rose", "cork"],
};

// ── 사이즈 표준 범위 ──
function idealSize(input) {
  const h = input.handLengthMm || 185;
  const tier = h < 175 ? "lo" : h > 190 ? "hi" : "mid";
  const pick = (lo, mid, hi) => (tier === "lo" ? lo : tier === "hi" ? hi : mid);
  switch (input.position) {
    case "infield": {
      const sub = input.infieldSub;
      if (sub === "2B") return pick(11.25, 11.375, 11.5);
      if (sub === "3B") return pick(11.5, 11.75, 12.0);
      return pick(11.5, 11.625, 11.75); // SS / any
    }
    case "pitcher": return pick(11.75, 11.875, 12.0);
    case "outfield": return pick(12.5, 12.625, 12.75);
    default: return null; // mitts
  }
}

// ── shapeClass (형태/型) 분류 ──
// 괄호 안 웹 코드(예: "(Deep 3 N)")는 형태 판단에서 제외 — 'deep' 등 코드명이 오분류 유발하므로 제거.
function shapeClassOf(g) {
  const t = ((g.pattern || "") + " " + (g.name || ""))
    .replace(/\([^)]*\)/g, "").replace(/（[^）]*）/g, "").toLowerCase();
  if (g.position === "first_base") return "mittBox";
  if (g.position === "catcher") return "catcherBig";
  if (/올라운드|all.?round|オールラウンド|표준|standard/.test(t)) return "standard";
  if (/얕은|浅め|shallow|박스|box/.test(t)) return "flatBox";
  if (/깊은|深め|big.?&.?deep|센터포켓|center pocket|외야|outfield/.test(t)) return "deepBig";
  if (g.position === "outfield") return "deepBig";
  if (g.pattern == null) return null;
  return "standard";
}

const FIELD_ORDER = { flatBox: 0, standard: 1, deepBig: 2 };

// ── 색상 매칭 ──
function colorMatch(prefs, colors) {
  if (!prefs || !prefs.length) return null;
  const names = (colors || []).map(c => (c.color || "").toLowerCase());
  for (const p of prefs) {
    const kws = COLOR_KEYWORDS[p] || [p];
    if (names.some(n => kws.some(k => n.includes(k.toLowerCase())))) return true;
  }
  return false;
}

// ── web 카테고리 ──
function webCategory(web) {
  if (!web) return null;
  const w = web.toLowerCase();
  if (/tartan|deep 2|ウェブ下/.test(w)) return "closed";
  if (/deep 3 n|cross 8|i형|i-web/.test(w)) return "fastHandling";
  if (/deep 3 g|deep 3 c|deep 1|cross 4/.test(w)) return "deepInfield";
  if (/^h$|h웹|h-web| h /.test(w) || w === "h") return "hweb";
  if (/cross 6|cross 2|shock absorber|shock 24|センターポケット/.test(w)) return "outfieldBig";
  if (/tk型|新井/.test(w)) return "firstMitt";
  if (/b-d型|big&deep/.test(w)) return "catcherMitt";
  return "other";
}

// ───────────────────────── 점수 함수 ─────────────────────────

function scoreLeatherLine(g, input) {
  const isMP = g.line === "Mizuno Pro";
  let a;
  if (input.experience === "beginner") a = isMP ? 55 : 100;
  else if (input.experience === "advanced") a = isMP ? 100 : 50;
  else a = 80;
  const type = g.leather && g.leather.type;
  let b;
  if (input.leatherFeel === "soft") b = type == null ? 60 : type === "kip" ? 100 : 55;
  else if (input.leatherFeel === "hard") b = type == null ? 60 : type === "steerhide" ? 100 : 55;
  else b = 70; // medium / any
  const score = Math.round((a + b) / 2);
  const lineKo = isMP ? "미즈노 프로(고급 킵/스테어하이드)" : "Pro Select(스테어하이드)";
  const feelKo = type == null ? "가죽 정보 미상" : LEATHER_LABEL[type];
  return { score, reason: `${lineKo} · ${feelKo} → 연차/취감 적합도 ${score}점` };
}

function scorePattern(g, input) {
  const cls = shapeClassOf(g);
  const pref = (input.patternPref || "").trim().toLowerCase();
  const hay = ((g.pattern || "") + " " + (g.name || "")).toLowerCase();

  if (pref) {
    // 선수명/형명 직접 매칭
    if (hay.includes(pref)) return { score: 100, reason: `요청 형태 "${input.patternPref}" 직접 일치` };
    // 키워드 → 목표 형태
  }
  // 목표 형태 결정
  let target;
  if (pref.includes("올라운드") || pref.includes("선수형") || pref.includes("standard")) target = "standard";
  else if (pref.includes("박스") || pref.includes("얕")) target = "flatBox";
  else if (pref.includes("깊")) target = "deepBig";
  else {
    const quick = input.defenseFocus === "quickThrow" || input.catchStyle === "twoHand";
    const secure = input.defenseFocus === "secureCatch" || input.catchStyle === "oneHand";
    if (quick && !secure) target = "flatBox";
    else if (secure && !quick) target = "deepBig";
    else target = "standard";
  }
  // 포지션 미트 처리
  if (cls === "mittBox" || cls === "catcherBig") {
    const ok = (g.position === "first_base") || (g.position === "catcher");
    return { score: ok ? 92 : 45, reason: `미트 전용 형태(${cls === "mittBox" ? "1루" : "포수"})` };
  }
  if (cls == null) return { score: 60, reason: "형태(型) 정보 미상 → 중립" };

  const d = Math.abs(FIELD_ORDER[cls] - FIELD_ORDER[target]);
  let score;
  if (d === 0) score = 100;
  else if (cls === "standard" || target === "standard") score = 78;
  else score = 40; // flatBox <-> deepBig 정반대
  const clsKo = { flatBox: "얕은/박스형", standard: "표준/올라운드형", deepBig: "깊은/대형" }[cls];
  const tgtKo = { flatBox: "얕은/빠른교환", standard: "올라운드", deepBig: "깊은/안정포구" }[target];
  return { score, reason: `${clsKo} (목표: ${tgtKo})` };
}

function scoreWeb(g, input) {
  const cat = webCategory(g.web);
  if (cat == null) return { score: 60, reason: "웹 정보 미상 → 중립(추측 안 함)" };
  let s = 70, note = g.web;
  const p = input.position;
  if (p === "pitcher" && cat === "closed") { s += 25; note += " · 공 숨기는 닫힌 웹"; }
  if (p === "infield") {
    if (cat === "fastHandling" && input.defenseFocus === "quickThrow") { s += 25; note += " · 빠른 핸들링"; }
    if (cat === "deepInfield" && input.defenseFocus === "secureCatch") { s += 25; note += " · 안정 포구"; }
    if (cat === "hweb") { s += 10; note += " · 개방형 H"; }
  }
  if (p === "outfield" && (cat === "outfieldBig" || cat === "hweb")) { s += 25; note += " · 외야 대형 웹"; }
  if (input.catchStyle === "oneHand" && (cat === "closed" || cat === "deepInfield")) s += 5;
  if (input.catchStyle === "twoHand" && (cat === "hweb" || cat === "fastHandling")) s += 5;
  s = Math.max(40, Math.min(100, s));
  return { score: s, reason: `${note}` };
}

function proxyWeightClass(g) {
  if (g.position === "outfield" || g.position === "first_base" || g.position === "catcher") return "heavy";
  if (g.position === "infield") {
    if (g.sizeInch != null && g.sizeInch <= 11.5) return "light";
    return "balanced";
  }
  if (g.position === "pitcher") return "balanced";
  if (g.sizeInch == null) return (g.position === "first_base" || g.position === "catcher") ? "heavy" : "balanced";
  return "balanced";
}

const WCLASS_ORDER = { light: 0, balanced: 1, heavy: 2 };

function scoreWeight(g, input) {
  let cls, measured = false;
  if (g.weightG != null) {
    measured = true;
    cls = g.weightG < 580 ? "light" : g.weightG <= 630 ? "balanced" : "heavy";
  } else {
    cls = proxyWeightClass(g);
  }
  let target = ["light", "balanced", "heavy"].includes(input.weightPref) ? input.weightPref
    : input.defenseFocus === "quickThrow" ? "light"
      : input.defenseFocus === "secureCatch" ? "heavy" : "balanced";
  const d = Math.abs(WCLASS_ORDER[cls] - WCLASS_ORDER[target]);
  let base = [100, 72, 45][d];
  const score = measured ? base : Math.min(base, 85);
  const clsKo = { light: "가벼움", balanced: "보통", heavy: "묵직" }[cls];
  const reason = measured
    ? `실측 ${g.weightG}g (${clsKo})`
    : `무게 추정 ${clsKo} (포지션·사이즈 기반)`;
  return { score, reason, measured, weightClass: cls };
}

function scoreSize(g, input) {
  if (g.position === "first_base" || g.position === "catcher") {
    return { score: 85, reason: "미트 규격 — 포지션 일치" };
  }
  if (g.sizeInch == null) return { score: 60, reason: "사이즈 번호만 표기 → 중립" };
  const ideal = idealSize(input);
  if (ideal == null) return { score: 60, reason: "사이즈 기준 없음" };
  const diff = Math.abs(g.sizeInch - ideal);
  const score = Math.max(0, Math.round(100 - diff * 80));
  return { score, reason: `${g.sizeInch}" (권장 ${ideal}")` };
}

function scorePocket(g, input) {
  let target = ["shallow", "regular", "deep"].includes(input.pocketPref) ? input.pocketPref
    : input.defenseFocus === "quickThrow" ? "shallow"
      : input.defenseFocus === "secureCatch" ? "deep" : "regular";
  if (g.pocketDepth == null) return { score: 60, reason: "포켓 깊이 미상 → 중립" };
  const order = { shallow: 0, regular: 1, deep: 2 };
  const d = Math.abs(order[g.pocketDepth] - order[target]);
  const score = [100, 70, 40][d];
  return { score, reason: `${POCKET_LABEL[g.pocketDepth]} 포켓 (선호: ${POCKET_LABEL[target]})` };
}

function scoreBudget(g, input) {
  const m = input.budget && input.budget.max;
  const p = toKRW(g.price);
  if (m == null) return { score: 80, reason: "예산 무제한" };
  if (p == null) return { score: 60, reason: "가격 미확인" };
  const mKRW = (input.budget.currency && FX_TO_KRW[input.budget.currency])
    ? m * FX_TO_KRW[input.budget.currency] : m;
  if (p <= mKRW) return { score: 100, reason: `예산 내 (${formatPrice(g.price)})` };
  const over = (p - mKRW) / (mKRW * 0.2);
  const score = Math.max(60, Math.round(100 - over * 40));
  return { score, reason: `예산 초과 (${formatPrice(g.price)})` };
}

function scoreColor(g, input) {
  const m = colorMatch(input.colorPref, g.colors);
  if (m === null) return { score: 70, reason: "색상 무관" };
  if (m) return { score: 100, reason: "선호 색상 일치" };
  return { score: 50, reason: "선호 색상과 다름" };
}

// ───────────────────────── 파이프라인 ─────────────────────────

function passesHardFilters(g, input) {
  if (g.position !== input.position) return false;
  if (!g.throwingHands || !g.throwingHands.includes(input.throwingHand)) return false;
  // 예산 하드: max*1.2 초과 제외
  if (input.budget && input.budget.max != null) {
    const p = toKRW(g.price);
    const mKRW = (FX_TO_KRW[input.budget.currency] || 1) * input.budget.max;
    if (p != null && p > mKRW * 1.2) return false;
  }
  return true;
}

function isSoftballSuspect(g) {
  return (g._uncertain || []).some(u => u.includes("軟式") || u.includes("연식"));
}

function scoreGlove(g, input, crossMarket) {
  const parts = {
    leatherLineFit: scoreLeatherLine(g, input),
    patternFit: scorePattern(g, input),
    webFit: scoreWeb(g, input),
    weightFit: scoreWeight(g, input),
    sizeFit: scoreSize(g, input),
    pocketFit: scorePocket(g, input),
    budgetFit: scoreBudget(g, input),
    colorFit: scoreColor(g, input),
  };
  let total = 0;
  for (const k in WEIGHTS) total += parts[k].score * WEIGHTS[k];
  let score = Math.round(total);
  const flags = [];
  if (crossMarket) flags.push("타시장");
  if (isSoftballSuspect(g)) { flags.push("연식 의심"); score -= 6; }
  if ((g._uncertain || []).length) flags.push(`미상 ${g._uncertain.length}개`);
  return {
    glove: g, score, crossMarket,
    reasons: {
      leatherLine: parts.leatherLineFit.reason,
      pattern: parts.patternFit.reason,
      web: parts.webFit.reason,
      weight: parts.weightFit.reason,
      size: parts.sizeFit.reason,
      pocket: parts.pocketFit.reason,
      budget: parts.budgetFit.reason,
      color: parts.colorFit.reason,
    },
    parts, flags,
  };
}

function recommend(input) {
  const all = DB.gloves;
  let pool = all.filter(g => passesHardFilters(g, input));
  let crossMarketIds = new Set();
  const same = pool.filter(g => g.market === input.market);
  let candidates;
  if (same.length >= 3) {
    candidates = same;
  } else {
    candidates = pool; // 타시장 합류
    pool.forEach(g => { if (g.market !== input.market) crossMarketIds.add(g.id); });
  }

  const scored = candidates.map(g => scoreGlove(g, input, crossMarketIds.has(g.id)));
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const off = (x) => x.glove.source === "official" ? 0 : 1;
    if (off(a) !== off(b)) return off(a) - off(b);
    const unc = (x) => (x.glove._uncertain || []).length;
    if (unc(a) !== unc(b)) return unc(a) - unc(b);
    return (toKRW(b.glove.price) || 0) - (toKRW(a.glove.price) || 0);
  });

  // 다양성 있는 대안 선택
  const ranked = [];
  if (scored.length) {
    ranked.push(scored[0]);
    const primary = scored[0].glove;
    for (let i = 1; i < scored.length && ranked.length < 3; i++) {
      const g = scored[i].glove;
      const distinct =
        g.pocketDepth !== primary.pocketDepth ||
        g.line !== primary.line ||
        Math.abs((toKRW(g.price) || 0) - (toKRW(primary.price) || 0)) > 50000 ||
        (g.sizeInch || 0) !== (primary.sizeInch || 0);
      if (distinct || scored.length <= 3) ranked.push(scored[i]);
    }
  }

  const warnings = [];
  if (crossMarketIds.size > 0)
    warnings.push(`${MARKET_LABEL[input.market]} 후보가 적어 타 시장 모델을 환율 환산해 함께 비교합니다.`);
  if (scored.length === 0)
    warnings.push("조건에 맞는 후보가 없습니다. 포지션·예산·던지는 손을 조정해 보세요.");
  if (ranked.some(r => isSoftballSuspect(r.glove)))
    warnings.push("일부 후보는 연식(軟式) 사용 가능성이 있어 확인이 필요합니다.");

  return {
    ranked,
    primary: ranked[0] || null,
    alternatives: ranked.slice(1),
    warnings,
    totalCandidates: scored.length,
  };
}
