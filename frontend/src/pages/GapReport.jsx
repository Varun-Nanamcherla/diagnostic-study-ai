import React, { useState, useEffect } from "react";

export default function GapReport({ userId, onRetakeQuiz }) {
  const [report, setReport] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchGapReport = async () => {
      setLoading(true);
      const res = await fetch(`/api/gap-report/${userId}`);
      if (res.ok) setReport(await res.json());
      setLoading(false);
    };
    fetchGapReport();
  }, [userId]);

  const getBadgeStyle = (color) => {
    switch (color) {
      case "red":
        return "bg-rose-100 text-rose-800 border-rose-200";
      case "yellow":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "green":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  if (loading) return <div className="text-sm text-slate-500">Compiling medical-style diagnosis...</div>;

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Diagnostic Knowledge Gap Report</h2>
        <p className="text-sm text-slate-500">
          Topics sorted by urgency: <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">Priority = (1 - Accuracy) × Exam Weightage</code>
        </p>
      </div>

      {/* Tier Summary Counts */}
      <div className="grid grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
          <div className="text-xs font-bold uppercase text-rose-700">Weak Tier (&lt;50%)</div>
          <div className="text-2xl font-extrabold text-rose-900 mt-1">
            {report.filter((r) => r.status === "Weak").length}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
          <div className="text-xs font-bold uppercase text-amber-700">Medium Tier (50–79%)</div>
          <div className="text-2xl font-extrabold text-amber-900 mt-1">
            {report.filter((r) => r.status === "Medium").length}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="text-xs font-bold uppercase text-emerald-700">Strong Tier (≥80%)</div>
          <div className="text-2xl font-extrabold text-emerald-900 mt-1">
            {report.filter((r) => r.status === "Strong").length}
          </div>
        </div>
      </div>

      {/* Topic Diagnosis List */}
      <div className="space-y-3">
        {report.map((item) => (
          <div
            key={item.topic_id}
            className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-base text-slate-900">{item.topic_name}</h3>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${getBadgeStyle(
                    item.badge_color
                  )}`}
                >
                  {item.status} • {item.score_label} ({item.accuracy_pct}%)
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  Priority Score: {item.priority_score}
                </span>
              </div>
              <p className="text-sm text-slate-700">{item.diagnosis}</p>
            </div>

            <button
              onClick={() => onRetakeQuiz(item.topic_id)}
              className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shrink-0"
            >
              {item.score_label === "Not Attempted" ? "Take Initial Quiz" : "Re-Test Mastery"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}