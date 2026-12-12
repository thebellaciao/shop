import React, { useEffect, useRef, useState } from 'react';
import { FileText, Search, Upload } from 'lucide-react';

export const AdminInsights: React.FC = () => {
  // Document Analyzer state
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docQuestion, setDocQuestion] = useState(
    'Summarize key points, extract itemized prices or expenses as structured rows, and flag any anomalies.',
  );
  const [docLoading, setDocLoading] = useState(false);
  const [docResult, setDocResult] = useState('');
  const [docError, setDocError] = useState('');

  // Deep Research state
  const [researchTopic, setResearchTopic] = useState('');
  const [researchId, setResearchId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState('');
  const [researchSteps, setResearchSteps] = useState<Array<{ type: string; text: string }>>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchError, setResearchError] = useState('');
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const handleAnalyzeDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      setDocError('Please select a PDF, DOCX, XLSX, or PPTX file.');
      return;
    }
    setDocLoading(true);
    setDocError('');
    setDocResult('');

    const fd = new FormData();
    fd.append('file', docFile);
    fd.append('question', docQuestion);

    try {
      const r = await fetch('/api/admin/analyze-document', {
        method: 'POST',
        headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
        body: fd,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Document analysis failed.');
      setDocResult(d.analysis);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setDocLoading(false);
    }
  };

  const pollResearch = (id: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const r = await fetch(`/api/admin/research/${encodeURIComponent(id)}`);
        const d = await r.json();
        if (!r.ok) {
          setResearchError(d.error || 'Polling error.');
          if (pollRef.current) window.clearInterval(pollRef.current);
          return;
        }
        setResearchStatus(d.status);
        setResearchSteps(d.steps || []);
        if (d.status === 'completed') {
          setResearchReport(d.report || '');
          if (pollRef.current) window.clearInterval(pollRef.current);
        } else if (d.status === 'failed') {
          setResearchError('Research run failed.');
          if (pollRef.current) window.clearInterval(pollRef.current);
        }
      } catch {
        setResearchError('Network error polling research progress.');
        if (pollRef.current) window.clearInterval(pollRef.current);
      }
    }, 5000);
  };

  const handleStartResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setResearchError('');
    setResearchReport('');
    setResearchSteps([]);
    setResearchStatus('starting');

    try {
      const r = await fetch('/api/admin/research', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BellaCiaoAdmin',
        },
        body: JSON.stringify({ topic: researchTopic }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed to launch Deep Research.');
      setResearchId(d.interactionId);
      setResearchStatus(d.status || 'in_progress');
      pollResearch(d.interactionId);
    } catch (err) {
      setResearchStatus('');
      setResearchError(err instanceof Error ? err.message : 'Failed to start research.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-extrabold text-3xl text-[#141416]">
          Document Analyzer & Market Research
        </h2>
        <p className="text-sm text-neutral-500">
          Analyze supplier invoices or spreadsheets (PDF, DOCX, XLSX, PPTX) and run autonomous market research.
        </p>
      </div>

      {/* Document & File Analyzer */}
      <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#C8102E]" />
          <h3 className="font-bold text-base">Invoice, Menu & Audit Document Analyzer</h3>
        </div>

        <form onSubmit={handleAnalyzeDoc} className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-black/15 text-xs font-semibold cursor-pointer hover:bg-neutral-50">
              <Upload className="w-4 h-4" />
              <span>{docFile ? docFile.name : 'Choose PDF, DOCX, XLSX, or PPTX'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx"
                className="sr-only"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div>
            <label htmlFor="doc-question" className="block text-xs font-bold text-neutral-700 mb-1">
              Question or Extraction Prompt
            </label>
            <input
              id="doc-question"
              type="text"
              value={docQuestion}
              onChange={(e) => setDocQuestion(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={docLoading}
            className="h-10 px-5 rounded-xl bg-[#C8102E] text-white text-xs font-semibold cursor-pointer"
          >
            {docLoading ? 'Analyzing Document...' : 'Analyze Uploaded File'}
          </button>
        </form>

        {docError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
            {docError}
          </div>
        )}

        {docResult && (
          <div className="p-4 rounded-xl bg-neutral-50 border border-black/10 text-sm whitespace-pre-wrap leading-relaxed">
            {docResult}
          </div>
        )}
      </div>

      {/* Deep Research Agent */}
      <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-[#C8102E]" />
          <h3 className="font-bold text-base">Autonomous Restaurant Market Deep Research</h3>
        </div>

        <form onSubmit={handleStartResearch} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            required
            value={researchTopic}
            onChange={(e) => setResearchTopic(e.target.value)}
            placeholder="e.g. Pizza box packaging suppliers and fast food delivery trends in Punjab Pakistan"
            className="flex-1 h-10 px-3 rounded-lg border border-black/15 text-sm"
          />
          <button
            type="submit"
            disabled={researchStatus === 'starting' || researchStatus === 'in_progress'}
            className="h-10 px-5 rounded-xl bg-[#141416] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {researchStatus === 'in_progress' ? 'Researching...' : 'Run Deep Research'}
          </button>
        </form>

        {researchError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs">
            {researchError}
          </div>
        )}

        {researchId && (
          <div className="space-y-3 text-xs">
            <p className="font-mono text-neutral-500">
              Job {researchId} · Status: <strong>{researchStatus}</strong>
            </p>
            {researchSteps.length > 0 && (
              <div className="p-3 rounded-xl bg-neutral-50 border border-black/8 space-y-1.5 max-h-48 overflow-y-auto">
                {researchSteps.map((st, idx) => (
                  <div key={idx} className="text-neutral-700">
                    <span className="font-semibold uppercase mr-2">[{st.type}]</span>
                    <span>{st.text.slice(0, 220)}</span>
                  </div>
                ))}
              </div>
            )}
            {researchReport && (
              <div className="p-4 rounded-xl bg-neutral-50 border border-black/10 text-sm whitespace-pre-wrap leading-relaxed">
                {researchReport}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
