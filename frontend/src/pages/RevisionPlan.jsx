import React, { useState } from "react";

export default function RevisionPlan({ userId }) {
  const [daysLeft, setDaysLeft] = useState(5);
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGeneratePlan = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/revision-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          days_left: Number(daysLeft),
          hours_per_day: Number(hoursPerDay),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not generate schedule");
      setSchedule(data.schedule || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Adaptive Revision Plan</h2>
        <p className="text-sm text-slate-500">
          Dynamically allocates study hours toward weak, high-weightage exam topics. Re-run after
          retaking quizzes to automatically shrink mastered topics.
        </p>
      </div>

      <form onSubmit={handleGeneratePlan} className="flex flex-wrap items-end gap-4 bg-slate-50 p-4 rounded-xl border">
        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
            Days Until Exam
          </label>
          <input
            type="number"
            min="1"
            max="60"
            value={daysLeft}
            onChange={(e) => setDaysLeft(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-32 bg-white"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
            Study Hours / Day
          </label>
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="16"
            value={hoursPerDay}
            onChange={(e) => setHoursPerDay(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-32 bg-white"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2 rounded-lg disabled:opacity-50"
        >
          {loading ? "Optimizing Schedule..." : "Generate Adaptive Schedule"}
        </button>
      </form>

      {error && <div className="p-3 bg-rose-50 text-rose-700 text-sm rounded-lg">{error}</div>}

      <div className="space-y-4">
        {schedule.map((dayItem) => (
          <div key={dayItem.day} className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-indigo-50 px-4 py-2.5 border-b border-indigo-100 flex justify-between items-center">
              <span className="font-bold text-indigo-900">
                Day {dayItem.day}: {dayItem.focus_theme}
              </span>
              <span className="text-xs font-semibold text-indigo-700">
                {dayItem.tasks.reduce((sum, t) => sum + t.duration_hours, 0).toFixed(1)} hrs total
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {dayItem.tasks.map((task, idx) => (
                <div key={idx} className="p-4 flex justify-between items-start gap-4">
                  <div>
                    <div className="font-semibold text-sm text-slate-800">{task.topic}</div>
                    <p className="text-xs text-slate-600 mt-0.5">{task.action_items}</p>
                  </div>
                  <span className="text-xs font-mono font-bold bg-slate-100 text-slate-800 px-2.5 py-1 rounded shrink-0">
                    {task.duration_hours} hrs
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}