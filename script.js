// =====================================================
// 4FUN — клиент на Supabase (БД + авторизация + роли)
// Работает как обычный статический сайт (GitHub Pages).
// =====================================================
const sb = window.supabase.createClient(
  window.SUPABASE_URL,
  window.SUPABASE_ANON_KEY,
);

let gamesCatalog = []; // загружается из таблицы games
let currentUser = null; // { id, login, role }
let currentSearch = "";

const MAINTENANCE_TITLE = "Технические работы";
const MAINTENANCE_TEXT = "Ведутся технические работы. Игра скоро вернётся 😔";

function escapeHtml(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

function showModal(title, text) {
  $("#modal-title").text(title);
  $("#modal-text").text(text);
  $("#custom-modal").removeClass("hidden").addClass("flex");
}

function showToast(text, ok = true) {
  const $t = $(
    `<div class="fixed bottom-6 right-6 z-[70] px-4 py-2 rounded-xl text-xs font-bold border ${
      ok
        ? "bg-emerald-900/80 border-emerald-400 text-emerald-200"
        : "bg-red-900/80 border-red-400 text-red-200"
    }"></div>`,
  ).text(text);
  $("body").append($t);
  setTimeout(() => $t.fadeOut(300, () => $t.remove()), 2500);
}

// ---------- Результаты игр -> таблица scores ----------
// saveScore("snake", 120, 45.3)
async function saveScore(game, score, timeSeconds) {
  if (!score || score <= 0 || !currentUser) return;
  const { error } = await sb.from("scores").insert({
    game_id: game,
    user_id: currentUser.id,
    player: currentUser.login,
    score: Math.round(score),
    time_seconds: Math.round(timeSeconds * 100) / 100,
  });
  if (error) {
    console.error("saveScore error:", error);
    showToast("Не удалось сохранить результат", false);
  } else showToast("Результат сохранён ✓");
}

// ---------- Каталог игр ----------
async function loadGamesHub() {
  $("#games-grid").html(
    '<div class="col-span-full text-center py-12 text-purple-400"><i class="fa-solid fa-spinner fa-spin text-3xl"></i><p class="text-xs mt-2">Загрузка игр из Supabase...</p></div>',
  );
  const { data, error } = await sb
    .from("games")
    .select("*")
    .order("sort_order");
  if (error) {
    console.error(error);
    $("#games-grid").html(
      '<div class="col-span-full text-center py-12 text-red-400 text-sm">Не удалось загрузить игры. Проверьте config.js и схему БД.</div>',
    );
    return;
  }
  gamesCatalog = data;
  renderGrid();
}

// тихое обновление статусов (когда возвращаемся в меню)
async function refreshCatalogSilently() {
  const { data } = await sb.from("games").select("*").order("sort_order");
  if (data) {
    gamesCatalog = data;
    renderGrid();
  }
}

function renderGrid() {
  const $grid = $("#games-grid").empty();
  const q = currentSearch.toLowerCase();
  const filtered = gamesCatalog.filter((g) => g.title.toLowerCase().includes(q));

  if (!filtered.length) {
    $grid.html(
      '<div class="col-span-full text-center py-12 text-gray-400 text-sm">Игры не найдены.</div>',
    );
    return;
  }

  filtered.forEach((game) => {
    const c = escapeHtml(game.hover_color);
    const off = !game.is_active;
    const action = off
      ? `<button data-maint="1" class="px-4 py-2 bg-gray-700 text-gray-300 rounded-xl text-xs font-bold cursor-pointer">Недоступно <i class="fa-solid fa-wrench ml-1 text-[10px]"></i></button>`
      : `<button onclick="switchView('${escapeHtml(game.id)}')" class="px-4 py-2 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-500 hover:opacity-90 text-white rounded-xl text-xs font-bold shadow-lg shadow-purple-600/30 transform active:scale-95 transition-all cursor-pointer">Играть <i class="fa-solid fa-play ml-1 text-[10px]"></i></button>`;
    const badge = off
      ? `<span class="absolute top-2.5 right-2.5 px-2.5 py-1 bg-gray-600/60 border border-gray-400/40 rounded-full text-[10px] font-bold text-gray-200 tracking-wider">🛠 ТЕХ. РАБОТЫ</span>`
      : `<span class="absolute top-2.5 right-2.5 px-2.5 py-1 bg-${c}-500/20 border border-${c}-500/40 rounded-full text-[10px] font-bold text-${c}-300 tracking-wider">${escapeHtml(game.category)}</span>`;

    const $card = $(`
      <div class="game-card group relative bg-gradient-to-b from-[#131c31] to-[#0d1222] rounded-2xl p-4 border border-purple-500/20 ${
        off ? "grayscale opacity-60 cursor-pointer" : `hover:border-${c}-500/60 hover:shadow-neon-${c}`
      } transition-all duration-300 flex flex-col">
        <div class="relative w-full h-44 rounded-xl overflow-hidden bg-[#070913] flex items-center justify-center border border-purple-500/10 mb-4">
          <div class="absolute inset-0 bg-gradient-to-br from-blue-600/20 via-purple-600/20 to-${c}-500/20 opacity-60"></div>
          <i class="fa-solid ${escapeHtml(game.icon)} text-5xl text-${c}-400 ${off ? "" : "animate-bounce"}"></i>
          ${badge}
        </div>
        <div class="flex-1 flex flex-col justify-between">
          <div>
            <h3 class="font-orbitron font-bold text-lg text-white">${escapeHtml(game.title)}</h3>
            <p class="text-xs text-gray-400 mt-1 line-clamp-2">${escapeHtml(game.description)}</p>
          </div>
          <div class="mt-5 pt-3 border-t border-purple-900/40 flex items-center justify-between">
            <span class="text-xs text-purple-300 font-medium"><i class="fa-solid fa-users text-blue-400 mr-1.5"></i>${escapeHtml(game.playing)} playing</span>
            ${action}
          </div>
        </div>
      </div>`);
    if (off) $card.on("click", () => showModal(MAINTENANCE_TITLE, MAINTENANCE_TEXT));
    $grid.append($card);
  });
}

// ---------- Навигация ----------
const ALL_VIEWS = ["home", "snake", "tictactoe", "math", "fidget", "2048", "reaction", "flappy"];

function switchView(viewName) {
  if (!currentUser) return; // без входа ничего не открываем
  if (viewName !== "home") {
    const g = gamesCatalog.find((x) => x.id === viewName);
    if (g && !g.is_active) {
      showModal(MAINTENANCE_TITLE, MAINTENANCE_TEXT);
      return;
    }
  }
  if (viewName !== "2048" && $("#2048-view").is(":visible")) finish2048Game();
  ALL_VIEWS.forEach((v) => $(`#${v}-view`).toggleClass("hidden", v !== viewName));

  if (viewName !== "snake" && snakeGameInterval) clearInterval(snakeGameInterval);
  if (viewName !== "flappy" && flappyInterval) clearInterval(flappyInterval);
  if (window.stopExtraGames) window.stopExtraGames(viewName);
  if (viewName === "2048") init2048();
  if (viewName === "home") refreshCatalogSilently();
}

$(document).ready(async () => {
  $("#search-games").on("input", function () {
    currentSearch = $(this).val();
    renderGrid();
  });
  $("#logo-home-btn, #nav-home-btn, .back-home-btn").on("click", () => switchView("home"));
  $("#start-snake-btn").on("click", startSnakeGame);
  $("#signin-btn").on("click", openProfileModal);
  $("#admin-btn").on("click", openAdminPanel);

  sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      currentUser = null;
      updateAuthUI();
      openAuthGate("signin");
    }
  });

  const { data } = await sb.auth.getSession();
  if (data.session) await onLoggedIn(data.session.user);
  else {
    updateAuthUI();
    openAuthGate("signin");
  }
});

// ==========================================
// Авторизация (Supabase Auth) и роли (profiles.role)
// ==========================================
async function onLoggedIn(user) {
  const { data: profile } = await sb
    .from("profiles")
    .select("username, role")
    .eq("id", user.id)
    .maybeSingle();
  currentUser = {
    id: user.id,
    login: profile?.username || user.email.split("@")[0],
    role: profile?.role || "user",
  };
  $("#auth-modal").remove();
  updateAuthUI();
  switchViewRaw("home");
  loadGamesHub();
}

function switchViewRaw(v) {
  ALL_VIEWS.forEach((x) => $(`#${x}-view`).toggleClass("hidden", x !== v));
}

function updateAuthUI() {
  if (currentUser) {
    $("#main-content").removeClass("hidden");
    $("#signin-btn").text(`👤 ${currentUser.login}`).removeClass("hidden sm:inline-flex").addClass("inline-flex");
    $("#signup-btn").addClass("hidden");
    $("#admin-btn").toggleClass("hidden", currentUser.role !== "admin");
  } else {
    $("#main-content").addClass("hidden");
    $("#signin-btn, #signup-btn, #admin-btn").addClass("hidden");
  }
}

// Окно входа/регистрации. Закрыть нельзя: без авторизации сайт недоступен.
function openAuthGate(type) {
  $("#auth-modal").remove();
  const isSignup = type === "signup";
  const inputClass =
    "w-full px-3 py-2 rounded-xl bg-[#070913] border border-purple-500/30 text-white text-sm mb-3 outline-none focus:border-pink-500/60";
  const $m = $(`
    <div id="auth-modal" class="fixed inset-0 z-[60] flex items-center justify-center bg-[#070913] p-4">
      <div class="bg-[#131c31] border border-purple-500/40 rounded-2xl max-w-sm w-full p-6 text-center shadow-neon">
        <div class="font-orbitron font-black text-3xl bg-gradient-to-r from-blue-400 via-purple-400 to-pink-500 bg-clip-text text-transparent mb-1">4FUN</div>
        <p class="text-xs text-gray-400 mb-5">Войдите, чтобы играть</p>
        <h3 class="font-orbitron font-bold text-lg text-white mb-4">${isSignup ? "Регистрация" : "Вход"}</h3>
        ${isSignup ? `<input id="auth-login" maxlength="20" placeholder="Логин (3–20 символов)" autocomplete="off" class="${inputClass}" />` : ""}
        <input id="auth-email" type="email" placeholder="Email" autocomplete="email" class="${inputClass}" />
        <input id="auth-password" type="password" maxlength="30" placeholder="Пароль (от 6 символов)" autocomplete="${isSignup ? "new-password" : "current-password"}" class="${inputClass}" />
        <p id="auth-error" class="text-xs text-red-400 mb-3 min-h-[1rem]"></p>
        <button id="auth-submit" class="w-full py-2.5 bg-gradient-to-r from-blue-600 to-pink-500 text-white font-semibold rounded-xl text-sm hover:opacity-90 cursor-pointer">${isSignup ? "Зарегистрироваться" : "Войти"}</button>
        <p class="text-xs text-gray-400 mt-4">${isSignup ? "Уже есть аккаунт?" : "Нет аккаунта?"}
          <a id="auth-switch" class="text-blue-400 underline cursor-pointer">${isSignup ? "Войти" : "Зарегистрироваться"}</a>
        </p>
      </div>
    </div>`);
  $("body").append($m);
  $(isSignup ? "#auth-login" : "#auth-email").trigger("focus");

  const setError = (t) => $("#auth-error").text(t);

  const submit = async () => {
    const email = $("#auth-email").val().trim();
    const password = $("#auth-password").val();
    const login = isSignup ? $("#auth-login").val().trim() : "";
    setError("");

    if (!email || !password) return setError("Введите email и пароль");
    if (isSignup) {
      if (login.length < 3 || login.length > 20 || /\s/.test(login))
        return setError("Логин: от 3 до 20 символов, без пробелов");
      if (password.length < 6) return setError("Пароль: минимум 6 символов");
    }

    $("#auth-submit").prop("disabled", true).addClass("opacity-60");
    try {
      if (isSignup) {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { username: login } },
        });
        if (error) return setError(error.message);
        if (!data.session)
          return setError("Аккаунт создан. Подтвердите email по письму и войдите.");
        await onLoggedIn(data.user);
        showToast("Регистрация прошла успешно ✓");
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return setError("Неверный email или пароль");
        await onLoggedIn(data.user);
        showToast(`Добро пожаловать, ${currentUser.login}!`);
      }
    } finally {
      $("#auth-submit").prop("disabled", false).removeClass("opacity-60");
    }
  };

  $m.find("input").on("keydown", (e) => {
    e.stopPropagation(); // чтобы клавиши игр не срабатывали при вводе
    if (e.key === "Enter") submit();
  });
  $("#auth-submit").on("click", submit);
  $("#auth-switch").on("click", () => openAuthGate(isSignup ? "signin" : "signup"));
}

function openProfileModal() {
  if (!currentUser) return;
  $("#profile-modal").remove();
  const $p = $(`
    <div id="profile-modal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div class="bg-[#131c31] border border-purple-500/40 rounded-2xl max-w-sm w-full p-6 text-center">
        <h3 class="font-orbitron font-bold text-lg text-white mb-2">Профиль</h3>
        <p class="text-sm text-gray-300 mb-1">Вы вошли как <span id="p-name" class="text-pink-400 font-bold"></span></p>
        <p class="text-xs text-gray-500 mb-5">Роль: <span id="p-role"></span></p>
        <button id="p-logout" class="w-full py-2.5 bg-gradient-to-r from-blue-600 to-pink-500 text-white font-semibold rounded-xl text-sm hover:opacity-90 cursor-pointer">Выйти</button>
        <button id="p-close" class="text-xs text-gray-500 mt-3 cursor-pointer">Закрыть</button>
      </div>
    </div>`);
  $("body").append($p);
  $("#p-name").text(currentUser.login);
  $("#p-role").text(currentUser.role === "admin" ? "администратор" : "пользователь");
  $("#p-logout").on("click", async () => {
    $p.remove();
    await sb.auth.signOut(); // onAuthStateChange откроет окно входа
  });
  $("#p-close").on("click", () => $p.remove());
}

// ==========================================
// Админ-панель (доступ ограничен RLS на стороне БД)
// ==========================================
function openAdminPanel() {
  if (!currentUser || currentUser.role !== "admin") return;
  $("#admin-modal").remove();
  const $a = $(`
    <div id="admin-modal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div class="bg-[#131c31] border border-purple-500/40 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col p-5">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-orbitron font-bold text-lg text-white"><i class="fa-solid fa-user-shield text-pink-400 mr-2"></i>Админ-панель</h3>
          <button id="adm-close" class="text-gray-400 hover:text-white cursor-pointer"><i class="fa-solid fa-xmark text-lg"></i></button>
        </div>
        <div class="flex gap-2 mb-4 text-xs font-bold">
          <button data-tab="games" class="adm-tab px-3 py-1.5 rounded-lg cursor-pointer">Игры</button>
          <button data-tab="users" class="adm-tab px-3 py-1.5 rounded-lg cursor-pointer">Пользователи</button>
          <button data-tab="scores" class="adm-tab px-3 py-1.5 rounded-lg cursor-pointer">Результаты</button>
          <button data-tab="chat" class="adm-tab px-3 py-1.5 rounded-lg cursor-pointer">Чат</button>
        </div>
        <div id="adm-body" class="overflow-y-auto flex-1 pr-1"></div>
      </div>
    </div>`);
  $("body").append($a);
  $("#adm-close").on("click", () => {
    $a.remove();
    refreshCatalogSilently();
  });
  $(".adm-tab").on("click", function () {
    showAdminTab($(this).data("tab"));
  });
  showAdminTab("games");
}

async function showAdminTab(tab) {
  $(".adm-tab").each(function () {
    const on = $(this).data("tab") === tab;
    $(this).toggleClass("bg-purple-600 text-white", on).toggleClass("bg-[#070913] text-gray-400", !on);
  });
  const $b = $("#adm-body").html('<p class="text-xs text-gray-400 py-6 text-center">Загрузка...</p>');

  if (tab === "games") {
    const { data, error } = await sb.from("games").select("*").order("sort_order");
    if (error) return $b.text("Ошибка: " + error.message);
    $b.empty();
    data.forEach((g) => {
      const $row = $(`
        <div class="flex items-center justify-between py-2.5 border-b border-purple-900/40">
          <div class="flex items-center gap-3">
            <i class="fa-solid ${escapeHtml(g.icon)} text-purple-400 w-5 text-center"></i>
            <span class="text-sm text-white">${escapeHtml(g.title)}</span>
            <span class="adm-state text-[10px] font-bold px-2 py-0.5 rounded-full"></span>
          </div>
          <button class="adm-toggle px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"></button>
        </div>`);
      const paint = () => {
        $row.find(".adm-state")
          .text(g.is_active ? "РАБОТАЕТ" : "ОТКЛЮЧЕНА")
          .toggleClass("bg-emerald-500/20 text-emerald-300", g.is_active)
          .toggleClass("bg-gray-600/40 text-gray-300", !g.is_active);
        $row.find(".adm-toggle")
          .text(g.is_active ? "Отключить" : "Включить")
          .toggleClass("bg-pink-600 text-white", g.is_active)
          .toggleClass("bg-emerald-600 text-white", !g.is_active);
      };
      paint();
      $row.find(".adm-toggle").on("click", async () => {
        const next = !g.is_active;
        const { data: upd, error: err } = await sb
          .from("games")
          .update({ is_active: next })
          .eq("id", g.id)
          .select();
        if (err || !upd.length) return showToast("Не удалось изменить (нет прав?)", false);
        g.is_active = next;
        paint();
        showToast(next ? `${g.title}: включена ✓` : `${g.title}: отключена`);
      });
      $b.append($row);
    });
  }

  if (tab === "users") {
    const { data, error } = await sb.from("profiles").select("*").order("created_at");
    if (error) return $b.text("Ошибка: " + error.message);
    $b.empty();
    data.forEach((u) => {
      $b.append(
        $(`<div class="flex items-center justify-between py-2 border-b border-purple-900/40 text-sm">
          <span class="u-name text-white"></span>
          <span class="text-xs text-gray-400"><span class="${u.role === "admin" ? "text-pink-400 font-bold" : ""}">${escapeHtml(u.role)}</span> · ${new Date(u.created_at).toLocaleDateString("ru-RU")}</span>
        </div>`).find(".u-name").text(u.username).end(),
      );
    });
  }

  if (tab === "chat") {
    const { data, error } = await sb
      .from("chat_messages")
      .select("id, role, content, created_at, profiles(username)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return $b.text("Ошибка: " + error.message);
    $b.empty();
    if (!data.length) $b.html('<p class="text-xs text-gray-400 py-6 text-center">Сообщений пока нет</p>');
    data.forEach((m) => {
      const $r = $(`<div class="py-2 border-b border-purple-900/40 text-sm flex items-start justify-between gap-3">
          <div class="min-w-0">
            <span class="c-who text-xs font-bold"></span>
            <span class="text-[10px] text-gray-500 ml-1">${new Date(m.created_at).toLocaleString("ru-RU")}</span>
            <p class="c-text text-gray-200 break-words whitespace-pre-wrap"></p>
          </div>
          <button class="c-del text-xs text-red-400 hover:text-red-300 cursor-pointer shrink-0"><i class="fa-solid fa-trash"></i></button>
        </div>`);
      const isUser = m.role === "user";
      $r.find(".c-who")
        .text(isUser ? m.profiles?.username || "пользователь" : "🤖 ИИ")
        .addClass(isUser ? "text-pink-400" : "text-blue-400");
      $r.find(".c-text").text(m.content);
      $r.find(".c-del").on("click", async () => {
        const { error: e } = await sb.from("chat_messages").delete().eq("id", m.id);
        if (e) return showToast("Не удалось удалить", false);
        $r.remove();
      });
      $b.append($r);
    });
  }

  if (tab === "scores") {
    const { data, error } = await sb
      .from("scores")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return $b.text("Ошибка: " + error.message);
    $b.empty();
    if (!data.length) $b.html('<p class="text-xs text-gray-400 py-6 text-center">Результатов пока нет</p>');
    data.forEach((s) => {
      const $r = $(`<div class="flex items-center justify-between py-2 border-b border-purple-900/40 text-sm">
          <span class="text-gray-300"><span class="s-player text-white font-semibold"></span> · ${escapeHtml(s.game_id)} · <span class="text-pink-400 font-bold">${s.score}</span></span>
          <button class="s-del text-xs text-red-400 hover:text-red-300 cursor-pointer"><i class="fa-solid fa-trash"></i></button>
        </div>`);
      $r.find(".s-player").text(s.player);
      $r.find(".s-del").on("click", async () => {
        const { error: e } = await sb.from("scores").delete().eq("id", s.id);
        if (e) return showToast("Не удалось удалить", false);
        $r.remove();
      });
      $b.append($r);
    });
  }
}

function closeModal() {
  $("#custom-modal").removeClass("flex").addClass("hidden");
}

// --- 1. Snake Game ---
const canvas = $("#snakeCanvas")[0];
const ctx = canvas ? canvas.getContext("2d") : null;
const gridSize = 20;
let snake = [],
  food = { x: 0, y: 0 },
  dx = gridSize,
  dy = 0,
  score = 0,
  highscore = 0,
  snakeGameInterval = null,
  changingDirection = false,
  snakeStartTime = 0;

function startSnakeGame() {
  $("#game-overlay").hide();
  snake = [
    { x: 160, y: 200 },
    { x: 140, y: 200 },
    { x: 120, y: 200 },
  ];
  score = 0;
  snakeStartTime = Date.now();
  dx = gridSize;
  dy = 0;
  $("#snake-score").text(score);
  createFood();
  if (snakeGameInterval) clearInterval(snakeGameInterval);
  snakeGameInterval = setInterval(mainSnakeLoop, 120);
}

function mainSnakeLoop() {
  if (hasGameEnded()) {
    clearInterval(snakeGameInterval);
    $("#overlay-title").text("GAME OVER");
    $("#overlay-desc").text(`Ваш счет: ${score}. Попробуйте снова!`);
    $("#game-overlay").css("display", "flex");
    saveScore("snake", score, (Date.now() - snakeStartTime) / 1000);
    return;
  }
  changingDirection = false;
  ctx.fillStyle = "#05070f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawFood();
  moveSnake();
  drawSnake();
}

function drawSnake() {
  snake.forEach((part, index) => {
    ctx.fillStyle = ctx.shadowColor = index === 0 ? "#ec4899" : "#8b5cf6";
    ctx.shadowBlur = 10;
    ctx.fillRect(part.x, part.y, gridSize - 2, gridSize - 2);
  });
  ctx.shadowBlur = 0;
}

function moveSnake() {
  const head = { x: snake[0].x + dx, y: snake[0].y + dy };
  snake.unshift(head);
  if (snake[0].x === food.x && snake[0].y === food.y) {
    score += 10;
    $("#snake-score").text(score);
    if (score > highscore) $("#snake-highscore").text((highscore = score));
    createFood();
  } else snake.pop();
}

function createFood() {
  food.x =
    Math.round((Math.random() * (canvas.width - gridSize)) / gridSize) *
    gridSize;
  food.y =
    Math.round((Math.random() * (canvas.height - gridSize)) / gridSize) *
    gridSize;
  if (snake.some((part) => part.x === food.x && part.y === food.y))
    createFood();
}

function drawFood() {
  ctx.fillStyle = ctx.shadowColor = "#3b82f6";
  ctx.shadowBlur = 15;
  ctx.fillRect(food.x, food.y, gridSize - 2, gridSize - 2);
  ctx.shadowBlur = 0;
}

function hasGameEnded() {
  for (let i = 4; i < snake.length; i++)
    if (snake[i].x === snake[0].x && snake[i].y === snake[0].y) return true;
  return (
    snake[0].x < 0 ||
    snake[0].x >= canvas.width ||
    snake[0].y < 0 ||
    snake[0].y >= canvas.height
  );
}

function changeSnakeDir(dir) {
  if (changingDirection) return;
  if (dir === "UP" && dy === 0) {
    dx = 0;
    dy = -gridSize;
    changingDirection = true;
  }
  if (dir === "DOWN" && dy === 0) {
    dx = 0;
    dy = gridSize;
    changingDirection = true;
  }
  if (dir === "LEFT" && dx === 0) {
    dx = -gridSize;
    dy = 0;
    changingDirection = true;
  }
  if (dir === "RIGHT" && dx === 0) {
    dx = gridSize;
    dy = 0;
    changingDirection = true;
  }
}

$(document).on("keydown", (e) => {
  if (e.key === "ArrowUp" || e.key === "w") changeSnakeDir("UP");
  if (e.key === "ArrowDown" || e.key === "s") changeSnakeDir("DOWN");
  if (e.key === "ArrowLeft" || e.key === "a") changeSnakeDir("LEFT");
  if (e.key === "ArrowRight" || e.key === "d") changeSnakeDir("RIGHT");
});

// --- 2. Tic-Tac-Toe Game ---
let tttBoard = Array(9).fill(""),
  tttCurrentPlayer = "X",
  tttGameActive = true,
  tttMode = "ai";

function setGameMode(mode) {
  tttMode = mode;
  $("#mode-ai-btn")
    .toggleClass("bg-blue-600 text-white border-blue-400", mode === "ai")
    .toggleClass(
      "bg-[#131c31] text-gray-400 border-purple-500/30",
      mode !== "ai",
    );
  $("#mode-pvp-btn")
    .toggleClass("bg-blue-600 text-white border-blue-400", mode === "pvp")
    .toggleClass(
      "bg-[#131c31] text-gray-400 border-purple-500/30",
      mode !== "pvp",
    );
  resetTicTacToe();
}

function makeMove(index) {
  if (tttBoard[index] !== "" || !tttGameActive) return;
  tttBoard[index] = tttCurrentPlayer;
  $(`#cell-${index}`)
    .text(tttCurrentPlayer)
    .attr(
      "class",
      `h-24 bg-[#131c31] border border-${tttCurrentPlayer === "X" ? "pink" : "blue"}-500/40 text-${tttCurrentPlayer === "X" ? "pink" : "blue"}-400 rounded-xl font-orbitron font-black text-4xl flex items-center justify-center shadow-neon-${tttCurrentPlayer === "X" ? "pink" : "blue"} cursor-pointer`,
    );

  checkTTTWinner();
  if (tttGameActive) {
    tttCurrentPlayer = tttCurrentPlayer === "X" ? "O" : "X";
    $("#ttt-status").html(
      `Ход игрока: <span class="text-white font-bold">${tttCurrentPlayer}</span>`,
    );
    if (tttMode === "ai" && tttCurrentPlayer === "O")
      setTimeout(makeAIMove, 400);
  }
}

function makeAIMove() {
  let emptyCells = tttBoard
    .map((val, idx) => (val === "" ? idx : null))
    .filter((val) => val !== null);
  if (emptyCells.length && tttGameActive)
    makeMove(emptyCells[Math.floor(Math.random() * emptyCells.length)]);
}

function checkTTTWinner() {
  const winCombos = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  let won = winCombos.some(
    ([a, b, c]) =>
      tttBoard[a] && tttBoard[a] === tttBoard[b] && tttBoard[a] === tttBoard[c],
  );
  if (won) {
    $("#ttt-status").html(
      `<span class="text-emerald-400 font-bold text-sm">Игрок ${tttCurrentPlayer} победил!</span>`,
    );
    tttGameActive = false;
  } else if (!tttBoard.includes("")) {
    $("#ttt-status").html(
      `<span class="text-yellow-400 font-bold text-sm">Ничья!</span>`,
    );
    tttGameActive = false;
  }
}

function resetTicTacToe() {
  tttBoard.fill("");
  tttCurrentPlayer = "X";
  tttGameActive = true;
  $("#ttt-status").html(
    `Ход игрока: <span class="text-white font-bold">X</span>`,
  );
  for (let i = 0; i < 9; i++) {
    $(`#cell-${i}`)
      .text("")
      .attr(
        "class",
        "h-24 bg-[#131c31] hover:bg-[#1a2542] border border-purple-500/20 rounded-xl font-orbitron font-black text-4xl flex items-center justify-center transition-all shadow cursor-pointer",
      );
  }
}

// --- 3. Quick Math Game ---
let mathScore = 0,
  mathTimer = 30,
  mathInterval = null,
  currentAnswer = 0;

function startMathGame() {
  $("#math-overlay").hide();
  mathScore = 0;
  mathTimer = 30;
  $("#math-score").text(mathScore);
  $("#math-timer").text(mathTimer + "s");
  generateMathQuestion();
  if (mathInterval) clearInterval(mathInterval);
  mathInterval = setInterval(() => {
    mathTimer--;
    $("#math-timer").text(mathTimer + "s");
    if (mathTimer <= 0) {
      clearInterval(mathInterval);
      $("#math-overlay-title").text("ВРЕМЯ ВЫШЛО!");
      $("#math-overlay-desc").text(
        `Ваш результат: ${mathScore} очков. Отличный счет!`,
      );
      $("#math-overlay").css("display", "flex");
      saveScore("math", mathScore, 30);
    }
  }, 1000);
}

function generateMathQuestion() {
  const ops = ["+", "-", "*"],
    op = ops[Math.floor(Math.random() * ops.length)];
  let n1 = Math.floor(Math.random() * 20) + 1,
    n2 = Math.floor(Math.random() * 20) + 1;
  if (op === "-" && n1 < n2) [n1, n2] = [n2, n1];
  currentAnswer = eval(`${n1} ${op} ${n2}`);
  $("#math-question").text(`${n1} ${op} ${n2} = ?`);

  let answers = [currentAnswer];
  while (answers.length < 4) {
    let wrong = currentAnswer + (Math.floor(Math.random() * 10) - 5);
    if (!answers.includes(wrong) && wrong >= 0) answers.push(wrong);
  }
  answers
    .sort(() => Math.random() - 0.5)
    .forEach((val, i) => {
      $(`#math-btn-${i}`).text(val).data("val", val);
    });
}

function checkMathAnswer(btnIndex) {
  if (!mathInterval) return;
  const selected = parseInt($(`#math-btn-${btnIndex}`).data("val"));
  mathScore =
    selected === currentAnswer ? mathScore + 10 : Math.max(0, mathScore - 5);
  $("#math-score").text(mathScore);
  generateMathQuestion();
}

// --- 4. Fidget Cube Logic ---
let audioCtx = null;
function playFidgetSound(freq, type = "sine", duration = 0.05) {
  try {
    if (!audioCtx)
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator(),
      gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioCtx.currentTime + duration,
    );
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

let switchState = false;
function toggleFidgetSwitch() {
  switchState = !switchState;
  $("#toggle-knob").css(
    "transform",
    switchState ? "translateY(48px)" : "translateY(0px)",
  );
  $("#toggle-status")
    .text(switchState ? "OFF" : "ON")
    .attr(
      "class",
      `text-[10px] font-bold text-${switchState ? "blue" : "pink"}-400 mt-2`,
    );
  playFidgetSound(switchState ? 220 : 440, "triangle", 0.08);
}

function playFidgetClick(freq) {
  playFidgetSound(freq, "square", 0.04);
}

// Крутилка: шарик следует за курсором/пальцем по окружности, после отпускания крутится по инерции
const SPIN_RADIUS = 28; // радиус орбиты шарика (px)
let isSpinning = false,
  spinAngle = -90, // текущий угол шарика (градусы)
  spinVelocity = 0, // скорость (градусов за событие/кадр)
  lastPointerAngle = 0,
  lastMoveTime = 0,
  lastSoundAngle = -90,
  lastSpinSoundTime = 0,
  spinAnimId = null;

// Крутилка не должна прокручивать страницу на телефоне
$("#fidget-spinner").css("touch-action", "none");

// Координаты мыши или пальца
function getPointer(e) {
  const ev = e.originalEvent || e;
  if (ev.touches && ev.touches.length) return ev.touches[0];
  if (ev.changedTouches && ev.changedTouches.length)
    return ev.changedTouches[0];
  return ev;
}

// Угол курсора относительно центра крутилки
function pointerAngle(e) {
  const p = getPointer(e);
  const rect = $("#fidget-spinner")[0].getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return (Math.atan2(p.clientY - cy, p.clientX - cx) * 180) / Math.PI;
}

function renderSpinner() {
  const rad = (spinAngle * Math.PI) / 180;
  $("#spinner-ball").css({
    transition: "none", // без CSS-анимации, иначе шарик «срезает» путь по прямой
    transform: `translate(${Math.cos(rad) * SPIN_RADIUS}px, ${Math.sin(rad) * SPIN_RADIUS}px)`,
  });
  $("#fidget-spinner .fa-compass").css("transform", `rotate(${spinAngle}deg)`);

  // щелчок каждые 30 градусов поворота
  if (
    Math.abs(spinAngle - lastSoundAngle) >= 30 &&
    Date.now() - lastSpinSoundTime > 40
  ) {
    playFidgetSound(300 + Math.abs(spinAngle % 240), "sine", 0.025);
    lastSoundAngle = spinAngle;
    lastSpinSoundTime = Date.now();
  }
}
renderSpinner();

function startSpinning(e) {
  e.preventDefault();
  if (spinAnimId) cancelAnimationFrame(spinAnimId);
  spinAnimId = null;
  isSpinning = true;
  spinVelocity = 0;
  lastPointerAngle = pointerAngle(e);
  lastMoveTime = Date.now();
  $(window)
    .on("mousemove.fidget touchmove.fidget", spinMove)
    .on("mouseup.fidget touchend.fidget touchcancel.fidget", stopSpinning);
}

function spinMove(e) {
  if (!isSpinning) return;
  const angle = pointerAngle(e);
  let delta = angle - lastPointerAngle;
  // переход через ±180 градусов не должен давать скачок
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;

  spinAngle += delta;
  spinVelocity = Math.max(-40, Math.min(40, spinVelocity * 0.5 + delta * 0.5));
  lastPointerAngle = angle;
  lastMoveTime = Date.now();
  renderSpinner();
}

function inertiaStep() {
  spinVelocity *= 0.97; // трение
  if (Math.abs(spinVelocity) < 0.3) {
    spinAnimId = null;
    return;
  }
  spinAngle += spinVelocity;
  renderSpinner();
  spinAnimId = requestAnimationFrame(inertiaStep);
}

function stopSpinning() {
  isSpinning = false;
  $(window).off(".fidget");
  // если курсор уже стоял на месте перед отпусканием, инерции нет
  if (Date.now() - lastMoveTime > 80) spinVelocity = 0;
  if (Math.abs(spinVelocity) >= 0.3)
    spinAnimId = requestAnimationFrame(inertiaStep);
}

// --- 5. 2048 Game ---
let grid2048 = Array(16).fill(0),
  score2048 = 0,
  start2048 = 0,
  game2048Over = false;

// Есть ли ещё ходы: пустая клетка или две одинаковые соседние плитки
function canMove2048() {
  if (grid2048.includes(0)) return true;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = grid2048[r * 4 + c];
      if (c < 3 && v === grid2048[r * 4 + c + 1]) return true;
      if (r < 3 && v === grid2048[(r + 1) * 4 + c]) return true;
    }
  }
  return false;
}

function endGame2048() {
  game2048Over = true;
  // партия закончена, сохраняем результат (очки + время)
  if (start2048 && score2048 > 0) {
    saveScore("2048", score2048, (Date.now() - start2048) / 1000);
  }
  start2048 = 0;
}

function finish2048Game() {
  if (start2048 && score2048 > 0) {
    saveScore("2048", score2048, (Date.now() - start2048) / 1000);
  }
  start2048 = 0;
}

function init2048() {
  finish2048Game(); // сохраняем предыдущую партию, если она была
  grid2048.fill(0);
  score2048 = 0;
  start2048 = Date.now();
  game2048Over = false;
  addRandomTile2048();
  addRandomTile2048();
  render2048();
}

function addRandomTile2048() {
  let empty = grid2048
    .map((val, idx) => (val === 0 ? idx : null))
    .filter((val) => val !== null);
  if (empty.length)
    grid2048[empty[Math.floor(Math.random() * empty.length)]] =
      Math.random() < 0.9 ? 2 : 4;
}

function render2048() {
  const $board = $("#board-2048").addClass("relative").empty();
  $("#2048-score").text(score2048);

  grid2048.forEach((val) => {
    let colorClass =
      "bg-[#131c31]/40 text-transparent border border-purple-500/10";
    if (val === 2)
      colorClass =
        "bg-purple-900/60 text-purple-200 border border-purple-500/30";
    if (val === 4)
      colorClass = "bg-purple-700/80 text-white border border-purple-400";
    if (val === 8) colorClass = "bg-blue-600 text-white shadow-neon-blue";
    if (val === 16) colorClass = "bg-pink-600 text-white shadow-neon-pink";
    if (val >= 32)
      colorClass =
        "bg-gradient-to-tr from-pink-500 to-purple-600 text-white shadow-neon";

    $board.append(
      `<div class="h-16 rounded-xl font-orbitron font-bold text-lg flex items-center justify-center transition-all ${colorClass}">${val > 0 ? val : ""}</div>`,
    );
  });

  if (game2048Over) {
    $board.append(`
      <div class="absolute inset-0 bg-[#0b0f19]/90 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-4 text-center z-10">
        <div class="font-orbitron font-black text-2xl text-pink-400 mb-2">GAME OVER</div>
        <p class="text-xs text-gray-300 mb-1">Ходов больше нет! Ваш счет: ${score2048}</p>
        <p class="text-xs text-gray-400 mb-4">Лучшая плитка: ${Math.max(...grid2048)}</p>
        <button onclick="init2048()" class="px-6 py-2 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-500 text-white font-orbitron font-bold rounded-xl text-xs hover:opacity-90 transition-all cursor-pointer">НОВАЯ ИГРА</button>
      </div>`);
  }
}

function move2048(direction) {
  if (game2048Over) return;
  let oldGrid = [...grid2048];
  for (let i = 0; i < 4; i++) {
    let row = [];
    for (let j = 0; j < 4; j++)
      row.push(
        grid2048[
          direction === "left" || direction === "right" ? i * 4 + j : j * 4 + i
        ],
      );
    if (direction === "right" || direction === "down") row.reverse();
    row = slideRow2048(row);
    if (direction === "right" || direction === "down") row.reverse();
    for (let j = 0; j < 4; j++)
      grid2048[
        direction === "left" || direction === "right" ? i * 4 + j : j * 4 + i
      ] = row[j];
  }
  if (JSON.stringify(oldGrid) !== JSON.stringify(grid2048)) {
    addRandomTile2048();
    if (!canMove2048()) endGame2048();
    render2048();
  }
}

function slideRow2048(row) {
  let arr = row.filter((val) => val !== 0);
  for (let i = 0; i < arr.length - 1; i++) {
    if (arr[i] === arr[i + 1]) {
      arr[i] *= 2;
      score2048 += arr[i];
      arr.splice(i + 1, 1);
    }
  }
  while (arr.length < 4) arr.push(0);
  return arr;
}

$(document).on("keydown", (e) => {
  if ($("#2048-view").is(":visible")) {
    if (e.key === "ArrowUp") move2048("up");
    if (e.key === "ArrowDown") move2048("down");
    if (e.key === "ArrowLeft") move2048("left");
    if (e.key === "ArrowRight") move2048("right");
  }
});

// --- 6. Reaction Test Game ---
let reactionScore = 0,
  reactionTimer = 15,
  reactionInterval = null;

function startReactionGame() {
  $("#reaction-overlay").hide();
  reactionScore = 0;
  reactionTimer = 15;
  $("#reaction-score").text(reactionScore);
  $("#reaction-target").removeClass("hidden");
  moveReactionTarget();

  if (reactionInterval) clearInterval(reactionInterval);
  reactionInterval = setInterval(() => {
    reactionTimer--;
    if (reactionTimer <= 0) {
      clearInterval(reactionInterval);
      $("#reaction-target").addClass("hidden");
      $("#reaction-overlay-title").text("ВРЕМЯ ВЫШЛО!");
      $("#reaction-overlay-desc").text(
        `Поймано мишеней: ${reactionScore} за 15 секунд!`,
      );
      $("#reaction-overlay").css("display", "flex");
      saveScore("reaction", reactionScore, 15);
    }
  }, 1000);
}

function clickReactionTarget() {
  if (!reactionInterval) return;
  reactionScore++;
  $("#reaction-score").text(reactionScore);
  playFidgetSound(500 + reactionScore * 20, "sine", 0.03);
  moveReactionTarget();
}

function moveReactionTarget() {
  const $box = $("#reaction-box");
  const randomX = Math.floor(Math.random() * ($box.width() - 60));
  const randomY = Math.floor(Math.random() * ($box.height() - 60));
  $("#reaction-target").css({ left: randomX + "px", top: randomY + "px" });
}

// --- 7. Flappy Bird Game ---
const flappyCanvas = $("#flappyCanvas")[0];
const fctx = flappyCanvas ? flappyCanvas.getContext("2d") : null;
let birdY = 200,
  birdVelocity = 0,
  gravity = 0.45,
  jump = -7.5,
  pipes = [],
  flappyScore = 0,
  flappyInterval = null,
  flappyStartTime = 0;

function startFlappyGame() {
  $("#flappy-overlay").hide();
  birdY = 200;
  birdVelocity = 0;
  pipes = [];
  flappyScore = 0;
  flappyStartTime = Date.now();
  $("#flappy-score").text(flappyScore);
  if (flappyInterval) clearInterval(flappyInterval);
  flappyInterval = setInterval(flappyLoop, 1000 / 60);
}

function jumpFlappyBird() {
  if (flappyInterval) {
    birdVelocity = jump;
    playFidgetSound(600, "triangle", 0.04);
  }
}

function flappyLoop() {
  birdVelocity += gravity;
  birdY += birdVelocity;
  if (!pipes.length || pipes[pipes.length - 1].x < flappyCanvas.width - 160) {
    pipes.push({
      x: flappyCanvas.width,
      top: Math.floor(Math.random() * 180) + 40,
      passed: false,
    });
  }

  pipes.forEach((p) => (p.x -= 2));
  if (pipes.length && pipes[0].x < -50) pipes.shift();

  if (birdY > flappyCanvas.height - 15 || birdY < 0) return endFlappyGame();

  pipes.forEach((p) => {
    if (
      p.x < 70 &&
      p.x + 45 > 50 &&
      (birdY < p.top || birdY + 20 > p.top + 120)
    )
      endFlappyGame();
    if (!p.passed && p.x + 45 < 50) {
      p.passed = true;
      $("#flappy-score").text(++flappyScore);
    }
  });

  fctx.fillStyle = "#05070f";
  fctx.fillRect(0, 0, flappyCanvas.width, flappyCanvas.height);
  fctx.fillStyle = fctx.shadowColor = "#eab308";
  fctx.shadowBlur = 12;
  fctx.beginPath();
  fctx.arc(60, birdY, 10, 0, Math.PI * 2);
  fctx.fill();
  fctx.shadowBlur = 0;

  fctx.fillStyle = fctx.shadowColor = "#3b82f6";
  fctx.shadowBlur = 10;
  pipes.forEach((p) => {
    fctx.fillRect(p.x, 0, 45, p.top);
    fctx.fillRect(p.x, p.top + 120, 45, flappyCanvas.height - (p.top + 120));
  });
  fctx.shadowBlur = 0;
}

function endFlappyGame() {
  if (!flappyInterval) return; // защита от повторного вызова в одном кадре
  clearInterval(flappyInterval);
  flappyInterval = null;
  $("#flappy-overlay-title").text("CRASH!");
  $("#flappy-overlay-desc").text(
    `Счет: ${flappyScore}. Попробуйте пролететь еще раз!`,
  );
  $("#flappy-overlay").css("display", "flex");
  saveScore("flappy", flappyScore, (Date.now() - flappyStartTime) / 1000);
}

$(document).on("keydown", (e) => {
  if ($("#flappy-view").is(":visible") && e.code === "Space") {
    e.preventDefault();
    jumpFlappyBird();
  }
});
