// سطر — تنسيق الصفحات، المظهر، لغة الترجمة، وقارئ القصص.

(function () {
  const root = document.documentElement;
  const data = window.SATR || { stories: [], topics: [], passages: { levels: [], list: [] } };

  /* ---------- Theme ---------- */
  const themeBtn = document.getElementById("themeBtn");
  if (localStorage.getItem("satr-motion") === "off") root.dataset.motion = "off";
  const savedTheme = localStorage.getItem("satr-theme");
  if (savedTheme === "light" || savedTheme === "dark") {
    root.dataset.theme = savedTheme;
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      localStorage.setItem("satr-theme", next);
    });
  }

  /* ---------- Translation language ---------- */
  let lang = localStorage.getItem("satr-lang") === "es" ? "es" : "ar";

  function applyLang() {
    document.querySelectorAll("[data-ar]").forEach((el) => {
      const text = el.getAttribute("data-" + lang);
      if (text) el.textContent = text;
      el.setAttribute("lang", lang);
      el.setAttribute("dir", lang === "es" ? "ltr" : "rtl");
    });
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      const on = btn.dataset.lang === lang;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-lang]");
    if (!btn) return;
    lang = btn.dataset.lang === "es" ? "es" : "ar";
    localStorage.setItem("satr-lang", lang);
    applyLang();
  });

  /* ---------- صوت القارئ: فتاة أو رجل فقط ---------- */
  // الكود يختار أحسن صوت إنجليزي من الجنس المختار. بلا قائمة أسماء وبلا سرعة.
  let voiceGender = localStorage.getItem("satr-voice") === "man" ? "man" : "girl";
  let voiceAccent = localStorage.getItem("satr-accent") === "gb" ? "gb" : "us";
  let speechRate = parseFloat(localStorage.getItem("satr-rate"));
  if (!(speechRate >= 0.5 && speechRate <= 1.5)) speechRate = 0.9;
  let cachedVoice = null;

  function pickVoice() {
    if (!("speechSynthesis" in window)) return null;
    if (cachedVoice) return cachedVoice;
    const female = ["zira", "aria", "jenny", "samantha", "google us english", "google uk english female", "female", "woman"];
    const male = ["david", "mark", "guy", "christopher", "daniel", "google uk english male", "male", "man"];
    const names = voiceGender === "girl" ? female : male;
    const wanted = voiceAccent === "gb" ? /en[-_]gb/i : /en[-_]us/i;
    const en = (window.speechSynthesis.getVoices() || []).filter((v) => /^en[-_]/i.test(v.lang || ""));
    const score = (v) => {
      const n = (v.name || "").toLowerCase();
      return (/natural|enhanced|premium|neural/.test(n) ? 30 : 0)
        + (v.localService === false ? 20 : 0)
        + (wanted.test(v.lang || "") ? 40 : 0);
    };
    let pool = en.filter((v) => names.some((n) => (v.name || "").toLowerCase().includes(n)));
    if (!pool.length) pool = en;
    cachedVoice = pool.sort((a, b) => score(b) - score(a))[0] || null;
    return cachedVoice;
  }

  function makeUtterance(text) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voiceAccent === "gb" ? "en-GB" : "en-US";
    const v = pickVoice();
    if (v) u.voice = v;
    u.rate = speechRate;
    u.volume = 1;
    return u;
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.addEventListener("voiceschanged", () => { cachedVoice = null; });
  }

  // وضع الصوت: جهاز (افتراضي) أو عالٍ سحابي (Speechify). المفتاح يُقرأ مرة عند البدء.
  // الافتراضي صوت سحابي عالٍ إن كان الموقع مخدومًا (https أو خادم محلي). وإلا صوت الجهاز.
  const savedMode = localStorage.getItem("satr-voice-mode");
  const canReachServer = location.protocol === "https:" || location.protocol === "http:";
  let voiceMode = savedMode ? (savedMode === "device" ? "device" : "cloud") : (canReachServer ? "cloud" : "device");
  const cloudKey = (window.SATR_TTS_KEY || "").trim();
  const cloudApi = cloudKey ? "https://api.speechify.ai/v1/audio/speech" : "/api/tts";
  const cloudVoices = { girl: "sabrina", man: "alfonso", manGb: "alec" };
  let cloudAudio = null;
  let cloudToken = 0;

  function stopCloud() {
    cloudToken++;
    if (cloudAudio) { try { cloudAudio.onended = null; cloudAudio.onerror = null; cloudAudio.pause(); cloudAudio.remove(); } catch (e) {} cloudAudio = null; }
  }

  function speakLocal(text, onend) {
    if (!("speechSynthesis" in window)) { if (onend) onend(); return; }
    window.speechSynthesis.cancel();
    const u = makeUtterance(text);
    if (onend) u.onend = onend;
    window.speechSynthesis.speak(u);
  }

  // ذاكرة صغيرة داخل الصفحة: نفس الجملة بصوت واحد لا تُطلب مرتين.
  const cloudCache = new Map();

  async function speakCloud(text, onend) {
    const my = ++cloudToken;
    const cacheKey = voiceGender + "|" + voiceAccent + "|" + text;
    const cached = cloudCache.get(cacheKey);
    if (cached) {
      try {
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();
        const audio0 = new Audio(cached);
        audio0.dataset.cloud = "1";
        document.body.appendChild(audio0);
        cloudAudio = audio0;
        audio0.onended = () => { audio0.remove(); if (cloudAudio === audio0) cloudAudio = null; if (onend) onend(); };
        audio0.onerror = () => { audio0.remove(); if (cloudAudio === audio0) cloudAudio = null; if (onend) onend(); };
        await audio0.play();
        return;
      } catch (e) { /* يُعاد الطلب من الخادم */ }
    }
    // بلا مفتاح مباشر: نطلب من خادم الموقع نفسه (/api/tts) الذي يحمل المفتاح.
    try {
      const res = await fetch(cloudApi, {
        method: "POST",
        headers: cloudKey
          ? { "Content-Type": "application/json", "Authorization": "Bearer " + cloudKey }
          : { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: text,
          voice_id: voiceGender === "man" ? (voiceAccent === "gb" ? cloudVoices.manGb : cloudVoices.man) : cloudVoices.girl,
          model: "simba-3.5",
          language: voiceAccent === "gb" ? "en-GB" : "en-US",
          audio_format: "mp3"
        })
      });
      if (!res.ok) throw new Error("cloud " + res.status);
      const data = await res.json();
      if (my !== cloudToken) return;
      if (!data || !data.audio_data) throw new Error("no audio");
      const bytes = Uint8Array.from(atob(data.audio_data), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
      if (cloudCache.size < 200) cloudCache.set(cacheKey, url);
      else URL.revokeObjectURL(url);
      const src = cloudCache.has(cacheKey) ? cloudCache.get(cacheKey) : url;
      const audio = new Audio(src);
      audio.dataset.cloud = "1";
      document.body.appendChild(audio);
      cloudAudio = audio;
      audio.onended = () => { audio.remove(); if (cloudAudio === audio) cloudAudio = null; if (onend) onend(); };
      audio.onerror = () => { audio.remove(); if (cloudAudio === audio) cloudAudio = null; if (onend) onend(); };
      await audio.play();
    } catch (e) {
      if (my === cloudToken) speakLocal(text, onend);
    }
  }

  // نقطة التشغيل الواحدة لكل الصفحات. الجهاز افتراضي، والسحابي عند الاختيار ووجود مفتاح.
  function speakText(text, onend) {
    if (voiceMode === "cloud") {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      speakCloud(text, onend);
    } else {
      stopCloud();
      speakLocal(text, onend);
    }
  }

  // لونّ كل مجموعة أزرار حسب قيمتها المحفوظة، في كل الصفحات واللوحة.
  function paintSettingGroup(attr, value) {
    document.querySelectorAll("[" + attr + "]").forEach((b) => {
      const on = b.getAttribute(attr) === value;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  function paintVoiceButtons() {
    paintSettingGroup("data-voice-girl", voiceGender === "girl" ? "" : "__never__");
    paintSettingGroup("data-voice-man", voiceGender === "man" ? "" : "__never__");
  }

  document.addEventListener("click", (event) => {
    const girl = event.target.closest("[data-voice-girl]");
    const man = event.target.closest("[data-voice-man]");
    if (girl || man) {
      voiceGender = girl ? "girl" : "man";
      cachedVoice = null;
      localStorage.setItem("satr-voice", voiceGender);
      paintVoiceButtons();
      return;
    }
    const accent = event.target.closest("[data-accent-pick]");
    if (accent) {
      voiceAccent = accent.dataset.accentPick === "gb" ? "gb" : "us";
      cachedVoice = null;
      localStorage.setItem("satr-accent", voiceAccent);
      paintSettingGroup("data-accent-pick", voiceAccent);
  paintSettingGroup("data-voice-mode", voiceMode);
      return;
    }
    const fontBtn = event.target.closest("[data-font-pick]");
    if (fontBtn) {
      applyFontSize(fontBtn.dataset.fontPick);
      return;
    }
    const modeBtn = event.target.closest("[data-voice-mode]");
    if (modeBtn) {
      voiceMode = modeBtn.dataset.voiceMode === "cloud" ? "cloud" : "device";
      localStorage.setItem("satr-voice-mode", voiceMode);
      stopCloud();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      paintSettingGroup("data-voice-mode", voiceMode);
    }
  });
  paintVoiceButtons();
  paintSettingGroup("data-accent-pick", voiceAccent);

  // حجم الخط: صغير / متوسط / كبير. يُطبق على الجذر ويُحفظ.
  function applyFontSize(size) {
    const ok = ["small", "medium", "large"].includes(size) ? size : "medium";
    const px = ok === "small" ? "15px" : ok === "large" ? "18px" : "16px";
    root.style.fontSize = px;
    localStorage.setItem("satr-font", ok);
    paintSettingGroup("data-font-pick", ok);
  }
  applyFontSize(localStorage.getItem("satr-font") || "medium");

  /* ---------- أصوات الضغط ---------- */
  let clickCtx = null;

  function audioCtxInit() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!clickCtx) clickCtx = new Ctor();
    if (clickCtx.state === "suspended") clickCtx.resume();
    return clickCtx;
  }

  function playTone(freq, dur, level, type, delay) {
    const ctx = audioCtxInit();
    if (!ctx) return;
    const at = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level || 0.03, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.03);
  }

  // الصوت يحتاج لمسة أولى من المستخدم.
  document.addEventListener("pointerdown", () => audioCtxInit(), { once: true });
  document.addEventListener(
    "click",
    (event) => {
      const el = event.target.closest("a, button");
      if (!el || el.disabled) return;
      playTone(540, 0.05, 0.018, "triangle");
    },
    true
  );

  /* ---------- Card builders ---------- */
  const toneClass = (tone) => "cvr-" + (tone || "a2");

  // صورة مخصصة لكل قصة، حسب محتوى نصها بالضبط. بلا تكرار.
  const storyImages = {
    "missing-wallet": "assets/wallet.jpg",
    "hate-broccoli": "assets/broccoli.jpg",
    "procrastinate": "assets/deskphone.jpg",
    "blue-umbrella": "assets/umbrella.jpg",
    "first-bus": "assets/bus.jpg",
    "small-fire": "assets/fire.jpg",
    "lost-phone": "assets/phone.jpg",
    "sunday-market": "assets/market.jpg",
    "say-no": "assets/calendar.jpg",
    "habit": "assets/habit.jpg",
    "night-city": "assets/nightcity.jpg",
    "art-of-listening": "assets/listening.jpg",
    "slow-fix": "assets/bridge.jpg",
    "night-notes": "assets/train.jpg",
    "cheap-things": "assets/shoes.jpg"
  };
  const listenImages = {
    "cafe": "assets/cafe.jpg",
    "night-train": "assets/train.jpg",
    "forget-names": "assets/names.jpg",
    "bakery": "assets/bakery.jpg",
    "mountains": "assets/mountains.jpg",
    "cool-cities": "assets/coolcity.jpg"
  };
  const topicImages = {
    "Gaming": "assets/gaming.jpg",
    "Baking": "assets/baking.jpg",
    "Clothes": "assets/clothes.jpg",
    "Animals": "assets/animals.jpg",
    "Family": "assets/family.jpg",
    "Colours": "assets/colours.jpg",
    "Weather": "assets/weather.jpg",
    "In the Kitchen": "assets/kitchen.jpg"
  };
  // صورة مخصصة لكل نص، حسب عنوانه ومحتواه بالضبط. بلا تكرار داخل صفحة النصوص.
  const passageImages = {
    "The Blue Umbrella": "assets/umbrella.jpg",
    "My First Bus": "assets/bus2.jpg",
    "Breakfast with Grandma": "assets/eggs.jpg",
    "A Letter from Lisbon": "assets/lisbon.jpg",
    "Two Eggs and a Kettle": "assets/cooking.jpg",
    "The Locked Bicycle": "assets/biking.jpg",
    "Ten Minutes to the Bridge": "assets/bridge.jpg",
    "Smoke in the Kitchen": "assets/fire.jpg",
    "A Coat in the Rain": "assets/raincoat.jpg",
    "The Night Bus": "assets/nightbus.jpg",
    "A Table by the Window": "assets/cafe2.jpg",
    "Why We Wait": "assets/deskphone.jpg",
    "Sunday Tomatoes": "assets/market.jpg",
    "The Free Sunday": "assets/calendar.jpg",
"The Card with Three Rules": "assets/notebook.jpg",
    "Two Minutes Late": "assets/clock.jpg",
    "The Night Shift": "assets/nightcity.jpg",
"Small Actions, Big Year": "assets/steps.jpg",
    "The Question That Opens": "assets/listening.jpg",
    "Silence Between Words": "assets/coffee.jpg",
    "The Slow Fix": "assets/repair.jpg", 
    "Bridge, River, Town": "assets/river.jpg",
    "Notes from a Night Train": "assets/train.jpg",
"One Sentence a Night": "assets/nighttrain.jpg",
    "The Cost of Cheap": "assets/shoes.jpg"
  };
  const storyImage = (story) => storyImages[story.id] || "assets/hero-reading.jpg";

  function storyCard(story) {
    return (
      '<a class="story-card" href="read.html?story=' + story.id + '" data-reveal>' +
        '<div class="cover ' + toneClass(story.tone) + '">' +
          '<img class="cover-photo" src="' + storyImage(story) + '" alt="" loading="lazy" />' +
          '<span class="lvl">' + story.level + "</span>" +
          '<span class="glyph">' + story.title.charAt(0) + "</span>" +
        "</div>" +
        '<div class="story-body">' +
          "<h3>" + story.title + "</h3>" +
          '<p class="sub" data-ar="' + story.titleAr + '" data-es="' + story.titleEs + '">' + story.titleAr + "</p>" +
          '<p class="desc" data-ar="' + story.descAr + '" data-es="' + story.descEs + '">' + story.descAr + "</p>" +
        "</div>" +
      "</a>"
    );
  }

  const storiesHome = document.getElementById("homeStories");
  if (storiesHome) {
    storiesHome.innerHTML = data.stories.slice(0, 3).map(storyCard).join("");
  }

  const storyGrid = document.getElementById("storyGrid");
  if (storyGrid) {
    let level = "all";

    function paint() {
      const list = level === "all" ? data.stories : data.stories.filter((s) => s.level === level);
      storyGrid.innerHTML = list.map(storyCard).join("");
      applyLang();
    }

    document.querySelectorAll("[data-level]").forEach((btn) => {
      btn.addEventListener("click", () => {
        level = btn.dataset.level;
        document.querySelectorAll("[data-level]").forEach((b) => b.classList.toggle("is-on", b === btn));
        paint();
      });
    });

    paint();
  }

  /* ---------- Topics ---------- */
  const topicGrid = document.getElementById("topicGrid");
  if (topicGrid) {
    topicGrid.innerHTML = data.topics
      .map((topic) => {
        const pct = Math.round((topic.learned / topic.count) * 100);
        return (
          '<a class="topic-card" href="vocab.html#">' +
            '<div class="cover ' + toneClass(topic.tone) + '">' +
              '<img class="cover-photo" src="' + (topicImages[topic.name] || "assets/hero-reading.jpg") + '" alt="" loading="lazy" />' +
              '<span class="count">' + (topic.learned ? topic.learned + "/" : "") + topic.count + "</span>" +
            "</div>" +
            '<div class="topic-body">' +
              "<h3>" + topic.name + "</h3>" +
              '<span class="count-txt">' + topic.count + " words</span>" +
            "</div>" +
            '<p class="topic-ar">' + topic.ar + "</p>" +
            (topic.learned
              ? '<div class="topic-progress"><i style="width:' + pct + '%"></i></div>'
              : "") +
          "</a>"
        );
      })
      .join("");
  }

  /* ---------- Passages ---------- */
  const levelGrid = document.getElementById("levelGrid");
  if (levelGrid) {
    levelGrid.innerHTML = data.passages.levels
      .map((lvl) => {
        const pct = lvl.total ? Math.round((lvl.done / lvl.total) * 100) : 0;
        const state = '<span dir="ltr">' + lvl.done + " / " + lvl.total + "</span>";
        return (
          '<button type="button" class="level-card" data-plvl="' + lvl.code + '">' +
            '<span class="code">' + lvl.code + "</span>" +
            "<h3>" + lvl.name + "</h3>" +
            '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
            '<div class="state">' + state + "<span>مفتوح</span></div>" +
          "</button>"
        );
      })
      .join("");
  }

  const passageGrid = document.getElementById("passageGrid");
  if (passageGrid) {
    const list = data.passages.list;
    const titleEl = document.getElementById("passageTitle");
    const countEl = document.getElementById("passageCount");
    const lvlNames = { A1: "مبتدئ", A2: "أساسي", B1: "متوسط", B2: "متقدم", C1: "إجادة" };
    let cat = "all";
    let lvl = "all";

    function paintPassages() {
      const rows = list.filter(
        (p) => (cat === "all" || p.cat === cat) && (lvl === "all" || p.tone === lvl.toLowerCase())
      );
      passageGrid.innerHTML = rows.length
        ? rows
            .map((p) => {
              return (
                '<a class="passage-card' + (p.state === "next" ? " upnext" : "") + '" href="read.html?story=' + (p.story || "missing-wallet") + '" data-reveal>' +
                  '<span class="cover ' + toneClass(p.tone) + '">' +
                    '<img class="cover-photo" src="' + (passageImages[p.title] || storyImages[p.story] || "assets/hero-reading.jpg") + '" alt="" loading="lazy" />' +
                  "</span>" +
                  (p.state === "next" ? '<span class="upnext-tag">التالي</span>' : "") +
                  '<div class="content">' +
                    "<h3>" + p.title + "</h3>" +
                    '<p class="meta">' + p.ar + " · " + p.kind + "</p>" +
                    '<span class="start">ابدأ</span>' +
                  "</div>" +
                "</a>"
              );
            })
            .join("")
        : '<p class="empty">لا نصوص في هذا القسم بعد.</p>';
      if (countEl) countEl.textContent = "0 من " + rows.length + " مكتمل";
      if (titleEl) titleEl.textContent = lvl === "all" ? "كل النصوص" : lvl + " · " + lvlNames[lvl];
    }

    document.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cat = btn.dataset.cat;
        document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("is-on", b === btn));
        paintPassages();
      });
    });

    document.querySelectorAll("[data-plvl]").forEach((btn) => {
      btn.addEventListener("click", () => {
        lvl = lvl === btn.dataset.plvl ? "all" : btn.dataset.plvl;
        document.querySelectorAll("[data-plvl]").forEach((b) => b.classList.toggle("is-active", b.dataset.plvl === lvl));
        paintPassages();
      });
    });

    paintPassages();
  }

  /* ---------- Reader ---------- */
  const shell = document.getElementById("readerShell");
  if (shell && data.stories.length) {
    const params = new URLSearchParams(location.search);
    const id = params.get("story") || data.stories[0].id;
    const story = data.stories.find((s) => s.id === id) || data.stories[0];
    const total = story.lines.length;

    const body = document.getElementById("storyBody");
    const count = document.getElementById("count");
    const barFill = document.getElementById("barFill");
    const hint = document.getElementById("hint");
    const trBtn = document.getElementById("trBtn");
    const speakBtn = document.getElementById("speakBtn");

    document.getElementById("mediaTitle").textContent = story.title;
    document.getElementById("mediaSub").textContent = story.titleAr;
    document.getElementById("mediaLevel").textContent = story.level;
    document.getElementById("mediaTime").textContent = story.minutes + " دقائق";
    document.title = story.title + " — سطر";
    const topTitle = document.getElementById("mediaTitleTop");
    if (topTitle) topTitle.textContent = story.title;

    const key = "satr-pos-" + story.id;
    const saved = parseInt(localStorage.getItem(key) || "0", 10) || 0;
    let index = Math.min(Math.max(saved, 0), total - 1);
    let playing = false;
    let token = 0;

    // النص كله في فقرة واحدة مترابطة. كل جملة داخلها قابلة للتحديد.
    const storyText = document.createElement("p");
    storyText.className = "story-text";
    storyText.lang = "en";
    story.lines.forEach((line, i) => {
      const s = document.createElement("span");
      s.className = "sent";
      s.dataset.i = String(i);
      s.textContent = line.en;
      storyText.appendChild(s);
      if (i < total - 1) storyText.appendChild(document.createTextNode(" "));
    });
    const storyTr = document.createElement("p");
    storyTr.className = "story-tr";
    storyTr.setAttribute("data-ar", story.lines.map((l) => l.ar).join(" "));
    storyTr.setAttribute("data-es", story.lines.map((l) => l.es).join(" "));
    storyTr.textContent = story.lines.map((l) => l[lang] || l.ar).join(" ");
    body.append(storyText, storyTr);
    applyLang();

    function mark(i) {
      index = i;
      storyText.querySelectorAll(".sent").forEach((el, k) => el.classList.toggle("is-on", k === i));
      count.textContent = i + 1 + " / " + total;
      barFill.style.width = ((i + 1) / total) * 100 + "%";
      localStorage.setItem(key, String(i));
    }

    function stopSpeech() {
      playing = false;
      token++;
      stopCloud();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      speakBtn.textContent = "▶ استمع للقصة";
      speakBtn.setAttribute("aria-pressed", "false");
    }

    function speakAt(i) {
      if (!("speechSynthesis" in window) && voiceMode !== "cloud") {
        revealQuiz();
        return;
      }
      if (i >= total) {
        stopSpeech();
        hint.textContent = "انتهت القصة.";
        revealQuiz();
        return;
      }
      mark(i);
      const my = token;
      speakText(story.lines[i].en, () => {
        if (my === token) speakAt(i + 1);
      });
    }

    function playFrom(i) {
      if (!("speechSynthesis" in window) && voiceMode !== "cloud") return;
      stopSpeech();
      token++;
      playing = true;
      speakBtn.textContent = "⏸ إيقاف";
      speakBtn.setAttribute("aria-pressed", "true");
      hint.textContent = "القصة تُقرأ لك. اضغط إيقاف للخروج.";
      speakAt(i);
    }

    speakBtn.addEventListener("click", () => {
      if (playing) stopSpeech();
      else playFrom(index);
    });

    // ضغط أي جملة يقرأها من هناك.
    body.addEventListener("click", (event) => {
      const sent = event.target.closest(".sent");
      if (!sent) return;
      playFrom(Number(sent.dataset.i));
    });

    trBtn.addEventListener("click", () => {
      const hidden = shell.classList.toggle("hide-tr");
      trBtn.setAttribute("aria-pressed", String(!hidden));
      trBtn.textContent = hidden ? "الترجمة مخفية" : "الترجمة";
    });

    mark(index);

    // السؤال مخفي حتى تنتهي القراءة.
    function revealQuiz() {
      const q = document.getElementById("quickCheck");
      if (!q || !q.hidden) return;
      q.hidden = false;
      q.scrollIntoView({ block: "center", behavior: "smooth" });
    }

    // القراءة تبدأ تلقائيًا. المتصفح قد يرفض الصوت قبل تفاعل، فنطلب الضغط.
    setTimeout(() => {
      playFrom(index);
      setTimeout(() => {
        if (playing && !window.speechSynthesis.speaking) {
          stopSpeech();
          hint.textContent = "اضغط ▶ استمع للقصة لبدء القراءة.";
        }
      }, 1500);
    }, 500);

    // ---------- تحقق سريع بعد القصة ----------
    const quizEl = document.getElementById("quickCheck");
    const quizItems = (data.storyQuiz && data.storyQuiz[story.id]) || [];
    if (quizEl && quizItems.length) {
      const optsEl = document.getElementById("qcOpts");
      const progEl = document.getElementById("qcProgress");
      const qEl = document.getElementById("qcQ");
      const resEl = document.getElementById("qcResult");
      const verdictEl = document.getElementById("qcVerdict");
      const answerEl = document.getElementById("qcAnswer");
      const whyEl = document.getElementById("qcWhy");
      const nextEl = document.getElementById("qcNext");
      const storyIndex = data.stories.indexOf(story);
      const nextStory = data.stories[storyIndex + 1];
      const nextHref = nextStory ? "read.html?story=" + nextStory.id : "stories.html";
      let qi = 0;
      let locked = false;

      const valueOf = (item, btn) =>
        item.options ? Number(btn.dataset.val) : btn.dataset.val === "true";
      const labelOf = (item, i) => (item.options ? item.options[i] : i ? "FALSE" : "TRUE");

      function paintQuiz() {
        const item = quizItems[qi];
        locked = false;
        progEl.textContent = "سؤال " + (qi + 1) + " من " + quizItems.length;
        qEl.textContent = item.q;
        resEl.hidden = true;
        nextEl.hidden = true;
        optsEl.innerHTML = "";
        const opts = item.options || ["TRUE", "FALSE"];
        opts.forEach((text, i) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "qc-opt";
          btn.dataset.val = item.options ? String(i) : i === 0 ? "true" : "false";
          const num = document.createElement("span");
          num.className = "num mono";
          num.textContent = String(i + 1);
          const txt = document.createElement("span");
          txt.className = "txt";
          txt.lang = "en";
          txt.textContent = text;
          const ic = document.createElement("span");
          ic.className = "ic";
          ic.setAttribute("aria-hidden", "true");
          btn.append(num, txt, ic);
          optsEl.appendChild(btn);
        });
      }

      optsEl.addEventListener("click", (event) => {
        const btn = event.target.closest(".qc-opt");
        if (!btn || locked) return;
        locked = true;
        const item = quizItems[qi];
        const picked = valueOf(item, btn);
        const right = picked === item.answer;
        optsEl.querySelectorAll(".qc-opt").forEach((b) => {
          if (valueOf(item, b) === item.answer) {
            b.classList.add("is-ok");
            b.querySelector(".ic").textContent = "✓";
          }
        });
        if (!right) {
          btn.classList.add("is-bad");
          btn.querySelector(".ic").textContent = "✕";
        }
        if (right) {
          playTone(660, 0.1, 0.035, "sine");
          playTone(880, 0.14, 0.03, "sine", 0.1);
        } else {
          playTone(180, 0.16, 0.035, "sawtooth");
        }
        verdictEl.textContent = right ? "إجابة صحيحة" : "إجابة خاطئة";
        verdictEl.className = "qc-verdict " + (right ? "good" : "bad");
        answerEl.innerHTML = "";
        answerEl.append("الجواب الصحيح: ");
        const strong = document.createElement("strong");
        strong.lang = "en";
        strong.textContent = labelOf(item, item.answer);
        answerEl.appendChild(strong);
        whyEl.textContent = item.why || "";
        whyEl.hidden = !item.why;
        resEl.hidden = false;
        nextEl.hidden = false;
        nextEl.textContent = qi < quizItems.length - 1 ? "السؤال التالي" : "متابعة";
      });

      nextEl.addEventListener("click", () => {
        if (qi < quizItems.length - 1) {
          qi++;
          paintQuiz();
          return;
        }
        location.href = nextHref;
      });

      paintQuiz();
    }
  }

  /* ---------- Writing practice ---------- */
  const writeLine = document.getElementById("writeLine");
  if (writeLine && Array.isArray(data.writing) && data.writing.length) {
    const levels = data.writing;
    let levelIndex = 0;
    let step = 0;
    let cells = [];
    let pos = 0;
    let hits = 0;
    let tries = 0;
    let startAt = 0;
    let mistakes = 0;
    let armed = false;
    let audioCtx = null;

    const pips = document.getElementById("writePips");
    const trEl = document.getElementById("writeTr");
    const badge = document.getElementById("writeBadge");
    const nameEl = document.getElementById("writeLevelName");
    const subEl = document.getElementById("writeLevelSub");
    const tagEl = document.getElementById("writeTag");
    const msgEl = document.getElementById("writeMsg");
    const wpmEl = document.getElementById("wpm");
    const accEl = document.getElementById("acc");
    const nextBtn = document.getElementById("writeNext");
    const tap = document.getElementById("writeTap");

    const level = () => levels[levelIndex];
    const sentence = () => level().sentences[step];

    function speak() {
      if (!("speechSynthesis" in window) || step >= level().sentences.length) return;
      speakText(sentence().en);
    }

    function stats() {
      const minutes = startAt ? (Date.now() - startAt) / 60000 : 0;
      wpmEl.textContent = minutes > 0.02 ? String(Math.round(hits / 5 / minutes)) : "0";
      accEl.textContent = (tries ? Math.round((hits / tries) * 100) : 100) + "%";
    }
    setInterval(stats, 1000);

    function markCurrent() {
      cells.forEach((c) => c.el.classList.remove("is-current"));
      if (cells[pos]) cells[pos].el.classList.add("is-current");
    }

    function paintPips() {
      pips.innerHTML = level()
        .sentences.map((_, i) => '<i class="' + (i < step ? "on" : "") + '"></i>')
        .join("");
    }

    function render() {
      const s = sentence();
      writeLine.innerHTML = "";
      cells = [];
      pos = 0;
      hits = 0;
      tries = 0;
      startAt = 0;
      mistakes = 0;
      msgEl.className = "write-msg";
      msgEl.textContent = "اكتب الجملة على النص الشفاف. الحرف الخطأ يصير أحمر ولا يوقفك.";

      let word = document.createElement("div");
      word.className = "word";
      writeLine.appendChild(word);
      for (const ch of s.en) {
        const cell = document.createElement("span");
        cell.className = "cell" + (ch === " " ? " is-space" : "");
        const ghost = document.createElement("span");
        ghost.className = "ghost-ch";
        ghost.textContent = ch === " " ? "\u00a0" : ch;
        const typed = document.createElement("span");
        typed.className = "typed-ch";
        cell.append(ghost, typed);
        word.appendChild(cell);
        cells.push({ el: cell, typed, ch });
        if (ch === " ") {
          word = document.createElement("div");
          word.className = "word";
          writeLine.appendChild(word);
        }
      }

      markCurrent();
      trEl.setAttribute("data-ar", s.ar);
      trEl.setAttribute("data-es", s.es);
      applyLang();
      badge.textContent = level().code;
      nameEl.textContent = level().name;
      subEl.textContent = "الجملة " + (step + 1) + " من " + level().sentences.length;
      tagEl.textContent = "Lesson " + (levelIndex + 1);
      paintPips();
      stats();
      speak();
    }

    function typeChar(ch) {
      const cell = cells[pos];
      if (!cell) return;
      if (!startAt) startAt = Date.now();
      tries++;
      if (ch === cell.ch) {
        hits++;
        cell.typed.textContent = ch === " " ? "\u00a0" : ch;
        cell.typed.classList.remove("bad");
        cell.typed.classList.add("ok");
        cell.el.classList.add("is-filled");
        pos++;
        msgEl.className = "write-msg";
        msgEl.textContent = "اكتب الجملة على النص الشفاف. الحرف الخطأ يصير أحمر ولا يوقفك.";
        markCurrent();
        tone(ch === " " ? 460 : 720, 0.045, "triangle", 0.035);
        if (pos >= cells.length) finish();
      } else {
        cell.typed.textContent = ch;
        cell.typed.classList.remove("ok");
        cell.typed.classList.add("bad");
        cell.el.classList.add("is-filled");
        pos++;
        mistakes++;
        if (mistakes % 2 === 0) {
          msgEl.className = "write-msg bad";
          msgEl.textContent = "تكرر الخطأ. تُقرأ الجملة مرة أخرى.";
          tone(170, 0.12, "sawtooth", 0.045);
          setTimeout(speak, 280);
        } else {
          msgEl.className = "write-msg";
          msgEl.textContent = "فيه حرف خطأ (أحمر). يمكنك المتابعة أو تصحيحه بـ Backspace.";
          tone(170, 0.12, "sawtooth", 0.045);
        }
        markCurrent();
        if (pos >= cells.length) finish();
      }
      stats();
    }

    function undo() {
      if (pos === 0) return;
      pos--;
      const cell = cells[pos];
      if (cell.typed.classList.contains("bad")) mistakes = Math.max(0, mistakes - 1);
      cell.typed.textContent = "";
      cell.typed.classList.remove("ok", "bad");
      cell.el.classList.remove("is-filled");
      markCurrent();
    }

    function tone(freq, dur, type, level) {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level || 0.05, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    function chime() {
      tone(660, 0.12, "sine", 0.05);
      setTimeout(() => tone(880, 0.16, "sine", 0.045), 110);
    }

    function fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, "triangle", 0.05), i * 110));
    }

    function ensureAudio() {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === "suspended") audioCtx.resume();
    }

    function finish() {
      cells.forEach((c) => c.el.classList.remove("is-current"));
      const wrong = cells.filter((c) => c.typed.classList.contains("bad")).length;
      const last = step >= level().sentences.length - 1;

      if (wrong) {
        msgEl.className = "write-msg bad";
        msgEl.textContent = "أكملت الجملة وفيها " + wrong + " خطأ. اضغط التالي أو أعد المحاولة.";
        tone(180, 0.2, "sine", 0.05);
        return;
      }

      chime();
      if (!last) {
        step++;
        msgEl.className = "write-msg good";
        msgEl.textContent = "صحيح تمامًا. الجملة التالية…";
        setTimeout(render, 750);
        return;
      }
      step = level().sentences.length;
      paintPips();
      fanfare();
      msgEl.className = "write-msg good";
      msgEl.textContent =
        levelIndex < levels.length - 1
          ? "أكملت المستوى " + level().code + " بلا أخطاء. اضغط التالي."
          : "أكملت كل المستويات. أحسنت.";
    }

    nextBtn.addEventListener("click", () => {
      if (step < level().sentences.length - 1) {
        step++;
      } else if (levelIndex < levels.length - 1) {
        levelIndex++;
        step = 0;
      } else {
        levelIndex = 0;
        step = 0;
      }
      render();
    });
    // رجوع خطوة للخلف، أو إلى آخر جملة في المستوى السابق.
    document.getElementById("writePrev").addEventListener("click", () => {
      if (step > 0) {
        step--;
      } else if (levelIndex > 0) {
        levelIndex--;
        step = levels[levelIndex].sentences.length - 1;
      } else {
        return;
      }
      render();
    });

    document.getElementById("writeSpeak").addEventListener("click", speak);
    document.getElementById("writeClear").addEventListener("click", render);

    // إخفاء الحروف الباهتة لمن يريد الكتابة من الاستماع وحده.
    const hideBtn = document.getElementById("writeHide");
    if (hideBtn) {
      hideBtn.addEventListener("click", () => {
        const hidden = writeLine.classList.toggle("hide-guide");
        hideBtn.setAttribute("aria-pressed", String(hidden));
        hideBtn.textContent = hidden ? "إظهار النص" : "إخفاء النص";
      });
    }
    writeLine.addEventListener("click", () => tap.focus());

    // يمنع وصول نص عربي إلى حقل الالتقاط (لصق أو لوحة إدخال).
    tap.addEventListener("input", () => {
      const clean = tap.value.replace(/[^\x20-\x7e]/g, "");
      if (clean !== tap.value) tap.value = clean;
    });

    document.addEventListener("keydown", (event) => {
      ensureAudio();
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Backspace") {
        event.preventDefault();
        undo();
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        speak();
        return;
      }
      if (event.key.length === 1) {
        event.preventDefault();
        // الحروف العربية ممنوعة هنا. الكتابة بالحروف اللاتينية فقط.
        if (!/[\x20-\x7e]/.test(event.key)) {
          msgEl.className = "write-msg bad";
          msgEl.textContent = "اكتب بالحروف الإنجليزية فقط، لا بالعربية.";
          return;
        }
        typeChar(event.key);
      }
    });

    // المتصفح يمنع الصوت قبل أول لمسة. نشغّل النطق عند أول تفاعل.
    document.addEventListener("pointerdown", function arm() {
      document.removeEventListener("pointerdown", arm);
      ensureAudio();
      if (armed) return;
      armed = true;
      if (pos === 0) speak();
    });

    render();
  }

  /* ---------- Listening ---------- */
  const listenGrid = document.getElementById("listenGrid");
  if (listenGrid && Array.isArray(data.listening) && data.listening.length) {
    const texts = data.listening;
    const listWrap = document.getElementById("listenList");
    const player = document.getElementById("listenPlayer");
    const lpTitle = document.getElementById("lpTitle");
    const lpMeta = document.getElementById("lpMeta");
    const lpText = document.getElementById("lpText");
    const lpFill = document.getElementById("lpFill");
    const lpTr = document.getElementById("lpTr");
    const playBtn = document.getElementById("listenPlay");
    const trBtn = document.getElementById("listenTr");
    const backBtn = document.getElementById("listenBack");
    const nextBtn = document.getElementById("listenNext");
    let current = null;
    let playing = false;

    const countWords = (t) => t.sentences.reduce((n, s) => n + s.en.split(/\s+/).length, 0);

    listenGrid.innerHTML = texts
      .map((t, i) =>
        '<button type="button" class="listen-card" data-text="' + i + '" data-reveal>' +
          '<span class="listen-cover ' + toneClass(t.tone) + '">' +
            '<img class="cover-photo" src="' + (listenImages[t.id] || "assets/hero-reading.jpg") + '" alt="" loading="lazy" />' +
            '<span class="lvl">' + t.level + "</span>" +
            '<span class="play-glyph">▶</span>' +
          "</span>" +
          '<span class="listen-body">' +
            "<h3>" + t.title + "</h3>" +
            '<span class="sub">' + t.titleAr + "</span>" +
            '<span class="meta mono">' + countWords(t) + " words · " + t.minutes + " min</span>" +
          "</span>" +
        "</button>")
      .join("");

    function resetSpeech() {
      playing = false;
      stopCloud();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      playBtn.textContent = "▶ استمع";
      playBtn.setAttribute("aria-pressed", "false");
    }

    function highlight(i) {
      lpText.querySelectorAll(".lt-sent").forEach((el, k) => el.classList.toggle("is-on", k === i));
      lpFill.style.width = ((i + 1) / current.sentences.length) * 100 + "%";
    }

    function speakAt(i) {
      if (!("speechSynthesis" in window)) return;
      highlight(i);
      speakText(current.sentences[i].en, () => {
        if (!playing) return;
        if (i + 1 < current.sentences.length) speakAt(i + 1);
        else resetSpeech();
      });
    }

    function startReading() {
      if (!("speechSynthesis" in window) && voiceMode !== "cloud") return;
      playing = true;
      playBtn.textContent = "⏸ إيقاف";
      playBtn.setAttribute("aria-pressed", "true");
      speakAt(0);
    }

    function openText(index) {
      resetSpeech();
      current = texts[index];
      lpTitle.textContent = current.title;
      lpMeta.textContent = current.level + " · " + countWords(current) + " كلمة · " + current.minutes + " دقائق";
      lpText.innerHTML = current.sentences.map((s) => '<span class="lt-sent">' + s.en + " </span>").join("");
      lpTr.textContent = current.arText;
      lpTr.hidden = true;
      trBtn.setAttribute("aria-pressed", "false");
      lpFill.style.width = "0%";
      listWrap.hidden = true;
      player.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    listenGrid.addEventListener("click", (event) => {
      const card = event.target.closest("[data-text]");
      if (!card) return;
      openText(Number(card.dataset.text));
      startReading();
    });

    playBtn.addEventListener("click", () => {
      if (playing) resetSpeech();
      else startReading();
    });

    trBtn.addEventListener("click", () => {
      const hidden = !lpTr.hidden;
      lpTr.hidden = hidden;
      trBtn.setAttribute("aria-pressed", String(!hidden));
    });

    backBtn.addEventListener("click", () => {
      resetSpeech();
      player.hidden = true;
      listWrap.hidden = false;
    });

    nextBtn.addEventListener("click", () => {
      const i = texts.indexOf(current);
      openText((i + 1) % texts.length);
      startReading();
    });
  }

  /* ---------- Word practice ---------- */
  const wordStage = document.getElementById("wordStage");
  if (wordStage && Array.isArray(data.vocabulary) && data.vocabulary.length >= 4) {
    const units = Array.isArray(data.vocabUnits) ? data.vocabUnits : [];
    const unitId = new URLSearchParams(location.search).get("unit");
    const unit = units.find((u) => u.id === unitId) || units[0] || null;
    const pool = unit ? data.vocabulary.filter((w) => w.unit === unit.id) : data.vocabulary;
    const deck = pool.length >= 4 ? pool : data.vocabulary.slice(0, 4);

    if (unit) {
      const badgeEl = document.querySelector(".write-badge");
      const titleEl = document.querySelector(".write-id h2");
      const tagEl = document.querySelector(".lesson-tag");
      if (badgeEl) badgeEl.textContent = unit.code;
      if (titleEl) titleEl.textContent = unit.name;
      if (tagEl) tagEl.textContent = "Lesson " + (units.indexOf(unit) + 1);
      document.title = "سطر — " + unit.name;
    }

    let index = 0;
    let answered = false;
    let audioCtx = null;

    const progressEl = document.getElementById("wordProgress");
    const pipsEl = document.getElementById("wordPips");

    function ensureAudio() {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === "suspended") audioCtx.resume();
    }

    function blip(freq, dur, type, level) {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level || 0.05, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    function say(text) {
      if (!("speechSynthesis" in window)) return;
      speakText(text);
    }

    function paintPips() {
      pipsEl.innerHTML = deck
        .map((_, i) => '<i class="' + (i < index ? "on" : "") + '"></i>')
        .join("");
    }

    function options() {
      const correct = deck[index].ar;
      const others = data.vocabulary.filter((w) => w.ar !== correct).map((w) => w.ar);
      const picked = others.sort(() => Math.random() - 0.5).slice(0, 3);
      return [correct, ...picked].sort(() => Math.random() - 0.5);
    }

    function wordView() {
      const w = deck[index];
      progressEl.textContent = "كلمة جديدة " + (index + 1) + " من " + deck.length;
      answered = false;
      paintPips();
      wordStage.innerHTML =
        '<p class="word-step mono">New word ' + (index + 1) + " of " + deck.length + "</p>" +
        '<h1 class="word-big" lang="en">' + w.en + "</h1>" +
        '<div class="word-meta">' +
          '<span class="pos">' + w.pos + "</span>" +
          '<span class="ipa mono">' + w.ipa + "</span>" +
          '<button type="button" class="sound-btn" data-say="' + w.en + '" aria-label="استمع">🔊</button>' +
        "</div>" +
        '<p class="word-ex" lang="en">' + w.example + "</p>" +
        '<button type="button" class="w-btn primary" data-act="continue">متابعة</button>';
      say(w.en);
    }

    function quizView() {
      const w = deck[index];
      progressEl.textContent = "اختبار " + (index + 1) + " من " + deck.length;
      answered = false;
      paintPips();
      const opts = options();
      wordStage.innerHTML =
        '<p class="word-step mono">What does it mean?</p>' +
        '<h1 class="word-big" lang="en">' + w.en + "</h1>" +
        '<div class="word-meta">' +
          '<span class="ipa mono">' + w.ipa + "</span>" +
          '<button type="button" class="sound-btn" data-say="' + w.en + '" aria-label="استمع">🔊</button>' +
        "</div>" +
        '<ul class="quiz-options">' +
          opts.map((o, i) =>
            '<li><button type="button" class="quiz-opt" data-val="' + o + '">' +
              '<span class="num mono">' + (i + 1) + "</span>" +
              '<span class="txt">' + o + "</span>" +
              '<span class="ic" aria-hidden="true"></span>' +
            "</button></li>").join("") +
        "</ul>" +
        '<p class="quiz-msg" id="quizMsg"></p>' +
        '<p class="quiz-ex" id="quizEx" hidden lang="en">' + w.example + "</p>" +
        '<div class="quiz-foot"><button type="button" class="w-btn primary" id="quizNext" data-act="next" hidden>التالي ←</button></div>';
    }

    function doneView() {
      progressEl.textContent = "أكملت " + deck.length + " كلمات";
      pipsEl.innerHTML = deck.map(() => '<i class="on"></i>').join("");
      wordStage.innerHTML =
        '<p class="word-step mono">Done</p>' +
        '<h1 class="word-big">أحسنت</h1>' +
        '<p class="word-def">أكملت بطاقات ' + deck.length + " كلمات وأجبت عن أسئلتها.</p>" +
        '<button type="button" class="w-btn primary" data-act="restart">من جديد</button>';
    }

    wordStage.addEventListener("click", (event) => {
      ensureAudio();
      const sayBtn = event.target.closest("[data-say]");
      if (sayBtn) {
        say(sayBtn.dataset.say);
        return;
      }

      const act = event.target.closest("[data-act]");
      if (act) {
        if (act.dataset.act === "continue") {
          quizView();
          return;
        }
        if (act.dataset.act === "restart") {
          index = 0;
          wordView();
          return;
        }
        index++;
        if (index < deck.length) wordView();
        else doneView();
        return;
      }

      const opt = event.target.closest(".quiz-opt");
      if (!opt || answered) return;
      answered = true;
      const correct = deck[index].ar;
      const msg = document.getElementById("quizMsg");
      wordStage.querySelectorAll(".quiz-opt").forEach((btn) => {
        if (btn.dataset.val === correct) btn.classList.add("is-ok");
      });
      if (opt.dataset.val === correct) {
        opt.classList.add("is-ok");
        msg.className = "quiz-msg good";
        msg.textContent = "صحيح. أحسنت.";
        blip(660, 0.12, "sine", 0.05);
        setTimeout(() => blip(880, 0.16, "sine", 0.045), 110);
      } else {
        opt.classList.add("is-bad");
        msg.className = "quiz-msg bad";
        msg.textContent = "ليس تمامًا. الجواب الصحيح مظلل بالأخضر.";
        blip(180, 0.18, "sawtooth", 0.045);
      }
      document.getElementById("quizEx").hidden = false;
      document.getElementById("quizNext").hidden = false;
    });

    document.addEventListener("pointerdown", ensureAudio, { once: true });
    wordView();
  }

  /* ---------- Entrance animation ---------- */
  let revealObserver = null;
  function initReveal(scope) {
    const rootEl = scope || document;
    const items = rootEl.querySelectorAll("[data-reveal]:not(.is-in)");
    if (!items.length) return;
    if (revealObserver) revealObserver.disconnect();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!("IntersectionObserver" in window) || reduced) {
      items.forEach((el) => el.classList.add("is-in"));
      return;
    }
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    items.forEach((el, i) => {
      el.style.setProperty("--reveal-delay", Math.min(i % 6, 5) * 70 + "ms");
      revealObserver.observe(el);
    });
  }

  function animateCounters() {
    document.querySelectorAll("[data-count]").forEach((el) => {
      const end = Number(el.dataset.count) || 0;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) { el.textContent = String(end); return; }
      let started = false;
      const run = () => {
        if (started) return; started = true;
        const t0 = performance.now();
        const step = (now) => {
          const p = Math.min((now - t0) / 900, 1);
          el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };
      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { run(); io.disconnect(); } }), { threshold: 0.4 });
        io.observe(el);
      } else run();
    });
  }

  function refreshReveal() {
    initReveal(document);
  }

  // جرّب: أعد تفعيل مراقبة الظهور بعد كل رسم للبطاقات.
  const _paintRefresh = () => requestAnimationFrame(refreshReveal);
  if (storiesHome || storyGrid || passageGrid || listenGrid) {
    const bind = (el) => { if (!el) return; new MutationObserver(_paintRefresh).observe(el, { childList: true }); };
    bind(storiesHome); bind(storyGrid); bind(passageGrid); bind(listenGrid); bind(topicGrid);
    const hero = document.querySelector(".home-hero");
    if (hero) new MutationObserver(_paintRefresh).observe(hero, { childList: true });
  }

  animateCounters();
  refreshReveal();

  applyLang();

  /* ---------- زر الإعدادات: ثابت أسفل اليمين ---------- */
  // لوحة واحدة لكل الصفحات. تحتوي صوت القارئ والمظهر ولغة الترجمة.
  (function () {
    if (document.getElementById("settingsBtn")) return;
    const wrap = document.createElement("div");
    wrap.className = "settings-wrap";
    wrap.innerHTML =
      '<section class="settings-panel" id="settingsPanel" hidden aria-label="الإعدادات">' +
        '<div class="settings-row"><span>صوت القارئ</span>' +
          '<div class="filters">' +
            '<button type="button" data-voice-girl aria-pressed="true">فتاة</button>' +
            '<button type="button" data-voice-man aria-pressed="false">رجل</button>' +
          "</div></div>" +
        '<div class="settings-row"><span>المظهر</span>' +
          '<div class="filters">' +
            '<button type="button" data-theme-pick="dark" aria-pressed="true">داكن</button>' +
            '<button type="button" data-theme-pick="light" aria-pressed="false">فاتح</button>' +
          "</div></div>" +
        '<div class="settings-row"><span>لغة الترجمة</span>' +
          '<div class="filters">' +
            '<button type="button" data-lang="ar" aria-pressed="true">عربي</button>' +
            '<button type="button" data-lang="es" aria-pressed="false">ES</button>' +
          "</div></div>" +
        '<div class="settings-row"><span>نطق الإنجليزية</span>' +
          '<div class="filters">' +
            '<button type="button" data-accent-pick="us" aria-pressed="true">أمريكي</button>' +
            '<button type="button" data-accent-pick="gb" aria-pressed="false">بريطاني</button>' +
          "</div></div>" +
        '<div class="settings-row"><span>سرعة القراءة</span>' +
          '<span class="rate-wrap"><input type="range" class="rate-range" min="0.5" max="1.5" step="0.05" aria-label="سرعة القراءة" />' +
          '<output class="rate-out">0.90×</output></span></div>' +
        '<div class="settings-row"><span>حجم الخط</span>' +
          '<div class="filters">' +
            '<button type="button" data-font-pick="small" aria-pressed="false">صغير</button>' +
            '<button type="button" data-font-pick="medium" aria-pressed="true">متوسط</button>' +
            '<button type="button" data-font-pick="large" aria-pressed="false">كبير</button>' +
          "</div></div>" +
        '<div class="settings-row"><span>الأنيميشن</span>' +
          '<div class="filters">' +
            '<button type="button" data-motion-pick="on" aria-pressed="true">يعمل</button>' +
            '<button type="button" data-motion-pick="off" aria-pressed="false">متوقف</button>' +
          "</div></div>" +
        '<div class="settings-row"><span>جودة الصوت</span>' +
          '<div class="filters">' +
            '<button type="button" data-voice-mode="device" aria-pressed="true">جهاز</button>' +
            '<button type="button" data-voice-mode="cloud" aria-pressed="false">عالٍ سحابي</button>' +
          "</div></div>" +
        '<p class="settings-note" id="cloudNote"></p>' +
      "</section>" +
      '<button type="button" class="settings-btn" id="settingsBtn" aria-label="الإعدادات" aria-expanded="false" aria-controls="settingsPanel">⚙</button>';
    document.body.appendChild(wrap);

    const btn = wrap.querySelector("#settingsBtn");
    const panel = wrap.querySelector("#settingsPanel");

    function paintTheme() {
      const dark = root.dataset.theme !== "light";
      wrap.querySelectorAll("[data-theme-pick]").forEach((b) => {
        const on = (b.dataset.themePick === "dark") === dark;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", String(on));
      });
    }
    paintTheme();

    function paintMotion() {
      const off = root.dataset.motion === "off";
      paintSettingGroup("data-motion-pick", off ? "off" : "on");
    }
    paintMotion();

    const range = wrap.querySelector(".rate-range");
    const out = wrap.querySelector(".rate-out");
    if (range) {
      range.value = speechRate;
      out.textContent = speechRate.toFixed(2) + "×";
      range.addEventListener("input", () => {
        speechRate = parseFloat(range.value) || 0.9;
        localStorage.setItem("satr-rate", String(speechRate));
        out.textContent = speechRate.toFixed(2) + "×";
      });
    }

    wrap.addEventListener("click", (event) => {
      const themeBtnPick = event.target.closest("[data-theme-pick]");
      if (themeBtnPick) {
        root.dataset.theme = themeBtnPick.dataset.themePick;
        localStorage.setItem("satr-theme", themeBtnPick.dataset.themePick);
        paintTheme();
        return;
      }
      const motionBtn = event.target.closest("[data-motion-pick]");
      if (motionBtn) {
        const off = motionBtn.dataset.motionPick === "off";
        if (off) root.dataset.motion = "off"; else delete root.dataset.motion;
        localStorage.setItem("satr-motion", off ? "off" : "on");
        paintMotion();
      }
    });

    function setOpen(open) {
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.classList.toggle("is-open", open);
    }
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      setOpen(panel.hidden);
      paintVoiceButtons();
      paintTheme();
      paintMotion();
      paintSettingGroup("data-accent-pick", voiceAccent);
      paintSettingGroup("data-font-pick", localStorage.getItem("satr-font") || "medium");
      paintSettingGroup("data-voice-mode", voiceMode);
      const note = panel.querySelector("#cloudNote");
      const isHosted = location.protocol === "http:" || location.protocol === "https:";
      if (note) note.textContent = (cloudKey || isHosted)
        ? (voiceMode === "cloud" ? "الصوت العالي السحابي يعمل الآن." : "اختر «عالٍ سحابي» للصوت الأعلى جودة.")
        : "الصوت العالي يعمل على الرابط المنشور فقط. من ملف مباشر يرجع لصوت الجهاز.";
      applyLang();
    });

    document.addEventListener("click", (event) => {
      if (!panel.hidden && !wrap.contains(event.target)) setOpen(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) setOpen(false);
    });
  })();
})();
