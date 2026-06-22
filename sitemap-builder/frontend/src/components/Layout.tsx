import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { WebLLMPanel } from './WebLLMPanel';
import { ChevronUp, ChevronDown } from 'lucide-react';

export default function Layout() {
  const [llmOpen, setLlmOpen] = useState(false);

  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      width: '100vw',
      overflow: 'hidden',
      background: 'var(--color-bg)',
    }}>
      {/* Sidebar */}
      <Sidebar />

      {/* Main content column */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        minWidth: 0,
      }}>
        {/* Page content */}
        <main style={{
          flex: 1,
          overflow: 'auto',
          position: 'relative',
        }}>
          <Outlet />
        </main>

        {/* WebLLM panel toggle bar */}
        <div
          style={{
            borderTop: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            flexShrink: 0,
          }}
        >
          <button
            onClick={() => setLlmOpen((o) => !o)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              width: '100%',
              padding: '8px 16px',
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '13px',
              fontFamily: 'var(--font-family)',
              fontWeight: 500,
              transition: 'color 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
          >
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: 'var(--color-purple-dim)',
              color: 'var(--color-purple-light)',
              fontSize: 12,
            }}>
              ✦
            </span>
            On-Device AI Assistant
            <span style={{ marginLeft: 'auto' }}>
              {llmOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </span>
          </button>

          {/* Collapsible panel */}
          <div style={{
            height: llmOpen ? 'var(--webllm-panel-height)' : 0,
            overflow: 'hidden',
            transition: 'height 0.3s ease',
          }}>
            <WebLLMPanel />
          </div>
        </div>
      </div>
    </div>
  );
}
