import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, Send, Sparkles, AlertCircle, RefreshCw, GraduationCap } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface ChatAssistantProps {
  meetingId: number;
}

const QUICK_SUGGESTIONS = [
  "Summarize the key learnings",
  "Explain the most advanced concepts",
  "Create 3 exam revision questions",
  "What references or links were mentioned?"
];

export default function ChatAssistant({ meetingId }: ChatAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Reset chat when meeting ID changes
  useEffect(() => {
    setMessages([]);
    setInput('');
    setError(null);
  }, [meetingId]);

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || isLoading) return;

    setError(null);
    const userMessage: ChatMessage = { role: 'user', text: textToSend };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch(`/api/meeting/${meetingId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: messages
        })
      });

      if (!response.ok) {
        throw new Error('Failed to get a response from the AI Study Assistant.');
      }

      const data = await response.json();
      
      setMessages(prev => [
        ...prev,
        { role: 'model', text: data.response }
      ]);
    } catch (err: any) {
      console.error('Chat error:', err);
      setError(err.message || 'An error occurred while calling the AI Study Assistant.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage(input);
  };

  return (
    <div className="flex flex-col h-[520px] bg-[#09090b] border border-white/5 rounded-2xl overflow-hidden shadow-inner">
      {/* Header */}
      <div className="bg-[#09090b] px-5 py-3.5 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-violet-950/40 p-1.5 rounded-lg text-violet-400 border border-violet-800/40">
            <Sparkles className="w-4 h-4 fill-violet-950" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-100">AI Study Assistant</h3>
            <p className="text-[10px] text-zinc-500 font-medium">Ask questions, request summaries, or clarify difficult topics</p>
          </div>
        </div>
        <button
          onClick={() => setMessages([])}
          className="text-zinc-500 hover:text-zinc-300 p-1.5 hover:bg-zinc-900 rounded-lg transition-colors border border-transparent hover:border-white/5 cursor-pointer"
          title="Clear Conversation"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-hide">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center p-4">
            <div className="bg-zinc-900 border border-white/5 p-3 rounded-2xl shadow-sm text-violet-400 mb-4">
              <GraduationCap className="w-8 h-8 text-violet-400" />
            </div>
            <h4 className="text-sm font-bold text-zinc-300 mb-1">Interactive Study Session</h4>
            <p className="text-xs text-zinc-500 max-w-xs mb-6">
              Interact directly with the webinar content. Your learning companion is fully aware of all dialogue segments, speakers, and concepts.
            </p>
            
            <div className="grid grid-cols-2 gap-2 max-w-md w-full">
              {QUICK_SUGGESTIONS.map((s, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(s)}
                  className="text-left p-3 bg-zinc-900 hover:bg-violet-950/20 border border-white/5 hover:border-violet-800/40 rounded-xl text-xs font-semibold text-zinc-400 hover:text-violet-300 transition-all shadow-sm cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          {messages.map((m, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm shadow-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-violet-600 text-white rounded-br-none shadow-violet-900/20'
                    : 'bg-zinc-900 text-zinc-200 border border-white/5 rounded-bl-none'
                }`}
              >
                {/* Simple line break and bold markdown support */}
                {m.text.split('\n').map((line, lIdx) => {
                  let renderedLine = line;
                  // Handle bold markdown e.g. **text**
                  const boldRegex = /\*\*(.*?)\*\*/g;
                  const parts = [];
                  let lastIndex = 0;
                  let match;

                  while ((match = boldRegex.exec(line)) !== null) {
                    if (match.index > lastIndex) {
                      parts.push(line.substring(lastIndex, match.index));
                    }
                    parts.push(<strong key={match.index} className="font-semibold text-white">{match[1]}</strong>);
                    lastIndex = boldRegex.lastIndex;
                  }

                  if (lastIndex < line.length) {
                    parts.push(line.substring(lastIndex));
                  }

                  return (
                    <p key={lIdx} className={lIdx > 0 ? 'mt-1.5' : ''}>
                      {parts.length > 0 ? parts : line}
                    </p>
                  );
                })}
              </div>
            </motion.div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-zinc-900 border border-white/5 rounded-2xl rounded-bl-none px-4 py-3.5 shadow-sm">
                <div className="flex gap-1.5 items-center">
                  <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="flex justify-center">
              <div className="flex items-center gap-2 text-rose-400 bg-rose-950/20 border border-rose-900/40 rounded-xl px-4 py-2.5 text-xs font-medium max-w-sm shadow-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <form onSubmit={handleFormSubmit} className="bg-[#09090b] p-3 border-t border-white/5 flex gap-2 items-center">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={isLoading ? "Analyzing study guides..." : "Ask me anything about the webinar content..."}
          disabled={isLoading}
          className="flex-1 bg-zinc-900 border border-white/5 focus:ring-2 focus:ring-violet-500 text-sm px-4 py-2.5 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none transition-all disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-all hover:shadow-violet-900/20 disabled:opacity-50 disabled:hover:bg-violet-600 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
