(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(id) { return document.getElementById(id); }

  /* ------------------------------------------------------
     1) LOADER
     ------------------------------------------------------ */
  var loader = $("loader");
  var loaderHidden = false;

  function hideLoader() {
    if (loaderHidden) return;
    loaderHidden = true;
    if (loader) loader.classList.add("done");
    var loaderPlayer = $("player");
    if (loaderPlayer) loaderPlayer.hidden = false;
  }
  window.addEventListener("load", function () { setTimeout(hideLoader, 900); });
  setTimeout(hideLoader, 3800); // safety

  /* ------------------------------------------------------
     2) GATE OPENING SEQUENCE (once per session)
     ------------------------------------------------------ */
  var gate = $("gateScene");
  var site = $("site");
  var openBtn = $("openGateBtn");
  var skipBtn = $("skipBtn");
  var opened = false;

  var SEEN_KEY = "sw_gate_seen";
  var alreadySeen = false;
  try { alreadySeen = sessionStorage.getItem(SEEN_KEY) === "1"; } catch (e) {}

  document.body.classList.add("locked");

  function showSite() {
    if (site) site.hidden = false;
    window.scrollTo(0, 0);
    observeReveals();
  }

  function finishGate() {
    if (gate) gate.classList.add("gone");
    document.body.classList.remove("locked");
    setTimeout(function () {
      if (gate) gate.style.display = "none";
    }, 900);
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch (e) {}
  }

  function openGate(instant) {
    if (opened) return;
    opened = true;

    // Music must never block or break the entrance animation.
    try {
      var musicAttempt = tryPlayOnGesture();
      if (musicAttempt && typeof musicAttempt.catch === "function") {
        musicAttempt.catch(function () {});
      }
    } catch (audioStartError) {
      console.warn("Music could not start, continuing without audio.", audioStartError);
    }

    if (instant || reduced) {
      showSite();
      finishGate();
      return;
    }

    if (gate) gate.classList.add("opening");
    setTimeout(showSite, 3400);   // reveal content after doors open
    setTimeout(finishGate, 4600); // total 4–5s
  }

  if (openBtn) openBtn.addEventListener("click", function () { openGate(false); });
  if (skipBtn) skipBtn.addEventListener("click", function () { openGate(true); });

  if (alreadySeen) {
    // Skip the cinematic intro for returning visitors in the same session.
    // Defer until the complete script (including the audio player) is initialized.
    setTimeout(function () { openGate(true); }, 0);
  }

  /* ------------------------------------------------------
     3) COUNTDOWN — 2 August 2026, 20:00 (+03:00)
     ------------------------------------------------------ */
  var TARGET = new Date("2026-08-02T20:00:00+03:00").getTime();
  var els = {
    days: $("cdDays"), hours: $("cdHours"), mins: $("cdMins"), secs: $("cdSecs")
  };
  var cdDone = $("cdDone");
  var cdWrap = $("countdown");
  var last = {};

  function toWestern(n, pad) {
    var s = String(n);
    while (s.length < (pad || 2)) s = "0" + s;
    return s;
  }
  function setVal(el, key, value) {
    if (!el) return;
    if (last[key] === value) return;
    last[key] = value;
    el.textContent = value;
    el.classList.remove("tick");
    void el.offsetWidth;
    el.classList.add("tick");
  }
  function tickCountdown() {
    var diff = TARGET - Date.now();
    if (diff <= 0) {
      if (cdWrap) cdWrap.hidden = true;
      if (cdDone) cdDone.hidden = false;
      return;
    }
    var s = Math.floor(diff / 1000);
    setVal(els.days, "d", toWestern(Math.floor(s / 86400), 3));
    setVal(els.hours, "h", toWestern(Math.floor((s % 86400) / 3600)));
    setVal(els.mins, "m", toWestern(Math.floor((s % 3600) / 60)));
    setVal(els.secs, "s", toWestern(s % 60));
  }
  tickCountdown();
  setInterval(tickCountdown, 1000);

  /* ------------------------------------------------------
     4) SCROLL REVEALS
     ------------------------------------------------------ */
  var io = null;
  function observeReveals() {
    if (!("IntersectionObserver" in window) || reduced) {
      [].forEach.call(document.querySelectorAll(".reveal"), function (n) { n.classList.add("in"); });
      return;
    }
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e, i) {
          if (e.isIntersecting) {
            var el = e.target;
            setTimeout(function () { el.classList.add("in"); }, i * 110);
            io.unobserve(el);
          }
        });
      }, { threshold: 0.14, rootMargin: "0px 0px -8% 0px" });
    }
    [].forEach.call(document.querySelectorAll(".reveal:not(.in)"), function (n) { io.observe(n); });
  }

  // Safety net for fast/jump scrolling: reveal anything already inside the viewport.
  function sweepReveals() {
    [].forEach.call(document.querySelectorAll(".reveal:not(.in)"), function (n) {
      var r = n.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.94 && r.bottom > 0) {
        n.classList.add("in");
        if (io) io.unobserve(n);
      }
    });
  }
  window.addEventListener("scroll", sweepReveals, { passive: true });
  window.addEventListener("resize", sweepReveals);


  /* ------------------------------------------------------
     5) PARALLAX
     ------------------------------------------------------ */
  var heroBg = document.querySelector(".hero-bg");
  var heroClouds = document.querySelector(".hero-clouds");
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking || reduced) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY;
      if (heroBg) heroBg.style.transform = "scale(1.08) translateY(" + y * 0.16 + "px)";
      if (heroClouds) heroClouds.style.transform = "translateY(" + y * -0.07 + "px)";
      ticking = false;
    });
  }, { passive: true });

  /* ------------------------------------------------------
     6) MUSIC PLAYER
     ------------------------------------------------------ */
  var audio = $("backgroundMusic");
  var player = $("player");
  var playBtn = $("playBtn");
  var volume = $("volume");
  var audioError = $("audioError");

  var MUTE_KEY = "sw_music_muted";
  var userMuted = false;
  try { userMuted = sessionStorage.getItem(MUTE_KEY) === "1"; } catch (e) {}

  var targetVol = 0.55;
  if (volume) targetVol = (parseInt(volume.value, 10) || 55) / 100;
  if (audio) audio.volume = 0;

  function showError() {
    if (audioError) audioError.hidden = false;
  }
  function hideError() {
    if (audioError) audioError.hidden = true;
  }

  if (audio) audio.addEventListener("error", showError);
  var src = audio ? audio.querySelector("source") : null;
  if (src) src.addEventListener("error", showError);

  var fadeTimer = null;
  function fadeTo(target, done) {
    if (!audio) {
      if (done) done();
      return;
    }
    if (fadeTimer) clearInterval(fadeTimer);
    var step = (target - audio.volume) / 24;
    fadeTimer = setInterval(function () {
      audio.volume = Math.min(1, Math.max(0, audio.volume + step));
      if (Math.abs(audio.volume - target) < 0.03) {
        audio.volume = Math.min(1, Math.max(0, target));
        clearInterval(fadeTimer); fadeTimer = null;
        if (done) done();
      }
    }, 40);
  }

  function markPlaying(on) {
    if (player) player.classList.toggle("playing", on);
    if (playBtn) playBtn.setAttribute("aria-label", on ? "إيقاف الموسيقى" : "تشغيل الموسيقى");
  }

  function play(fromGesture) {
    if (!audio || typeof audio.play !== "function") {
      markPlaying(false);
      showError();
      return Promise.resolve(false);
    }

    var p;
    try {
      p = audio.play();
    } catch (err) {
      markPlaying(false);
      showError();
      return Promise.resolve(false);
    }

    if (p && p.then) {
      return p.then(function () {
        hideError();
        markPlaying(true);
        fadeTo(targetVol);
        return true;
      }).catch(function (err) {
        markPlaying(false);
        if (audio.error || (err && err.name !== "NotAllowedError" && err.name !== "AbortError")) {
          showError();
        } else if (!fromGesture) {
          // autoplay blocked — the visible player button is the fallback control.
        }
        return false;
      });
    } else {
      markPlaying(true);
      fadeTo(targetVol);
      return Promise.resolve(true);
    }
  }

  function pause() {
    if (!audio || typeof audio.pause !== "function") {
      markPlaying(false);
      return;
    }
    fadeTo(0, function () { audio.pause(); });
    markPlaying(false);
  }

  function tryPlayOnGesture() {
    if (userMuted) return Promise.resolve(false);
    return play(true);
  }

  if (playBtn) playBtn.addEventListener("click", function (e) {
    e.preventDefault();
    if (!audio) {
      showError();
      return;
    }
    if (audio.paused) {
      userMuted = false;
      try { sessionStorage.setItem(MUTE_KEY, "0"); } catch (err) {}
      play(true);
    } else {
      userMuted = true;
      try { sessionStorage.setItem(MUTE_KEY, "1"); } catch (err) {}
      pause();
    }
  });

  if (volume) {
    volume.addEventListener("input", function () {
      targetVol = (parseInt(volume.value, 10) || 0) / 100;
      if (!audio.paused) {
        if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
        audio.volume = targetVol;
      }
    });
  }

  // Keep the visible control synchronized with the real audio state.
  if (audio) {
    audio.addEventListener("play", function () { markPlaying(true); });
    audio.addEventListener("pause", function () { markPlaying(false); });
    audio.addEventListener("ended", function () { markPlaying(false); });
  }

  // First interaction anywhere may start the music (once).
  var firstInteractionDone = false;
  ["pointerdown", "keydown", "touchstart"].forEach(function (ev) {
    document.addEventListener(ev, function once() {
      if (firstInteractionDone) return;
      firstInteractionDone = true;
      tryPlayOnGesture();
    }, { once: true, passive: true });
  });

  /* ------------------------------------------------------
     7) PARTICLES — petals, feathers, sparkles, butterflies
     ------------------------------------------------------ */
  var canvas = $("fx");
  var ctx = canvas ? canvas.getContext("2d") : null;
  var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  var particles = [];

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function resize() {
    if (!canvas || !ctx) return;
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  }

  function make(type) {
    return {
      type: type,
      x: rnd(-40, W + 40),
      y: rnd(-H * 0.5, H),
      s: type === "sparkle" ? rnd(0.7, 2.1) : type === "butterfly" ? rnd(7, 12) : rnd(5, 14),
      vy: type === "sparkle" ? rnd(0.06, 0.28) : rnd(0.18, 0.6),
      vx: rnd(-0.3, 0.3),
      rot: rnd(0, Math.PI * 2),
      vr: rnd(-0.01, 0.01),
      sway: rnd(0.4, 1.5),
      phase: rnd(0, Math.PI * 2),
      alpha: rnd(0.3, 0.8),
      rose: Math.random() < 0.35,
      blur: Math.random() < 0.3
    };
  }

  function build() {
    var base = Math.round(Math.min(100, Math.max(36, (W * H) / 18000)));
    particles = [];
    var i;
    for (i = 0; i < Math.round(base * 0.34); i++) particles.push(make("petal"));
    for (i = 0; i < Math.round(base * 0.2); i++) particles.push(make("flower"));
    for (i = 0; i < Math.round(base * 0.18); i++) particles.push(make("feather"));
    for (i = 0; i < Math.round(base * 0.22); i++) particles.push(make("sparkle"));
    for (i = 0; i < Math.max(2, Math.round(base * 0.05)); i++) particles.push(make("butterfly"));
  }

  function drawFlower(p) {
    var petals = 5, r = p.s;
    ctx.fillStyle = p.rose ? "rgba(232,203,194,0.92)" : "rgba(255,253,250,0.95)";
    ctx.shadowColor = "rgba(232,216,195,0.9)"; ctx.shadowBlur = 10;
    for (var i = 0; i < petals; i++) {
      var a = (Math.PI * 2 / petals) * i;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.52, r * 0.3, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.fillStyle = "rgba(200,170,131,0.95)";
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawPetal(p) {
    ctx.fillStyle = p.rose ? "rgba(214,170,162,0.85)" : "rgba(255,252,247,0.94)";
    ctx.shadowColor = "rgba(241,216,203,0.9)"; ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.s * 0.6, p.s * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  function drawFeather(p) {
    var l = p.s * 1.5;
    ctx.strokeStyle = "rgba(255,253,250,0.95)";
    ctx.fillStyle = "rgba(255,253,250,0.8)";
    ctx.shadowColor = "rgba(232,216,195,0.95)"; ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(0, -l);
    ctx.quadraticCurveTo(p.s * 0.55, 0, 0, l);
    ctx.quadraticCurveTo(-p.s * 0.55, 0, 0, -l);
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(0, -l); ctx.lineTo(0, l); ctx.stroke();
    ctx.shadowBlur = 0;
  }
  function drawSparkle(p, t) {
    var a = p.alpha * (0.4 + 0.6 * Math.sin(t * 0.003 + p.phase));
    ctx.fillStyle = "rgba(232,216,195," + a + ")";
    ctx.shadowColor = "rgba(200,170,131,0.9)"; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(0, 0, p.s, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  function drawButterfly(p, t) {
    var flap = Math.abs(Math.sin(t * 0.008 + p.phase));
    var w = p.s * (0.35 + flap * 0.85);
    ctx.fillStyle = p.rose ? "rgba(241,216,203,0.9)" : "rgba(255,253,250,0.92)";
    ctx.shadowColor = "rgba(232,216,195,0.9)"; ctx.shadowBlur = 11;
    ctx.beginPath(); ctx.ellipse(-w * 0.6, -p.s * 0.2, w, p.s * 0.55, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.6, -p.s * 0.2, w, p.s * 0.55, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-w * 0.45, p.s * 0.45, w * 0.7, p.s * 0.4, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.45, p.s * 0.45, w * 0.7, p.s * 0.4, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(184,148,120,0.6)";
    ctx.beginPath(); ctx.ellipse(0, 0, p.s * 0.1, p.s * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  }

  var lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (!ctx) return;
    if (t - lastT < 16) return;
    lastT = t;
    if (document.hidden) return;
    ctx.clearRect(0, 0, W, H);

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];

      if (p.type === "butterfly") {
        p.x += p.vx * 2.1 + Math.sin(t * 0.001 + p.phase) * 0.6;
        p.y += Math.sin(t * 0.0016 + p.phase) * 0.5 + p.vy * 0.2;
      } else {
        p.y += p.vy;
        p.x += p.vx + Math.sin((p.y + p.phase * 100) * 0.006) * p.sway * 0.35;
        p.rot += p.vr;
      }

      if (p.y > H + 60) { p.y = -50; p.x = rnd(-40, W + 40); }
      if (p.y < -120) p.y = H + 40;
      if (p.x > W + 70) p.x = -60;
      if (p.x < -70) p.x = W + 60;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      if (p.blur) ctx.filter = "blur(1.3px)";
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.type === "flower") drawFlower(p);
      else if (p.type === "petal") drawPetal(p);
      else if (p.type === "feather") drawFeather(p);
      else if (p.type === "sparkle") drawSparkle(p, t);
      else drawButterfly(p, t);

      ctx.restore();
    }
  }

  window.addEventListener("resize", resize);
  resize();
  if (ctx && !reduced) requestAnimationFrame(frame);
  else if (ctx) ctx.clearRect(0, 0, W, H);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && ctx) ctx.clearRect(0, 0, W, H);
  });
})();
