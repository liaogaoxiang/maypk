const report = window.PK_ARENA_DATA;

const state = {
  mode: "net",
  tab: "arenas",
  module: "全部模块",
  query: "",
  focusedArenaId: report.topArenas[0]?.id
};

const money = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY",
  maximumFractionDigits: 0
});
const number = new Intl.NumberFormat("zh-CN");
const compact = new Intl.NumberFormat("zh-CN", {
  notation: "compact",
  maximumFractionDigits: 1
});

const colors = ["#55e6ff", "#ff4fd8", "#ffbc4a", "#43f6a6", "#3a77ff", "#ff5b6e"];

function ratio(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function modeValue(item) {
  if (state.mode === "orders") return item.orders || item.totalOrders || 0;
  if (state.mode === "margin") return item.margin || 0;
  return item.net || item.totalNet || 0;
}

function sideValue(side) {
  if (state.mode === "orders") return side.orders || 0;
  return side.net || 0;
}

function formatMetric(value) {
  if (state.mode === "orders") return `${number.format(value)}单`;
  return money.format(value);
}

function formatNet(value) {
  return money.format(value || 0);
}

function renderMeta() {
  const { month, dateRange, repairedRows } = report.meta;
  document.querySelector("#reportMeta").textContent =
    `${month} | ${dateRange.start} 至 ${dateRange.end} | ${report.summary.arenas}场擂台 | ${report.summary.matchedMembers}/${report.summary.pkMembers}小组匹配 | 修复${repairedRows}条CSV错位`;
  document.querySelector("#syncTime").textContent = `SYNC ${month}`;
}

function renderChampion() {
  const champion = report.champion;
  document.querySelector("#championName").textContent = champion.name;
  document.querySelector("#championLine").textContent =
    `${number.format(champion.orders)}单输出，净收${formatNet(champion.net)}，退款率${ratio(champion.refundRate)}`;
  document.querySelector("#championPower").textContent = champion.battlePower.toFixed(1);
}

function renderKpis() {
  const s = report.summary;
  const cards = [
    ["擂台总数", `${number.format(s.arenas)}场`, `${number.format(s.activeArenas)}场已有5月战绩`, "ARENA"],
    ["PK净收", formatNet(s.net), `总订单${number.format(s.orders)}单`, "FIRE"],
    ["守擂成功", `${number.format(s.defenderWins)}场`, `守擂率${ratio(s.defenderWins / s.arenas)}`, "DEF"],
    ["攻擂翻盘", `${number.format(s.challengerWins)}场`, `攻擂率${ratio(s.challengerWins / s.arenas)}`, "ATK"]
  ];

  document.querySelector("#kpiGrid").innerHTML = cards.map(([label, value, note, mark]) => `
    <article class="kpi-card">
      <div class="kpi-label"><span>${label}</span><span>${mark}</span></div>
      <p class="kpi-value">${value}</p>
      <p class="kpi-note">${note}</p>
    </article>
  `).join("");
}

function featuredArena() {
  const focused = report.arenas.find((arena) => arena.id === state.focusedArenaId);
  if (focused) return focused;
  const list = [...report.topArenas];
  if (state.mode === "orders") return list.sort((a, b) => b.totalOrders - a.totalOrders)[0];
  if (state.mode === "margin") return [...report.arenas].sort((a, b) => b.margin - a.margin)[0];
  return list[0];
}

function renderFeaturedArena() {
  const arena = featuredArena();
  const maxNet = Math.max(...arena.members.map((member) => member.net), 1);

  document.querySelector("#featuredArena").innerHTML = `
    <div class="ring-summary">
      <div class="ring-stat"><strong>${arena.id}</strong><span class="arena-meta">${arena.module}</span></div>
      <div class="ring-stat"><strong>${arena.resultLabel}</strong><span class="arena-meta">胜者 ${arena.winner.name}</span></div>
      <div class="ring-stat"><strong>${formatNet(arena.margin)}</strong><span class="arena-meta">领先分差</span></div>
    </div>
    <div class="versus-row">
      ${arena.members.map((member) => `
        <div class="fighter-card ${member.name === arena.winner.name ? "is-winner" : ""}">
          <div class="fighter-role"><span>${member.role}</span><span>${member.name === arena.winner.name ? "WIN" : "PK"}</span></div>
          <strong class="fighter-name">${member.name}</strong>
          <div class="fighter-score">${member.battlePower.toFixed(1)}</div>
          <div class="fighter-meta">N2 ${member.n2Manager} · 净收${formatNet(member.net)} · ${number.format(member.orders)}单</div>
          <div class="meter"><span style="--w:${Math.max(member.net / maxNet * 100, 2)}%"></span></div>
        </div>
      `).join("")}
    </div>
  `;
}

function renderPlayerRankList() {
  const rows = report.memberRank.slice(0, 12);
  const max = Math.max(...rows.map((item) => item.net), 1);
  document.querySelector("#playerRankList").innerHTML = rows.map((item, index) => `
    <div class="rank-row">
      <span class="rank-index">${String(index + 1).padStart(2, "0")}</span>
      <div>
        <strong class="rank-name">${item.name}</strong>
        <div class="rank-meta">${number.format(item.orders)}单 · 战力${item.battlePower.toFixed(1)} · ${formatNet(item.net)}</div>
      </div>
      <strong class="rank-value">${index === 0 ? "KING" : formatNet(item.net)}</strong>
      <div class="meter rank-meter"><span style="--w:${Math.max(item.net / max * 100, 2)}%"></span></div>
    </div>
  `).join("");
}

function renderBattleSplit() {
  const s = report.summary;
  const defenseRatio = s.defenderWins / s.arenas;
  document.querySelector("#battleSplit").innerHTML = `
    <div class="split-orb" style="--defense:${defenseRatio * 100}%"><span>${ratio(defenseRatio)}</span></div>
    <div class="split-copy">
      <div class="split-row"><strong>守擂成功</strong><span>${number.format(s.defenderWins)}场</span></div>
      <div class="split-row"><strong>攻擂成功</strong><span>${number.format(s.challengerWins)}场</span></div>
      <div class="split-row"><strong>零战绩小组</strong><span>${number.format(s.missingMembers)}个</span></div>
    </div>
  `;

  const max = Math.max(...report.moduleRank.map((item) => item.net), 1);
  document.querySelector("#moduleStatus").innerHTML = report.moduleRank.map((item) => `
    <div class="module-row">
      <div class="module-line"><strong>${item.name}</strong><span class="bar-meta">${formatNet(item.net)}</span></div>
      <div class="bar-meta">${item.arenas}场 · 守擂${item.defenderWins} · 攻擂${item.challengerWins}</div>
      <div class="meter"><span style="--w:${Math.max(item.net / max * 100, 2)}%"></span></div>
    </div>
  `).join("");
}

function currentRows() {
  if (state.tab === "members") return report.memberRank;
  if (state.tab === "modules") return report.moduleRank;
  if (state.tab === "commanders") return report.commanderRank;
  return report.topArenas;
}

function rowName(item) {
  if (state.tab === "arenas") return `${item.id} ${item.matchName}`;
  return item.name;
}

function rowMeta(item) {
  if (state.tab === "arenas") {
    return `${item.resultLabel} · 胜者${item.winner.name} · ${item.totalOrders}单`;
  }
  if (state.tab === "modules") {
    return `${item.arenas}场 · 守擂${item.defenderWins} · 攻擂${item.challengerWins}`;
  }
  if (state.tab === "commanders") {
    return `${item.arenas}场 · ${number.format(item.orders)}单`;
  }
  return `${number.format(item.orders)}单 · 退款率${ratio(item.refundRate)}`;
}

function renderRanks() {
  const titleMap = {
    arenas: "擂台净收榜",
    members: "个人战力榜",
    modules: "阵营火力榜",
    commanders: "N2战队榜"
  };
  const rows = currentRows();
  const max = Math.max(...rows.map(modeValue), 1);
  document.querySelector("#rankTitle").textContent = titleMap[state.tab];
  document.querySelector("#rankScope").textContent = state.tab === "members" ? "Top 30" : "Top 10";
  document.querySelector("#rankList").innerHTML = rows.map((item, index) => {
    const value = modeValue(item);
    return `
      <div class="rank-row">
        <span class="rank-index">${String(index + 1).padStart(2, "0")}</span>
        <div>
          <strong class="rank-name">${rowName(item)}</strong>
          <div class="rank-meta">${rowMeta(item)}</div>
        </div>
        <strong class="rank-value">${formatMetric(value)}</strong>
        <div class="meter rank-meter"><span style="--w:${Math.max(value / max * 100, 2)}%"></span></div>
      </div>
    `;
  }).join("");
}

function renderDailyChart() {
  const data = report.daily;
  const values = data.map((item) => item.net);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const width = 760;
  const height = 250;
  const pad = { top: 18, right: 18, bottom: 32, left: 54 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const span = max - min || 1;
  const points = data.map((item, index) => {
    const x = pad.left + (index / (data.length - 1 || 1)) * innerW;
    const y = pad.top + innerH - ((item.net - min) / span) * innerH;
    return { ...item, x, y };
  });
  const path = points.map((point, index) => `${index ? "L" : "M"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const area = `${path} L ${points.at(-1).x.toFixed(2)} ${pad.top + innerH} L ${points[0].x.toFixed(2)} ${pad.top + innerH} Z`;
  const peak = points.reduce((best, item) => item.net > best.net ? item : best, points[0]);

  document.querySelector("#trendPeak").textContent = `${peak.date.slice(5)} 峰值 ${compact.format(peak.net)}`;
  document.querySelector("#dailyChart").innerHTML = `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="fireArea" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#55e6ff" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#ff4fd8" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <line x1="${pad.left}" y1="${pad.top + innerH}" x2="${width - pad.right}" y2="${pad.top + innerH}" stroke="rgba(102,224,255,.22)" />
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + innerH}" stroke="rgba(102,224,255,.22)" />
      <path d="${area}" fill="url(#fireArea)" />
      <path d="${path}" fill="none" stroke="#55e6ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      ${points.map((point, index) => index % 5 === 0 || index === points.length - 1 ? `<text class="axis-label" x="${point.x}" y="${height - 10}" text-anchor="middle">${point.date.slice(8)}</text>` : "").join("")}
      <text class="axis-label" x="2" y="${pad.top + 8}">${compact.format(max)}</text>
      <text class="axis-label" x="2" y="${pad.top + innerH}">${compact.format(min)}</text>
      ${points.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="${point.date === peak.date ? 6 : 3.5}" fill="${point.date === peak.date ? "#ffbc4a" : "#55e6ff"}" />`).join("")}
    </svg>
  `;
}

function renderSubjects() {
  const max = Math.max(...report.subjects.map((item) => item.net), 1);
  document.querySelector("#subjectBars").innerHTML = report.subjects.map((item, index) => `
    <div class="bar-item">
      <div class="bar-line"><strong>${item.name}</strong><span class="bar-meta">${formatNet(item.net)}</span></div>
      <div class="bar-track"><span style="--w:${Math.max(item.net / max * 100, 2)}%; --bar-color:${colors[index % colors.length]}"></span></div>
      <div class="bar-meta">${number.format(item.orders)}单 · 占全场${ratio(item.net / report.summary.net)}</div>
    </div>
  `).join("");
}

function setupFilters() {
  const select = document.querySelector("#moduleFilter");
  const modules = ["全部模块", ...report.moduleRank.map((item) => item.name)];
  select.innerHTML = modules.map((item) => `<option value="${item}">${item}</option>`).join("");
  select.addEventListener("change", () => {
    state.module = select.value;
    renderArenaCards();
  });
  document.querySelector("#searchInput").addEventListener("input", (event) => {
    state.query = event.target.value.trim().toLowerCase();
    renderArenaCards();
  });
}

function renderArenaCards() {
  const query = state.query;
  const rows = report.arenas
    .filter((arena) => state.module === "全部模块" || arena.module === state.module)
    .filter((arena) => {
      if (!query) return true;
      return `${arena.matchName} ${arena.id} ${arena.winner.name} ${arena.members.map((member) => member.name).join(" ")}`.toLowerCase().includes(query);
    })
    .sort((a, b) => modeValue(b) - modeValue(a));

  document.querySelector("#arenaCards").innerHTML = rows.map((arena) => {
    const defender = arena.defender;
    const challenger = arena.challengerSide;
    const defenseValue = sideValue(defender);
    const attackValue = sideValue(challenger);
    const totalValue = defenseValue + attackValue || 1;
    const defenseWidth = Math.max(defenseValue / totalValue * 100, defenseValue ? 8 : 2);
    const attackWidth = Math.max(attackValue / totalValue * 100, attackValue ? 8 : 2);
    const attackMembers = arena.members.filter((member) => member.name !== defender.name);
    return `
      <button type="button" class="duel-card ${arena.id === state.focusedArenaId ? "is-selected" : ""}" data-arena-id="${arena.id}">
        <div class="duel-head">
          <span class="arena-name">${arena.id} · 原${arena.groupNo}组</span>
          <span class="result-tag ${arena.defenderWon ? "" : "attack"}">${arena.resultLabel}</span>
        </div>
        <div class="duel-row">
          <div class="duel-side defense ${arena.defenderWon ? "is-winner" : ""}">
            <span class="duel-label">守擂方 · N2 ${defender.n2Manager}</span>
            <strong>${defender.name}</strong>
            <small>${formatNet(defender.net)} · ${number.format(defender.orders)}单</small>
          </div>
          <div class="duel-versus">
            <div class="duel-score">
              <span>${state.mode === "orders" ? `${number.format(defenseValue)}单` : formatNet(defenseValue)}</span>
              <b>VS</b>
              <span>${state.mode === "orders" ? `${number.format(attackValue)}单` : formatNet(attackValue)}</span>
            </div>
            <div class="versus-meter" style="--def:${defenseWidth}%; --atk:${attackWidth}%">
              <span class="defense-bar"></span>
              <span class="attack-bar"></span>
            </div>
            <div class="duel-subline">${arena.module} · 领先${formatNet(arena.margin)}</div>
          </div>
          <div class="duel-side attack ${!arena.defenderWon ? "is-winner" : ""}">
            <span class="duel-label">攻擂方 · N2 ${challenger.n2Manager}</span>
            <strong>${challenger.name}</strong>
            <small>${formatNet(challenger.net)} · ${number.format(challenger.orders)}单</small>
          </div>
        </div>
        <div class="arena-members">
          ${attackMembers.map((member) => `<span class="member-pill ${member.name === arena.winner.name ? "win" : ""}">${member.name} · N2 ${member.n2Manager}</span>`).join("")}
        </div>
      </button>
    `;
  }).join("");

  document.querySelectorAll("[data-arena-id]").forEach((card) => {
    card.addEventListener("click", () => {
      state.focusedArenaId = card.dataset.arenaId;
      renderFeaturedArena();
      renderArenaCards();
      document.querySelector(".main-ring")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function setupInteractions() {
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((item) => item.classList.toggle("is-active", item === button));
      state.focusedArenaId = null;
      renderFeaturedArena();
      renderRanks();
      renderArenaCards();
    });
  });

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      state.tab = button.dataset.tab;
      document.querySelectorAll("[data-tab]").forEach((item) => item.classList.toggle("is-active", item === button));
      renderRanks();
    });
  });
}

function drawArenaCanvas() {
  const canvas = document.querySelector("#arenaCanvas");
  const ctx = canvas.getContext("2d");

  function resize() {
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.floor(window.innerWidth * scale);
    canvas.height = Math.floor(window.innerHeight * scale);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw();
  }

  function draw() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h * 0.38);
    ctx.rotate(-0.09);
    for (let i = 0; i < 8; i += 1) {
      const radius = 90 + i * 38;
      ctx.strokeStyle = `rgba(85, 230, 255, ${0.18 - i * 0.014})`;
      ctx.lineWidth = i % 2 ? 1 : 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.72, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    for (let i = 0; i < 18; i += 1) {
      const x = (i * 97) % (w + 160) - 80;
      const y = 80 + (i % 9) * 72;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(255,79,216,.18)" : "rgba(85,230,255,.15)";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 48, y - 22);
      ctx.stroke();
    }
  }

  window.addEventListener("resize", resize);
  resize();
}

function renderAll() {
  renderMeta();
  renderChampion();
  renderKpis();
  renderPlayerRankList();
  renderFeaturedArena();
  renderBattleSplit();
  renderRanks();
  renderDailyChart();
  renderSubjects();
  setupFilters();
  renderArenaCards();
  document.querySelector("#dataNotes").textContent =
    `数据说明：本版按《工作簿14.xlsx》的PK分组生成擂台赛，成员名匹配CSV中的“小组长_来自人员架构表”；未归属明细${number.format(report.summary.unassignedRows)}条计入总盘，但不计入具体擂台。`;
}

setupInteractions();
renderAll();
drawArenaCanvas();
