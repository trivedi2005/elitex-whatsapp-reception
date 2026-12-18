const messages = document.querySelector("#chat-messages");
const form = document.querySelector("#chat-form");
const input = document.querySelector("#chat-input");
const sendButton = document.querySelector(".send-button");
const bookButton = document.querySelector("#book-button");
const appointmentCard = document.querySelector("#appointment-card");
const appointmentSummary = document.querySelector("#appointment-summary");
const leadEmail = document.querySelector("#lead-email");
const leadNote = document.querySelector("#lead-note");
const serviceChips = document.querySelector("#service-chips");
const durationSelect = document.querySelector("#duration-select");
const formatSelect = document.querySelector("#format-select");
const assistantStatus = document.querySelector("#assistant-status");
const handoffButton = document.querySelector("#handoff-button");

const initialMessages = messages.innerHTML;
const initialLeadNote = leadNote.textContent;
let conversationStep = "leadName";
let bookingActive = false;
let selectedSlot = null;
let customerName = "";
let customerEmail = "";
let goal = "";
let aiPaused = false;
let namePromptIndex = 0;
let aiRequestController = null;

function scrollToLatest() {
  messages.scrollTop = messages.scrollHeight;
}

function addMessage(text, sender, time = "now") {
  const isBusiness = sender !== "customer";
  const row = document.createElement("div");
  row.className = `message-row ${isBusiness ? "incoming" : "outgoing"}`;

  const content = document.createElement("div");
  content.className = "message-content";
  const senderLabel = document.createElement("span");
  senderLabel.className = "message-sender";
  senderLabel.textContent = sender === "human"
    ? "Priya Sharma · Team member"
    : isBusiness
      ? "eliteX · AI receptionist"
      : customerName || "New WhatsApp lead";
  if (sender === "customer") senderLabel.dataset.customerName = "";
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = text;
  const stamp = document.createElement("time");
  stamp.textContent = time;
  content.append(senderLabel, bubble, stamp);

  const avatar = document.createElement("span");
  if (isBusiness) {
    avatar.className = "bot-avatar";
    avatar.textContent = "✦";
    row.append(avatar, content);
  } else {
    avatar.className = "contact-avatar avatar-peach lead-message-avatar";
    avatar.textContent = "AS";
    avatar.dataset.customerInitials = "";
    row.append(content, avatar);
  }
  messages.append(row);
  scrollToLatest();
  return row;
}

function showQuickReplies(replies) {
  const oldReplies = document.querySelector("#quick-replies");
  if (oldReplies) oldReplies.remove();
  if (!replies.length) return;

  const group = document.createElement("div");
  group.className = "quick-replies";
  group.id = "quick-replies";
  for (const reply of replies) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.reply = reply.value;
    button.textContent = reply.label;
    group.append(button);
  }
  messages.append(group);
  scrollToLatest();
}

function sendReply(text) {
  const message = text.trim();
  if (!message) return;

  const oldReplies = document.querySelector("#quick-replies");
  if (oldReplies) oldReplies.remove();
  if (aiPaused) {
    addMessage(message, "human");
    return;
  }
  addMessage(message, "customer");
  handleCustomerMessage(message);
}

function updateServiceDetails(service) {
  const labels = service === "Both"
    ? ["Digital marketing", "IT & website"]
    : service === "Digital marketing"
      ? ["Digital marketing", "More leads"]
      : ["IT & website", "Website"];
  serviceChips.replaceChildren(...labels.map((label) => {
    const chip = document.createElement("span");
    chip.className = "service-chip";
    chip.textContent = label;
    return chip;
  }));
}

function updateContactDisplay() {
  const displayName = customerName || "New WhatsApp lead";
  const initials = customerName
    ? customerName.split(/\s+/).slice(0, 2).map((part) => part[0].toUpperCase()).join("")
    : "?";
  document.querySelectorAll("[data-customer-name]").forEach((element) => {
    element.textContent = displayName;
  });
  document.querySelectorAll("[data-customer-initials]").forEach((element) => {
    element.textContent = initials;
  });
  document.querySelector("#chat-panel").setAttribute("aria-label", `Chat with ${displayName}`);
}

function currentPrompt() {
  if (conversationStep === "leadName") return "Can I know your name?";
  if (conversationStep === "bookingName") return "What name should I put on the booking?";
  if (conversationStep === "goal") return "What would a successful outcome look like for you?";
  if (conversationStep === "appointment") return "Would you like me to arrange a complimentary discovery call?";
  if (conversationStep === "slot") return "Which of the available appointment times works best for you?";
  if (conversationStep === "email") return "What email address should I send the calendar invite to?";
  return "What can we help your business with today?";
}

function isQuestion(message) {
  return /\?/.test(message) ||
    /^(what|why|how|when|where|who|which|can|could|would|do|does|did|is|are|will|should|tell me|explain|describe|define|help me understand)\b/i.test(message.trim());
}

function getConversationHistory() {
  return Array.from(messages.querySelectorAll(".message-row"))
    .map((row) => ({
      role: row.classList.contains("outgoing") ? "user" : "assistant",
      content: row.querySelector(".message-bubble")?.textContent.trim() || ""
    }))
    .filter((message) => message.content)
    .slice(-16);
}

async function answerWithAI() {
  const history = getConversationHistory();
  const controller = new AbortController();
  aiRequestController = controller;
  input.disabled = true;
  sendButton.disabled = true;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history }),
      signal: controller.signal
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The AI service could not answer.");
    if (typeof result.reply !== "string" || !result.reply.trim()) {
      throw new Error("The AI service returned an empty reply.");
    }
    addMessage(result.reply.trim(), "business");
  } catch (error) {
    if (controller.signal.aborted) return;
    console.error("AI reply failed:", error);
    addMessage(
      "I couldn't reach the AI assistant. Please run this app with Vercel and configure GROQ_API_KEY, or tap Take over to contact the team.",
      "business"
    );
  } finally {
    if (aiRequestController === controller) {
      aiRequestController = null;
      input.disabled = false;
      sendButton.disabled = false;
      input.focus();
    }
  }
}

function handleCommonIntent(message) {
  const lower = message.toLowerCase().trim();

  if (/^(hi|hello|hey|hiya|good morning|good afternoon|good evening)[!. ]*$/.test(lower)) {
    if (conversationStep === "leadName") {
      const reminders = [
        "Thanks for saying hi! Please send your name so I can help.",
        "I’m ready to help—just type your name here to continue.",
        "Whenever you’re ready, share your name and I’ll guide you from there."
      ];
      addMessage(reminders[namePromptIndex % reminders.length], "business");
      namePromptIndex += 1;
      return true;
    }
    addMessage(`Hi${customerName ? ` ${customerName}` : ""}! Happy to help. ${currentPrompt()}`, "business");
    return true;
  }

  if (conversationStep === "leadName" || conversationStep === "bookingName") return false;

  const asksAboutServices = /\b(do you|can you|what services|which services|help with|offer)\b/.test(lower);
  if (
    asksAboutServices &&
    /\b(seo|search engine|social media|advertis|google ads|marketing|campaign)\b/.test(lower)
  ) {
    addMessage("Yes, we can help with SEO, social media, online advertising, and campaigns to bring in more qualified leads. Which of those are you interested in?", "business");
    return true;
  }

  if (/\b(price|pricing|cost|budget|how much)\b/.test(lower)) {
    addMessage("Pricing depends on the services and scope you need. I can arrange a short discovery call so our team can understand your requirements and recommend the right option. Would you like to book one?", "business");
    showQuickReplies([
      { label: "📅 Book a call", value: "Book a call" },
      { label: "💬 Not right now", value: "Not right now" }
    ]);
    return true;
  }

  return false;
}

async function handleCustomerMessage(message) {
  const lower = message.toLowerCase().trim();

  if (handleCommonIntent(message)) return;

  if (
    conversationStep !== "slot" &&
    conversationStep !== "leadName" &&
    conversationStep !== "bookingName" &&
    conversationStep !== "email" &&
    conversationStep !== "confirmed" &&
    /\b(book|appointment|schedule|call|meet|calendar)\b/.test(lower)
  ) {
    startBooking();
    return;
  }

  if (
    isQuestion(message) &&
    conversationStep !== "slot" &&
    conversationStep !== "email" &&
    conversationStep !== "confirmed"
  ) {
    await answerWithAI();
    return;
  }

  if (conversationStep === "leadName" || conversationStep === "bookingName") {
    const name = message
      .replace(/^(my name is|name is|i am|i'm|this is)\s+/i, "")
      .replace(/[,.!?]+$/, "")
      .trim();
    if (
      name.length < 2 ||
      !/^\p{L}[\p{L}\p{M}'’ -]*$/u.test(name) ||
      /@|\b(marketing|website|appointment|book|call)\b/i.test(name)
    ) {
      addMessage(
        conversationStep === "bookingName"
          ? "Sorry, what name should I put on the booking?"
          : "Sorry, can I know your name?",
        "business"
      );
      return;
    }

    customerName = name;
    updateContactDisplay();
    if (conversationStep === "bookingName") {
      conversationStep = "email";
      addMessage(`Thanks, ${customerName}. What email address should I send the calendar invite to?`, "business");
      return;
    }

    leadNote.textContent = "Name received. Waiting to confirm what this lead needs.";
    conversationStep = "service";
    addMessage(`Nice to meet you, ${customerName}! What can we help your business with today? We can assist with digital marketing and IT services.`, "business");
    showQuickReplies([
      { label: "📈 Digital marketing", value: "Digital marketing" },
      { label: "💻 IT & website", value: "IT & website" },
      { label: "✨ Both", value: "Both" }
    ]);
    return;
  }

  if (conversationStep === "service") {
    const wantsBoth = /\b(both|all of them|everything)\b/.test(lower);
    const wantsMarketing = /\b(digital|marketing|seo|social media|advertis|ads|leads|sales|campaign)\b/.test(lower);
    const wantsIT = /\b(it|website|web|software|app|computer|technology|technical|slow|development)\b/.test(lower);

    if (!wantsBoth && !wantsMarketing && !wantsIT) {
      await answerWithAI();
      return;
    }

    const service = wantsBoth
      ? "Both"
      : wantsMarketing && !wantsIT
      ? "Digital marketing"
      : wantsIT && !wantsMarketing
        ? "IT & website"
        : "Both";
    updateServiceDetails(service);
    leadNote.textContent = service === "Digital marketing"
      ? "Interested in attracting more leads through digital marketing."
      : service === "IT & website"
        ? "Interested in improving the website and IT performance."
        : initialLeadNote;
    conversationStep = "goal";
    addMessage("Got it. What would a successful outcome look like for you? For example, more enquiries, a faster website, or a full digital growth plan.", "business");
    return;
  }

  if (conversationStep === "goal") {
    goal = message;
    leadNote.textContent = message.length > 95 ? `${message.slice(0, 92)}…` : message;
    conversationStep = "appointment";
    addMessage("Thanks, that gives our team a helpful starting point. Would you like me to arrange a complimentary discovery call with the right specialist?", "business");
    showQuickReplies([
      { label: "📅 Yes, book a call", value: "Book a call" },
      { label: "💬 I have a question", value: "I have a question" }
    ]);
    return;
  }

  if (conversationStep === "appointment") {
    if (/\b(no|later|question|not now|not right now)\b/.test(lower)) {
      conversationStep = "service";
      addMessage("Of course! Ask away, and I’ll do my best to help. Whenever you’re ready, just say “book a call” and I can find a time.", "business");
      return;
    }
    startBooking();
    return;
  }

  if (conversationStep === "slot") {
    const matchingSlot = getSlots().find((slot) => lower.includes(slot.label.toLowerCase()) || lower.includes(slot.short.toLowerCase()));
    if (!matchingSlot) {
      addMessage("Please choose one of the available times above, or tell me if none of them work and I’ll help find another option.", "business");
      return;
    }
    selectedSlot = matchingSlot;
    conversationStep = customerName ? "email" : "bookingName";
    addMessage(
      customerName
        ? `Great choice — ${matchingSlot.label} is available. What email address should I send the calendar invite to?`
        : `Great choice — ${matchingSlot.label} is available. What name should I put on the booking?`,
      "business"
    );
    return;
  }

  if (conversationStep === "email") {
    const email = message.match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
    if (!email) {
      addMessage("That doesn’t look like a complete email address yet. Please enter an address like name@example.com so I can send your invite.", "business");
      return;
    }
    customerEmail = email[0];
    leadEmail.textContent = customerEmail;
    confirmAppointment();
    return;
  }

  if (/\b(book|appointment|schedule|call|meet|calendar)\b/.test(lower)) {
    startBooking();
    return;
  }

  await answerWithAI();
}

function getSlots() {
  const duration = Number(durationSelect.value);
  const durationLabel = `${duration} min`;
  return [
    { label: `Tomorrow, 10:30 AM (${durationLabel})`, short: "10:30", day: "Tomorrow", time: "10:30 AM" },
    { label: `Thursday, 2:00 PM (${durationLabel})`, short: "2:00", day: "Thursday", time: "2:00 PM" },
    { label: `Friday, 11:00 AM (${durationLabel})`, short: "11:00", day: "Friday", time: "11:00 AM" }
  ];
}

function startBooking() {
  bookingActive = true;
  conversationStep = "slot";
  addMessage(`Absolutely! I can arrange a ${durationSelect.value}-minute ${formatSelect.value.toLowerCase()} to talk through your requirements. Here are a few available times (Asia/Kolkata):`, "business");
  showQuickReplies(getSlots().map((slot) => ({ label: slot.label, value: slot.label })));
}

function confirmAppointment() {
  conversationStep = "confirmed";
  const format = formatSelect.value;
  const summary = `${selectedSlot.day}, ${selectedSlot.time} · ${durationSelect.value} min · ${format}`;
  addMessage(`You’re all set, ${customerName}! Your ${format.toLowerCase()} is booked for ${selectedSlot.day} at ${selectedSlot.time}. We’ll send the invite to ${customerEmail}. Our specialist will be ready to discuss: ${goal || "your business requirements"}.`, "business");
  appointmentSummary.textContent = summary;
  appointmentCard.hidden = false;
  bookButton.textContent = "✓ Appointment confirmed";
  bookButton.disabled = true;
  bookButton.classList.add("confirmed");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendReply(input.value);
  input.value = "";
  input.focus();
});

messages.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-reply]");
  if (!button) return;
  sendReply(button.dataset.reply);
});

bookButton.addEventListener("click", () => {
  if (bookingActive || conversationStep === "confirmed") return;
  startBooking();
});

document.querySelector("#reset-demo").addEventListener("click", () => {
  if (aiRequestController) {
    aiRequestController.abort();
    aiRequestController = null;
  }
  messages.innerHTML = initialMessages;
  conversationStep = "leadName";
  bookingActive = false;
  selectedSlot = null;
  customerName = "";
  customerEmail = "";
  goal = "";
  namePromptIndex = 0;
  updateContactDisplay();
  leadEmail.textContent = "Not provided";
  leadNote.textContent = initialLeadNote;
  serviceChips.innerHTML = '<span class="service-chip">Awaiting details</span>';
  appointmentCard.hidden = true;
  appointmentSummary.textContent = "";
  bookButton.textContent = "▦ Book an appointment";
  bookButton.disabled = false;
  bookButton.classList.remove("confirmed");
  aiPaused = false;
  assistantStatus.textContent = "Your AI receptionist is handling this conversation";
  handoffButton.textContent = "Take over";
  input.placeholder = "Type a lead message...";
  input.setAttribute("aria-label", "Type a lead message");
  input.disabled = false;
  sendButton.disabled = false;
  scrollToLatest();
});

handoffButton.addEventListener("click", () => {
  aiPaused = !aiPaused;
  handoffButton.textContent = aiPaused ? "Resume AI" : "Take over";
  bookButton.disabled = aiPaused || conversationStep === "confirmed";
  assistantStatus.textContent = aiPaused
    ? "AI paused — you are replying as the team"
    : "Your AI receptionist is handling this conversation";
  input.placeholder = aiPaused ? "Type a team reply..." : "Type a lead message...";
  input.setAttribute("aria-label", aiPaused ? "Type a team reply" : "Type a lead message");
  const quickReplies = document.querySelector("#quick-replies");
  if (aiPaused && quickReplies) quickReplies.remove();
  addMessage(
    aiPaused
      ? "A team member has taken over. Messages you type now will be sent as a team reply."
      : "The AI receptionist is back and ready to help.",
    "business"
  );
});
