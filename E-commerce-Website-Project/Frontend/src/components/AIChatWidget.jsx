import { useState, useEffect, useRef } from "react";
import { MessageSquare, X, Send, Trash2, History, ChevronLeft, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import Toast from "./Toast";
import ConfirmModal from "./ConfirmModal";
import "../styles/AIChat.css";

export default function AIChatWidget() {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState("chat"); // "chat" or "history"
  
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  
  // Locks to prevent race conditions when switching chats
  const [isInitialLoad, setIsInitialLoad] = useState(true); 
  const [sessionId, setSessionId] = useState(localStorage.getItem("ai_session_id") || null);
  
  const [sessions, setSessions] = useState([]);
  const [toast, setToast] = useState({ open: false, type: "success", message: "" });
  
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (view === "chat") scrollToBottom();
  }, [messages, isOpen, view]);

  // ============================================================
  // 1. INITIAL LOAD (Runs only once when opening the chat)
  // ============================================================
  useEffect(() => {
    if (isOpen && isInitialLoad) {
      if (!isAuthenticated) {
        startFreshChat(false);
        setIsInitialLoad(false);
        return;
      }

      const fetchLatestSession = async () => {
        try {
          const token = localStorage.getItem("token");
          const res = await fetch(`${import.meta.env.VITE_API_URL}/api/ai/history`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          const data = await res.json();
          
          if (data.messages && data.messages.length > 0) {
            setMessages(data.messages);
            setSessionId(data.session_id);
            localStorage.setItem("ai_session_id", data.session_id);
          } else {
            startFreshChat(false);
          }
        } catch (err) {
          startFreshChat(false);
        } finally {
          setIsInitialLoad(false);
        }
      };
      fetchLatestSession();
    }
  }, [isOpen, isInitialLoad, isAuthenticated]);

  // ============================================================
  // 2. LOAD A SPECIFIC CHAT
  // ============================================================
  const loadSession = async (id) => {
    try {
      // Lock initial load so it doesn't fire and overwrite our selection
      setIsInitialLoad(false);
      setLoading(true);
      setMessages([]); // Clear current UI immediately
      
      // Set the new session ID right away
      setSessionId(id);
      localStorage.setItem("ai_session_id", id);
      
      const token = localStorage.getItem("token");
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/ai/history?session_id=${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      
      if (data.messages && data.messages.length > 0) {
        setMessages(data.messages);
      } else {
        setMessages([{ role: "assistant", content: "This chat is empty." }]);
      }
    } catch (err) {
      console.warn("Could not load chat history", err);
      setMessages([{ role: "assistant", content: "Failed to load chat history." }]);
    } finally {
      setLoading(false);
    }
  };

  const fetchSessions = async () => {
    if (!isAuthenticated) return;
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/ai/sessions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setSessions(data.sessions || []);
    } catch (err) {
      console.warn("Could not fetch sessions", err);
    }
  };

  // ============================================================
  // 3. START A FRESH CHAT
  // ============================================================
  const startFreshChat = (clearStorage = true) => {
    if (clearStorage) localStorage.removeItem("ai_session_id");
    setSessionId(null);
    setView("chat");
    setMessages([]); 
    
    let greeting = "Hi! I'm Bookworm AI. I can help you find books or answer questions about our store.";
    if (isAuthenticated && isAdmin) {
      greeting = location.pathname.startsWith("/admin") 
        ? "Welcome, Admin. I'm ready to analyze your sales data." 
        : "Hello Admin. How can I assist you today?";
    } else if (isAuthenticated) {
      greeting = `Hi ${user.name}! Based on your past orders, I can suggest what you should read next.`;
    }
    
    setMessages([{ role: "assistant", content: greeting }]);
  };

  // ============================================================
  // 4. SEND MESSAGE
  // ============================================================
  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setLoading(true);

    try {
      const token = localStorage.getItem("token");
      const payload = { message: userMsg, session_id: sessionId, current_path: location.pathname };

      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      
      if (data.session_id) {
        setSessionId(data.session_id);
        localStorage.setItem("ai_session_id", data.session_id);
      }

      setMessages((prev) => [...prev, { role: "assistant", content: data.response }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I'm having trouble connecting." }]);
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // 5. DELETE CHAT
  // ============================================================
  const confirmDeleteSession = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    
    try {
      const token = localStorage.getItem("token");
      await fetch(`${import.meta.env.VITE_API_URL}/api/ai/sessions/${deleteTarget}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setSessions(sessions.filter(s => s.session_id !== deleteTarget));
      
      if (deleteTarget === sessionId) {
        startFreshChat();
        setToast({ open: true, type: "success", message: "Conversation deleted." });
      }
    } catch (err) {
      setToast({ open: true, type: "error", message: "Failed to delete." });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const formatContent = (content) => {
    let formatted = content;
    formatted = formatted.replace(/\[([^\]]+)\]\(View Book\)/gi, "");
    formatted = formatted.replace(/Link:\s*View Book/gi, "");
    formatted = formatted.replace(/Cover/gi, "");
    formatted = formatted.replace(/Image:\s*(\/uploads\/[^\s]+)/gi, (match, path) => `\n![Cover](${import.meta.env.VITE_API_URL}${path})`);
    formatted = formatted.replace(/!\[([^\]]*)\]\((\/uploads\/[^\)]+)\)/g, (match, alt, path) => `![${alt}](${import.meta.env.VITE_API_URL}${path})`);
    formatted = formatted.replace(/(?<!\[)(\/books\/\d+|\/request-book)(?!\])/g, (match) => `[View Book](${match})`);
    formatted = formatted.replace(/\n\s*\n/g, "\n\n");
    return formatted;
  };

  return (
    <>
      <button className="ai-chat-toggle" onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? <X size={24} /> : <MessageSquare size={24} />}
      </button>

      {isOpen && (
        <div className="ai-chat-window">
          {/* HEADER */}
          <div className="ai-chat-header">
            {view === "history" ? (
              <button 
                onClick={() => setView("chat")} 
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <ChevronLeft size={20} /> Back
              </button>
            ) : (
              <h3>Bookworm AI</h3>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {view === "chat" && (
                <>
                  <button 
                    onClick={() => { setView("history"); fetchSessions(); }} 
                    title="Chat History"
                    style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}
                  >
                    <History size={16} />
                  </button>
                  <button 
                    onClick={() => startFreshChat()} 
                    title="New Chat"
                    style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}
                  >
                    <Plus size={16} />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* BODY */}
          {view === "chat" ? (
            <>
              <div className="ai-chat-messages">
                {loading && messages.length === 0 && <div className="ai-msg assistant typing">Loading history...</div>}
                
                {messages.map((m, idx) => (
                  <div key={idx} className={`ai-msg ${m.role}`}>
                    <ReactMarkdown
                      components={{
                        a: ({ node, ...props }) => (
                          <a 
                            href={props.href} 
                            onClick={(e) => { e.preventDefault(); setIsOpen(false); navigate(props.href); }}
                            style={{ color: m.role === 'user' ? '#fff' : '#5b4bdb', textDecoration: 'underline', fontWeight: 'bold' }}
                          >
                            {props.children}
                          </a>
                        ),
                        img: ({ node, ...props }) => (
                          <img src={props.src} alt={props.alt} style={{ maxWidth: '100px', borderRadius: '8px', marginTop: '8px', display: 'block', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', border: '1px solid #eee' }} />
                        )
                      }}
                    >
                      {formatContent(m.content)}
                    </ReactMarkdown>
                  </div>
                ))}
                {loading && messages.length > 0 && <div className="ai-msg assistant typing">Thinking...</div>}
                <div ref={messagesEndRef} />
              </div>

              <form className="ai-chat-input" onSubmit={handleSend}>
                <input
                  type="text"
                  placeholder="Ask me anything..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                />
                <button type="submit" disabled={loading || !input.trim()}>
                  <Send size={18} />
                </button>
              </form>
            </>
          ) : (
            /* HISTORY VIEW */
            <div className="ai-chat-history-list">
              {sessions.length === 0 ? (
                <p style={{ textAlign: 'center', color: '#888', padding: '2rem 0' }}>No past conversations.</p>
              ) : (
                sessions.map((s) => (
                  <div key={s.session_id} className="history-item">
                    <div 
                      className="history-info" 
                      onClick={() => { 
                        setView("chat"); 
                        loadSession(s.session_id); 
                      }}
                    >
                      <span className="history-title">{s.title}</span>
                      <span className="history-date">{new Date(s.created_at).toLocaleDateString()}</span>
                    </div>
                    <button 
                      onClick={() => setDeleteTarget(s.session_id)}
                      className="history-delete-btn"
                      title="Delete Chat"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Delete this conversation?"
        message="This chat will be permanently removed from your history. This cannot be undone."
        confirmText="Delete Chat"
        cancelText="Cancel"
        variant="danger"
        processing={deleting}
        onConfirm={confirmDeleteSession}
        onCancel={() => setDeleteTarget(null)}
      />


      <Toast 
        open={toast.open} 
        type={toast.type} 
        message={toast.message} 
        onClose={() => setToast((t) => ({ ...t, open: false }))} 
      />
    </>
  );
}