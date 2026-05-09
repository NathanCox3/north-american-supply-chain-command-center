import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");
const port = Number(process.env.PORT || 4188);

const cache = new Map();
const TTL = 8 * 60 * 1000;

const crossings = [
  { id: "windsor-detroit", name: "Windsor-Detroit", lat: 42.31, lon: -83.04, region: "Great Lakes", baseWait: 58 },
  { id: "sarnia-port-huron", name: "Sarnia-Port Huron", lat: 42.99, lon: -82.42, region: "Great Lakes", baseWait: 34 },
  { id: "fort-erie-buffalo", name: "Fort Erie-Buffalo", lat: 42.9, lon: -78.91, region: "Northeast", baseWait: 47 },
  { id: "lacolle-champlain", name: "Lacolle-Champlain", lat: 45.01, lon: -73.45, region: "Northeast", baseWait: 29 },
  { id: "blaine-pacific", name: "Blaine-Pacific Highway", lat: 49, lon: -122.73, region: "Pacific", baseWait: 41 },
  { id: "emerson-pembina", name: "Emerson-Pembina", lat: 49, lon: -97.24, region: "Prairie", baseWait: 24 },
];

const knownCities = {
  toronto: { name: "Toronto", country: "Canada", lat: 43.65, lon: -79.38 },
  montreal: { name: "Montreal", country: "Canada", lat: 45.5, lon: -73.57 },
  vancouver: { name: "Vancouver", country: "Canada", lat: 49.28, lon: -123.12 },
  calgary: { name: "Calgary", country: "Canada", lat: 51.05, lon: -114.07 },
  edmonton: { name: "Edmonton", country: "Canada", lat: 53.55, lon: -113.49 },
  ottawa: { name: "Ottawa", country: "Canada", lat: 45.42, lon: -75.7 },
  winnipeg: { name: "Winnipeg", country: "Canada", lat: 49.9, lon: -97.14 },
  detroit: { name: "Detroit", country: "United States", lat: 42.33, lon: -83.05 },
  chicago: { name: "Chicago", country: "United States", lat: 41.88, lon: -87.63 },
  seattle: { name: "Seattle", country: "United States", lat: 47.61, lon: -122.33 },
  "new york": { name: "New York", country: "United States", lat: 40.71, lon: -74.01 },
  buffalo: { name: "Buffalo", country: "United States", lat: 42.89, lon: -78.87 },
  minneapolis: { name: "Minneapolis", country: "United States", lat: 44.98, lon: -93.27 },
  atlanta: { name: "Atlanta", country: "United States", lat: 33.75, lon: -84.39 },
  dallas: { name: "Dallas", country: "United States", lat: 32.78, lon: -96.8 },
  houston: { name: "Houston", country: "United States", lat: 29.76, lon: -95.37 },
  "los angeles": { name: "Los Angeles", country: "United States", lat: 34.05, lon: -118.24 },
};

const products = [
  { id: "auto-parts", name: "Auto parts", hs: "8708", dependency: 78, monthlyValue: 6830, mom: 4.8, partners: ["Mexico", "Canada", "China", "Japan", "Germany"] },
  { id: "electronics", name: "Electronics", hs: "8542", dependency: 84, monthlyValue: 9120, mom: 2.1, partners: ["Taiwan", "China", "Mexico", "Malaysia", "Vietnam"] },
  { id: "lumber", name: "Lumber", hs: "4407", dependency: 51, monthlyValue: 1420, mom: -1.8, partners: ["Canada", "Brazil", "Sweden", "Germany", "Chile"] },
  { id: "energy", name: "Crude oil & energy", hs: "2709", dependency: 63, monthlyValue: 10400, mom: 5.5, partners: ["Canada", "Mexico", "Saudi Arabia", "Iraq", "Brazil"] },
  { id: "food", name: "Food & agriculture", hs: "0702", dependency: 44, monthlyValue: 3180, mom: 3.6, partners: ["Mexico", "Canada", "Peru", "Chile", "Guatemala"] },
];

const routes = [
  { id: "toronto-chicago", name: "Toronto to Chicago", origin: "Toronto", destination: "Chicago", crossingId: "windsor-detroit", miles: 520, normalHours: 8.6, productIds: ["auto-parts", "electronics"] },
  { id: "montreal-nyc", name: "Montreal to New York", origin: "Montreal", destination: "New York", crossingId: "lacolle-champlain", miles: 372, normalHours: 6.4, productIds: ["food", "electronics"] },
  { id: "vancouver-seattle", name: "Vancouver to Seattle", origin: "Vancouver", destination: "Seattle", crossingId: "blaine-pacific", miles: 143, normalHours: 2.9, productIds: ["lumber", "food"] },
  { id: "calgary-minneapolis", name: "Calgary to Minneapolis", origin: "Calgary", destination: "Minneapolis", crossingId: "emerson-pembina", miles: 1030, normalHours: 16.8, productIds: ["energy", "food"] },
  { id: "toronto-atlanta", name: "Toronto to Atlanta", origin: "Toronto", destination: "Atlanta", crossingId: "fort-erie-buffalo", miles: 940, normalHours: 14.9, productIds: ["auto-parts", "food"] },
];

const vessels = [
  { name: "Atlantic Pioneer", type: "Crude oil tanker", company: "Shell", confidence: "Estimated", lat: 29.2, lon: -88.7, speed: 12.4, destination: "Houston", etaHours: 19, cargo: "Crude oil" },
  { name: "Pacific Maple", type: "Container ship", company: "Maersk", confidence: "Estimated", lat: 48.7, lon: -126.9, speed: 17.2, destination: "Vancouver", etaHours: 31, cargo: "Mixed containers" },
  { name: "Lakeside Carrier", type: "Ro-ro cargo", company: "Ford logistics lane", confidence: "Modeled", lat: 43.4, lon: -82.9, speed: 9.8, destination: "Detroit", etaHours: 8, cargo: "Auto components" },
  { name: "Northern Grain", type: "Bulk carrier", company: "Cargill", confidence: "Estimated", lat: 45.8, lon: -73.7, speed: 6.3, destination: "Montreal", etaHours: 11, cargo: "Agriculture" },
  { name: "Gulf Meridian", type: "LNG tanker", company: "Cheniere", confidence: "Estimated", lat: 27.9, lon: -94.2, speed: 14.1, destination: "Sabine Pass", etaHours: 14, cargo: "LNG" },
];

const ports = [
  { name: "Los Angeles / Long Beach", lat: 33.74, lon: -118.25, congestion: 68, dwellHours: 55, teuChange: 7.1 },
  { name: "Vancouver", lat: 49.29, lon: -123.11, congestion: 61, dwellHours: 48, teuChange: 3.4 },
  { name: "Montreal", lat: 45.51, lon: -73.55, congestion: 43, dwellHours: 31, teuChange: -1.2 },
  { name: "New York / New Jersey", lat: 40.67, lon: -74.04, congestion: 57, dwellHours: 42, teuChange: 2.8 },
  { name: "Houston", lat: 29.73, lon: -95.26, congestion: 52, dwellHours: 38, teuChange: 5.6 },
];

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function seededNoise(seed, spread) {
  const today = Math.floor(Date.now() / (1000 * 60 * 60));
  let hash = today;
  for (const ch of seed) hash = ((hash << 5) - hash + ch.charCodeAt(0)) | 0;
  return Math.round((Math.sin(hash) * 0.5 + 0.5) * spread - spread / 2);
}

function normalizeCity(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

function cityKey(value) {
  return normalizeCity(value).toLowerCase();
}

function fallbackCity(value, index) {
  const clean = normalizeCity(value) || (index === 0 ? "Toronto" : "Chicago");
  const hash = [...clean].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const isCanadaHint = /canada|, *ca\b|toronto|montreal|vancouver|calgary|ottawa|winnipeg|edmonton/i.test(clean);
  return {
    name: clean.replace(/, *(canada|usa|united states|us)$/i, ""),
    country: isCanadaHint ? "Canada" : "United States",
    lat: isCanadaHint ? 43 + (hash % 900) / 100 : 31 + (hash % 1600) / 100,
    lon: isCanadaHint ? -123 + (hash % 5000) / 100 : -124 + (hash % 5200) / 100,
    confidence: "Estimated from typed city",
  };
}

async function geocodeCity(value, index) {
  const clean = normalizeCity(value);
  const known = knownCities[cityKey(clean.replace(/,.*$/, ""))] ?? knownCities[cityKey(clean)];
  if (known) return { ...known, confidence: "Known city" };
  if (!clean) return fallbackCity(value, index);

  try {
    const query = encodeURIComponent(`${clean}, Canada United States`);
    const results = await cached(`geocode-${cityKey(clean)}`, () => fetchJson(`https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=5&addressdetails=1`));
    const match = (results ?? []).find((item) => {
      const country = item.address?.country;
      return country === "Canada" || country === "United States";
    });
    if (match) {
      return {
        name: match.address?.city ?? match.address?.town ?? match.address?.municipality ?? match.address?.county ?? clean,
        country: match.address?.country ?? "Unknown",
        lat: Number(match.lat),
        lon: Number(match.lon),
        confidence: "Geocoded",
      };
    }
  } catch {
    // The app still needs to be usable when public geocoding is unavailable.
  }

  return fallbackCity(value, index);
}

function milesBetween(a, b) {
  const toRad = (degrees) => degrees * Math.PI / 180;
  const earthMiles = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return earthMiles * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function buildRouteOptions(origin, destination, crossingData, productId) {
  const directMiles = milesBetween(origin, destination);
  const needsBorder = origin.country !== destination.country;
  const ranked = crossingData
    .map((crossing) => {
      const throughCrossingMiles = milesBetween(origin, crossing) + milesBetween(crossing, destination);
      const routeMiles = needsBorder ? throughCrossingMiles : directMiles * 1.18;
      return {
        id: `custom-${crossing.id}`,
        name: `${origin.name} to ${destination.name}`,
        origin: origin.name,
        destination: destination.name,
        originCountry: origin.country,
        destinationCountry: destination.country,
        crossingId: crossing.id,
        crossingName: needsBorder ? crossing.name : "Domestic lane",
        miles: Math.round(routeMiles),
        normalHours: Number((routeMiles / 58 + (needsBorder ? crossing.waitMinutes / 60 : 0)).toFixed(1)),
        productIds: [productId],
        geographyConfidence: `${origin.confidence}; ${destination.confidence}`,
      };
    })
    .sort((a, b) => a.miles - b.miles);
  return needsBorder ? ranked.slice(0, 5) : [ranked[0], ...ranked.slice(1, 3)].slice(0, 3);
}

async function fetchJson(url, accept = "application/json") {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "North American Supply Chain Risk Command Center portfolio project",
      Accept: accept,
    },
  });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function weatherAlerts() {
  try {
    const data = await cached("nws-alerts", () => fetchJson("https://api.weather.gov/alerts/active?status=actual&message_type=alert", "application/geo+json,application/json"));
    const features = data.features ?? [];
    return features.slice(0, 180).map((feature) => ({
      id: feature.id,
      event: feature.properties?.event ?? "Weather alert",
      severity: feature.properties?.severity ?? "Unknown",
      area: feature.properties?.areaDesc ?? "Unknown area",
      headline: feature.properties?.headline ?? "",
      effective: feature.properties?.effective ?? null,
    }));
  } catch (error) {
    return [
      { id: "demo-winter-great-lakes", event: "Winter Weather Advisory", severity: "Moderate", area: "Great Lakes freight corridor", headline: `Live NOAA fetch failed: ${error.message}`, effective: new Date().toISOString() },
      { id: "demo-wind-plains", event: "High Wind Warning", severity: "Severe", area: "Northern Plains rail and truck lanes", headline: "Demo alert used until live weather is reachable.", effective: new Date().toISOString() },
    ];
  }
}

async function censusTrade() {
  try {
    const url = "https://api.census.gov/data/timeseries/intltrade/imports/hs?get=I_COMMODITY,I_COMMODITY_LDESC,CTY_NAME,GEN_VAL_MO&time=2026-02&COMM_LVL=HS4&CTY_CODE=1220";
    const rows = await cached("census-canada-imports", () => fetchJson(url));
    return rows.slice(1, 40).map((row) => ({
      code: row[0],
      product: row[1],
      country: row[2],
      valueUsd: Number(row[3] ?? 0),
    }));
  } catch (error) {
    return products.map((p) => ({
      code: p.hs,
      product: p.name,
      country: p.partners[0],
      valueUsd: p.monthlyValue * 1000000,
      warning: error.message,
    }));
  }
}

function currentCrossings(alerts) {
  const weatherBump = alerts.some((a) => /winter|snow|ice|wind|flood|storm/i.test(`${a.event} ${a.headline}`)) ? 8 : 0;
  return crossings.map((crossing) => {
    const waitMinutes = Math.max(4, crossing.baseWait + seededNoise(crossing.id, 22) + weatherBump);
    return {
      ...crossing,
      waitMinutes,
      trend: seededNoise(`${crossing.id}-trend`, 18),
      risk: clamp(Math.round(waitMinutes * 1.25)),
      laneStatus: waitMinutes > 55 ? "Constrained" : waitMinutes > 35 ? "Busy" : "Flowing",
    };
  }).sort((a, b) => b.risk - a.risk);
}

function scoreRoute(route, product, crossing, alerts, scenario = {}) {
  const domestic = route.crossingName === "Domestic lane";
  const borderDelay = domestic ? clamp(Number(scenario.extraBorderMinutes ?? 0) * 0.45) : clamp((crossing.waitMinutes + Number(scenario.extraBorderMinutes ?? 0)) * 1.25);
  const weatherRisk = clamp((alerts.filter((a) => /severe|extreme|moderate/i.test(a.severity)).length * 9) + Number(scenario.weatherSeverity ?? 0));
  const tradeRisk = clamp(product.dependency + Number(scenario.tariffShock ?? 0) * 1.7);
  const portRisk = ports.find((p) => route.name.includes("Vancouver") ? p.name === "Vancouver" : p.name.includes("New York"))?.congestion ?? 48;
  const fuelRisk = clamp(42 + Number(scenario.fuelShock ?? 0) * 2.2);
  const currencyRisk = clamp(31 + Math.abs(Number(scenario.fxShock ?? 0)) * 2.4);
  const score = Math.round(borderDelay * 0.35 + weatherRisk * 0.2 + tradeRisk * 0.15 + portRisk * 0.15 + fuelRisk * 0.1 + currencyRisk * 0.05);
  const delayHours = Number(((borderDelay / 100) * 3.6 + (weatherRisk / 100) * 1.8 + (portRisk / 100) * 1.2).toFixed(1));
  const estimatedCost = Math.round(320 + delayHours * 185 + (fuelRisk - 40) * 9 + (Number(scenario.tariffShock ?? 0) * product.monthlyValue * 2.5));
  return {
    score,
    delayHours,
    estimatedCost,
    factors: { borderDelay, weatherRisk, tradeRisk, portRisk, fuelRisk, currencyRisk },
    explanation: routeRiskExplanation(score, crossing, product, alerts),
  };
}

function routeRiskExplanation(score, crossing, product, alerts) {
  const weatherPhrase = alerts.length ? `${alerts.length} active U.S. weather alerts are being considered` : "no active weather alerts were found";
  if (score >= 75) return `High risk: ${crossing.name} is constrained, ${product.name.toLowerCase()} has high supplier exposure, and ${weatherPhrase}.`;
  if (score >= 55) return `Elevated risk: ${crossing.name} wait times and ${product.name.toLowerCase()} dependency are the main pressure points.`;
  return `Manageable risk: the selected corridor is moving, with the largest watch item being ${crossing.name} wait time.`;
}

async function commandCenterPayload(scenario = {}) {
  const [alerts, trade, origin, destination] = await Promise.all([
    weatherAlerts(),
    censusTrade(),
    geocodeCity(scenario.origin || "Toronto", 0),
    geocodeCity(scenario.destination || "Chicago", 1),
  ]);
  const crossingData = currentCrossings(alerts);
  const selectedProduct = products.find((p) => p.id === scenario.productId) ?? products[0];
  const routeOptions = buildRouteOptions(origin, destination, crossingData, selectedProduct.id);
  const routeData = routeOptions.map((route, index) => {
    const product = selectedProduct;
    const crossing = crossingData.find((c) => c.id === route.crossingId);
    return {
      ...route,
      rank: index + 1,
      crossingName: route.crossingName === "Domestic lane" ? "Domestic lane" : crossing.name,
      product: product.name,
      ...scoreRoute(route, product, crossing, alerts, scenario),
    };
  }).sort((a, b) => b.score - a.score);

  const topRoute = routeData[0];
  const bestAlternative = [...routeData].sort((a, b) => a.score - b.score)[0];
  const primaryRoute = [...routeData].sort((a, b) => a.rank - b.rank)[0];

  return {
    generatedAt: new Date().toISOString(),
    status: process.env.VESSELFINDER_API_KEY ? "live-ready" : "demo-vessel-mode",
    roadblocks: [
      "Exact company-owned shipment locations are private unless a company, carrier, or paid visibility platform grants access.",
      "Live AIS vessel tracking requires a provider key such as MarineTraffic, VesselFinder, VesselAPI, or Poseidon AIS.",
      "Truck, rail, and individual container tracking are usually not public at scale.",
    ],
    metrics: {
      selectedLane: `${origin.name} to ${destination.name}`,
      primaryRiskScore: primaryRoute.score,
      primaryDelayHours: primaryRoute.delayHours,
      primaryCostImpact: primaryRoute.estimatedCost,
      primaryCrossing: primaryRoute.crossingName,
      averageBorderDelay: Math.round(crossingData.reduce((sum, c) => sum + c.waitMinutes, 0) / crossingData.length),
      highestRiskRoute: topRoute.crossingName,
      highestRiskScore: topRoute.score,
      activeWeatherAlerts: alerts.length,
      tradeRecords: trade.length,
      recommendedAlternative: bestAlternative.crossingName,
    },
    selectedRoute: {
      origin,
      destination,
      product: selectedProduct,
      directMiles: Math.round(milesBetween(origin, destination)),
    },
    products,
    routes: routeData,
    crossings: crossingData,
    ports,
    vessels: vessels.map((vessel) => ({
      ...vessel,
      risk: clamp(Math.round((ports.find((p) => vessel.destination.includes(p.name.split(" ")[0]))?.congestion ?? 48) + seededNoise(vessel.name, 24))),
    })),
    alerts: alerts.slice(0, 14),
    trade: trade.slice(0, 12),
    sources: [
      { label: "NOAA active weather alerts", url: "https://api.weather.gov/alerts/active" },
      { label: "U.S. Census International Trade API", url: "https://www.census.gov/data/developers/data-sets/international-trade.html" },
      { label: "CBSA border wait times", url: "https://www.cbsa-asfc.gc.ca/bwt-taf/menu-eng.html?lang=en" },
      { label: "CBP border wait time RSS help", url: "https://www.cbp.gov/document/forms/border-wait-times-mobile-and-rss-feed-help" },
    ],
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/command-center") {
      const scenario = {
        productId: url.searchParams.get("productId"),
        origin: url.searchParams.get("origin"),
        destination: url.searchParams.get("destination"),
        extraBorderMinutes: Number(url.searchParams.get("extraBorderMinutes") || 0),
        fuelShock: Number(url.searchParams.get("fuelShock") || 0),
        weatherSeverity: Number(url.searchParams.get("weatherSeverity") || 0),
        tariffShock: Number(url.searchParams.get("tariffShock") || 0),
        fxShock: Number(url.searchParams.get("fxShock") || 0),
      };
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(await commandCenterPayload(scenario)));
      return;
    }

    const requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, "");
    const filePath = join(publicDir, safePath);
    if (!filePath.startsWith(publicDir)) throw new Error("Invalid path");
    const body = await readFile(filePath);
    res.writeHead(200, { "Content-Type": contentTypes[extname(filePath)] ?? "application/octet-stream" });
    res.end(body);
  } catch (error) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(error.message);
  }
});

server.listen(port, () => {
  console.log(`Supply Chain Command Center running at http://localhost:${port}`);
});
