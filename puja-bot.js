(function () {
  if (window.__pujaBotLoaded) {
    return;
  }
  window.__pujaBotLoaded = true;

  var STORAGE_KEY = "pujaBotConfig";
  var LOOP_MS = 2000;
  var MAX_LOG_ITEMS = 8;

  var botState = {
    running: false,
    pending: false,
    timerId: null,
    lastAttemptValue: null,
    lastAttemptAt: 0,
    lastSeenOffer: null,
    retryDepth: 0
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function parseMoney(value) {
    if (value === null || value === undefined) {
      return NaN;
    }

    var normalized = String(value)
      .replace(/USD/gi, "")
      .replace(/\s+/g, "")
      .replace(/,/g, "");

    return parseFloat(normalized);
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
    return parseFloat(byId("puja-bot-step").value);
  }

  function getConfiguredLimit() {
    return parseFloat(byId("puja-bot-limit").value);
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
    return getStatusText().toLowerCase().indexOf("existe una mejor oferta") !== -1;
  }

  function saveConfig() {
    var payload = {
      step: byId("puja-bot-step").value,
      limit: byId("puja-bot-limit").value
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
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

    byId("puja-bot-step").value = saved.step || (isFinite(fallbackStep) ? formatMoney(fallbackStep) : "0.00");
    byId("puja-bot-limit").value = saved.limit || (isFinite(fallbackLimit) ? formatMoney(fallbackLimit) : "0.00");
  }

  function appendLog(message) {
    var list = byId("puja-bot-log");
    var item = document.createElement("div");
    item.className = "puja-bot-log-item";
    item.textContent = new Date().toLocaleTimeString() + " - " + message;
    list.insertBefore(item, list.firstChild);

    while (list.childNodes.length > MAX_LOG_ITEMS) {
      list.removeChild(list.lastChild);
    }
  }

  function setBadge(text, tone) {
    var badge = byId("puja-bot-badge");
    badge.textContent = text;
    badge.setAttribute("data-tone", tone || "idle");
  }

  function setRunning(running) {
    botState.running = running;
    byId("puja-bot-toggle").textContent = running ? "Detener bot" : "Iniciar bot";
    setBadge(running ? "Bot activo" : "Bot detenido", running ? "active" : "idle");
  }

  function stopBot(reason) {
    if (botState.timerId) {
      clearInterval(botState.timerId);
      botState.timerId = null;
    }
    botState.pending = false;
    botState.retryDepth = 0;
    botState.lastAttemptValue = null;
    setRunning(false);
    if (reason) {
      appendLog(reason);
    }
  }

  function refreshState() {
    try {
      if (typeof cargarPujaSinPreferencias === "function") {
        cargarPujaSinPreferencias(getAuctionId(), "");
      }
    } catch (error) {
      appendLog("Error al refrescar estado: " + error.message);
    }
  }

  function submitBid(value) {
    var data;
    var encvarValue = getEncvarValue();

    if (!encvarValue || !window.encUltP) {
      appendLog("No hay datos de puja listos; reintentando.");
      return;
    }

    botState.pending = true;
    botState.lastAttemptValue = value;
    botState.lastAttemptAt = Date.now();

    byId("ofertaPuja").value = formatMoney(value);
    setBadge("Enviando " + formatMoney(value), "active");
    appendLog("Enviando puja de " + formatMoney(value));

    data = "idSoliCompra=" + encodeURIComponent(getAuctionId()) +
      "&valoOferta=" + encodeURIComponent(formatMoney(value)) +
      "&encvar=" + encodeURIComponent(encvarValue) +
      "&encUltP=" + encodeURIComponent(window.encUltP);

    ajax_call(data, "Puja", "ingresarPujaNacional", function (result) {
      botState.pending = false;

      if (result === 0 || result === null) {
        appendLog("Puja rechazada por variacion minima o estado de puja.");
        refreshState();
        return;
      }

      appendLog((result && result.men) ? result.men : "Respuesta recibida del backend.");
      refreshState();
    });
  }

  function botTick() {
    var currentOffer;
    var limit;
    var effectiveStep;
    var nextOffer;

    if (!botState.running || botState.pending) {
      return;
    }

    saveConfig();
    refreshState();

    if (isAuctionEnded()) {
      stopBot("Puja finalizada. El bot se detuvo.");
      return;
    }

    if (!isLosing()) {
      setBadge("Monitoreando", "active");
      return;
    }

    currentOffer = getUserLastOffer();
    limit = getConfiguredLimit();
    effectiveStep = getEffectiveStep();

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

  function startBot() {
    if (botState.running) {
      stopBot("Bot detenido manualmente.");
      return;
    }

    saveConfig();
    setRunning(true);
    appendLog("Bot iniciado.");
    botTick();
    botState.timerId = window.setInterval(botTick, LOOP_MS);
  }

  function buildPanel() {
    var wrapper = document.createElement("div");
    var style = document.createElement("style");

    style.textContent = [
      "#puja-bot-panel{position:fixed;left:18px;bottom:18px;z-index:100001;width:290px;background:#14324a;color:#f4f0e8;border:1px solid #0d2233;border-radius:12px;box-shadow:0 14px 30px rgba(0,0,0,.28);font:12px/1.4 Tahoma,Verdana,sans-serif;overflow:hidden;}",
      "#puja-bot-panel *{box-sizing:border-box;}",
      "#puja-bot-head{padding:10px 12px;background:linear-gradient(135deg,#0f2738,#1e4d6f);display:flex;justify-content:space-between;align-items:center;}",
      "#puja-bot-title{font-weight:bold;font-size:13px;letter-spacing:.2px;}",
      "#puja-bot-badge{padding:3px 8px;border-radius:999px;background:#8a96a3;color:#fff;font-size:11px;}",
      "#puja-bot-badge[data-tone='active']{background:#0d8d59;}",
      "#puja-bot-badge[data-tone='idle']{background:#6c7a89;}",
      "#puja-bot-body{padding:12px;background:#f8f1e2;color:#203243;}",
      ".puja-bot-row{margin-bottom:10px;}",
      ".puja-bot-row label{display:block;font-weight:bold;margin-bottom:4px;}",
      ".puja-bot-row input{width:100%;padding:7px 8px;border:1px solid #9aabbb;border-radius:6px;background:#fff;color:#15222f;}",
      "#puja-bot-toggle{width:100%;padding:9px 10px;border:0;border-radius:8px;background:#b93c28;color:#fff;font-weight:bold;cursor:pointer;}",
      "#puja-bot-toggle:hover{background:#982f1f;}",
      "#puja-bot-help{font-size:11px;color:#526373;margin-top:8px;}",
      "#puja-bot-log{margin-top:10px;max-height:140px;overflow:auto;padding-right:4px;}",
      ".puja-bot-log-item{padding:6px 8px;margin-bottom:6px;background:#fff;border-radius:6px;border:1px solid #d7dfE6;color:#314557;}"
    ].join("");

    wrapper.id = "puja-bot-panel";
    wrapper.innerHTML = [
      '<div id="puja-bot-head">',
      '  <div id="puja-bot-title">Bot de Puja</div>',
      '  <div id="puja-bot-badge" data-tone="idle">Bot detenido</div>',
      '</div>',
      '<div id="puja-bot-body">',
      '  <div class="puja-bot-row">',
      '    <label for="puja-bot-step">Variacion del bot</label>',
      '    <input id="puja-bot-step" type="number" step="0.01" min="0" />',
      '  </div>',
      '  <div class="puja-bot-row">',
      '    <label for="puja-bot-limit">Limite minimo</label>',
      '    <input id="puja-bot-limit" type="number" step="0.01" min="0" />',
      '  </div>',
      '  <button id="puja-bot-toggle" type="button">Iniciar bot</button>',
      '  <div id="puja-bot-help">Solo puja si el estado indica que vas perdiendo. La variacion efectiva nunca sera menor a la minima de la pagina.</div>',
      '  <div id="puja-bot-log"></div>',
      '</div>'
    ].join("");

    document.head.appendChild(style);
    document.body.appendChild(wrapper);

    byId("puja-bot-toggle").addEventListener("click", startBot);
    byId("puja-bot-step").addEventListener("change", saveConfig);
    byId("puja-bot-limit").addEventListener("change", saveConfig);
  }

  function init() {
    if (!byId("oferta") || !byId("estado") || !byId("ofertaPuja")) {
      return;
    }

    buildPanel();
    loadConfig();
    appendLog("Panel listo.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
