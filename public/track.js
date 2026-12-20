(function () {
  if (typeof window === "undefined" || window.__waymarkLoaded) return;
  window.__waymarkLoaded = true;

  var ENDPOINT = "/api/track";
  var lastPath = "";
  var lastTitle = "";
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function noopApi() {
    window.waymark = {
      track: function () {},
      identify: function () {},
      pageview: function () {},
    };
  }

  // A frame is not a visit (heatmap/embed views), and the owner may opt a browser out with /waymark-off/
  // (or the older /umami-off/ name). In both cases the tracker sends nothing.
  if (window.top !== window || /(^|; )(waymark-off|umami-off)=1(;|$)/.test(document.cookie || "")) {
    noopApi();
    return;
  }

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

  function traits() {
    var out = {};
    try {
      out.tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").slice(0, 64);
    } catch (e) {}
    try {
      out.scheme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      out.reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0;
    } catch (e) {}
    out.touch = "ontouchstart" in window ? 1 : 0;
    try {
      out.vw = Math.round(window.innerWidth / 100) * 100;
      out.dpr = Math.round(window.devicePixelRatio * 10) / 10;
    } catch (e) {}
    try {
      var c = navigator.connection && navigator.connection.effectiveType;
      if (c) out.net = String(c).slice(0, 32);
    } catch (e) {}
    return out;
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

  function externalReferrer() {
    try {
      if (!document.referrer) return "";
      var url = new URL(document.referrer);
      if (url.hostname === window.location.hostname) return "";
      return (url.origin + url.pathname).slice(0, 1024);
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
    var payload = { t: "pageview", p: path.slice(0, 512), title: title, r: externalReferrer() };
    var meta = contextMeta();
    payload.screen = meta.screen;
    payload.language = meta.language;
    if (meta.timezone) payload.timezone = meta.timezone;
    if (first) {
      var params = utm();
      if (params) payload.utm = params;
      if (document.referrer) {
        try {
          if (new URL(document.referrer).origin !== window.location.origin) payload.traits = traits();
        } catch (e) {}
      } else {
        payload.traits = traits();
      }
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

  function identify(value) {
    if (!value || typeof value !== "string") return;
    var trimmed = value.trim();
    if (UUID_RE.test(trimmed)) {
      // The site sets the opt-in visitor-id cookie before calling this; the server joins this browser's
      // cookieless visits to the remembered visitor.
      send({ t: "identify", remember: true });
      return;
    }
    if (trimmed.indexOf("@") > 0) send({ t: "identify", email: trimmed.slice(0, 254) });
  }

  window.waymark = { track: track, identify: identify, pageview: function () { pageview(false); } };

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
      if (link.protocol === "mailto:" || link.protocol === "tel:") {
        track("outbound", { url: link.protocol });
      } else if (link.origin !== window.location.origin) {
        track("outbound", { url: (link.origin + link.pathname).slice(0, 200) });
      } else if (/\.(xml|json|pdf)$/.test(link.pathname)) {
        track("download", { file: link.pathname.slice(0, 200) });
      }
    },
    true
  );

  document.addEventListener("copy", function () {
    track("copy");
  });

  var seenScroll = {};
  window.addEventListener(
    "scroll",
    function () {
      var d = document.documentElement;
      var h = d.scrollHeight;
      if (h < window.innerHeight * 2) return;
      var p = (window.scrollY + window.innerHeight) / h;
      var k = window.location.pathname;
      [50, 90].forEach(function (m) {
        var id = k + m;
        if (p * 100 >= m && !seenScroll[id]) {
          seenScroll[id] = 1;
          track("scroll-" + m);
        }
      });
    },
    { passive: true }
  );

  var shownTime = {};
  var visibleSeconds = 0;
  var timePage = window.location.pathname;
  setInterval(function () {
    if (window.location.pathname !== timePage) {
      timePage = window.location.pathname;
      visibleSeconds = 0;
    }
    if (document.visibilityState !== "visible") return;
    visibleSeconds++;
    [15, 60, 180].forEach(function (m) {
      var id = timePage + m;
      if (visibleSeconds === m && !shownTime[id]) {
        shownTime[id] = 1;
        track("time-" + m);
      }
    });
  }, 1000);

  var seenErrors = {};
  function reportError(message) {
    var msg = String(message || "").slice(0, 120);
    var key = (window.location.pathname || "") + msg;
    if (seenErrors[key] || !msg) return;
    seenErrors[key] = 1;
    track("js-error", { msg: msg, path: (window.location.pathname || "/").slice(0, 200) });
  }
  window.addEventListener("error", function (e) {
    reportError(e && e.message);
  });
  window.addEventListener("unhandledrejection", function (e) {
    if (e && e.reason && e.reason.message) reportError(e.reason.message);
    else reportError(e && e.reason);
  });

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
