import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../store';
import { Bot, Send, XCircle, AlertTriangle, CheckCircle, Trash2, ChevronDown, ChevronUp } from 'lucide-react';

export const WebLLMPanel: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState({ text: '', progress: 0 });
  const [messages, setMessages] = useState<{role: string, content: string}[]>([]);
  const [input, setInput] = useState('');
  
  const engineRef = useRef<any>(null);
  const model = import.meta.env.VITE_WEBLLM_MODEL || 'Phi-4-mini-instruct-q4f16_1-MLC';

  const loadModel = async () => {
    setIsLoading(true);
    try {
      const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
      // In a real app we'd use a web worker. For MVP we'll just mock or use main thread engine if available
      // Let's assume we use the main thread engine for simplicity here
      const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
      engineRef.current = await CreateMLCEngine(model, {
        initProgressCallback: (info) => {
          setProgress({ text: info.text, progress: info.progress });
        }
      });
      setIsLoaded(true);
      setMessages([{ role: 'assistant', content: 'Model loaded. How can I help you analyze the sitemap?' }]);
    } catch (e) {
      console.error(e);
      setMessages([{ role: 'system', content: 'Error loading model. Check console.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearCache = async () => {
    // WebLLM cache clearing logic would go here
    setIsLoaded(false);
    engineRef.current = null;
    setMessages([]);
  };

  const handleSend = async () => {
    if (!input.trim() || !engineRef.current) return;
    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    
    try {
      const reply = await engineRef.current.chat.completions.create({
        messages: [{ role: 'user', content: userMsg }]
      });
      setMessages(prev => [...prev, { role: 'assistant', content: reply.choices[0].message.content || '' }]);
    } catch (e) {
      console.error(e);
      setMessages(prev => [...prev, { role: 'system', content: 'Error generating response.' }]);
    }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--color-bg)' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {!isLoaded ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-6)', textAlign: 'center', gap: 'var(--space-4)' }}>
            <Bot size={48} style={{ color: 'var(--text-muted)' }} />
            <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
              Run local LLM inference directly in your browser. No data leaves your machine.
            </div>
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', fontFamily: 'monospace', background: 'var(--color-surface)', padding: 'var(--space-1) var(--space-2)', borderRadius: 'var(--radius-sm)' }}>{model}</div>
            
            {isLoading ? (
              <div style={{ width: '100%', maxWidth: '300px', marginTop: 'var(--space-4)' }}>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-1)' }}>{progress.text}</div>
                <div style={{ width: '100%', height: '8px', background: 'var(--color-surface)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', background: 'var(--color-purple)', transition: 'width 0.2s', width: `${progress.progress * 100}%` }} />
                </div>
              </div>
            ) : (
              <button onClick={loadModel} className="btn-gradient" style={{ marginTop: 'var(--space-2)' }}>
                Download & Load Model
              </button>
            )}
          </div>
        ) : (
          <>
            <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {messages.map((msg, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  <div style={{ 
                    maxWidth: '85%', 
                    borderRadius: 'var(--radius-lg)', 
                    padding: 'var(--space-3)', 
                    fontSize: 'var(--font-size-sm)',
                    background: msg.role === 'user' ? 'var(--color-purple)' : msg.role === 'system' ? 'var(--color-red-dim)' : 'var(--color-surface)',
                    color: msg.role === 'user' ? 'white' : msg.role === 'system' ? 'var(--color-red)' : 'var(--text-primary)',
                    border: msg.role === 'system' ? '1px solid rgba(239,68,68,0.3)' : '1px solid var(--color-border)',
                  }}>
                    {msg.content}
                  </div>
                </div>
              ))}
            </div>
            
            <div style={{ padding: 'var(--space-3)', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <input 
                  type="text" 
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSend()}
                  placeholder="Ask about the sitemap..."
                  style={{ flex: 1, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '0 var(--space-3)', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', outline: 'none' }}
                />
                <button 
                  onClick={handleSend}
                  disabled={!input.trim()}
                  className="btn-gradient"
                  style={{ padding: 'var(--space-2)' }}
                >
                  <Send size={16} />
                </button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--space-2)' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Inference runs locally</div>
                <button onClick={clearCache} style={{ fontSize: '10px', color: 'var(--text-muted)', background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  <Trash2 size={12} /> Clear Model
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
