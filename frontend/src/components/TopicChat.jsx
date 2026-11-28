import React, { useState, useEffect } from "react";

export default function TopicChat({ userId, topics }) {
  const [selectedTopic, setSelectedTopic] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (topics.length > 0 && !selectedTopic) {
      setSelectedTopic(topics[0].name);
    }
  }, [topics]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!question.trim() || !selectedTopic) return;

    const userMsg = question;
    setQuestion("");
    setMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          topic_name: selectedTopic,
          question: userMsg,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply,
          sources: data.sources_used || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Error retrieving grounded context." },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col h-[620px] sticky top-6">
      <div className="border-b pb-3">
        <h3 className="font-bold text-indigo-700 text-sm">Grounded "Explain This Topic"</h3>
        <p className="text-[11px] text-slate-500">
          Strictly constrained to your uploaded study notes.
        </p>

        <select
          value={selectedTopic}
          onChange={(e) => setSelectedTopic(e.target.value)}
          className="mt-2 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50"
        >
          {topics.length === 0 && <option value="">Upload & map syllabus first</option>}
          {topics.map((t) => (
            <option key={t.id} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto py-3 space-y-3 text-xs">
        {messages.length === 0 && (
          <div className="text-slate-400 text-center mt-10 px-2">
            Ask a question about <strong>{selectedTopic || "your syllabus"}</strong>. Answers will
            cite exact filenames and page numbers.
          </div>
        )}

        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-xl leading-relaxed ${
              msg.role === "user"
                ? "bg-indigo-600 text-white ml-6"
                : "bg-slate-100 text-slate-800 mr-4"
            }`}
          >
            <p>{msg.text}</p>
            {msg.sources && msg.sources.length > 0 && (
              <div className="mt-2 pt-1.5 border-t border-slate-300/70 text-[10px] font-mono text-slate-600">
                Sources: {msg.sources.join(" • ")}
              </div>
            )}
          </div>
        ))}
        {sending && <div className="text-xs text-indigo-600 animate-pulse">Searching notes...</div>}
      </div>

      {/* Input Box */}
      <form onSubmit={handleSend} className="pt-2 border-t flex gap-1.5">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask from your notes..."
          disabled={!selectedTopic || sending}
          className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={!selectedTopic || sending || !question.trim()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </div>
  );
}