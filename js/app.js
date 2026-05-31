// UI 컨트롤러
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const state = {
    market: "KR", throwingHand: "RH", handLengthMm: 185,
    position: "infield", infieldSub: "SS",
    catchStyle: "oneHand", defenseFocus: "balanced",
    pocketPref: "any", leatherFeel: "any", weightPref: "any", patternPref: "",
    colorPref: [], experience: "intermediate",
    budget: { currency: "KRW", max: null },
  };

  let lastResult = null;
  let wizStep = 0;
  const compareSet = new Set();

  // ───────── 내비게이션 ─────────
  function navigate(view) {
    $$(".view").forEach(v => v.classList.add("hidden"));
    $("#view-" + view).classList.remove("hidden");
    $$(".mainnav button").forEach(b => b.classList.toggle("active", b.dataset.nav === view));
    window.scrollTo(0, 0);
    if (view === "catalog") renderCatalog();
    if (view === "terms") renderTerms();
    if (view === "saved") renderSaved();
    if (view === "wizard") { wizStep = 0; renderWizard(); }
  }
  document.addEventListener("click", e => {
    const nav = e.target.closest("[data-nav]");
    if (nav) { navigate(nav.dataset.nav); }
  });

  // ───────── 옵션 칩 헬퍼 ─────────
  function chips(field, opts, multi) {
    return `<div class="opt-row" data-group="${field}" data-multi="${multi ? 1 : 0}">` +
      opts.map(o => {
        const sel = multi ? state[field].includes(o.v) : state[field] === o.v;
        return `<button class="opt ${sel ? "sel" : ""}" data-field="${field}" data-value="${o.v}">${o.t}</button>`;
      }).join("") + `</div>`;
  }

  // ───────── 마법사 ─────────
  const steps = [
    {
      title: "1. 신체 & 던지는 손", hint: "글러브 착용 방향과 사이즈 보정에 사용됩니다.",
      render: () => `
        <div class="field"><label>던지는 손 <span class="sub">(우투=좌수용 글러브)</span></label>
          ${chips("throwingHand", [{ v: "RH", t: "우투 (RH)" }, { v: "LH", t: "좌투 (LH)" }])}</div>
        <div class="field"><label>손 길이 <span class="sub">손목 주름~중지 끝 (mm)</span>
          <span class="tlink" data-term="handlength">측정법?</span></label>
          <input type="number" id="in-hand" min="140" max="230" value="${state.handLengthMm}" /> mm</div>
        <div class="field"><label>기준 시장 <span class="sub">(가격/라인업)</span></label>
          ${chips("market", [{ v: "KR", t: "한국" }, { v: "US", t: "미국" }, { v: "JP", t: "일본" }])}</div>`,
    },
    {
      title: "2. 포지션", hint: "글러브 종류·사이즈 범위·적합 웹의 1차 기준입니다.",
      render: () => `
        <div class="field"><label>포지션</label>
          ${chips("position", [
        { v: "infield", t: "내야수" }, { v: "pitcher", t: "투수" },
        { v: "outfield", t: "외야수" }, { v: "first_base", t: "1루(미트)" }, { v: "catcher", t: "포수(미트)" }])}</div>
        ${state.position === "infield" ? `<div class="field"><label>내야 세부</label>
          ${chips("infieldSub", [{ v: "2B", t: "2루" }, { v: "SS", t: "유격" }, { v: "3B", t: "3루" }, { v: "any", t: "무관" }])}</div>` : ""}`,
    },
    {
      title: "3. 플레이 스타일", hint: "형태(型)·웹·무게·포켓 가중치에 반영됩니다.",
      render: () => `
        <div class="field"><label>포구 방식</label>
          ${chips("catchStyle", [{ v: "oneHand", t: "원핸드" }, { v: "twoHand", t: "투핸드" }])}</div>
        <div class="field"><label>수비 지향</label>
          ${chips("defenseFocus", [
        { v: "quickThrow", t: "빠른 송구" }, { v: "secureCatch", t: "안정 포구" }, { v: "balanced", t: "균형" }])}</div>`,
    },
    {
      title: "4. 취향", hint: "비워두면 스타일·포지션으로 자동 유도합니다.",
      render: () => `
        <div class="field"><label>무게감 <span class="tlink" data-term="kip">가죽별 무게?</span></label>
          ${chips("weightPref", [{ v: "light", t: "가벼움" }, { v: "balanced", t: "보통" }, { v: "heavy", t: "묵직" }, { v: "any", t: "무관" }])}</div>
        <div class="field"><label>가죽 느낌 <span class="tlink" data-term="steerhide">가죽 종류?</span></label>
          ${chips("leatherFeel", [{ v: "soft", t: "부드럽게(킵)" }, { v: "hard", t: "단단하게(스테어)" }, { v: "any", t: "무관" }])}</div>
        <div class="field"><label>포켓 깊이 <span class="tlink" data-term="pocket">?</span></label>
          ${chips("pocketPref", [{ v: "shallow", t: "얕음" }, { v: "regular", t: "보통" }, { v: "deep", t: "깊음" }, { v: "any", t: "무관" }])}</div>
        <div class="field"><label>형태/선수형 키워드 <span class="sub">선택 (예: 올라운드, 깊은, 西川龍馬)</span>
          <span class="tlink" data-term="pattern">?</span></label>
          <input type="text" id="in-pattern" placeholder="비워도 됨" value="${state.patternPref}" /></div>
        <div class="field"><label>선호 색상 <span class="sub">(복수 선택)</span></label>
          ${chips("colorPref", [
        { v: "black", t: "블랙" }, { v: "tan", t: "탄/블론드" }, { v: "orange", t: "오렌지" },
        { v: "green", t: "그린" }, { v: "blue", t: "블루" }, { v: "brown", t: "브라운" }], true)}</div>`,
    },
    {
      title: "5. 조건", hint: "연차와 예산으로 라인·후보를 보정합니다.",
      render: () => `
        <div class="field"><label>사용 연차 <span class="tlink" data-term="line">라인 차이?</span></label>
          ${chips("experience", [{ v: "beginner", t: "입문" }, { v: "intermediate", t: "중급" }, { v: "advanced", t: "상급" }])}</div>
        <div class="field"><label>예산 상한 <span class="sub">(${state.budget.currency}, 비우면 무제한)</span></label>
          <input type="number" id="in-budget" min="0" step="10000" value="${state.budget.max ?? ""}" placeholder="예: 800000" /></div>`,
    },
  ];

  function renderWizard() {
    const s = steps[wizStep];
    $("#wiz-steps").innerHTML = `<div class="wiz-step"><h2>${s.title}</h2><p class="step-hint">${s.hint}</p>${s.render()}</div>`;
    $("#wiz-bar").style.width = ((wizStep + 1) / steps.length * 100) + "%";
    $("#wiz-steplabel").textContent = `${wizStep + 1} / ${steps.length}`;
    $("#wiz-prev").style.visibility = wizStep === 0 ? "hidden" : "visible";
    $("#wiz-next").textContent = wizStep === steps.length - 1 ? "추천 보기 →" : "다음 →";
  }

  // 마법사 입력 핸들러
  $("#wiz-steps").addEventListener("click", e => {
    const opt = e.target.closest(".opt");
    if (opt) {
      const f = opt.dataset.field, v = opt.dataset.value;
      const multi = opt.parentElement.dataset.multi === "1";
      if (multi) {
        const i = state[f].indexOf(v);
        if (i >= 0) state[f].splice(i, 1); else state[f].push(v);
        opt.classList.toggle("sel");
      } else {
        state[f] = v;
        $$(`.opt[data-field="${f}"]`).forEach(b => b.classList.toggle("sel", b === opt));
        if (f === "position") renderWizard(); // 내야 세부 토글
      }
      return;
    }
    const tl = e.target.closest(".tlink");
    if (tl) openTermPanel(tl.dataset.term);
  });
  $("#wiz-steps").addEventListener("input", e => {
    if (e.target.id === "in-hand") state.handLengthMm = parseInt(e.target.value) || 185;
    if (e.target.id === "in-pattern") state.patternPref = e.target.value;
    if (e.target.id === "in-budget") {
      const v = e.target.value.trim();
      state.budget.max = v === "" ? null : (parseInt(v) || null);
    }
  });

  $("#wiz-prev").onclick = () => { if (wizStep > 0) { wizStep--; renderWizard(); } };
  $("#wiz-next").onclick = () => {
    if (wizStep < steps.length - 1) { wizStep++; renderWizard(); }
    else runRecommend();
  };

  // ───────── 추천 실행 & 렌더 ─────────
  function runRecommend() {
    lastResult = recommend(state);
    renderResult();
    navigate("result");
  }

  function specChips(g, flags) {
    const c = [];
    c.push(`<span class="chip">${POSITION_LABEL[g.position]}</span>`);
    c.push(`<span class="chip">${g.sizeInch ? g.sizeInch + '"' : (g.sizeNote || "사이즈 표기")}</span>`);
    if (g.web) c.push(`<span class="chip" data-term="web">웹 ${g.web}</span>`);
    if (g.pocketDepth) c.push(`<span class="chip" data-term="pocket">포켓 ${POCKET_LABEL[g.pocketDepth]}</span>`);
    if (g.leather && g.leather.type) c.push(`<span class="chip" data-term="${g.leather.type}">${g.leather.type === "kip" ? "킵" : "스테어하이드"}</span>`);
    if (g.weightG) c.push(`<span class="chip">실측 ${g.weightG}g</span>`);
    c.push(`<span class="chip">${MARKET_LABEL[g.market]} · ${g.line}</span>`);
    c.push(`<span class="chip">${formatPrice(g.price)}</span>`);
    (flags || []).forEach(f => c.push(`<span class="chip flag">${f}</span>`));
    return c.join("");
  }

  function reasonRows(r) {
    const map = [
      ["가죽", r.reasons.leatherLine], ["형태", r.reasons.pattern],
      ["웹", r.reasons.web], ["무게", r.reasons.weight],
      ["사이즈", r.reasons.size], ["포켓", r.reasons.pocket],
      ["예산", r.reasons.budget], ["색상", r.reasons.color],
    ];
    return map.map(([k, v]) => `<div class="reason-row"><b>${k}</b><span>${v}</span></div>`).join("");
  }

  function recCard(r, rank) {
    const g = r.glove;
    const isPrimary = rank === 0;
    return `<div class="rec-card ${isPrimary ? "primary" : ""}">
      <div class="rec-top">
        <div>
          <span class="rec-rank ${isPrimary ? "" : "alt"}">${isPrimary ? "1순위 추천" : "대안 " + rank}</span>
          <h3 style="margin:8px 0 0">${g.name}</h3>
        </div>
        <div class="score-badge">${r.score}<small>/100</small></div>
      </div>
      <div class="spec-chips">${specChips(g, r.flags)}</div>
      <div class="reasons">${reasonRows(r)}</div>
      <div class="rec-links">
        ${g.productUrl ? `<a href="${g.productUrl}" target="_blank" rel="noopener">제품 페이지 ↗</a>` : `<span class="muted">제품 링크 없음</span>`}
        <a href="#" data-add-compare="${g.id}">카탈로그에서 비교 +</a>
      </div>
    </div>`;
  }

  function renderResult() {
    if (!lastResult || !lastResult.ranked.length) {
      $("#result-cards").innerHTML = `<p class="muted">조건에 맞는 후보가 없습니다. 다시 입력을 눌러 조정해 보세요.</p>`;
    } else {
      $("#result-cards").innerHTML = lastResult.ranked.map((r, i) => recCard(r, i)).join("");
    }
    const warn = $("#result-warning");
    if (lastResult && lastResult.warnings.length) {
      warn.innerHTML = lastResult.warnings.map(w => "⚠ " + w).join("<br>");
      warn.classList.remove("hidden");
    } else warn.classList.add("hidden");
  }

  $("#result-cards").addEventListener("click", e => {
    const chip = e.target.closest("[data-term]");
    if (chip) { openTermPanel(chip.dataset.term); return; }
    const add = e.target.closest("[data-add-compare]");
    if (add) {
      e.preventDefault();
      const id = add.dataset.addCompare;
      if (compareSet.size < 3) compareSet.add(id);
      navigate("catalog");
    }
  });

  $("#res-redo").onclick = () => navigate("wizard");
  $("#res-print").onclick = () => window.print();
  $("#res-save").onclick = saveCurrent;
  $("#res-share").onclick = shareCurrent;

  // ───────── 저장 / 공유 ─────────
  const SAVE_KEY = "gfinder_saved";
  function loadSaved() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || []; } catch { return []; } }
  function writeSaved(arr) { localStorage.setItem(SAVE_KEY, JSON.stringify(arr)); }

  function saveCurrent() {
    if (!lastResult) return;
    const arr = loadSaved();
    const top = lastResult.primary ? lastResult.primary.glove.name : "(후보 없음)";
    arr.unshift({
      id: Date.now(),
      label: `${POSITION_LABEL[state.position]} · ${top}`,
      input: JSON.parse(JSON.stringify(state)),
      ts: new Date().toLocaleString("ko-KR"),
    });
    writeSaved(arr);
    alert("저장했습니다. ‘내 저장함’에서 확인하세요.");
  }

  function encodeState(s) { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))); }
  function decodeState(str) { return JSON.parse(decodeURIComponent(escape(atob(str)))); }

  function shareCurrent() {
    const url = location.origin + location.pathname + "#r=" + encodeState(state);
    navigator.clipboard?.writeText(url).then(
      () => alert("공유 링크를 복사했습니다:\n" + url),
      () => prompt("아래 링크를 복사하세요:", url)
    );
  }

  function renderSaved() {
    const arr = loadSaved();
    const el = $("#saved-list");
    if (!arr.length) { el.innerHTML = `<p class="muted">저장된 결과가 없습니다.</p>`; return; }
    el.innerHTML = arr.map(s => `<div class="scard">
      <div><div>${s.label}</div><div class="meta">${s.ts}</div></div>
      <div>
        <button class="btn-ghost" data-open="${s.id}">열기</button>
        <button class="btn-ghost" data-del="${s.id}">삭제</button>
      </div></div>`).join("");
  }
  $("#saved-list").addEventListener("click", e => {
    const open = e.target.closest("[data-open]");
    const del = e.target.closest("[data-del]");
    if (open) {
      const s = loadSaved().find(x => x.id == open.dataset.open);
      if (s) { Object.assign(state, s.input); runRecommend(); }
    }
    if (del) {
      writeSaved(loadSaved().filter(x => x.id != del.dataset.del));
      renderSaved();
    }
  });

  // ───────── 카탈로그 ─────────
  function renderCatalogFilters() {
    if ($("#catalog-filters").dataset.ready) return;
    $("#catalog-filters").dataset.ready = "1";
    $("#catalog-filters").innerHTML = `
      <label>포지션<select id="f-pos"><option value="">전체</option>
        ${DB.enums.position.map(p => `<option value="${p}">${POSITION_LABEL[p]}</option>`).join("")}</select></label>
      <label>시장<select id="f-mkt"><option value="">전체</option>
        ${DB.enums.market.map(m => `<option value="${m}">${MARKET_LABEL[m]}</option>`).join("")}</select></label>
      <label>라인<select id="f-line"><option value="">전체</option>
        ${DB.enums.line.map(l => `<option value="${l}">${l}</option>`).join("")}</select></label>
      <label>정렬<select id="f-sort">
        <option value="name">이름순</option><option value="priceAsc">가격↑</option><option value="priceDesc">가격↓</option></select></label>`;
    $$("#catalog-filters select").forEach(s => s.onchange = renderCatalog);
  }

  function renderCatalog() {
    renderCatalogFilters();
    const pos = $("#f-pos")?.value, mkt = $("#f-mkt")?.value, line = $("#f-line")?.value, sort = $("#f-sort")?.value;
    let list = DB.gloves.filter(g =>
      (!pos || g.position === pos) && (!mkt || g.market === mkt) && (!line || g.line === line));
    if (sort === "priceAsc") list.sort((a, b) => (toKRW(a.price) || 1e12) - (toKRW(b.price) || 1e12));
    else if (sort === "priceDesc") list.sort((a, b) => (toKRW(b.price) || 0) - (toKRW(a.price) || 0));
    else list.sort((a, b) => a.name.localeCompare(b.name));

    $("#catalog-list").innerHTML = list.map(g => {
      const checked = compareSet.has(g.id) ? "checked" : "";
      const lineCls = g.line === "Mizuno Pro" ? "line-mp" : "line-ps";
      return `<div class="gcard">
        <span class="line-tag ${lineCls}">${g.line}</span>
        <h4>${g.name}</h4>
        <div class="muted">${POSITION_LABEL[g.position]} · ${MARKET_LABEL[g.market]} · ${g.sizeInch ? g.sizeInch + '"' : (g.sizeNote || "")}</div>
        <div class="price">${formatPrice(g.price)}</div>
        <label class="cmp-toggle"><input type="checkbox" data-cmp="${g.id}" ${checked}/> 비교에 추가</label>
      </div>`;
    }).join("") || `<p class="muted">조건에 맞는 모델이 없습니다.</p>`;
    updateCompareBar();
  }

  $("#catalog-list").addEventListener("change", e => {
    const cb = e.target.closest("[data-cmp]");
    if (!cb) return;
    const id = cb.dataset.cmp;
    if (cb.checked) {
      if (compareSet.size >= 3) { cb.checked = false; alert("최대 3개까지 비교할 수 있습니다."); return; }
      compareSet.add(id);
    } else compareSet.delete(id);
    updateCompareBar();
  });

  function updateCompareBar() {
    $("#compare-count").textContent = `비교 ${compareSet.size}개`;
    $("#compare-open").disabled = compareSet.size < 2;
  }
  $("#compare-clear").onclick = () => { compareSet.clear(); renderCatalog(); };
  $("#compare-open").onclick = () => { renderCompare(); navigate("compare"); };

  // ───────── 비교 ─────────
  function renderCompare() {
    const gloves = Array.from(compareSet).map(id => DB.byId[id]).filter(Boolean);
    if (gloves.length < 2) { $("#compare-table").innerHTML = `<p class="muted">2개 이상 선택하세요.</p>`; return; }
    const rows = [
      ["라인", g => g.line],
      ["포지션", g => POSITION_LABEL[g.position]],
      ["사이즈", g => g.sizeInch ? g.sizeInch + '"' : (g.sizeNote || "—")],
      ["형태(型)", g => g.pattern || "—"],
      ["웹", g => g.web || "미상"],
      ["포켓", g => g.pocketDepth ? POCKET_LABEL[g.pocketDepth] : "미상"],
      ["가죽", g => g.leather && g.leather.type ? `${g.leather.type === "kip" ? "킵" : "스테어하이드"} (${g.leather.grade || "-"})` : "미상"],
      ["무게", g => g.weightG ? `실측 ${g.weightG}g` : "미상"],
      ["던지는 손", g => (g.throwingHands || []).join("/")],
      ["가격", g => formatPrice(g.price)],
      ["시장", g => MARKET_LABEL[g.market]],
      ["링크", g => g.productUrl ? `<a href="${g.productUrl}" target="_blank" rel="noopener">↗</a>` : "—"],
    ];
    let html = `<table class="cmp"><thead><tr><th>항목</th>${gloves.map(g => `<th>${g.name}</th>`).join("")}</tr></thead><tbody>`;
    rows.forEach(([label, fn]) => {
      html += `<tr><td class="rowhead">${label}</td>${gloves.map(g => `<td>${fn(g)}</td>`).join("")}</tr>`;
    });
    html += `</tbody></table>`;
    $("#compare-table").innerHTML = html;
  }

  // ───────── 용어 ─────────
  function renderTerms(filter = "") {
    const f = filter.toLowerCase();
    const list = TERMS.filter(t => !f || t.term.toLowerCase().includes(f) || t.body.toLowerCase().includes(f) || t.cat.includes(f));
    $("#terms-list").innerHTML = list.map(t => `<div class="tcard" data-term="${t.key}">
      <div class="cat">${t.cat}</div><h4>${t.term}</h4><p>${t.body}</p></div>`).join("");
  }
  $("#terms-search").addEventListener("input", e => renderTerms(e.target.value));
  $("#terms-list").addEventListener("click", e => {
    const c = e.target.closest("[data-term]");
    if (c) openTermPanel(c.dataset.term);
  });

  function openTermPanel(key) {
    const t = TERMS.find(x => x.key === key);
    if (!t) return;
    $("#term-panel-title").textContent = t.term;
    $("#term-panel-body").textContent = t.body;
    $("#term-panel").classList.remove("hidden");
    $("#overlay").classList.remove("hidden");
  }
  function closeTermPanel() { $("#term-panel").classList.add("hidden"); $("#overlay").classList.add("hidden"); }
  $("#term-panel-close").onclick = closeTermPanel;
  $("#overlay").onclick = closeTermPanel;

  // ───────── 부팅 ─────────
  async function boot() {
    try {
      await loadDB();
      $("#home-count").textContent = `${DB.gloves.length}종 (미즈노 프로 + Pro Select)`;
    } catch (err) {
      $("#home-count").textContent = "데이터 로드 실패 — 로컬 서버로 열어주세요";
      console.error(err);
      alert("gloves.json 로드 실패. file:// 대신 로컬 서버(예: python -m http.server)로 열어주세요.\n" + err.message);
      return;
    }
    // 공유 링크 복원
    const m = location.hash.match(/#r=(.+)$/);
    if (m) {
      try { Object.assign(state, decodeState(m[1])); runRecommend(); return; }
      catch (e) { console.warn("공유 링크 해석 실패", e); }
    }
    navigate("home");
  }
  boot();
})();
