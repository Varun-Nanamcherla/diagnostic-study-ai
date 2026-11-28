import React, { useState, useEffect } from "react";

export default function Dashboard({ userId }) {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadProgress = async () => {
      setLoading(true);
      const res = await fetch(`/api/progress/${userId}`);
      if (res.ok) setAttempts(await res.json());
      setLoading(false);
    };
    loadProgress();
  }, [userId]);

  if (loading) return <div className="text-sm text-slate-500">Loading mastery telemetry...</div>;

  const avgAccuracy =
    attempts.length > 0
      ? (attempts.reduce((acc, a) => acc + a.accuracy_pct, 0) / attempts.length).toFixed(1)
      : 0;

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Progress & Mastery Dashboard</h2>
        <p className="text-sm text-slate-500">
          Tracks diagnostic quiz score improvements across repeated study cycles.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
          <div className="text-xs font-bold uppercase text-indigo-700">Total Diagnostic Attempts</div>
          <div className="text-2xl font-extrabold text-indigo-950 mt-1">{attempts.length}</div>
        </div>
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
          <div className="text-xs font-bold uppercase text-emerald-700">Average Mastery Score</div>
          <div className="text-2xl font-extrabold text-emerald-950 mt-1">{avgAccuracy}%</div>
        </div>
      </div>

      {attempts.length === 0 ? (
        <p className="text-sm text-slate-400 italic">
          No attempts recorded yet. Complete a diagnostic quiz to populate progress bars.
        </p>
      ) : (
        <div className="space-y-4">
          {attempts.map((att) => {
            const barColor =
              att.accuracy_pct >= 80
                ? "bg-emerald-500"
                : att.accuracy_pct >= 50
                ? "bg-amber-500"
                : "bg-rose-500";
            return (
              <div key={att.attempt_id} className="p-3.5 rounded-lg border border-slate-100 bg-slate-50 space-y-2">
                <div className="flex justify-between text-sm font-semibold">
                  <span>
                    {att.topic}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      (Attempt #{att.attempt_number})
                    </span>
                  </span>
                  <span>
                    {att.score} ({att.accuracy_pct}%)
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                  <div
                    className={`${barColor} h-full transition-all duration-500`}
                    style={{ width: `${att.accuracy_pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}