import { useState, useEffect, useRef } from 'react';
import { Send, Trash2, Plus, MessageSquare, Brain, AlertCircle, Bot, User } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api from '../lib/api';
import type { Message, Conversation } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { clsx } from 'clsx';

const SUGGESTIONS = [
  "There is a large pothole on Main Street",
  "I see an accident near my location",
  "Which route is safer at night?",
  "Heavy rain and poor visibility on Highway 101",
  "What should I do after witnessing a road accident?",
  "Are there any flooding risks in low-lying areas?",
];

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';

  const formatContent = (content: string) => {
    return content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/^• /gm, '&bull; ')
      .replace(/\n\n/g, '<br/><br/>')
      .replace(/\n/g, '<br/>');
  };

  return (
    <div className={clsx('flex gap-3', isUser ? 'flex-row-reverse' : 'flex-row')}>
      <div className={clsx(
        'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
        isUser ? 'bg-cyan-500/20 border border-cyan-500/30' : 'bg-gradient-to-br from-cyan-500 to-teal-500'
      )}>
        {isUser ? <User size={14} className="text-cyan-400" /> : <Bot size={14} className="text-white" />}
      </div>

      <div className={clsx('max-w-[80%] space-y-1', isUser ? 'items-end' : 'items-start', 'flex flex-col')}>
        <div className={clsx(
          'px-4 py-3 rounded-2xl text-sm leading-relaxed',
          isUser
            ? 'bg-cyan-500/20 border border-cyan-500/30 text-white rounded-tr-sm'
            : 'bg-white/5 border border-white/10 text-gray-200 rounded-tl-sm'
        )}
          dangerouslySetInnerHTML={{ __html: formatContent(message.content) }}
        />
        {message.metadata?.disclaimer && (
          <div className="text-xs text-amber-400/70 px-1 max-w-full">
            ⚠️ {message.metadata.disclaimer}
          </div>
        )}
        <span className="text-gray-600 text-xs px-1">
          {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}
        </span>
      </div>
    </div>
  );
}

export default function AIChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConvId, setCurrentConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const res = await api.get('/ai/conversations');
      setConversations(res.data.conversations);
    } finally {
      setLoadingConvs(false);
    }
  };

  const loadMessages = async (convId: string) => {
    setCurrentConvId(convId);
    try {
      const res = await api.get(`/ai/conversations/${convId}/messages`);
      setMessages(res.data.messages);
    } catch {
      setMessages([]);
    }
  };

  const newConversation = () => {
    setCurrentConvId(null);
    setMessages([]);
  };

  const deleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.delete(`/ai/conversations/${convId}`);
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (currentConvId === convId) { setCurrentConvId(null); setMessages([]); }
    } catch {}
  };

  const sendMessage = async (text?: string) => {
    const msg = text || input.trim();
    if (!msg || sending) return;
    setInput('');
    setSending(true);

    const userMsg: Message = {
      id: Date.now().toString(),
      conversation_id: currentConvId || '',
      role: 'user',
      content: msg,
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      const res = await api.post('/ai/chat', { message: msg, conversationId: currentConvId });
      const { conversationId, message: aiMsg } = res.data;

      if (!currentConvId) {
        setCurrentConvId(conversationId);
        await loadConversations();
      }

      setMessages(prev => [...prev.filter(m => m.id !== userMsg.id), 
        { ...userMsg, conversation_id: conversationId }, aiMsg]);
    } catch {
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        conversation_id: currentConvId || '',
        role: 'assistant',
        content: '⚠️ Failed to connect to Guardian Intelligence. Please check your connection and try again.',
        created_at: new Date().toISOString()
      }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="h-[calc(100vh-8rem)] flex gap-6">
        {/* Sidebar - conversations */}
        <div className="w-64 flex-shrink-0 flex flex-col glass-card p-4 hidden md:flex">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-white font-semibold text-sm flex items-center gap-2">
              <MessageSquare size={14} className="text-cyan-400" /> Conversations
            </h2>
            <button onClick={newConversation} className="p-1.5 bg-cyan-500/20 rounded-lg text-cyan-400 hover:bg-cyan-500/30 transition-colors">
              <Plus size={14} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1">
            {loadingConvs ? <LoadingSpinner size="sm" className="py-4" /> :
              conversations.length === 0 ? (
                <p className="text-gray-500 text-xs text-center py-4">No conversations yet</p>
              ) : conversations.map(conv => (
                <div
                  key={conv.id}
                  onClick={() => loadMessages(conv.id)}
                  className={clsx(
                    'p-3 rounded-xl cursor-pointer transition-all duration-200 group',
                    currentConvId === conv.id ? 'bg-cyan-500/15 border border-cyan-500/30' : 'hover:bg-white/5'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-white text-xs font-medium truncate flex-1">
                      {conv.title || 'Untitled'}
                    </p>
                    <button onClick={(e) => deleteConversation(conv.id, e)}
                      className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-all">
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <p className="text-gray-500 text-xs mt-0.5">{conv.message_count} messages</p>
                </div>
              ))
            }
          </div>
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col glass-card overflow-hidden">
          {/* Header */}
          <div className="p-4 border-b border-white/10 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center">
              <Brain size={18} className="text-white" />
            </div>
            <div>
              <h1 className="text-white font-semibold">Guardian Intelligence</h1>
              <p className="text-gray-400 text-xs">AI Road Safety Assistant • {currentConvId ? 'Active conversation' : 'New conversation'}</p>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center py-8">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center mb-4 shadow-xl shadow-cyan-500/30">
                  <Brain size={28} className="text-white" />
                </div>
                <h3 className="text-white font-semibold text-lg mb-2">Guardian Intelligence</h3>
                <p className="text-gray-400 text-sm max-w-md mb-6">
                  Ask me about road hazards, safety guidance, route recommendations, or report a situation you're facing.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                  {SUGGESTIONS.map(s => (
                    <button key={s} onClick={() => sendMessage(s)}
                      className="text-left p-3 glass-card-hover text-sm text-gray-300 hover:text-white rounded-xl transition-all">
                      "{s}"
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map(msg => (
              <MessageBubble key={msg.id} message={msg} />
            ))}

            {sending && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center">
                  <Bot size={14} className="text-white" />
                </div>
                <div className="bg-white/5 border border-white/10 px-4 py-3 rounded-2xl rounded-tl-sm">
                  <div className="flex gap-1">
                    {[0, 1, 2].map(i => (
                      <div key={i} className="w-2 h-2 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="p-4 border-t border-white/10">
            <div className="flex gap-3 items-end">
              <textarea
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                placeholder="Describe the road situation or ask a safety question..."
                rows={2}
                className="input-field flex-1 resize-none"
                disabled={sending}
              />
              <button
                id="chat-send"
                onClick={() => sendMessage()}
                disabled={!input.trim() || sending}
                className="btn-primary p-3 flex-shrink-0"
              >
                <Send size={18} />
              </button>
            </div>
            <p className="text-gray-600 text-xs mt-2">
              ⚠️ AI guidance is for informational purposes only. Always call emergency services (911) in life-threatening situations.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
