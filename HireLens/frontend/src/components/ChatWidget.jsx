// Floating careers chatbot. Add <ChatWidget /> once in App.jsx (outside your <Routes>).
import { useEffect, useRef, useState } from 'react';
import { chat } from '../api/hirelens';
import './ChatWidget.css';

const SESSION_KEY = 'hirelens_chat_session';
const WELCOME = { role: 'assistant', content: "Hi! I'm the careers assistant. Ask me about open jobs, how to apply, or your application status." };

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showContact, setShowContact] = useState(false);
  const [contact, setContact] = useState({ name: '', email: '', message: '' });
  const sessionId = useRef(localStorage.getItem(SESSION_KEY) || undefined);
  const bottom = useRef(null);

  // Restore previous conversation after a page reload
  useEffect(() => {
    if (!sessionId.current) return;
    chat
      .history(sessionId.current)
      .then((res) => res.data.messages.length && setMessages([WELCOME, ...res.data.messages]))
      .catch(() => { sessionId.current = undefined; localStorage.removeItem(SESSION_KEY); });
  }, []);

  useEffect(() => { const body = bottom.current?.parentElement; if (body) body.scrollTop = body.scrollHeight; }, [messages, open, showContact]);

  async function send(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setBusy(true);
    try {
      const res = await chat.send(text, sessionId.current);
      sessionId.current = res.data.sessionId;
      localStorage.setItem(SESSION_KEY, res.data.sessionId);
      setMessages((m) => [...m, { role: 'assistant', content: res.data.reply }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Sorry, something went wrong: ${err.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  async function sendContact(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await chat.contactHr({ ...contact, sessionId: sessionId.current });
      setMessages((m) => [...m, { role: 'assistant', content: res.data?.emailed ? res.message : 'Your request was received, but email delivery has not been confirmed.' }]);
      setShowContact(false);
      setContact({ name: '', email: '', message: '' });
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Could not send: ${err.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hl-chat">
      {open && (
        <div className="hl-chat__panel" role="dialog" aria-label="Careers chat">
          <div className="hl-chat__header">
            <div><strong>Careers assistant</strong><small>Ask about jobs and applications</small></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </div>
          <div className="hl-chat__body">
            {messages.map((m, i) => (
              <div key={i} className={`hl-chat__msg hl-chat__msg--${m.role}`}>{m.content}</div>
            ))}
            {busy && <div className="hl-chat__msg hl-chat__msg--assistant">…</div>}
            {showContact && (
              <form className="hl-chat__contact" onSubmit={sendContact}>
                <input required aria-label="Your name" minLength={2} maxLength={100} placeholder="Your name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
                <input required type="email" aria-label="Your email" maxLength={120} placeholder="Your email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
                <textarea required minLength={5} maxLength={3000} aria-label="Your message to HR" placeholder="Your message to HR" value={contact.message} onChange={(e) => setContact({ ...contact, message: e.target.value })} />
                <button type="submit" disabled={busy}>Send to HR</button>
              </form>
            )}
            <div ref={bottom} />
          </div>
          <form className="hl-chat__input" onSubmit={send}>
            <input aria-label="Your question" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type a question…" maxLength={2000} />
            <button type="submit" disabled={busy || !input.trim()}>Send</button>
          </form>
          <button type="button" className="hl-chat__link" onClick={() => setShowContact((s) => !s)}>
            {showContact ? 'Back to chat' : 'Contact HR'}
          </button>
        </div>
      )}
      <button type="button" className="hl-chat__bubble" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close careers chat" : "Open careers chat"}>
        <span aria-hidden="true" className="hl-chat__bubble-icon">{open ? "×" : "•••"}</span>
      </button>
    </div>
  );
}
