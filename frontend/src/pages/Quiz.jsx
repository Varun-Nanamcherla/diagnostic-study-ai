import React, { useState, useEffect } from "react";

export default function Quiz({ userId, topics, initialTopicId, onQuizCompleted }) {
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId || (topics[0]?.id ?? ""));
  const [quizData, setQuizData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialTopicId) {
      setSelectedTopicId(initialTopicId);
      fetchQuiz(initialTopicId);
    }
  }, [initialTopicId]);

  const fetchQuiz = async (topicId) => {
    if (!topicId) return;
    setLoading(true);
    setError("");
    setEvaluationResult(null);
    setAnswers({});
    try {
      const res = await fetch(`/api/quiz/${userId}/${topicId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to generate quiz");
      setQuizData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        user_id: userId,
        topic_id: quizData.topic_id,
        answers: quizData.questions.map((q, idx) => ({
          question: q.question,
          student_answer: answers[idx] || "No answer provided",
          correct_answer: q.correct_answer,
          citation: q.citation,
        })),
      };
      const res = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Evaluation failed");
      setEvaluationResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Grounded Diagnostic Quiz</h2>
          <p className="text-xs text-slate-500">
            Every question is generated strictly from retrieved course chunks with page citations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(Number(e.target.value))}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">-- Select Topic --</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => fetchQuiz(selectedTopicId)}
            disabled={loading || !selectedTopicId}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
          >
            Generate Quiz
          </button>
        </div>
      </div>

      {error && <div className="p-3 bg-rose-50 text-rose-700 text-sm rounded-lg">{error}</div>}
      {loading && <div className="text-sm text-indigo-600 font-medium">Running RAG pipeline...</div>}

      {quizData && !loading && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <h3 className="font-bold text-lg text-indigo-700">Topic: {quizData.topic_name}</h3>

          {quizData.questions.map((q, idx) => (
            <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <span className="font-semibold text-slate-800 text-sm">
                  {idx + 1}. {q.question}
                </span>
                <span className="text-[11px] font-mono bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded shrink-0">
                  Source: {q.citation}
                </span>
              </div>

              {q.options && q.options.length > 0 ? (
                <div className="space-y-2 pl-1">
                  {q.options.map((option, oIdx) => (
                    <label
                      key={oIdx}
                      className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name={`question_${idx}`}
                        value={option}
                        checked={answers[idx] === option}
                        onChange={() => setAnswers({ ...answers, [idx]: option })}
                        className="text-indigo-600"
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={2}
                  placeholder="Write your concise answer grounded in your notes..."
                  value={answers[idx] || ""}
                  onChange={(e) => setAnswers({ ...answers, [idx]: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white"
                />
              )}
            </div>
          ))}

          {!evaluationResult && (
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-2.5 rounded-lg"
            >
              Submit for Diagnostic Evaluation
            </button>
          )}
        </form>
      )}

      {evaluationResult && (
        <div className="border-t pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-bold">
              Diagnostic Score: {evaluationResult.score}/{evaluationResult.total} (
              {evaluationResult.accuracy_pct}%)
            </h4>
            <button
              onClick={onQuizCompleted}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-lg"
            >
              View Updated Gap Report →
            </button>
          </div>

          <div className="space-y-3">
            {evaluationResult.evaluations.map((ev, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-lg border ${
                  ev.is_correct
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div className="flex justify-between text-xs font-bold uppercase mb-1">
                  <span>{ev.is_correct ? "✓ Correct" : "✗ Knowledge Gap Detected"}</span>
                  <span className="font-mono">Cited: {ev.citation}</span>
                </div>
                <p className="text-sm">{ev.feedback}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}