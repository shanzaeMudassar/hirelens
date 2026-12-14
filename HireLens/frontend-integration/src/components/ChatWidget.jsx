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
      .catch(() => localStorage.removeItem(SESSION_KEY));
  }, []);

  useEffect(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), [messages, open, showContact]);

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
      setMessages((m) => [...m, { role: 'assistant', content: res.message }]);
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
            <strong>Careers Assistant</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </div>
          <div className="hl-chat__body">
            {messages.map((m, i) => (
              <div key={i} className={`hl-chat__msg hl-chat__msg--${m.role}`}>{m.content}</div>
            ))}
            {busy && <div className="hl-chat__msg hl-chat__msg--assistant">…</div>}
            {showContact && (
              <form className="hl-chat__contact" onSubmit={sendContact}>
                <input required placeholder="Your name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
                <input required type="email" placeholder="Your email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
                <textarea required minLength={5} placeholder="Your message to HR" value={contact.message} onChange={(e) => setContact({ ...contact, message: e.target.value })} />
                <button type="submit" disabled={busy}>Send to HR</button>
              </form>
            )}
            <div ref={bottom} />
          </div>
          <form className="hl-chat__input" onSubmit={send}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type a question…" maxLength={2000} />
            <button type="submit" disabled={busy || !input.trim()}>Send</button>
          </form>
          <button type="button" className="hl-chat__link" onClick={() => setShowContact((s) => !s)}>
            {showContact ? 'Back to chat' : 'Contact HR'}
          </button>
        </div>
      )}
      <button type="button" className="hl-chat__bubble" onClick={() => setOpen((o) => !o)} aria-label="Open careers chat">
        💬
      </button>
    </div>
  );
}
