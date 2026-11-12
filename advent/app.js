// Jen's Advent of Love - the logic. Words live in letters.js, looks live in styles.css.

(function () {
  "use strict";

  // ---------- Settings you can change ----------
  var CONFIG = {
    recipient: "Jen",          // who the letters are for
    from: "Your love",         // the sign-off at the bottom of each letter
    year: 2026,                // the December that the doors open in
    imageFolder: "images/",    // where optional background photos go
    imageTypes: ["jpg", "jpeg", "png", "webp"] // file types tried for each day
  };

  var TOTAL_DOORS = 24;
  var DECEMBER = 11; // JavaScript months start at 0, so December is 11
  var READ_KEY = "jen-advent-read";

  // ---------- Testing helpers (only work on your own computer) ----------
  // ?preview=1        opens every door
  // ?date=2026-12-05  pretends today is that date
  var params = new URLSearchParams(window.location.search);
  var isLocal =
    window.location.protocol === "file:" ||
    ["localhost", "127.0.0.1", "[::1]"].indexOf(window.location.hostname) !== -1;
  var previewAll = isLocal && params.get("preview") === "1";
  var fakeDate = null;
  if (isLocal && /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "")) {
    var p = params.get("date").split("-");
    fakeDate = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }

  function now() {
    return fakeDate ? new Date(fakeDate.getTime()) : new Date();
  }

  // ---------- The lock ----------
  // Door N unlocks at midnight on December N and then stays open forever.
  function unlockAt(day) {
    return new Date(CONFIG.year, DECEMBER, day, 0, 0, 0);
  }
  function isUnlocked(day) {
    return previewAll || now().getTime() >= unlockAt(day).getTime();
  }

  // ---------- Remembering which letters were read (nice-to-have only) ----------
  function loadRead() {
    try {
      return JSON.parse(localStorage.getItem(READ_KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function saveRead(list) {
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(list));
    } catch (e) { /* storage is blocked, that is fine */ }
  }
  var readDays = loadRead();

  // ---------- Page pieces ----------
  var doorsEl = document.getElementById("doors");
  var countEl = document.getElementById("top-count");
  var toastEl = document.getElementById("toast");
  var dialog = document.getElementById("letter-dialog");
  var photoEl = document.getElementById("letter-photo");
  var paperEl = document.getElementById("letter-paper");
  var els = {
    day: document.getElementById("letter-day"),
    title: document.getElementById("letter-title"),
    quote: document.getElementById("letter-quote"),
    hello: document.getElementById("letter-hello"),
    body: document.getElementById("letter-body"),
    poem: document.getElementById("letter-poem"),
    signoff: document.getElementById("letter-signoff"),
    prev: document.getElementById("letter-prev"),
    next: document.getElementById("letter-next"),
    close: document.getElementById("letter-close")
  };

  var doorButtons = {};
  var currentDay = null;
  var opener = null;
  var toastTimer = null;
  var photoToken = 0;

  document.getElementById("page-title").textContent = CONFIG.recipient + "'s Advent of Love";
  document.title = CONFIG.recipient + "'s Advent of Love";

  function dateLabel(day) {
    return "December " + day;
  }

  // ---------- Doors ----------
  function buildDoors() {
    for (var day = 1; day <= TOTAL_DOORS; day++) {
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "door";
      btn.dataset.day = String(day);

      var icon = document.createElement("span");
      icon.className = "door-icon";
      icon.setAttribute("aria-hidden", "true");

      var num = document.createElement("span");
      num.className = "door-number";
      num.textContent = String(day);

      var label = document.createElement("span");
      label.className = "door-label";

      btn.appendChild(icon);
      btn.appendChild(num);
      btn.appendChild(label);
      btn.addEventListener("click", onDoorClick);

      li.appendChild(btn);
      doorsEl.appendChild(li);
      doorButtons[day] = { btn: btn, icon: icon, label: label };
    }
  }

  function refreshDoors() {
    var openCount = 0;
    var nextLockedDay = null;

    for (var day = 1; day <= TOTAL_DOORS; day++) {
      var d = doorButtons[day];
      var open = isUnlocked(day);
      var read = readDays.indexOf(day) !== -1;

      d.btn.classList.toggle("is-open", open);
      d.btn.classList.toggle("is-locked", !open);
      d.btn.classList.toggle("is-read", open && read);

      if (open) {
        openCount++;
        d.icon.textContent = read ? "♥" : "✨";
        d.label.textContent = read ? "Read" : "Open me";
        d.btn.setAttribute("aria-label", "Door " + day + ", open. Read letter " + day + ".");
      } else {
        if (nextLockedDay === null) nextLockedDay = day;
        d.icon.textContent = "🔒";
        d.label.textContent = "Opens Dec " + day;
        d.btn.setAttribute("aria-label", "Door " + day + ", locked until " + dateLabel(day));
      }
    }

    if (openCount === TOTAL_DOORS) {
      countEl.textContent = "All 24 letters are open. I love you.";
    } else if (openCount === 0) {
      countEl.textContent = "Your first letter opens on " + dateLabel(1) + ".";
    } else {
      countEl.textContent =
        openCount + " of 24 letters open. The next one opens on " + dateLabel(nextLockedDay) + ".";
    }
  }

  function onDoorClick(event) {
    var btn = event.currentTarget;
    var day = Number(btn.dataset.day);

    // The lock is checked again at click time, so the page cannot be fooled by staying open.
    if (!isUnlocked(day)) {
      btn.classList.remove("shake");
      void btn.offsetWidth; // restart the shake animation
      btn.classList.add("shake");
      showToast("Door " + day + " opens on " + dateLabel(day) + ". Come back then, love!");
      return;
    }
    opener = btn;
    openLetter(day);
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 3200);
  }

  // ---------- Letters ----------
  function findLetter(day) {
    var list = window.LETTERS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].day === day) return list[i];
    }
    return null;
  }

  function fillParagraphs(container, lines) {
    container.textContent = "";
    lines.forEach(function (line) {
      var p = document.createElement("p");
      p.textContent = line;
      container.appendChild(p);
    });
  }

  function openLetter(day) {
    // Last safety check: never put a locked letter's words on the page.
    if (!isUnlocked(day)) return;
    var letter = findLetter(day);
    if (!letter) return;

    currentDay = day;
    els.day.textContent = "Letter " + day + " · " + dateLabel(day);
    els.title.textContent = letter.title;
    els.quote.textContent = "“" + letter.quote + "”";
    els.hello.textContent = "My dearest " + CONFIG.recipient + ",";
    fillParagraphs(els.body, letter.body);
    fillParagraphs(els.poem, letter.poem);
    els.signoff.textContent = "Forever yours,\n" + CONFIG.from;

    els.prev.disabled = !(day > 1 && isUnlocked(day - 1));
    els.next.disabled = !(day < TOTAL_DOORS && isUnlocked(day + 1));

    loadBackground(day);
    paperEl.scrollTop = 0;

    if (!dialog.open) dialog.showModal();

    if (readDays.indexOf(day) === -1) {
      readDays.push(day);
      saveRead(readDays);
      refreshDoors();
    }
  }

  function clearLetter() {
    [els.day, els.title, els.quote, els.hello, els.body, els.poem, els.signoff].forEach(function (el) {
      el.textContent = "";
    });
    photoEl.style.removeProperty("--letter-bg");
    paperEl.classList.remove("has-photo");
    currentDay = null;
  }

  // ---------- Background photos ----------
  // Looks for images/day-07.jpg (then .jpeg, .png, .webp). No photo? The soft paper stays.
  function loadBackground(day) {
    photoToken++;
    var myToken = photoToken;
    photoEl.style.removeProperty("--letter-bg");
    paperEl.classList.remove("has-photo");

    var name = CONFIG.imageFolder + "day-" + (day < 10 ? "0" + day : String(day));
    var index = 0;

    function tryNext() {
      if (index >= CONFIG.imageTypes.length || myToken !== photoToken) return;
      var url = name + "." + CONFIG.imageTypes[index++];
      var img = new Image();
      img.onload = function () {
        if (myToken !== photoToken) return;
        photoEl.style.setProperty("--letter-bg", 'url("' + url + '")');
        paperEl.classList.add("has-photo");
      };
      img.onerror = tryNext;
      img.src = url;
    }
    tryNext();
  }

  // ---------- Dialog controls ----------
  els.close.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close(); // click on the dark area outside
  });
  dialog.addEventListener("close", function () {
    clearLetter();
    if (opener) opener.focus();
  });
  els.prev.addEventListener("click", function () {
    if (currentDay) openLetter(currentDay - 1);
  });
  els.next.addEventListener("click", function () {
    if (currentDay) openLetter(currentDay + 1);
  });

  // ---------- Snow ----------
  function makeSnow() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var snow = document.querySelector(".snow");
    for (var i = 0; i < 40; i++) {
      var f = document.createElement("span");
      var size = 2 + Math.random() * 4;
      f.className = "flake";
      f.style.left = Math.random() * 100 + "%";
      f.style.width = f.style.height = size + "px";
      f.style.opacity = String(0.4 + Math.random() * 0.5);
      f.style.animationDuration = 8 + Math.random() * 12 + "s";
      f.style.animationDelay = -Math.random() * 20 + "s";
      snow.appendChild(f);
    }
  }

  // ---------- Start ----------
  buildDoors();
  refreshDoors();
  makeSnow();

  // Re-check the lock every minute so a page left open at midnight unlocks itself.
  setInterval(refreshDoors, 60 * 1000);
})();
