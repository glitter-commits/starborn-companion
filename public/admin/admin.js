/*
 * Starborn admin page (ADMIN-AND-GALLERY-SPEC.md section 5). Static, behind Cloudflare Access, and the server
 * checks the Access token again on every /api/v1/admin call. Player-typed text is only ever set with
 * textContent: this file never parses strings as HTML.
 */
(function () {
  "use strict";
  var API = "../api/v1/admin/";
  var REFRESH_MS = 30000;
  var ART_BASE = "../art/companions/standing/";
  /* Companion art, the same full-body standing sprite as the room on main: the Moon sign's sprite, with the cloth
     inside its mask recoloured live in the Sun element's robe colour (the maths of src/room/spriteArt.ts dressPixels).
     Sizes come from src/room/art/sprites.json, tints from src/room/pilot.ts ROBE_TINT; tests/admin-gallery.test.ts
     keeps these in step. Earth keeps the painted robe, so no mask is fetched for it. */
  var ART = {"standing":{"aries":[720,1044],"taurus":[708,1029],"gemini":[652,1122],"cancer":[680,1119],"leo":[651,1003],"virgo":[681,1086],"libra":[693,976],"scorpio":[624,1174],"sagittarius":[663,1091],"capricorn":[748,1140],"aquarius":[673,1077],"pisces":[739,1118]},"robeTint":{"fire":"#a63e36","earth":null,"air":"#525698","water":"#327082"},"lumRef":0.42};
  var SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  var ELEMENTS = ["fire", "earth", "air", "water"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var CONFIRM_TEXT = "This deletes the shared card for everyone in its circles. The player keeps their companion.";

  var state = { tab: "cards", cards: [], pending: [], confirming: null, busy: false, more: false, timer: 0 };
  var grid, pill, statusLine, loadMore, tabs, totalsLine;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, onClick, className) {
    var node = el("button", className, text);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }
  function say(text) { statusLine.textContent = text || ""; }
  function url(sign, mask) { return ART_BASE + sign + (mask ? "-mask" : "") + ".webp"; }
  var images = {};
  function loadImage(src) {
    if (!images[src]) {
      images[src] = new Promise(function (resolve, reject) {
        var img = new Image();
        img.decoding = "async";
        img.onload = function () { resolve(img); };
        img.onerror = function () { delete images[src]; reject(new Error("image")); };
        img.src = src;
      });
    }
    return images[src];
  }
  function pixels(img, w, h) {
    var canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas: canvas, ctx: ctx, data: ctx.getImageData(0, 0, w, h) };
  }
  /* Same maths as dressPixels in src/room/spriteArt.ts: k = luminance / reference (highlights eased), target x k, blended by the mask. */
  function dress(p, m, target, lumRef) {
    var tr = parseInt(target.slice(1, 3), 16) / 255, tg = parseInt(target.slice(3, 5), 16) / 255, tb = parseInt(target.slice(5, 7), 16) / 255;
    for (var i = 0; i < p.length; i += 4) {
      var w = Math.min(1, m[i] / 255);
      if (w < 0.004) continue;
      var r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255;
      var k = (0.2126 * r + 0.7152 * g + 0.0722 * b) / lumRef;
      if (k > 1) k = 1 + (k - 1) * 0.8;
      p[i] = (r + (Math.min(1, tr * k) - r) * w) * 255 + 0.5;
      p[i + 1] = (g + (Math.min(1, tg * k) - g) * w) * 255 + 0.5;
      p[i + 2] = (b + (Math.min(1, tb * k) - b) * w) * 255 + 0.5;
    }
  }
  var dressed = {};
  function dressedSprite(moon, sun) {
    var element = ELEMENTS[SIGNS.indexOf(sun) % 4];
    var key = moon + "_" + element;
    if (dressed[key]) return dressed[key];
    var tint = ART.robeTint[element];
    var p = tint === null || tint === undefined
      ? loadImage(url(moon, false)).then(function (img) { return pixels(img, img.naturalWidth, img.naturalHeight).canvas; })
      : Promise.all([loadImage(url(moon, false)), loadImage(url(moon, true))]).then(function (both) {
          var w = both[0].naturalWidth, h = both[0].naturalHeight;
          var sprite = pixels(both[0], w, h);
          dress(sprite.data.data, pixels(both[1], w, h).data.data, tint, ART.lumRef);
          sprite.ctx.putImageData(sprite.data, 0, 0);
          return sprite.canvas;
        });
    dressed[key] = p;
    p.catch(function () { delete dressed[key]; });
    return p;
  }

  function art(card) {
    var moon = String(card.moon || "").toLowerCase();
    var size = ART.standing[moon];
    var box = el("div", "art");
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", card.sun + " Sun robe, " + card.moon + " Moon");
    if (!size || SIGNS.indexOf(card.sun) < 0) return box;
    box.style.aspectRatio = size[0] + " / " + size[1];
    dressedSprite(moon, card.sun).then(function (canvas) {
      var copy = el("canvas");
      copy.width = canvas.width; copy.height = canvas.height;
      copy.getContext("2d").drawImage(canvas, 0, 0);
      box.append(copy);
    }, function () { /* no art: the card still shows everything else */ });
    return box;
  }

  function longDate(day) {
    var p = String(day || "").split("-").map(Number);
    return p.length === 3 && MONTHS[p[1] - 1] ? p[2] + " " + MONTHS[p[1] - 1] + " " + p[0] : String(day || "");
  }
  function when(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? String(iso || "") : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }

  function cardNode(card) {
    var node = el("article", "card");
    node.dataset.id = card.id;
    node.dataset.hidden = card.hidden ? "true" : "false";
    node.append(art(card));
    node.append(el("p", "name", card.name));
    node.append(el("p", "signs", card.sun + " Sun · " + card.moon + " Moon · " + card.rising + " Rising"));
    node.append(el("p", "meta", "Born in " + card.birthCity));
    node.append(el("p", "meta", "Hatched " + longDate(card.hatchedOn)));
    node.append(el("p", "meta", "Shared " + when(card.sharedAt)));
    node.append(el("p", "meta", card.circles === 1 ? "In 1 circle" : "In " + card.circles + " circles"));
    var badges = el("div", "badges");
    badges.append(el("span", card.gallery ? "badge" : "badge off", card.gallery ? "In gallery" : "Not in gallery"));
    if (card.hidden) badges.append(el("span", "badge hidden", "Hidden by team"));
    node.append(badges);
    var actions = el("div", "actions");
    actions.append(button(card.hidden ? "Restore" : "Hide from gallery", function () { hide(card, !card.hidden); }));
    actions.append(button("Remove card", function () { state.confirming = card.id; render(); }, "danger"));
    node.append(actions);
    if (state.confirming === card.id) {
      var box = el("div", "confirm");
      box.setAttribute("role", "alertdialog");
      box.append(el("p", undefined, CONFIRM_TEXT));
      var row = el("div", "actions");
      var yes = button("Remove card", function () { remove(card); }, "danger");
      row.append(yes, button("Keep card", function () { state.confirming = null; render(); }));
      box.append(row);
      node.append(box);
      queueMicrotask(function () { yes.focus(); });
    }
    return node;
  }

  /* Whole-table counts from the server (counts only). textContent only, like the rest of this page. */
  function plural(n, one, many) { return n === 1 ? one : many; }
  function chip(n, label, extra) {
    var span = document.createElement("span");
    span.className = "total" + (extra ? " " + extra : "");
    var num = document.createElement("strong");
    num.textContent = String(n);
    span.append(num, document.createTextNode(label));
    return span;
  }
  function showTotals(t) {
    if (!t || !totalsLine) return;
    var shared = Number(t.shared) || 0, gallery = Number(t.gallery) || 0, hidden = Number(t.hidden) || 0;
    var chips = [chip(shared, plural(shared, "shared companion", "shared companions")), chip(gallery, "in the gallery")];
    if (hidden > 0) chips.push(chip(hidden, "hidden", "ember"));
    totalsLine.replaceChildren.apply(totalsLine, chips);
  }

  function render() {
    grid.replaceChildren.apply(grid, state.cards.map(cardNode));
    if (state.cards.length === 0 && !statusLine.textContent) say(state.tab === "gallery" ? "Nobody has ticked the gallery yet." : "No shared cards yet.");
    var n = state.pending.length;
    pill.hidden = n === 0;
    pill.textContent = n + " new";
    loadMore.hidden = !state.more;
    tabs.cards.setAttribute("aria-selected", state.tab === "cards" ? "true" : "false");
    tabs.gallery.setAttribute("aria-selected", state.tab === "gallery" ? "true" : "false");
  }

  function errorFor(status) {
    if (status === 404) return "You're not signed in as a Starborn admin. Sign in through Cloudflare Access and reload.";
    if (status === 503) return "The admin view isn't set up yet (Cloudflare Access settings are missing on the server).";
    if (status === 403) return "That change was refused: it has to come from this admin page.";
    if (status === 0) return "Can't reach the server right now.";
    return "Something went wrong on the server. Try again in a moment.";
  }

  function call(method, path, body) {
    var init = { method: method, credentials: "same-origin", cache: "no-store", headers: {} };
    if (body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    return fetch(API + path, init).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) { var e = new Error("http"); e.status = res.status; throw e; }
        return data;
      });
    }, function () { var e = new Error("offline"); e.status = 0; throw e; });
  }

  /* poll = the 30-second background refresh. The server does not log those (page open and tab switches are logged, at most once per 10 minutes). */
  function listPath(before, poll) {
    var base = state.tab === "gallery" ? "gallery" : "cards";
    return base + "?limit=50" + (before ? "&before=" + encodeURIComponent(before) : "") + (poll ? "&poll=1" : "");
  }
  function cursor(card) { return state.tab === "gallery" ? card.galleryAt : card.sharedAt; }

  function load() {
    state.pending = []; state.confirming = null;
    say("Loading…");
    var tab = state.tab;
    return call("GET", listPath()).then(function (data) {
      if (tab !== state.tab) return;
      state.cards = data.cards; state.more = data.cards.length === 50;
      showTotals(data.totals);
      say(""); render();
    }, function (e) { state.cards = []; state.more = false; render(); say(errorFor(e.status)); });
  }

  /* Every 30 seconds: cards already on screen update in place; new ones wait behind the "N new" pill. */
  function refresh() {
    if (document.hidden || state.busy) return;
    var tab = state.tab;
    call("GET", listPath(null, true)).then(function (data) {
      showTotals(data.totals);
      if (tab !== state.tab) return;
      var shown = new Map(state.cards.map(function (c) { return [c.id, c]; }));
      var fresh = new Set(data.cards.map(function (c) { return c.id; }));
      var newest = state.cards.length ? cursor(state.cards[0]) : "";
      var pending = [];
      data.cards.forEach(function (c) {
        if (shown.has(c.id)) Object.assign(shown.get(c.id), c);
        else if (!newest || cursor(c) >= newest) pending.push(c);
      });
      // A card gone from the newest page that would have been on it (deleted, unticked or hidden) leaves the list.
      var floor = data.cards.length ? cursor(data.cards[data.cards.length - 1]) : "";
      state.cards = state.cards.filter(function (c) { return fresh.has(c.id) || (data.cards.length === 50 && cursor(c) < floor); });
      state.pending = pending;
      if (state.confirming === null) render(); else { pill.hidden = pending.length === 0; pill.textContent = pending.length + " new"; }
    }, function () { /* try again next time */ });
  }

  function showPending() {
    state.cards = state.pending.concat(state.cards);
    state.pending = [];
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function hide(card, hidden) {
    if (state.busy) return;
    state.busy = true;
    call("POST", "cards/" + encodeURIComponent(card.id) + "/hide", { hidden: hidden }).then(function () {
      card.hidden = hidden;
      if (state.tab === "gallery" && hidden) state.cards = state.cards.filter(function (c) { return c.id !== card.id; });
      say(hidden ? card.name + " is hidden from the gallery." : card.name + " is back in the gallery.");
    }, function (e) { say(errorFor(e.status)); }).then(function () { state.busy = false; render(); });
  }

  function remove(card) {
    if (state.busy) return;
    state.busy = true;
    call("DELETE", "cards/" + encodeURIComponent(card.id)).then(function () {
      state.cards = state.cards.filter(function (c) { return c.id !== card.id; });
      state.confirming = null;
      say(card.name + "'s shared card is removed. The player keeps their companion.");
    }, function (e) { say(errorFor(e.status)); }).then(function () { state.busy = false; render(); });
  }

  function more() {
    var last = state.cards[state.cards.length - 1];
    if (!last) return;
    var tab = state.tab;
    call("GET", listPath(cursor(last))).then(function (data) {
      if (tab !== state.tab) return;
      var have = new Set(state.cards.map(function (c) { return c.id; }));
      state.cards = state.cards.concat(data.cards.filter(function (c) { return !have.has(c.id); }));
      state.more = data.cards.length === 50;
      render();
    }, function (e) { say(errorFor(e.status)); });
  }

  function switchTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab; state.cards = []; say(""); render(); load();
  }

  document.addEventListener("DOMContentLoaded", function () {
    grid = document.getElementById("grid");
    pill = document.getElementById("newPill");
    statusLine = document.getElementById("status");
    totalsLine = document.getElementById("totals");
    loadMore = document.getElementById("loadMore");
    tabs = { cards: document.getElementById("tab-cards"), gallery: document.getElementById("tab-gallery") };
    tabs.cards.addEventListener("click", function () { switchTab("cards"); });
    tabs.gallery.addEventListener("click", function () { switchTab("gallery"); });
    pill.addEventListener("click", showPending);
    loadMore.addEventListener("click", more);
    load();
    state.timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  });
})();
