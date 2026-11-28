import React, { useState, useEffect } from "react";

export default function Upload({ userId, topics, onTopicsUpdated, onStartQuiz }) {
  const [documents, setDocuments] = useState([]);
  const [docType, setDocType] = useState("syllabus");
  const [file, setFile] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const loadDocuments = async () => {
    const res = await fetch(`/api/documents/${userId}`);
    if (res.ok) setDocuments(await res.json());
  };

  useEffect(() => {
    loadDocuments();
  }, [userId]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setIsProcessing(true);
    setStatusMsg("Extracting pages, chunking text, and indexing embeddings...");

    const formData = new FormData();
    formData.append("user_id", userId);
    formData.append("doc_type", docType);
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      if (!res.ok) throw new Error("Upload failed");
      setFile(null);
      e.target.reset();
      await loadDocuments();
      setStatusMsg("Document indexed successfully.");
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateTopicMap = async () => {
    setIsProcessing(true);
    setStatusMsg("Extracting syllabus hierarchy and calculating past exam weightage...");
    try {
      const res = await fetch(`/api/map-syllabus/${userId}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to map syllabus");
      await onTopicsUpdated();
      setStatusMsg("Syllabus topic tree and exam weightage updated.");
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Document Upload Card */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
        <h2 className="text-lg font-bold text-slate-800">Step 1: Ingest Course Materials</h2>
        <p className="text-sm text-slate-500">
          Upload your Syllabus, Study Notes/Chapters, and Past Exam Papers (.pdf or .txt).
        </p>

        <form onSubmit={handleUpload} className="flex flex-wrap items-center gap-3">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="syllabus">Syllabus</option>
            <option value="notes">Study Material / Notes</option>
            <option value="past_paper">Past Exam Paper</option>
          </select>

          <input
            type="file"
            accept=".pdf,.txt"
            onChange={(e) => setFile(e.target.files[0])}
            required
            className="border border-slate-300 rounded-lg p-1.5 text-sm file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:bg-indigo-50 file:text-indigo-700"
          />

          <button
            type="submit"
            disabled={isProcessing || !file}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
          >
            Upload & Index
          </button>
        </form>

        {statusMsg && (
          <div className="text-xs font-medium bg-indigo-50 text-indigo-800 px-3 py-2 rounded">
            {statusMsg}
          </div>
        )}

        {/* Uploaded Files Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {documents.map((doc) => (
            <div key={doc.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">
                {doc.doc_type.replace("_", " ")}
              </span>
              <div className="font-medium text-sm mt-1.5 truncate" title={doc.filename}>
                {doc.filename}
              </div>
              <div className="text-xs text-slate-500">{doc.page_count} page(s) indexed</div>
            </div>
          ))}
        </div>
      </div>

      {/* Syllabus Extraction & Exam Weightage Card */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Step 2: Syllabus Tree & Exam Weightage
            </h2>
            <p className="text-sm text-slate-500">
              Links past paper questions to syllabus topics via vector similarity.
            </p>
          </div>
          <button
            onClick={handleGenerateTopicMap}
            disabled={isProcessing}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
          >
            Extract & Map Topics
          </button>
        </div>

        {topics.length === 0 ? (
          <p className="text-sm text-slate-400 italic">
            No topics mapped yet. Upload a syllabus and click "Extract & Map Topics".
          </p>
        ) : (
          <div className="space-y-3">
            {topics.map((topic) => (
              <div
                key={topic.id}
                className="p-4 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-indigo-300 transition"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">{topic.name}</span>
                    <span className="text-xs font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                      Past Exam Weight: {topic.past_paper_frequency}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Subtopics: {(topic.subtopics || []).join(" • ")}
                  </p>
                </div>

                <button
                  onClick={() => onStartQuiz(topic.id)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shrink-0"
                >
                  Run Diagnostic Quiz
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}