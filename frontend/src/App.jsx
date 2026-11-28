import React, { useState, useEffect } from "react";
import Login from "./pages/Login";
import Upload from "./pages/Upload";
import Quiz from "./pages/Quiz";
import GapReport from "./pages/GapReport";
import RevisionPlan from "./pages/RevisionPlan";
import Dashboard from "./pages/Dashboard";
import TopicChat from "./components/TopicChat";

export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("upload");
  const [topics, setTopics] = useState([]);
  const [selectedQuizTopicId, setSelectedQuizTopicId] = useState(null);

  const fetchTopics = async (userId) => {
    const res = await fetch(`/api/topics/${userId}`);
    if (res.ok) {
      const data = await res.json();
      setTopics(data);
    }
  };

  useEffect(() => {
    if (user) fetchTopics(user.user_id);
  }, [user]);

  const handleStartQuiz = (topicId) => {
    setSelectedQuizTopicId(topicId);
    setActiveTab("quiz");
  };

  if (!user) {
    return <Login onLoginSuccess={(userData) => setUser(userData)} />;
  }

  const navItems = [
    { id: "upload", label: "1. Upload & Syllabus" },
    { id: "quiz", label: "2. Diagnostic Quiz" },
    { id: "gap", label: "3. Gap Report" },
    { id: "plan", label: "4. Revision Plan" },
    { id: "dashboard", label: "5. Progress Dashboard" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-indigo-700 text-white px-6 py-3.5 shadow flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="font-bold text-xl tracking-tight">StudyDoctor AI</span>
          <span className="text-xs bg-indigo-900/60 px-2 py-0.5 rounded text-indigo-200">
            Diagnostic Engine
          </span>
        </div>

        <nav className="flex flex-wrap gap-1.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
                activeTab === item.id
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-indigo-100 hover:bg-indigo-600"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 text-sm">
          <span className="text-indigo-100">{user.full_name}</span>
          <button
            onClick={() => setUser(null)}
            className="text-xs bg-indigo-800 hover:bg-indigo-900 px-2.5 py-1 rounded"
          >
            Logout
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        <main className="lg:col-span-3">
          {activeTab === "upload" && (
            <Upload
              userId={user.user_id}
              topics={topics}
              onTopicsUpdated={() => fetchTopics(user.user_id)}
              onStartQuiz={handleStartQuiz}
            />
          )}
          {activeTab === "quiz" && (
            <Quiz
              userId={user.user_id}
              topics={topics}
              initialTopicId={selectedQuizTopicId}
              onQuizCompleted={() => setActiveTab("gap")}
            />
          )}
          {activeTab === "gap" && (
            <GapReport userId={user.user_id} onRetakeQuiz={handleStartQuiz} />
          )}
          {activeTab === "plan" && <RevisionPlan userId={user.user_id} />}
          {activeTab === "dashboard" && <Dashboard userId={user.user_id} />}
        </main>

        <aside className="lg:col-span-1">
          <TopicChat userId={user.user_id} topics={topics} />
        </aside>
      </div>
    </div>
  );
}