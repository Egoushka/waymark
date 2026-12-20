(function () {
  if (typeof window === "undefined" || window.__waymarkLoaded) return;
  window.__waymarkLoaded = true;

  var ENDPOINT = "/api/track";
  var lastPath = "";
  var lastTitle = "";

  function contextMeta() {
    var meta = {
      screen: (window.screen && window.screen.width ? window.screen.width : 0) + "x" + (window.screen && window.screen.height ? window.screen.height : 0),
      language: (navigator.language || "").slice(0, 32),
      timezone: "",
    };
    try {
      meta.timezone = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").slice(0, 64);
    } catch (e) {}
    return meta;
  }

  function utm() {
    try {
      var params = new URLSearchParams(window.location.search);
      var source = params.get("utm_source") || "";
      var medium = params.get("utm_medium") || "";
      var campaign = params.get("utm_campaign") || "";
      if (source || medium || campaign) return { source: source.slice(0, 100), medium: medium.slice(0, 100), campaign: campaign.slice(0, 100) };
    } catch (e) {}
    return null;
  }

  function referrer() {
    try {
      if (!document.referrer) return "";
      var url = new URL(document.referrer);
      if (url.hostname === window.location.hostname) return "";
      return document.referrer.slice(0, 1024);
    } catch (e) {
      return "";
    }
  }

  function send(payload) {
    try {
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      }
      fetch(ENDPOINT, {
        method: "POST",
        body: body,
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
  }

  function pageview(force) {
    var path = window.location.pathname || "/";
    var title = (document.title || "").slice(0, 200);
    if (!force && path === lastPath && title === lastTitle) return;
    var first = lastPath === "";
    lastPath = path;
    lastTitle = title;
    var payload = { t: "pageview", p: path.slice(0, 512), title: title, r: referrer() };
    var meta = contextMeta();
    payload.screen = meta.screen;
    payload.language = meta.language;
    if (meta.timezone) payload.timezone = meta.timezone;
    if (first) {
      var params = utm();
      if (params) payload.utm = params;
    }
    send(payload);
  }

  function track(name, props) {
    if (!name || typeof name !== "string") return;
    var payload = {
      t: "event",
      n: name.slice(0, 64),
      p: (window.location.pathname || "/").slice(0, 512),
      title: (document.title || "").slice(0, 200),
      props: props && typeof props === "object" && !Array.isArray(props) ? props : undefined,
    };
    send(payload);
  }

  function identify(email) {
    if (!email || typeof email !== "string") return;
    send({ t: "identify", email: email.slice(0, 254) });
  }

  window.waymark = { track: track, identify: identify };

  document.addEventListener(
    "click",
    function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var el = target.closest("[data-wm-event],[data-umami-event]");
      if (!el) return;
      var name = el.getAttribute("data-wm-event") || el.getAttribute("data-umami-event");
      if (!name) return;
      var props = {};
      var attrs = el.attributes;
      for (var i = 0; i < attrs.length; i++) {
        var attr = attrs[i];
        if (attr.name.indexOf("data-wm-") === 0 && attr.name !== "data-wm-event") {
          props[attr.name.slice(8).replace(/-/g, "_")] = attr.value.slice(0, 200);
        } else if (attr.name.indexOf("data-umami-event-") === 0) {
          props[attr.name.slice(17).replace(/-/g, "_")] = attr.value.slice(0, 200);
        }
      }
      track(name, props);
    },
    true
  );

  document.addEventListener(
    "click",
    function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var link = target.closest("a[href]");
      if (!link) return;
      var href = link.getAttribute("href") || "";
      if (/^https?:\/\//i.test(href)) {
        try {
          var url = new URL(href, window.location.href);
          if (url.hostname !== window.location.hostname) track("outbound", { url: url.href.slice(0, 200) });
        } catch (e) {}
      } else if (/\.(pdf|zip|csv|json|md|epub|docx|xlsx)([?#]|$)/i.test(href)) {
        track("download", { file: href.slice(0, 200) });
      }
    },
    true
  );

  ["pushState", "replaceState"].forEach(function (method) {
    var original = history[method];
    if (typeof original !== "function") return;
    history[method] = function () {
      var result = original.apply(this, arguments);
      setTimeout(function () {
        pageview(false);
      }, 0);
      return result;
    };
  });
  window.addEventListener("popstate", function () {
    setTimeout(function () {
      pageview(false);
    }, 0);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { pageview(true); });
  else pageview(true);
})();
