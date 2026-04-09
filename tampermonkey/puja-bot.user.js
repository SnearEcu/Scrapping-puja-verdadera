// ==UserScript==
// @name         ComprasPublicas Bot de Puja
// @namespace    https://www.compraspublicas.gob.ec/
// @version      1.1.0
// @description  Agrega un boton BOT y un panel manual para puja automatica.
// @author       omega
// @match        *://*/*
// @match        file:///*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  if (window.top !== window.self) {
    return;
  }

  if (window.__pujaBotLoaded) {
    return;
  }
  window.__pujaBotLoaded = true;

  var STORAGE_KEY = "pujaBotConfigReal";
  var PANEL_STATE_KEY = "pujaBotPanelOpen";
  var LOOP_MS = 300;
  var INIT_RETRY_MS = 1000;
  var INIT_MAX_ATTEMPTS = 180;
  var LOSING_STATUS_TEXT = "Existe una mejor oferta económica que la de su representada";

  var botState = {
    running: false,
    pending: false,
    timerId: null,
    initTimerId: null,
    lastAttemptValue: null,
    lastAttemptAt: 0,
    lastSeenOffer: null,
    retryDepth: 0,
    panelOpen: false,
    configLoaded: false,
    awaitingOfferSync: false
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function pageReady() {
    return !!(byId("oferta") && byId("estado") && byId("ofertaPuja") && byId("idSoliCompra"));
  }

  function parseMoney(value) {
    if (value === null || value === undefined) {
      return NaN;
    }

    return parseFloat(
      String(value)
        .replace(/USD/gi, "")
        .replace(/\s+/g, "")
        .replace(/,/g, "")
    );
  }

  function formatMoney(value) {
    return Number(value).toFixed(2);
  }

  function getHiddenNumber(id) {
    var node = byId(id);
    return node ? parseFloat(node.value) : NaN;
  }

  function getUserLastOffer() {
    var offerNode = byId("oferta");
    return offerNode ? parseMoney(offerNode.innerText || offerNode.textContent) : NaN;
  }

  function getStatusText() {
    var statusNode = byId("estado");
    return statusNode ? (statusNode.innerText || statusNode.textContent || "").trim() : "";
  }

  function getAuctionId() {
    var input = byId("idSoliCompra");
    return input ? input.value : "";
  }

  function getConfiguredStep() {
    var input = byId("puja-bot-step");
    return input ? parseFloat(input.value) : NaN;
  }

  function getConfiguredLimit() {
    var input = byId("puja-bot-limit");
    return input ? parseFloat(input.value) : NaN;
  }

  function getEffectiveStep() {
    var pageMin = getHiddenNumber("variacion");
    var configured = getConfiguredStep();

    if (!isFinite(configured) || configured <= 0) {
      configured = pageMin;
    }
    if (!isFinite(pageMin) || pageMin <= 0) {
      return configured;
    }
    return Math.max(configured, pageMin);
  }

  function getEncvarValue() {
    if (window.encvar) {
      return window.encvar;
    }

    var input = byId("encvar");
    return input ? input.value : "";
  }

  function isAuctionEnded() {
    var status = getStatusText().toLowerCase();
    var offerInput = byId("ofertaPuja");

    return status.indexOf("tiempo de puja ha terminado") !== -1 ||
      (offerInput && offerInput.readOnly);
  }

  function isLosing() {
    return getStatusText() === LOSING_STATUS_TEXT;
  }

  function saveConfig() {
    if (!byId("puja-bot-step") || !byId("puja-bot-limit")) {
      return;
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      step: byId("puja-bot-step").value,
      limit: byId("puja-bot-limit").value
    }));
  }

  function loadConfig() {
    var fallbackStep = getHiddenNumber("variacion");
    var fallbackLimit = Math.max(0, getUserLastOffer() - (fallbackStep * 10));
    var saved;

    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch (error) {
      saved = {};
    }

    if (byId("puja-bot-step")) {
      byId("puja-bot-step").value = saved.step || (isFinite(fallbackStep) ? formatMoney(fallbackStep) : "0.00");
    }
    if (byId("puja-bot-limit")) {
      byId("puja-bot-limit").value = saved.limit || (isFinite(fallbackLimit) ? formatMoney(fallbackLimit) : "0.00");
    }

    botState.configLoaded = true;
  }

  function setBadge(text, tone) {
    var badge = byId("puja-bot-badge");
    if (!badge) {
      return;
    }
    badge.textContent = text;
    badge.setAttribute("data-tone", tone || "idle");
  }

  function setRunning(running) {
    var button = byId("puja-bot-toggle");
    botState.running = running;
    if (button) {
      button.textContent = running ? "Detener bot" : "Iniciar bot";
    }
    setBadge(running ? "Bot activo" : "Bot detenido", running ? "active" : "idle");
  }

  function setPanelOpen(open) {
    var panel = byId("puja-bot-panel");

    if (!panel) {
      return;
    }

    botState.panelOpen = open;
    panel.style.display = open ? "block" : "none";
    localStorage.setItem(PANEL_STATE_KEY, open ? "1" : "0");
  }

  function stopBot(reason) {
    if (botState.timerId) {
      clearInterval(botState.timerId);
      botState.timerId = null;
    }
    botState.pending = false;
    botState.retryDepth = 0;
    botState.lastAttemptValue = null;
    botState.awaitingOfferSync = false;
    setRunning(false);
  }

  function refreshState() {
    if (!pageReady()) {
      return;
    }

    try {
      if (typeof cargarPujaSinPreferencias === "function") {
        cargarPujaSinPreferencias(getAuctionId(), "");
      }
    } catch (error) {}
  }

  function submitBid(value) {
    var data;
    var encvarValue;

    if (!pageReady()) {
      return;
    }

    encvarValue = getEncvarValue();
    if (!encvarValue || !window.encUltP || typeof ajax_call !== "function") {
      return;
    }

    botState.pending = true;
    botState.lastAttemptValue = value;
    botState.lastAttemptAt = Date.now();
    botState.awaitingOfferSync = true;

    byId("ofertaPuja").value = formatMoney(value);
    setBadge("Enviando " + formatMoney(value), "active");

    data = "idSoliCompra=" + encodeURIComponent(getAuctionId()) +
      "&valoOferta=" + encodeURIComponent(formatMoney(value)) +
      "&encvar=" + encodeURIComponent(encvarValue) +
      "&encUltP=" + encodeURIComponent(window.encUltP);

    ajax_call(data, "Puja", "ingresarPujaNacional", function (result) {
      botState.pending = false;

      if (result === 0 || result === null) {
        botState.awaitingOfferSync = false;
        refreshState();
        return;
      }

      refreshState();
    });
  }

  function submitSingleStepBid() {
    var currentOffer;
    var effectiveStep;
    var limit;
    var nextOffer;

    if (!pageReady() || botState.pending) {
      return;
    }

    currentOffer = getUserLastOffer();

    if (botState.awaitingOfferSync) {
      if (isFinite(currentOffer) && isFinite(botState.lastAttemptValue) && Number(currentOffer.toFixed(2)) === Number(botState.lastAttemptValue.toFixed(2))) {
        botState.awaitingOfferSync = false;
        botState.lastSeenOffer = currentOffer;
        botState.retryDepth = 0;
      } else {
        return;
      }
    }

    effectiveStep = getEffectiveStep();
    limit = getConfiguredLimit();

    if (!isFinite(currentOffer) || !isFinite(effectiveStep) || effectiveStep <= 0) {
      return;
    }

    if (!isFinite(limit) || limit < 0) {
      return;
    }

    nextOffer = Number((currentOffer - effectiveStep).toFixed(2));

    if (nextOffer < limit) {
      return;
    }

    submitBid(nextOffer);
  }

  function botTick() {
    var currentOffer;
    var limit;
    var effectiveStep;
    var nextOffer;
    var losing;

    if (!botState.running || botState.pending) {
      return;
    }

    if (!pageReady()) {
      stopBot("No se encontraron los ID's requeridos en esta pagina.");
      return;
    }

    saveConfig();
    refreshState();

    losing = isLosing();

    if (isAuctionEnded()) {
      stopBot("Puja finalizada. El bot se detuvo.");
      return;
    }

    if (!losing) {
      setBadge("Monitoreando", "active");
      return;
    }

    currentOffer = getUserLastOffer();
    limit = getConfiguredLimit();
    effectiveStep = getEffectiveStep();

    if (botState.awaitingOfferSync) {
      if (isFinite(currentOffer) && isFinite(botState.lastAttemptValue) && Number(currentOffer.toFixed(2)) === Number(botState.lastAttemptValue.toFixed(2))) {
        botState.awaitingOfferSync = false;
        botState.lastSeenOffer = currentOffer;
        botState.retryDepth = 0;
      } else {
        setBadge("Esperando confirmacion", "active");
        return;
      }
    }

    if (!isFinite(currentOffer) || !isFinite(effectiveStep) || effectiveStep <= 0) {
      stopBot("Configuracion invalida. Revisa la variacion del bot.");
      return;
    }

    if (!isFinite(limit) || limit < 0) {
      stopBot("Configuracion invalida. Revisa el limite minimo.");
      return;
    }

    if (botState.lastSeenOffer === null || botState.lastSeenOffer !== currentOffer) {
      botState.lastSeenOffer = currentOffer;
      botState.retryDepth = 0;
    } else if (botState.lastAttemptValue !== null && (Date.now() - botState.lastAttemptAt) >= LOOP_MS) {
      botState.retryDepth += 1;
    }

    nextOffer = Number((currentOffer - (effectiveStep * (botState.retryDepth + 1))).toFixed(2));

    if (nextOffer < limit) {
      stopBot("Se alcanzo el limite minimo configurado.");
      return;
    }

    if (botState.lastAttemptValue === nextOffer && (Date.now() - botState.lastAttemptAt) < LOOP_MS) {
      return;
    }

    submitBid(nextOffer);
  }

  function updateCompatibilityState() {
    var status = byId("puja-bot-page-status");
    var help = byId("puja-bot-help");

    if (!status || !help) {
      return;
    }

    if (pageReady()) {
      status.textContent = "Pagina compatible detectada";
      status.setAttribute("data-state", "ok");
      help.textContent = "Solo puja si el estado indica que vas perdiendo. La variacion efectiva nunca sera menor a la minima de la pagina.";
      if (!botState.configLoaded) {
        loadConfig();
      }
    } else {
      status.textContent = "No se han encontrado los ID's requeridos";
      status.setAttribute("data-state", "warn");
      help.textContent = "El panel puede abrirse en cualquier pagina, pero solo funcionara cuando detecte la pantalla de puja y sus IDs esperados.";
      if (botState.running) {
        stopBot("No se encontraron los ID's requeridos en esta pagina.");
      } else {
        setRunning(false);
      }
    }
  }

  function toggleBot() {
    if (!pageReady()) {
      setBadge("Pagina no compatible", "idle");
      return;
    }

    if (botState.running) {
      stopBot("Bot detenido manualmente.");
      return;
    }

    saveConfig();
    setRunning(true);
    botTick();
    botState.timerId = window.setInterval(botTick, LOOP_MS);
  }

  function togglePanel() {
    setPanelOpen(!botState.panelOpen);
    updateCompatibilityState();
  }

  function buildPanel() {
    var wrapper;
    var launcher;
    var style;

    if (byId("puja-bot-panel") || byId("puja-bot-launcher")) {
      return;
    }

    wrapper = document.createElement("div");
    launcher = document.createElement("button");
    style = document.createElement("style");

    style.id = "puja-bot-style";
    style.textContent = [
      "#puja-bot-launcher{position:fixed;left:18px;bottom:18px;z-index:100002;width:54px;height:54px;border-radius:999px;border:0;background:linear-gradient(135deg,#0f2738,#1e4d6f);color:#fff;font:bold 14px/1 Tahoma,Verdana,sans-serif;box-shadow:0 10px 24px rgba(0,0,0,.25);cursor:pointer;}",
      "#puja-bot-launcher:hover{background:linear-gradient(135deg,#14324a,#28648e);}",
      "#puja-bot-panel{position:fixed;left:18px;bottom:82px;z-index:100001;width:290px;background:#14324a;color:#f4f0e8;border:1px solid #0d2233;border-radius:12px;box-shadow:0 14px 30px rgba(0,0,0,.28);font:12px/1.4 Tahoma,Verdana,sans-serif;overflow:hidden;}",
      "#puja-bot-panel *{box-sizing:border-box;}",
      "#puja-bot-head{padding:10px 12px;background:linear-gradient(135deg,#0f2738,#1e4d6f);display:flex;justify-content:space-between;align-items:center;}",
      "#puja-bot-title{font-weight:bold;font-size:13px;letter-spacing:.2px;}",
      "#puja-bot-badge{padding:3px 8px;border-radius:999px;background:#8a96a3;color:#fff;font-size:11px;}",
      "#puja-bot-badge[data-tone='active']{background:#0d8d59;}",
      "#puja-bot-badge[data-tone='idle']{background:#6c7a89;}",
      "#puja-bot-body{padding:12px;background:#f8f1e2;color:#203243;}",
      "#puja-bot-page-status{margin-bottom:10px;padding:7px 8px;border-radius:8px;font-weight:bold;}",
      "#puja-bot-page-status[data-state='ok']{background:#d9efe4;color:#19613d;border:1px solid #99cfb3;}",
      "#puja-bot-page-status[data-state='warn']{background:#fff1cf;color:#7b5b10;border:1px solid #dfc47a;}",
      ".puja-bot-row{margin-bottom:10px;}",
      ".puja-bot-row label{display:block;font-weight:bold;margin-bottom:4px;}",
      ".puja-bot-row input{width:100%;padding:7px 8px;border:1px solid #9aabbb;border-radius:6px;background:#fff;color:#15222f;}",
      "#puja-bot-toggle{width:100%;padding:9px 10px;border:0;border-radius:8px;background:#b93c28;color:#fff;font-weight:bold;cursor:pointer;}",
      "#puja-bot-toggle:hover{background:#982f1f;}",
      "#puja-bot-step-once{width:100%;margin-top:8px;padding:9px 10px;border:0;border-radius:8px;background:#1f5f8b;color:#fff;font-weight:bold;cursor:pointer;}",
      "#puja-bot-step-once:hover{background:#184a6c;}",
      "#puja-bot-help{font-size:11px;color:#526373;margin-top:8px;}",
      "#puja-bot-help strong{display:block;color:#203243;margin-top:4px;}"
    ].join("");

    launcher.id = "puja-bot-launcher";
    launcher.type = "button";
    launcher.textContent = "BOT";

    wrapper.id = "puja-bot-panel";
    wrapper.innerHTML = [
      '<div id="puja-bot-head">',
      '  <div id="puja-bot-title">Bot de Puja</div>',
      '  <div id="puja-bot-badge" data-tone="idle">Bot detenido</div>',
      '</div>',
      '<div id="puja-bot-body">',
      '  <div id="puja-bot-page-status" data-state="warn">Verificando pagina...</div>',
      '  <div class="puja-bot-row">',
      '    <label for="puja-bot-step">Variacion del bot</label>',
      '    <input id="puja-bot-step" type="number" step="0.01" min="0" />',
      '  </div>',
      '  <div class="puja-bot-row">',
      '    <label for="puja-bot-limit">Limite minimo</label>',
      '    <input id="puja-bot-limit" type="number" step="0.01" min="0" />',
      '  </div>',
      '  <button id="puja-bot-toggle" type="button">Iniciar bot</button>',
      '  <button id="puja-bot-step-once" type="button">Hacer una bajada</button>',
      '  <div id="puja-bot-help">El panel puede abrirse en cualquier pagina, pero solo funcionara cuando detecte la pantalla de puja.<strong>Sin logs activos para priorizar velocidad.</strong></div>',
      '</div>'
    ].join("");

    document.head.appendChild(style);
    document.body.appendChild(launcher);
    document.body.appendChild(wrapper);

    launcher.addEventListener("click", togglePanel);
    byId("puja-bot-toggle").addEventListener("click", toggleBot);
    byId("puja-bot-step-once").addEventListener("click", submitSingleStepBid);
    byId("puja-bot-step").addEventListener("change", saveConfig);
    byId("puja-bot-limit").addEventListener("change", saveConfig);

    setPanelOpen(localStorage.getItem(PANEL_STATE_KEY) === "1");
    updateCompatibilityState();
  }

  function initWhenReady(attempt) {
    buildPanel();
    updateCompatibilityState();

    if (attempt >= INIT_MAX_ATTEMPTS) {
      return;
    }

    botState.initTimerId = window.setTimeout(function () {
      initWhenReady(attempt + 1);
    }, INIT_RETRY_MS);
  }

  initWhenReady(0);
})();
