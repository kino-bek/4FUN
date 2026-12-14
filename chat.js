// =====================================================
// ИИ-чат 4FUN: кнопка 💬 + окно. Запросы идут в Supabase Edge Function "chat",
// ключ ИИ хранится там как секрет. История хранится в таблице chat_messages.
// Использует глобальные sb и currentUser из script.js.
// =====================================================
(function () {
  const GREETING = "Привет! Я ИИ-помощник 4FUN. Спросите про игры, управление или что угодно 🙂";
  const history = [];
  let busy = false;
  let lastSend = 0;
  let loadedFor = null; // id пользователя, чья история сейчас показана

  const $btn = $(`<button id="chat-btn" title="ИИ-помощник" class="hidden fixed bottom-6 left-6 z-40 w-14 h-14 rounded-full bg-gradient-to-r from-blue-600 via-purple-600 to-pink-500 text-2xl shadow-lg shadow-purple-600/40 hover:scale-105 transition-transform cursor-pointer">💬</button>`);
  const $box = $(`
    <div id="chat-box" class="hidden fixed bottom-24 left-6 z-40 w-[min(360px,calc(100vw-3rem))] h-[min(480px,70vh)] flex-col bg-[#131c31] border border-purple-500/40 rounded-2xl shadow-neon overflow-hidden">
      <div class="flex items-center justify-between px-4 py-3 border-b border-purple-900/50">
        <span class="font-orbitron font-bold text-sm text-white">🤖 ИИ-помощник</span>
        <button id="chat-close" class="text-gray-400 hover:text-white cursor-pointer"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div id="chat-log" class="flex-1 overflow-y-auto p-3 space-y-2 text-sm"></div>
      <div class="p-3 border-t border-purple-900/50 flex gap-2">
        <input id="chat-input" maxlength="500" placeholder="Напишите сообщение..." autocomplete="off"
          class="flex-1 px-3 py-2 rounded-xl bg-[#070913] border border-purple-500/30 text-white text-sm outline-none focus:border-pink-500/60" />
        <button id="chat-send" class="px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-pink-500 text-white text-sm font-bold cursor-pointer"><i class="fa-solid fa-paper-plane"></i></button>
      </div>
    </div>`);
  $("body").append($btn, $box);

  function addMsg(role, text) {
    const mine = role === "user";
    const $m = $(`<div class="flex ${mine ? "justify-end" : "justify-start"}"><div class="max-w-[85%] px-3 py-2 rounded-2xl whitespace-pre-wrap break-words ${
      mine ? "bg-purple-600 text-white" : "bg-[#1a2542] text-gray-100"}"></div></div>`);
    $m.find("div").text(text); // text(), а не html(): защита от XSS
    $("#chat-log").append($m).scrollTop(1e6);
    return $m;
  }

  // сохранить сообщение в таблицу chat_messages
  async function store(role, content) {
    if (!currentUser) return;
    const { error } = await sb.from("chat_messages").insert({ user_id: currentUser.id, role, content });
    if (error) console.error("chat save error:", error.message);
  }

  // загрузить последние 40 сообщений пользователя
  async function loadHistory() {
    loadedFor = currentUser.id;
    history.length = 0;
    $("#chat-log").empty();
    addMsg("assistant", GREETING);
    const { data, error } = await sb
      .from("chat_messages")
      .select("role, content")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(40);
    if (error) return console.error("chat load error:", error.message);
    data.reverse().forEach((m) => {
      addMsg(m.role, m.content);
      history.push({ role: m.role, content: m.content });
    });
  }

  async function send() {
    const text = $("#chat-input").val().trim();
    if (!text || busy || !currentUser) return;
    if (Date.now() - lastSend < 2000) return; // не чаще раза в 2 секунды (бережём бесплатный лимит)
    lastSend = Date.now();
    busy = true;
    $("#chat-input").val("");
    addMsg("user", text);
    history.push({ role: "user", content: text });
    store("user", text);
    const $wait = addMsg("assistant", "Печатает...");
    try {
      // на сервер уходят только последние сообщения, остальное ему не нужно
      const { data, error } = await sb.functions.invoke("chat", { body: { messages: history.slice(-12) } });
      const reply = error ? "Ошибка связи с сервером ИИ" : data?.reply || "Пустой ответ";
      $wait.find("div").text(reply);
      if (!error) {
        history.push({ role: "assistant", content: reply });
        store("assistant", reply);
      }
    } catch (e) {
      $wait.find("div").text("Ошибка связи с сервером ИИ");
    } finally {
      busy = false;
      $("#chat-log").scrollTop(1e6);
    }
  }

  $btn.on("click", () => {
    $box.toggleClass("hidden flex");
    if ($box.hasClass("flex")) $("#chat-input").trigger("focus");
  });
  $("#chat-close").on("click", () => $box.removeClass("flex").addClass("hidden"));
  $("#chat-send").on("click", send);
  // stopPropagation: чтобы клавиши игр (WASD, стрелки) не срабатывали при вводе
  $("#chat-input").on("keydown keyup keypress", (e) => {
    e.stopPropagation();
    if (e.type === "keydown" && e.key === "Enter") send();
  });

  // кнопка только для вошедших; при входе загружаем историю, при выходе очищаем
  setInterval(() => {
    const on = !!currentUser;
    $btn.toggleClass("hidden", !on);
    if (on && loadedFor !== currentUser.id) loadHistory();
    if (!on && loadedFor) {
      loadedFor = null;
      history.length = 0;
      $("#chat-log").empty();
      $box.removeClass("flex").addClass("hidden");
    }
  }, 500);
})();
