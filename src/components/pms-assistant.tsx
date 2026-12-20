"use client";

import { Bot, Send, Sparkles, Trash2, X } from "lucide-react";
import { useState } from "react";
import { LoadingIndicator } from "./loading-indicator";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export function PmsAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Namaste! Ask about arrivals, departures, room availability, housekeeping or GST.",
    },
  ]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      const fullText = data.reply || data.error || "Kuch error aa gaya, dobara try karein.";

      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);
      const words = fullText.split(" ");
      let current = "";
      for (let i = 0; i < words.length; i++) {
        current += (i === 0 ? "" : " ") + words[i];
        const snapshot = current;
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: snapshot };
          return copy;
        });
        await new Promise((r) => setTimeout(r, 20));
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Network error. Dobara try karein." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="PMS Assistant"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[var(--pms-blue)] px-4 py-3 text-sm font-medium text-white shadow-lg transition hover:bg-[var(--pms-blue-hover)] cursor-pointer"
      >
        <Bot size={18} aria-hidden="true" />
        <span>PMS Assistant</span>
      </button>

      <div
        className={`fixed inset-0 z-50 flex justify-end bg-blue-950/25 transition-opacity duration-300 ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setOpen(false)}
      >
        <aside
          aria-label="PMS Assistant Drawer"
          onClick={(e) => e.stopPropagation()}
          className={`flex h-full w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300 ease-in-out ${
            open ? "translate-x-0" : "translate-x-full"
          }`}
        >
            <header className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles size={18} className="text-[var(--pms-ink)]" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--pms-ink)]">Kohinoor PMS Assistant</h2>
                  <p className="text-xs text-stone-500">Read-only operations summary</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setMessages([
                      {
                        role: "assistant",
                        content:
                          "Namaste! Ask about arrivals, departures, room availability, housekeeping or GST.",
                      },
                    ])
                  }
                  aria-label="Clear chat"
                  title="Clear chat"
                  className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
                >
                  <Trash2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Assistant"
                  className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`w-fit max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "ml-auto bg-[var(--pms-blue)] text-white"
                      : "mr-auto bg-stone-100 text-[var(--pms-ink)]"
                  }`}
                >
                  {msg.content}
                </div>
              ))}
              {loading && (
                <div className="mr-auto w-fit rounded-2xl bg-stone-100 px-3.5 py-2.5 text-xs text-stone-500">
                  <LoadingIndicator label="Thinking…" inline />
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="border-t border-stone-200 p-3"
            >
              <div className="flex items-end gap-2 rounded-2xl border border-stone-300 bg-white px-3 py-2 focus-within:border-[var(--pms-blue)]">
                <textarea
                  maxLength={500}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(input);
                    }
                  }}
                  placeholder="Ask anything"
                  className="max-h-32 min-h-[48px] flex-1 resize-none bg-transparent text-sm outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="Send message"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--pms-blue)] text-white disabled:opacity-40 cursor-pointer"
                >
                  <Send size={15} />
                </button>
              </div>
            </form>
          </aside>
        </div>
    </>
  );
}
