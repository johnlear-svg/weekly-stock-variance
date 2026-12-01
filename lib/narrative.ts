import "server-only"

export async function enrichNarrative(text: string): Promise<{ text: string; source: "rules" | "model" }> {
  const key = process.env.OPENAI_API_KEY
  if (!key) return { text, source: "rules" }
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You write a short weekly stock note for a UK pub, restaurant or hotel owner. Use plain British English. Keep every figure exactly as given. Do not accuse anyone of theft. Do not add causes that are not already in the note. 160 words maximum.",
          },
          { role: "user", content: text },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return { text, source: "rules" }
    const json = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const next = json.choices?.[0]?.message?.content
    if (!next || next.trim().length < 40) return { text, source: "rules" }
    return { text: next.trim(), source: "model" }
  } catch {
    return { text, source: "rules" }
  }
}
