const state = {
  data: null,
  selectedProduct: "auto-parts",
  origin: "Toronto",
  destination: "Chicago",
  scenario: {
    extraBorderMinutes: 0,
    fuelShock: 0,
    weatherSeverity: 0,
    tariffShock: 0,
    fxShock: 0,
  },
};

const $ = (id) => document.getElementById(id);

const controls = {
  origin: $("originInput"),
  destination: $("destinationInput"),
  product: $("productSelect"),
  border: $("borderSlider"),
  fuel: $("fuelSlider"),
  weather: $("weatherSlider"),
  tariff: $("tariffSlider"),
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function riskClass(score) {
  if (score >= 70) return "high";
  if (score >= 50) return "mid";
  return "";
}

function fmtMoney(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function fmtUpdated(iso) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

async function loadData() {
  $("feedStatus").textContent = "Updating";
  const qs = new URLSearchParams({
    productId: state.selectedProduct,
    origin: state.origin,
    destination: state.destination,
    ...state.scenario,
  });
  const res = await fetch(`/api/command-center?${qs}`);
  state.data = await res.json();
  render();
}

function render() {
  const data = state.data;
  if (!data) return;
  $("feedStatus").textContent = "Route data loaded";
  $("updatedSignal").textContent = `Updated at ${fmtUpdated(data.generatedAt)}`;
  renderProductOptions(data.products);
  renderSelectedRoute(data.selectedRoute);
  renderMetrics(data.metrics);
  renderRoutes(data.routes);
  renderCrossings(data.crossings);
  renderVessels(data.vessels);
  renderTrade(data);
  renderAlerts(data.alerts);
  renderRoadblocks(data.roadblocks);
  drawFactorChart(data.routes[0]);
}

function renderProductOptions(products) {
  if (controls.product.options.length) return;
  controls.product.innerHTML = products.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
  controls.product.value = state.selectedProduct;
}

function renderSelectedRoute(route) {
  $("selectedRoute").innerHTML = `
    <div>
      <span>Source</span>
      <strong>${escapeHtml(route.origin.name)}, ${escapeHtml(route.origin.country)}</strong>
      <small>${escapeHtml(route.origin.confidence)}</small>
    </div>
    <div>
      <span>Destination</span>
      <strong>${escapeHtml(route.destination.name)}, ${escapeHtml(route.destination.country)}</strong>
      <small>${escapeHtml(route.destination.confidence)}</small>
    </div>
    <div>
      <span>Product</span>
      <strong>${escapeHtml(route.product.name)}</strong>
      <small>Direct distance ${route.directMiles} mi</small>
    </div>
  `;
}

function renderMetrics(metrics) {
  $("metrics").innerHTML = [
    ["Selected lane", metrics.selectedLane, `Primary crossing: ${metrics.primaryCrossing}`],
    ["Route risk", `${metrics.primaryRiskScore}/100`, "Current selected-route score"],
    ["Estimated delay", `${metrics.primaryDelayHours} hrs`, "Weather, border, and port impact"],
    ["Cost impact", fmtMoney(metrics.primaryCostImpact), "Modeled freight disruption cost"],
    ["Weather alerts", metrics.activeWeatherAlerts, "NOAA active alerts considered"],
    ["Recommended option", metrics.recommendedAlternative, "Lowest-risk analyzed crossing"],
  ].map(([label, value, detail]) => `
    <div class="metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <span>${escapeHtml(detail)}</span>
    </div>
  `).join("");
}

function renderRoutes(routes) {
  $("routeList").innerHTML = routes.map((route) => `
    <article class="route-card">
      <div class="row-top">
        <div>
          <strong>${escapeHtml(route.name)}</strong>
          <p class="subtle">${escapeHtml(route.product)} via ${escapeHtml(route.crossingName)}</p>
        </div>
        <div class="risk ${riskClass(route.score)}">${route.score}</div>
      </div>
      <div class="row-top subtle">
        <span>Distance: ${route.miles} mi</span>
        <span>Delay: ${route.delayHours} hrs</span>
        <span>Impact: ${fmtMoney(route.estimatedCost)}</span>
        <span>Transit: ${route.normalHours} hrs</span>
      </div>
      <div class="bars" aria-label="risk factor bars">
        ${Object.values(route.factors).map((v) => `<span style="height:${Math.max(8, v)}%"></span>`).join("")}
      </div>
      <p class="subtle">${escapeHtml(route.explanation)}</p>
    </article>
  `).join("");
}

function renderCrossings(crossings) {
  $("crossingList").innerHTML = crossings.map((c) => `
    <div class="list-row">
      <div class="row-top">
        <strong>${escapeHtml(c.name)}</strong>
        <span class="risk ${riskClass(c.risk)}">${c.waitMinutes}m</span>
      </div>
      <p class="subtle">${escapeHtml(c.region)} - ${escapeHtml(c.laneStatus)} - trend ${c.trend > 0 ? "+" : ""}${c.trend} min</p>
    </div>
  `).join("");
}

function renderVessels(vessels) {
  $("vesselList").innerHTML = vessels.map((v) => `
    <div class="list-row">
      <div class="row-top">
        <strong>${escapeHtml(v.name)}</strong>
        <span class="risk ${riskClass(v.risk)}">${v.risk}</span>
      </div>
      <p class="subtle">${escapeHtml(v.type)} - ${escapeHtml(v.company)} - ${escapeHtml(v.confidence)}</p>
      <p class="subtle">${v.speed} knots to ${escapeHtml(v.destination)}, ETA ${v.etaHours} hrs</p>
    </div>
  `).join("");
}

function renderTrade(data) {
  const product = data.products.find((p) => p.id === state.selectedProduct) ?? data.products[0];
  $("tradeList").innerHTML = `
    <div class="list-row">
      <div class="row-top">
        <strong>${escapeHtml(product.name)}</strong>
        <span class="risk ${riskClass(product.dependency)}">${product.dependency}</span>
      </div>
      <p class="subtle">HS ${escapeHtml(product.hs)} - ${fmtMoney(product.monthlyValue * 1000000)} monthly modeled flow - ${product.mom > 0 ? "+" : ""}${product.mom}% MoM</p>
      <p class="subtle">Top partners: ${escapeHtml(product.partners.join(", "))}</p>
    </div>
    ${data.trade.slice(0, 5).map((row) => `
      <div class="list-row">
        <strong>${escapeHtml(row.product)}</strong>
        <p class="subtle">${escapeHtml(row.country)} - ${fmtMoney(row.valueUsd)}</p>
      </div>
    `).join("")}
  `;
}

function renderAlerts(alerts) {
  $("alertList").innerHTML = alerts.map((alert) => `
    <div class="list-row">
      <div class="row-top">
        <strong>${escapeHtml(alert.event)}</strong>
        <span class="risk ${/severe|extreme/i.test(alert.severity) ? "high" : "mid"}">${escapeHtml(alert.severity)}</span>
      </div>
      <p class="subtle">${escapeHtml(alert.area)}</p>
    </div>
  `).join("");
}

function renderRoadblocks(items) {
  $("roadblocks").innerHTML = items.map((item) => `
    <div class="list-row">
      <strong>${escapeHtml(item)}</strong>
    </div>
  `).join("");
}

function drawFactorChart(route) {
  const canvas = $("factorChart");
  const ctx = canvas.getContext("2d");
  const labels = ["Border", "Weather", "Trade", "Port", "Fuel", "FX"];
  const values = Object.values(route.factors);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#101412";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "16px system-ui";
  ctx.fillStyle = "#eef5ef";
  ctx.fillText(`${route.crossingName}: risk factor breakdown`, 22, 32);
  values.forEach((value, i) => {
    const x = 34 + i * 105;
    const height = value * 2.15;
    const y = 272 - height;
    const color = value >= 70 ? "#f05d5e" : value >= 50 ? "#f5b84b" : "#45d483";
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 54, height);
    ctx.fillStyle = "#9fb0a7";
    ctx.fillText(labels[i], x - 4, 302);
    ctx.fillStyle = "#eef5ef";
    ctx.fillText(Math.round(value), x + 11, y - 8);
  });
}

function syncLabels() {
  $("borderValue").textContent = `${controls.border.value} min`;
  $("fuelValue").textContent = `${controls.fuel.value}%`;
  $("weatherValue").textContent = controls.weather.value;
  $("tariffValue").textContent = `${controls.tariff.value}%`;
}

let timer = null;
function scheduleLoad(delay = 350) {
  clearTimeout(timer);
  timer = setTimeout(loadData, delay);
}

controls.origin.addEventListener("input", () => {
  state.origin = controls.origin.value;
  scheduleLoad(650);
});

controls.destination.addEventListener("input", () => {
  state.destination = controls.destination.value;
  scheduleLoad(650);
});

controls.product.addEventListener("change", () => {
  state.selectedProduct = controls.product.value;
  scheduleLoad();
});

for (const input of [controls.border, controls.fuel, controls.weather, controls.tariff]) {
  input.addEventListener("input", () => {
    state.scenario = {
      extraBorderMinutes: Number(controls.border.value),
      fuelShock: Number(controls.fuel.value),
      weatherSeverity: Number(controls.weather.value),
      tariffShock: Number(controls.tariff.value),
      fxShock: 0,
    };
    syncLabels();
    scheduleLoad();
  });
}

$("refreshButton").addEventListener("click", loadData);
syncLabels();
loadData().catch((error) => {
  $("feedStatus").textContent = "Load failed";
  document.body.insertAdjacentHTML("afterbegin", `<pre>${escapeHtml(error.stack)}</pre>`);
});
