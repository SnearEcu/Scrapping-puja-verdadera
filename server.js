const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);

const ROOT_DIR = __dirname;
const HTML_PATH = path.join(ROOT_DIR, "Pujas - Subasta Inversa.html");
const ASSETS_DIR = path.join(ROOT_DIR, "Pujas - Subasta Inversa_files");
const BOT_SCRIPT_PATH = path.join(ROOT_DIR, "puja-bot.js");
const REMOTE_ORIGIN = "https://www.compraspublicas.gob.ec";
const BASE_PREFIX = "/ProcesoContratacion/compras";
const PAGE_ROUTE = `${BASE_PREFIX}/PC/ProcesoPujasSubastaN.cpe`;
const SERVICE_ROUTE = `${BASE_PREFIX}/servicio/interfazWeb.php`;
const ASSETS_ROUTE = `${BASE_PREFIX}/PC/Pujas - Subasta Inversa_files`;
const MOCK_PROVIDER_LABELS = ["1", "2", "3"];
const AUCTION_DURATION_MS = 3 * 60 * 1000;
const COMPETITOR_INTERVAL_MS = 11 * 1000;
const MIN_VARIATION = 1684.2;
const TRANSPARENT_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==",
  "base64"
);
const TRANSPARENT_GIF = Buffer.from(
  "R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",
  "base64"
);

app.use(express.urlencoded({ extended: false }));

function formatCurrency(value) {
  return `USD ${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatTimestamp(date) {
  const iso = new Date(date).toISOString().replace("T", " ");
  return iso.slice(0, 19);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadHtmlTemplate() {
  return fs.readFileSync(HTML_PATH, "utf8");
}

function createInitialState() {
  const now = Date.now();
  const initialTimeline = [
    {
      providerNum: "1",
      userOwned: true,
      amount: 168406.74,
      timestamp: now - 55_000
    },
    {
      providerNum: "2",
      userOwned: false,
      amount: 166722.54,
      timestamp: now - 41_000
    },
    {
      providerNum: "3",
      userOwned: false,
      amount: 165038.34,
      timestamp: now - 23_000
    }
  ];

  return {
    idSoliCompra: "1969349",
    idDetCompra: "4417940",
    currentAmount: 165038.34,
    userLastOffer: 168406.74,
    currentLeader: "3",
    latestEncUltP: "mock-enc-ult-p",
    auctionStartedAt: now,
    auctionEndsAt: now + AUCTION_DURATION_MS,
    competitorStep: 0,
    endedEventIssued: false,
    providers: [
      { num: "1", label: "Proveedor1", userOwned: true },
      { num: "2", label: "Proveedor2", userOwned: false },
      { num: "3", label: "Proveedor3", userOwned: false }
    ],
    timeline: initialTimeline,
    logs: []
  };
}

let state = createInitialState();

function getTimeRemainingMs() {
  return Math.max(0, state.auctionEndsAt - Date.now());
}

function isAuctionActive() {
  return getTimeRemainingMs() > 0;
}

function userIsLeading() {
  return state.currentLeader === "1";
}

function buildStatusMessage() {
  if (!isAuctionActive()) {
    return "EL TIEMPO DE PUJA HA TERMINADO";
  }

  if (userIsLeading()) {
    return "Su oferta es la mejor registrada en este momento";
  }

  return "Existe una mejor oferta econ\u00f3mica que la de su representada";
}

function buildSemaphoreHtml() {
  const icon = userIsLeading() ? "icon-office.png" : "icon-circle-red-22.png";
  return `<img src="./Pujas - Subasta Inversa_files/${icon}" width="15" height="15">`;
}

function buildInitialListResponse() {
  return state.providers.map((provider) => {
    const details = state.timeline
      .filter((entry) => entry.providerNum === provider.num)
      .map((entry) => ({
        valor: formatCurrency(entry.amount),
        fecha: formatTimestamp(entry.timestamp)
      }));

    return {
      Proveedor: {
        num: provider.num,
        det: details
      }
    };
  });
}

function buildUpdateEvents(afterCount) {
  const events = state.timeline.slice(afterCount);
  return events.map((entry) => ({
    Proveedor: {
      num: entry.providerNum,
      rel: isAuctionActive() ? formatTimestamp(Date.now()) : "\u00a1El tiempo de puja ha terminado!",
      det: {
        valor: formatCurrency(entry.amount),
        fecha: formatTimestamp(entry.timestamp)
      }
    }
  }));
}

function maybeAdvanceCompetitorAuction() {
  if (!isAuctionActive()) {
    return;
  }

  const elapsed = Date.now() - state.auctionStartedAt;
  const expectedSteps = Math.floor(elapsed / COMPETITOR_INTERVAL_MS);

  while (state.competitorStep < expectedSteps && isAuctionActive()) {
    const lastAmount = state.currentAmount;
    const rawNext = Number((lastAmount - MIN_VARIATION).toFixed(2));
    const nextAmount = Math.max(84210.8, rawNext);
    const providerNum = state.competitorStep % 2 === 0 ? "2" : "3";

    if (nextAmount >= lastAmount) {
      break;
    }

    state.timeline.push({
      providerNum,
      userOwned: false,
      amount: nextAmount,
      timestamp: Date.now()
    });
    state.currentAmount = nextAmount;
    state.currentLeader = providerNum;
    state.latestEncUltP = `mock-enc-ult-p-${state.timeline.length}`;
    state.competitorStep += 1;
  }
}

function maybeEmitAuctionEndedEvent(afterCount) {
  if (isAuctionActive() || state.endedEventIssued) {
    return [];
  }

  if (state.timeline.length < afterCount) {
    return [];
  }

  state.endedEventIssued = true;
  return [
    {
      Proveedor: {
        num: "-1",
        rel: "\u00a1El tiempo de puja ha terminado!",
        det: null
      }
    }
  ];
}

function pushUserBid(amount) {
  state.timeline.push({
    providerNum: "1",
    userOwned: true,
    amount,
    timestamp: Date.now()
  });
  state.currentAmount = amount;
  state.userLastOffer = amount;
  state.currentLeader = "1";
  state.latestEncUltP = `mock-enc-ult-p-${state.timeline.length}`;
}

function buildStateResponse() {
  return {
    tipo: isAuctionActive() ? "A" : "C",
    valorPuja: formatCurrency(state.userLastOffer),
    men: buildStatusMessage(),
    img: buildSemaphoreHtml(),
    encUltP: state.latestEncUltP
  };
}

function sendPrototypeJson(res, payload) {
  const json = JSON.stringify(payload);
  const headerJson = json.replace(/[^\x20-\x7E]/g, (char) => {
    return `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
  });
  res.set("Content-Type", "text/plain; charset=utf-8");
  res.set("X-JSON", headerJson);
  res.send(json);
}

function sendEmptyPrototypeJson(res) {
  res.set("Content-Type", "text/plain; charset=utf-8");
  res.send("ok");
}

function rewriteHtmlForLocalHost(html, req) {
  const localOrigin = `${req.protocol}://${req.get("host")}`;
  const localBase = `${localOrigin}${BASE_PREFIX}`;

  return html
    .replaceAll(`${REMOTE_ORIGIN}${BASE_PREFIX}`, localBase)
    .replace(
      /<\/html>/i,
      '    <script src="/__local/puja-bot.js"></script>\n</html>'
    );
}

function sendHtml(req, res) {
  const html = rewriteHtmlForLocalHost(loadHtmlTemplate(), req);
  res.set("Content-Type", "text/html; charset=utf-8");
  res.send(html);
}

function sendPlaceholderAsset(req, res) {
  const assetName = req.path.split("/").pop();
  const localFallbacks = {
    "tooltip.png": path.join(ASSETS_DIR, "tooltip.png"),
    "tramite_btn.png": path.join(ASSETS_DIR, "tramite_btn.png")
  };
  const fallbackPath = localFallbacks[assetName];

  if (fallbackPath && fs.existsSync(fallbackPath)) {
    res.sendFile(fallbackPath);
    return;
  }

  if (assetName.endsWith(".png")) {
    res.type("image/png");
    res.send(TRANSPARENT_PNG);
    return;
  }

  if (assetName.endsWith(".gif")) {
    res.type("image/gif");
    res.send(TRANSPARENT_GIF);
    return;
  }

  if (assetName.endsWith(".ico")) {
    res.status(204).end();
    return;
  }

  res.status(404).end();
}

function serveKnownAsset(req, res, next) {
  const assetName = req.path.split("/").pop();
  const assetPath = path.join(ASSETS_DIR, assetName);

  if (!fs.existsSync(assetPath)) {
    next();
    return;
  }

  if (assetName.endsWith(".js.descarga") || assetName.endsWith(".js.php")) {
    res.type("application/javascript; charset=utf-8");
  } else if (assetName.endsWith(".css")) {
    res.type("text/css; charset=utf-8");
  }

  res.sendFile(assetPath);
}

app.get("/", (req, res) => {
  res.redirect(PAGE_ROUTE);
});
app.get("/favicon.ico", (req, res) => res.status(204).end());
app.get("/__local/puja-bot.js", (req, res) => {
  res.type("application/javascript; charset=utf-8");
  res.sendFile(BOT_SCRIPT_PATH);
});

app.get(PAGE_ROUTE, sendHtml);
app.get(`${BASE_PREFIX}/PC/`, (req, res) => res.redirect(PAGE_ROUTE));
app.get(`${BASE_PREFIX}/PC/Pujas%20-%20Subasta%20Inversa.html`, sendHtml);

app.get(`${BASE_PREFIX}/PC/:assetFolder/:assetName`, (req, res, next) => {
  if (req.params.assetFolder !== "Pujas - Subasta Inversa_files") {
    next();
    return;
  }

  serveKnownAsset(req, res, next);
});

app.get(`${BASE_PREFIX}/:assetFolder/:assetName`, (req, res, next) => {
  if (req.params.assetFolder !== "Pujas - Subasta Inversa_files") {
    next();
    return;
  }

  serveKnownAsset(req, res, next);
});

app.get("/ProcesoContratacion/app/webroot/compras/img/:assetName", sendPlaceholderAsset);
app.get(`${BASE_PREFIX}/PC/img/:assetName`, sendPlaceholderAsset);

app.post(SERVICE_ROUTE, (req, res) => {
  maybeAdvanceCompetitorAuction();

  const clazz = req.body.__class;
  const action = req.body.__action;

  if (clazz === "Puja" && (action === "estadoPujaSinPreferencias" || action === "estadoPujaPreferenciaNacionalExtrajero")) {
    sendPrototypeJson(res, buildStateResponse());
    return;
  }

  if (clazz === "Puja" && action === "detalleListarPujasN") {
    sendPrototypeJson(res, buildInitialListResponse());
    return;
  }

  if (clazz === "Puja" && action === "detalleListarPujasActualN") {
    const afterCount = Number.parseInt(req.body.cont || "0", 10);
    const events = buildUpdateEvents(afterCount);
    const endedEvents = maybeEmitAuctionEndedEvent(afterCount);
    sendPrototypeJson(res, {
      con: "t",
      dat: events.concat(endedEvents)
    });
    return;
  }

  if (clazz === "Puja" && action === "ingresarPujaNacional") {
    const offered = Number.parseFloat(req.body.valoOferta || "0");
    const maxAllowed = Number((state.userLastOffer - MIN_VARIATION).toFixed(2));

    if (!isAuctionActive()) {
      sendPrototypeJson(res, { men: "EL TIEMPO DE PUJA HA TERMINADO" });
      return;
    }

    if (!Number.isFinite(offered) || offered <= 0 || maxAllowed <= 0 || offered >= maxAllowed) {
      sendPrototypeJson(res, 0);
      return;
    }

    pushUserBid(Number(offered.toFixed(2)));
    sendPrototypeJson(res, { men: "OFERTA GUARDADA CORRECTAMENTE" });
    return;
  }

  if (clazz === "LogValoresIngresados" && action === "logPujas") {
    state.logs.push({
      message: req.body.mensaje || "",
      value: req.body.valor || "",
      timestamp: Date.now()
    });
    sendEmptyPrototypeJson(res);
    return;
  }

  if (clazz === "TsegUsuarioSesionPuja" && action === "verificarSesionActivaPuja2") {
    sendPrototypeJson(res, { active: true });
    return;
  }

  if (clazz === "TsegUsuarioSesionPuja" && (action === "inactivarSesionPuja" || action === "inactivarOtrasSesionesPuja")) {
    sendEmptyPrototypeJson(res);
    return;
  }

  res.status(400);
  sendPrototypeJson(res, {
    error: "Accion no soportada en el mock",
    clazz,
    action
  });
});

app.get("/__mock/state", (req, res) => {
  maybeAdvanceCompetitorAuction();
  res.json({
    userLastOffer: state.userLastOffer,
    currentAmount: state.currentAmount,
    currentLeader: state.currentLeader,
    active: isAuctionActive(),
    timelineLength: state.timeline.length,
    timeRemainingMs: getTimeRemainingMs(),
    logs: clone(state.logs)
  });
});

app.post("/__mock/reset", (req, res) => {
  state = createInitialState();
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Mock de puja disponible en http://localhost:${PORT}${PAGE_ROUTE}`);
});
