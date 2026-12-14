// =====================================================
// Дополнительные игры: Memory, Whack-a-Mole, Simon Says, Minesweeper
// Подключается после script.js. Использует saveScore() и ALL_VIEWS оттуда.
// =====================================================
(function () {
  const IDS = ["memory", "whack", "simon", "mines", "voxel"];
  IDS.forEach((id) => ALL_VIEWS.push(id));

  // общий каркас экрана игры
  function shell(id, title, hint, color, scoreLabel, body) {
    return `
    <div id="${id}-view" class="hidden space-y-6">
      <div class="flex items-center justify-between">
        <button class="back-home-btn px-4 py-2 bg-[#131c31] hover:bg-[#1a2542] border border-purple-500/30 rounded-xl text-sm font-semibold text-gray-300 hover:text-white flex items-center space-x-2 transition-all cursor-pointer">
          <i class="fa-solid fa-arrow-left"></i><span>Back to Hub</span>
        </button>
        <div class="px-4 py-1.5 bg-[#131c31] border border-purple-500/30 rounded-xl text-xs font-orbitron text-purple-300">
          ${scoreLabel}: <span id="${id}-score" class="text-pink-400 font-bold text-sm">0</span>
        </div>
      </div>
      <div class="max-w-md mx-auto bg-gradient-to-b from-[#131c31] to-[#0b0f19] p-6 rounded-3xl border border-${color}-500/30 shadow-neon text-center">
        <h2 class="font-orbitron font-extrabold text-2xl text-white mb-1">${title}</h2>
        <p class="text-xs text-gray-400 mb-4">${hint}</p>
        <p id="${id}-status" class="text-xs text-${color}-400 font-medium mb-4 min-h-[1rem]"></p>
        ${body}
        <button id="${id}-start" class="mt-5 w-full py-3 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-500 text-white font-orbitron font-bold rounded-xl shadow-neon text-sm hover:opacity-90 transition-all cursor-pointer">НОВАЯ ИГРА</button>
      </div>
    </div>`;
  }

  $("#main-content").append(
    shell("memory", "MEMORY", "Найдите все пары. Чем меньше ходов, тем больше очков.", "blue", "SCORE",
      `<div id="memory-board" class="grid grid-cols-4 gap-2"></div>`) +
    shell("whack", "WHACK-A-MOLE", "Бейте кротов! У вас 30 секунд.", "emerald", "SCORE",
      `<div id="whack-board" class="grid grid-cols-3 gap-3"></div>`) +
    shell("simon", "SIMON SAYS", "Запоминайте последовательность и повторяйте её.", "pink", "ROUND",
      `<div id="simon-board" class="grid grid-cols-2 gap-3 max-w-[260px] mx-auto"></div>`) +
    shell("mines", "MINESWEEPER", "Откройте все клетки без мин. Режим флажка — кнопкой ниже.", "yellow", "MINES",
      `<div id="mines-board" class="grid grid-cols-9 gap-[3px] mx-auto max-w-[320px]"></div>
       <button id="mines-flag" class="mt-3 px-4 py-1.5 bg-[#070913] border border-yellow-500/40 rounded-lg text-xs font-bold text-yellow-300 cursor-pointer">🚩 Флажок: выкл</button>`),
  );


  // ---------- VOXEL WORLD (большой экран, iframe) ----------
  $("#main-content").append(`
    <div id="voxel-view" class="hidden space-y-4">
      <div class="flex items-center justify-between">
        <button class="back-home-btn px-4 py-2 bg-[#131c31] hover:bg-[#1a2542] border border-purple-500/30 rounded-xl text-sm font-semibold text-gray-300 hover:text-white flex items-center space-x-2 transition-all cursor-pointer">
          <i class="fa-solid fa-arrow-left"></i><span>Back to Hub</span>
        </button>
        <button id="voxel-full" class="px-4 py-2 bg-[#131c31] border border-purple-500/30 rounded-xl text-sm font-semibold text-gray-300 hover:text-white cursor-pointer">
          <i class="fa-solid fa-expand mr-2"></i>На весь экран
        </button>
      </div>
      <iframe id="voxel-frame" allowfullscreen allow="fullscreen; pointer-lock"
        class="w-full rounded-2xl border border-purple-500/30 bg-[#070913]" style="height:78vh"></iframe>
    </div>`);
  $("#voxel-full").on("click", () => {
    const f = $("#voxel-frame")[0];
    (f.requestFullscreen || f.webkitRequestFullscreen || (() => {})).call(f);
  });
  // очки из iframe -> таблица scores
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "4fun-score") return;
    if (e.data.game !== "voxel") return;
    const sc = Number(e.data.score), t = Number(e.data.time);
    if (Number.isFinite(sc) && sc > 0) saveScore("voxel", sc, Number.isFinite(t) ? t : 0);
  });

  const timers = { memory: null, whack: [], simon: null, mines: null };
  const status = (id, t) => $(`#${id}-status`).text(t);

  // остановка таймеров при выходе из игры
  window.stopExtraGames = function (current) {
    // iframe грузим только при входе в игру и выгружаем при выходе (экономит видеокарту)
    const fr = $("#voxel-frame");
    if (current === "voxel" && !fr.attr("src")) fr.attr("src", "games/voxel.html?v=4");
    if (current !== "voxel" && fr.attr("src")) fr.removeAttr("src");
    if (current !== "whack") {
      timers.whack.forEach(clearInterval);
      timers.whack = [];
    }
    if (current !== "mines") clearInterval(timers.mines);
    if (current !== "simon") clearTimeout(timers.simon);
  };

  // ---------- MEMORY ----------
  (function () {
    const EMOJI = ["🎮", "👾", "🚀", "🔥", "💎", "⚡", "🎯", "🍀"];
    let first = null, lock = false, moves = 0, found = 0, t0 = 0;

    function start() {
      const cards = [...EMOJI, ...EMOJI].sort(() => Math.random() - 0.5);
      first = null; lock = false; moves = 0; found = 0; t0 = Date.now();
      $("#memory-score").text(0);
      status("memory", "Ходов: 0");
      const $b = $("#memory-board").empty();
      cards.forEach((e) => {
        const $c = $(`<button class="h-16 rounded-xl bg-[#070913] border border-blue-500/40 text-2xl cursor-pointer transition-all hover:border-blue-400"><i class="fa-solid fa-question text-blue-500/60"></i></button>`);
        $c.data("e", e).on("click", () => flip($c));
        $b.append($c);
      });
    }
    function flip($c) {
      if (lock || $c.data("done") || (first && first[0] === $c[0])) return;
      $c.html($c.data("e")).addClass("bg-[#1a2542]");
      if (!first) { first = $c; return; }
      moves++;
      status("memory", `Ходов: ${moves}`);
      if (first.data("e") === $c.data("e")) {
        first.data("done", true); $c.data("done", true);
        first.addClass("border-emerald-400"); $c.addClass("border-emerald-400");
        first = null; found++;
        $("#memory-score").text(found * 10);
        if (found === EMOJI.length) {
          const score = Math.max(10, 200 - moves * 5);
          $("#memory-score").text(score);
          status("memory", `Победа! Ходов: ${moves} 🎉`);
          saveScore("memory", score, (Date.now() - t0) / 1000);
        }
      } else {
        lock = true;
        const a = first; first = null;
        setTimeout(() => {
          a.html('<i class="fa-solid fa-question text-blue-500/60"></i>').removeClass("bg-[#1a2542]");
          $c.html('<i class="fa-solid fa-question text-blue-500/60"></i>').removeClass("bg-[#1a2542]");
          lock = false;
        }, 700);
      }
    }
    $("#memory-start").on("click", start);
    start();
  })();

  // ---------- WHACK-A-MOLE ----------
  (function () {
    let hits = 0, left = 30, mole = -1, running = false, t0 = 0;
    const $b = $("#whack-board");
    for (let i = 0; i < 9; i++)
      $b.append(`<button data-i="${i}" class="h-20 rounded-2xl bg-[#070913] border-2 border-emerald-500/30 text-3xl cursor-pointer transition-all"></button>`);

    function show(i) {
      $b.children().html("").removeClass("border-emerald-400");
      mole = i;
      if (i >= 0) $b.children().eq(i).html("🐹").addClass("border-emerald-400");
    }
    function start() {
      timers.whack.forEach(clearInterval);
      hits = 0; left = 30; running = true; t0 = Date.now();
      $("#whack-score").text(0);
      status("whack", "Осталось: 30 с");
      timers.whack = [
        setInterval(() => show(Math.floor(Math.random() * 9)), 750),
        setInterval(() => {
          left--;
          status("whack", `Осталось: ${left} с`);
          if (left <= 0) end();
        }, 1000),
      ];
    }
    function end() {
      timers.whack.forEach(clearInterval);
      timers.whack = [];
      running = false; show(-1);
      status("whack", `Время вышло! Счёт: ${hits} 🎉`);
      saveScore("whack", hits, (Date.now() - t0) / 1000);
    }
    $b.on("click", "button", function () {
      if (!running || +$(this).data("i") !== mole) return;
      hits++; $("#whack-score").text(hits); show(-1);
    });
    $("#whack-start").on("click", start);
  })();

  // ---------- SIMON SAYS ----------
  (function () {
    const COLORS = [
      ["bg-pink-600", "bg-pink-300"], ["bg-blue-600", "bg-blue-300"],
      ["bg-emerald-600", "bg-emerald-300"], ["bg-yellow-500", "bg-yellow-200"],
    ];
    let seq = [], step = 0, accept = false, t0 = 0;
    const $b = $("#simon-board");
    COLORS.forEach((c, i) =>
      $b.append(`<button data-i="${i}" class="h-28 rounded-2xl ${c[0]} opacity-60 cursor-pointer transition-all"></button>`));

    function lit(i, ms = 350) {
      const $p = $b.children().eq(i);
      $p.removeClass("opacity-60").addClass("opacity-100 scale-95");
      setTimeout(() => $p.addClass("opacity-60").removeClass("opacity-100 scale-95"), ms);
    }
    function play() {
      accept = false; step = 0;
      status("simon", "Смотрите...");
      let k = 0;
      const next = () => {
        if (k >= seq.length) { accept = true; status("simon", "Ваш ход!"); return; }
        lit(seq[k++]);
        timers.simon = setTimeout(next, 650);
      };
      timers.simon = setTimeout(next, 600);
    }
    function start() {
      clearTimeout(timers.simon);
      seq = [Math.floor(Math.random() * 4)];
      t0 = Date.now();
      $("#simon-score").text(0);
      play();
    }
    $b.on("click", "button", function () {
      if (!accept) return;
      const i = +$(this).data("i");
      lit(i, 200);
      if (i !== seq[step]) {
        accept = false;
        const rounds = seq.length - 1;
        status("simon", `Ошибка! Пройдено раундов: ${rounds} 😔`);
        saveScore("simon", rounds, (Date.now() - t0) / 1000);
        return;
      }
      step++;
      if (step === seq.length) {
        $("#simon-score").text(seq.length);
        seq.push(Math.floor(Math.random() * 4));
        accept = false;
        timers.simon = setTimeout(play, 800);
      }
    });
    $("#simon-start").on("click", start);
    status("simon", "Нажмите «Новая игра»");
  })();

  // ---------- MINESWEEPER ----------
  (function () {
    const N = 9, MINES = 10;
    let cells, over, opened, flagMode, started, t0, secs, flags;

    function start() {
      clearInterval(timers.mines);
      cells = Array.from({ length: N * N }, () => ({ mine: false, open: false, flag: false, n: 0 }));
      over = false; opened = 0; started = false; secs = 0; flags = 0;
      $("#mines-score").text(MINES);
      status("mines", "Время: 0 с");
      draw();
    }
    function nb(i) {
      const r = Math.floor(i / N), c = i % N, out = [];
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if ((dr || dc) && rr >= 0 && rr < N && cc >= 0 && cc < N) out.push(rr * N + cc);
        }
      return out;
    }
    function place(safe) {
      let p = 0;
      while (p < MINES) {
        const i = Math.floor(Math.random() * N * N);
        if (i === safe || cells[i].mine || nb(safe).includes(i)) continue;
        cells[i].mine = true; p++;
      }
      cells.forEach((c, i) => (c.n = nb(i).filter((j) => cells[j].mine).length));
    }
    function reveal(i) {
      const c = cells[i];
      if (c.open || c.flag) return;
      c.open = true; opened++;
      if (c.n === 0 && !c.mine) nb(i).forEach(reveal);
    }
    function click(i) {
      if (over) return;
      const c = cells[i];
      if (flagMode) {
        if (c.open) return;
        c.flag = !c.flag; flags += c.flag ? 1 : -1;
        $("#mines-score").text(MINES - flags);
        return draw();
      }
      if (c.flag || c.open) return;
      if (!started) {
        started = true; place(i); t0 = Date.now();
        timers.mines = setInterval(() => {
          secs = Math.floor((Date.now() - t0) / 1000);
          if (!over) status("mines", `Время: ${secs} с`);
        }, 500);
      }
      if (c.mine) {
        over = true; clearInterval(timers.mines);
        cells.forEach((x) => { if (x.mine) x.open = true; });
        status("mines", "Бум! Вы подорвались 💥");
        return draw(i);
      }
      reveal(i);
      if (opened === N * N - MINES) {
        over = true; clearInterval(timers.mines);
        const t = (Date.now() - t0) / 1000;
        const score = Math.max(100, 1000 - Math.floor(t) * 5);
        status("mines", `Победа за ${Math.floor(t)} с! Очки: ${score} 🎉`);
        saveScore("mines", score, t);
      }
      draw();
    }
    const COL = ["", "text-blue-400", "text-emerald-400", "text-pink-400", "text-purple-400", "text-yellow-400", "text-cyan-400", "text-white", "text-gray-400"];
    function draw(boom) {
      const $b = $("#mines-board").empty();
      cells.forEach((c, i) => {
        let cls = "h-8 rounded text-xs font-black flex items-center justify-center cursor-pointer ";
        let html = "";
        if (c.open) {
          cls += c.mine ? (i === boom ? "bg-red-600" : "bg-red-900/60") : "bg-[#1a2542] " + COL[c.n];
          html = c.mine ? "💣" : c.n || "";
        } else {
          cls += "bg-[#070913] border border-yellow-500/30 hover:border-yellow-400";
          html = c.flag ? "🚩" : "";
        }
        $b.append($(`<div class="${cls}">${html}</div>`).on("click", () => click(i)));
      });
    }
    $("#mines-flag").on("click", function () {
      flagMode = !flagMode;
      $(this).text(`🚩 Флажок: ${flagMode ? "вкл" : "выкл"}`).toggleClass("bg-yellow-500/20", flagMode);
    });
    $("#mines-start").on("click", start);
    start();
  })();
})();
