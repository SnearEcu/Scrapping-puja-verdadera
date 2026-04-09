(function () {
  "use strict";

  if (window.top !== window.self) {
    return;
  }

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
      return;
    }

    fn();
  }

  function refreshAuctionView() {
    try {
      var idInput = document.getElementById("idSoliCompra");
      if (typeof window.cargarPujaSinPreferencias === "function" && idInput && idInput.value) {
        window.cargarPujaSinPreferencias(idInput.value, "");
      }

      if (typeof window.listarPujaActualSinPreferencias === "function") {
        window.listarPujaActualSinPreferencias();
      }
    } catch (error) {
      if (window.console && console.warn) {
        console.warn("No se pudo refrescar la vista del mock", error);
      }
    }
  }

  ready(function () {
    var panel = document.getElementById("mock-competitor-inline");
    var statusNode = document.getElementById("mock-competitor-status");

    if (!panel || !statusNode) {
      return;
    }

    panel.addEventListener("click", function (event) {
      var target = event.target;
      if (!(target instanceof HTMLButtonElement)) {
        return;
      }

      if (!target.dataset.provider || !target.dataset.kind) {
        return;
      }

      statusNode.textContent = "Aplicando simulacion...";

      var body = new URLSearchParams();
      body.set("provider", target.dataset.provider);
      body.set("kind", target.dataset.kind);

      fetch("/__mock/competitor-bid", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
        },
        body: body.toString()
      })
        .then(function (response) {
          return response.json().then(function (payload) {
            return { ok: response.ok, payload: payload };
          });
        })
        .then(function (result) {
          if (!result.ok || !result.payload.ok) {
            statusNode.textContent = "No se pudo simular la puja.";
            return;
          }

          statusNode.textContent =
            "Proveedor " + result.payload.providerNum +
            " bajo " + Number(result.payload.dropAmount).toFixed(2) +
            ". Lider: " + result.payload.currentLeader;
          refreshAuctionView();
        })
        .catch(function () {
          statusNode.textContent = "Error al contactar el mock.";
        });
    });
  });
})();
