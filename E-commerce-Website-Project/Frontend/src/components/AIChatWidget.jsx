import { useState, useEffect, useRef } from "react";
import { MessageSquare, X, Send, RotateCcw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import Toast from "./Toast"; // <--- IMPORT TOAST
import "../styles/AIChat.css";

export default function AIChatWidget() {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState(localStorage.getItem("ai_session_id") || null);
  
  // Toast state for reset confirmation
  const [toast, setToast] = useState({ open: false, type: "success", message: "" });
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isOpen]);

  useEffect(() => {
    if (isAuthenticated) {
      const fetchHistory = async () => {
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
          }
        } catch (err) {
          console.warn("Could not load chat history", err);
        }
      };
      fetchHistory();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      let greeting = "Hi! I'm Bookworm AI. I can help you find books or answer questions about our store.";
      
      if (isAuthenticated && isAdmin) {
        greeting = location.pathname.startsWith("/admin") 
          ? "Welcome, Admin. I'm ready to analyze your sales data." 
          : "Hello Admin. How can I assist you today?";
      } else if (isAuthenticated) {
        greeting = `Hi ${user.name}! Based on your past orders, I can suggest what you should read next.`;
      }
      
      setMessages([{ role: "assistant", content: greeting }]);
    }
  }, [isOpen, isAuthenticated, isAdmin, user, location.pathname, messages.length]);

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

  // UPDATED RESET FUNCTION WITH TOAST
  const handleResetChat = () => {
    localStorage.removeItem("ai_session_id");
    setSessionId(null);
    
    let greeting = "Hi! I'm Bookworm AI. I can help you find books or answer questions about our store.";
    if (isAuthenticated && isAdmin) {
      greeting = location.pathname.startsWith("/admin") 
        ? "Welcome, Admin. I'm ready to analyze your sales data." 
        : "Hello Admin. How can I assist you today?";
    } else if (isAuthenticated) {
      greeting = `Hi ${user.name}! Based on your past orders, I can suggest what you should read next.`;
    }
    
    setMessages([{ role: "assistant", content: greeting }]);
    
    // Show success toast
    setToast({ open: true, type: "success", message: "Chat reset. Starting a fresh conversation!" });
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
          <div className="ai-chat-header">
            <h3>Bookworm AI</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              
              <button 
                onClick={handleResetChat} 
                title="Reset Chat"
                style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </div>

          <div className="ai-chat-messages">
            {messages.map((m, idx) => (
              <div key={idx} className={`ai-msg ${m.role}`}>
                <ReactMarkdown
                  components={{
                    a: ({ node, ...props }) => (
                      <a 
                        href={props.href} 
                        onClick={(e) => {
                          e.preventDefault();
                          setIsOpen(false);
                          navigate(props.href);
                        }}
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
            {loading && <div className="ai-msg assistant typing">Thinking...</div>}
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
        </div>
      )}

      {/* RENDER TOAST */}
      <Toast 
        open={toast.open} 
        type={toast.type} 
        message={toast.message} 
        onClose={() => setToast((t) => ({ ...t, open: false }))} 
      />
    </>
  );
}