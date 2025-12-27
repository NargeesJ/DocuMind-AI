
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from './services/api';
import { Session, Message } from './types';

const App: React.FC = () => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [isUploading, setIsUploading] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [input, setInput] = useState('');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadParams, setUploadParams] = useState({ chunkSize: 400, chunkOverlap: 50 });
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, activeSession]);

  const loadSessions = useCallback(async () => {
    try {
      const data = await api.getSessions();
      setSessions(data);
    } catch (err) {
      console.error('Failed to load sessions', err);
      // Mock some sessions if local API is not running for demonstration
      // setSessions([{ session_id: 'demo-1', filename: 'Demo Guide.pdf' }]);
    }
  }, []);

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const file = formData.get('file') as File;
    
    if (!file) return;

    setIsUploading(true);
    setError(null);
    try {
      const result = await api.uploadFile(file, uploadParams.chunkSize, uploadParams.chunkOverlap);
      const newSession: Session = {
        session_id: result.session_id,
        filename: result.filename
      };
      setSessions(prev => [newSession, ...prev]);
      setActiveSession(result.session_id);
      setShowUploadModal(false);
      
      // Initialize message list for the new session
      setMessages(prev => ({
        ...prev,
        [result.session_id]: [{
          id: 'welcome-' + Date.now(),
          role: 'assistant',
          content: `Document "${result.filename}" uploaded successfully! You can now ask questions about it.`,
          timestamp: Date.now()
        }]
      }));
    } catch (err) {
      setError('Failed to upload document. Is the backend running at 127.0.0.1:8000?');
      console.error(err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    try {
      await api.deleteSession(sessionId);
      setSessions(prev => prev.filter(s => s.session_id !== sessionId));
      if (activeSession === sessionId) setActiveSession(null);
    } catch (err) {
      console.error('Delete failed', err);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeSession || isAsking) return;

    const question = input.trim();
    setInput('');
    
    const userMessage: Message = {
      id: 'user-' + Date.now(),
      role: 'user',
      content: question,
      timestamp: Date.now()
    };

    setMessages(prev => ({
      ...prev,
      [activeSession]: [...(prev[activeSession] || []), userMessage]
    }));

    setIsAsking(true);
    try {
      const response = await api.askQuestion({
        session_id: activeSession,
        question: question,
        k: 5
      });

      const assistantMessage: Message = {
        id: 'assistant-' + Date.now(),
        role: 'assistant',
        content: response.answer,
        timestamp: Date.now()
      };

      setMessages(prev => ({
        ...prev,
        [activeSession]: [...(prev[activeSession] || []), assistantMessage]
      }));
    } catch (err) {
      setError('Failed to get answer from AI. Please try again.');
      console.error(err);
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-gray-200 flex flex-col h-full shadow-sm">
        <div className="p-6 border-b border-gray-100">
          <h1 className="text-2xl font-bold text-indigo-600 flex items-center gap-2">
            <i className="fas fa-brain"></i> DocuMind AI
          </h1>
          <p className="text-xs text-gray-500 mt-1 uppercase tracking-wider font-semibold">RAG Document Q&A</p>
        </div>

        <div className="p-4">
          <button
            onClick={() => setShowUploadModal(true)}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-100"
          >
            <i className="fas fa-plus-circle"></i> New Session
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4 scrollbar-hide">
          <h2 className="text-xs font-bold text-gray-400 mb-4 px-2 uppercase">Recent Documents</h2>
          <div className="space-y-2">
            {sessions.length === 0 ? (
              <div className="text-center py-10 px-4">
                <p className="text-sm text-gray-400 italic">No sessions yet. Upload a document to start.</p>
              </div>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.session_id}
                  onClick={() => setActiveSession(session.session_id)}
                  className={`group relative p-3 rounded-xl cursor-pointer transition-all border ${
                    activeSession === session.session_id
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                      : 'hover:bg-gray-100 border-transparent text-gray-600'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <i className={`fas ${session.filename?.endsWith('.pdf') ? 'fa-file-pdf text-red-400' : 'fa-file-alt text-blue-400'}`}></i>
                    <div className="flex-1 truncate">
                      <p className="text-sm font-semibold truncate">{session.filename || 'Untitled Document'}</p>
                      <p className="text-[10px] opacity-60 font-mono truncate">{session.session_id.substring(0, 13)}...</p>
                    </div>
                    <button
                      onClick={(e) => handleDeleteSession(e, session.session_id)}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 transition-opacity"
                    >
                      <i className="fas fa-trash-alt text-xs"></i>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full bg-white relative">
        {activeSession ? (
          <>
            {/* Chat Header */}
            <header className="h-16 border-b border-gray-100 flex items-center justify-between px-8 bg-white/80 backdrop-blur-md sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-600">
                  <i className="fas fa-comment-dots"></i>
                </div>
                <div>
                  <h3 className="font-bold text-gray-800">
                    {sessions.find(s => s.session_id === activeSession)?.filename || 'Chat'}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
                    <span className="text-[10px] text-gray-400 uppercase font-bold tracking-tight">Active RAG Session</span>
                  </div>
                </div>
              </div>
            </header>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-8 space-y-6">
              {messages[activeSession]?.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] p-4 rounded-2xl shadow-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-tr-none'
                        : 'bg-gray-100 text-gray-800 rounded-tl-none border border-gray-200'
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    <div className={`text-[10px] mt-2 opacity-50 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              ))}
              {isAsking && (
                <div className="flex justify-start">
                  <div className="bg-gray-100 text-gray-800 p-4 rounded-2xl rounded-tl-none border border-gray-200 flex items-center gap-2">
                    <div className="flex space-x-1">
                      <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></div>
                      <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce delay-100"></div>
                      <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce delay-200"></div>
                    </div>
                    <span className="text-xs font-medium text-gray-500">AI is thinking...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Chat Input */}
            <div className="p-6 border-t border-gray-100 bg-white">
              <form onSubmit={handleAsk} className="relative max-w-4xl mx-auto">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask a question about your document..."
                  className="w-full py-4 pl-6 pr-16 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm shadow-inner"
                  disabled={isAsking}
                />
                <button
                  type="submit"
                  disabled={isAsking || !input.trim()}
                  className="absolute right-2 top-2 bottom-2 px-6 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 text-white rounded-xl transition-all shadow-md active:scale-95"
                >
                  {isAsking ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-paper-plane"></i>}
                </button>
              </form>
              <p className="text-[10px] text-center text-gray-400 mt-4 uppercase tracking-widest font-bold">
                Powered by Gemini & Vector Embeddings
              </p>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-gray-50">
            <div className="w-24 h-24 bg-indigo-100 rounded-3xl flex items-center justify-center text-indigo-600 mb-6 animate-pulse">
              <i className="fas fa-file-alt text-4xl"></i>
            </div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">Welcome to DocuMind</h2>
            <p className="text-gray-500 max-w-md mb-8">
              Upload your research papers, manuals, or notes to get instant, AI-powered answers grounded in your specific data.
            </p>
            <button
              onClick={() => setShowUploadModal(true)}
              className="px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all shadow-xl shadow-indigo-100 flex items-center gap-2"
            >
              <i className="fas fa-upload"></i> Upload your first document
            </button>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="absolute top-4 right-4 bg-red-50 border-l-4 border-red-500 p-4 rounded shadow-lg z-50 flex items-center gap-3 animate-slide-in">
            <i className="fas fa-exclamation-circle text-red-500"></i>
            <div>
              <p className="text-sm font-bold text-red-800">Connection Error</p>
              <p className="text-xs text-red-700">{error}</p>
            </div>
            <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-600">
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}
      </main>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-pop-in">
            <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-indigo-50/50">
              <div>
                <h3 className="text-xl font-bold text-gray-800">Upload Document</h3>
                <p className="text-xs text-indigo-600 font-semibold uppercase tracking-wider">Configure RAG Parameters</p>
              </div>
              <button onClick={() => setShowUploadModal(false)} className="text-gray-400 hover:text-gray-600">
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>
            <form onSubmit={handleFileUpload} className="p-8 space-y-6">
              <div className="space-y-4">
                <label className="block">
                  <span className="text-sm font-bold text-gray-700 mb-2 block">Choose File (PDF, TXT, DOCX)</span>
                  <input
                    name="file"
                    type="file"
                    required
                    accept=".pdf,.txt,.docx"
                    className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-indigo-100 file:text-indigo-700 hover:file:bg-indigo-200 cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Chunk Size</label>
                    <input
                      type="number"
                      value={uploadParams.chunkSize}
                      onChange={(e) => setUploadParams(p => ({ ...p, chunkSize: parseInt(e.target.value) }))}
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-500 uppercase">Overlap</label>
                    <input
                      type="number"
                      value={uploadParams.chunkOverlap}
                      onChange={(e) => setUploadParams(p => ({ ...p, chunkOverlap: parseInt(e.target.value) }))}
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isUploading}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold transition-all shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 disabled:bg-indigo-400"
              >
                {isUploading ? (
                  <>
                    <i className="fas fa-circle-notch fa-spin"></i>
                    Processing Embeddings...
                  </>
                ) : (
                  <>
                    <i className="fas fa-rocket"></i>
                    Start Session
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      <style>{`
        @keyframes slide-in {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes pop-in {
          from { transform: scale(0.9); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-slide-in { animation: slide-in 0.3s ease-out; }
        .animate-pop-in { animation: pop-in 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

export default App;
