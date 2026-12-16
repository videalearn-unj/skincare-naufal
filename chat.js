// Kolom chat. Memakai $, aiEndpoint, geminiAccess, dayData(), dan plan() dari app.js.
const chatHistory = [];
const chatEndpoint = aiEndpoint.replace(/\/api\/saran$/, "/api/chat");

function addBubble(role, text) {
  const bubble = document.createElement("p");
  bubble.className = "chat-bubble chat-" + role;
  bubble.textContent = text;
  $("chat-log").append(bubble);
  $("chat-log").scrollTop = $("chat-log").scrollHeight;
  return bubble;
}

$("chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("chat-input");
  const text = input.value.trim();
  if (!text || $("chat-send").disabled) return;
  if (!geminiAccess) {
    $("ai-activation").open = true;
    $("activation-link").focus();
    $("chat-status").textContent = "Tempel link aktivasi pribadimu dulu.";
    return;
  }
  const d = dayData();
  chatHistory.push({ role: "user", content: text });
  const question = addBubble("user", text);
  input.value = "";
  $("chat-send").disabled = true;
  $("chat-status").textContent = "AI sedang mengetik…";
  try {
    const response = await fetch(chatEndpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "x-skincare-access": geminiAccess },
      body: JSON.stringify({
        messages: chatHistory.slice(-10),
        oil: d.oil, acne: d.acne, irritation: d.irritation,
        plan: plan().steps.map(({ id }) => id)
      })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "AI belum bisa merespons.");
    chatHistory.push({ role: "assistant", content: result.reply });
    addBubble("assistant", result.reply);
    $("chat-status").textContent = "";
  } catch (error) {
    // Kembalikan pertanyaan ke kolom supaya bisa dikirim ulang.
    chatHistory.pop();
    question.remove();
    input.value = text;
    $("chat-status").textContent = error.message || "Chat AI sedang tidak tersedia.";
  } finally {
    $("chat-send").disabled = false;
  }
});

$("chat-input").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  $("chat-form").requestSubmit();
});

$("chat-clear").addEventListener("click", () => {
  if ($("chat-send").disabled) return;
  chatHistory.length = 0;
  $("chat-log").replaceChildren();
  $("chat-status").textContent = "Obrolan dihapus.";
});
