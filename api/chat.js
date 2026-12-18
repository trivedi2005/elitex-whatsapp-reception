const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const companyProfile = require("../company-profile.json");

const MAX_MESSAGES = 16;
const MAX_MESSAGE_LENGTH = 4000;

function getGroqApiKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY;
  if (["preview", "production"].includes(process.env.VERCEL_ENV)) return "";

  const envFile = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envFile)) return "";

  const match = readFileSync(envFile, "utf8").match(/^\s*GROQ_API_KEY\s*=\s*(.*?)\s*$/m);
  return match?.[1].replace(/^(['"])(.*)\1$/, "$2").trim() || "";
}

function parseBody(body) {
  if (typeof body !== "string") return body;

  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const body = parseBody(req.body);
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return res.status(400).json({ error: "Send a conversation with at least one message." });
  }

  const messages = body.messages.slice(-MAX_MESSAGES);
  if (messages.some((message) =>
    !message ||
    !["user", "assistant"].includes(message.role) ||
    typeof message.content !== "string" ||
    !message.content.trim() ||
    message.content.length > MAX_MESSAGE_LENGTH
  )) {
    return res.status(400).json({ error: "One or more conversation messages are invalid." });
  }

  const apiKey = getGroqApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: "AI is not configured. Add GROQ_API_KEY to .env.local for local development or to Vercel environment settings for deployment." });
  }

  try {
    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          {
            role: "system",
            content: [
              "You are the WhatsApp receptionist for EliteX. Answer company questions using only the verified company profile below.",
              `Verified company profile: ${JSON.stringify(companyProfile)}`,
              "Never invent or assume company facts, metrics, prices, guarantees, policies, contact details, service details, or availability. If the profile does not contain the requested company information, say it has not been provided and offer to have the team confirm it.",
              "Answer general questions outside the company profile helpfully using your general knowledge. Keep replies concise and natural for WhatsApp.",
              "Do not repeatedly steer the customer toward choosing a service.",
              "When useful, ask at most one brief follow-up question after answering."
            ].join(" ")
          },
          ...messages.map(({ role, content }) => ({ role, content }))
        ],
        max_tokens: 500,
        include_reasoning: false
      })
    });

    if (!groqResponse.ok) {
      console.error("Groq API request failed with status", groqResponse.status);
      return res.status(502).json({ error: "The AI service could not answer right now. Please try again." });
    }

    const result = await groqResponse.json();
    const reply = result.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      console.error("Groq API returned no text output.");
      return res.status(502).json({ error: "The AI service returned an empty answer. Please try again." });
    }

    return res.status(200).json({ reply });
  } catch (error) {
    console.error("Unable to reach Groq API:", error);
    return res.status(502).json({ error: "The AI service is temporarily unavailable. Please try again." });
  }
};
