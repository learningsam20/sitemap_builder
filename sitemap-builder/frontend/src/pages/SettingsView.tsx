import React, { useEffect, useState } from 'react';
import { Save, AlertCircle, Loader, Activity } from 'lucide-react';
import { api } from '../api/client';

export const SettingsView: React.FC = () => {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await api.getSettings();
      // Replace boolean flags for keys with '**********' if they exist so the UI knows they are set
      const formState = { ...data };
      if (data.hasOpenAIKey) formState.OPENAI_API_KEY = '**********';
      if (data.hasAzureOpenAIKey) formState.AZURE_OPENAI_API_KEY = '**********';
      if (data.hasGoogleKey) formState.GOOGLE_API_KEY = '**********';
      setSettings(formState);
    } catch (err: any) {
      setError(err.message || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setSettings(s => ({ ...s, [e.target.name]: e.target.value }));
    setSuccess(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      // Create payload. Strip out boolean helpers and only send modified strings
      const payload: Record<string, string> = {};
      Object.entries(settings).forEach(([k, v]) => {
        if (!k.startsWith('has') && typeof v === 'string') {
          payload[k] = v;
        }
      });
      await api.saveSettings(payload);
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', padding: 'var(--space-8)' }}>
        <Loader size={32} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-purple)' }} />
      </div>
    );
  }

  return (
    <div style={{ padding: 'var(--space-8)', maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-8)' }}>
        <h1 style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--text-primary)' }}>Configuration</h1>
      </div>

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-8)' }}>
        {error && (
          <div style={{ padding: 'var(--space-4)', background: 'var(--color-red-dim)', color: 'var(--color-red)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <AlertCircle size={20} />
            {error}
          </div>
        )}

        {/* Global Provider */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-xl)', padding: 'var(--space-6)', boxShadow: 'var(--shadow-md)' }}>
          <h2 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>Active AI Provider</h2>
          <div>
            <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 'var(--space-2)' }}>LLM Provider</label>
            <select 
              name="LLM_PROVIDER" 
              value={settings.LLM_PROVIDER || 'none'} 
              onChange={handleChange}
              style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-3)', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', outline: 'none' }}
            >
              <option value="none">None (Disabled)</option>
              <option value="ollama">Ollama (Local)</option>
              <option value="openai">OpenAI</option>
              <option value="azure-openai">Azure OpenAI</option>
              <option value="azure-foundry">Azure AI Foundry</option>
              <option value="google">Google Gemini</option>
              <option value="webllm">Browser Models (WebLLM)</option>
            </select>
            <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginTop: 'var(--space-2)' }}>The default AI provider to use across crawls if no override is provided.</p>
          </div>
        </div>

        {/* Provider Specific Settings */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-xl)', padding: 'var(--space-6)', boxShadow: 'var(--shadow-md)' }}>
          <h2 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>Provider Configuration</h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {/* Ollama */}
            {settings.LLM_PROVIDER === 'ollama' && (
              <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-purple)', background: 'var(--color-purple-dim)' }}>
                <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>Local Ollama Settings</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Base URL</label>
                    <input type="text" name="OLLAMA_BASE_URL" value={settings.OLLAMA_BASE_URL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="http://127.0.0.1:11434" />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Model Name</label>
                    <input type="text" name="OLLAMA_MODEL" value={settings.OLLAMA_MODEL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="qwen3.5:2b" />
                  </div>
                </div>
              </div>
            )}

            {/* OpenAI */}
            {settings.LLM_PROVIDER === 'openai' && (
              <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-purple)', background: 'var(--color-purple-dim)' }}>
                <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>OpenAI Settings</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>API Key</label>
                    <input type="password" name="OPENAI_API_KEY" value={settings.OPENAI_API_KEY || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="sk-..." />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Model Name</label>
                    <input type="text" name="OPENAI_MODEL" value={settings.OPENAI_MODEL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="gpt-4o-mini" />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Base URL (Optional Override)</label>
                  <input type="text" name="OPENAI_BASE_URL" value={settings.OPENAI_BASE_URL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="https://api.openai.com/v1" />
                </div>
              </div>
            )}

            {/* Google Gemini */}
            {settings.LLM_PROVIDER === 'google' && (
              <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-purple)', background: 'var(--color-purple-dim)' }}>
                <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>Google Gemini Settings</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>API Key</label>
                    <input type="password" name="GOOGLE_API_KEY" value={settings.GOOGLE_API_KEY || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="AIza..." />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Model Name</label>
                    <input type="text" name="GOOGLE_MODEL" value={settings.GOOGLE_MODEL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="gemini-2.0-flash" />
                  </div>
                </div>
              </div>
            )}

            {/* Azure Foundry */}
            {settings.LLM_PROVIDER === 'azure-foundry' && (
              <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-purple)', background: 'var(--color-purple-dim)' }}>
                <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>Azure AI Foundry Settings</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>API Key</label>
                    <input type="password" name="AZURE_FOUNDRY_API_KEY" value={settings.AZURE_FOUNDRY_API_KEY || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="Azure API Key" />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Model Name</label>
                    <input type="text" name="AZURE_FOUNDRY_MODEL" value={settings.AZURE_FOUNDRY_MODEL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="gpt-4o" />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Endpoint</label>
                  <input type="text" name="AZURE_FOUNDRY_ENDPOINT" value={settings.AZURE_FOUNDRY_ENDPOINT || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="https://your-resource.openai.azure.com/" />
                </div>
              </div>
            )}

            {/* WebLLM */}
            {settings.LLM_PROVIDER === 'webllm' && (
              <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-purple)', background: 'var(--color-purple-dim)' }}>
                <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>Local WebLLM Settings</h3>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: '4px' }}>Model Name (HuggingFace/MLC format)</label>
                  <input type="text" name="WEBLLM_MODEL" value={settings.WEBLLM_MODEL || ''} onChange={handleChange} style={{ width: '100%', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} placeholder="Phi-4-mini-instruct-q4f16_1-MLC" />
                </div>
              </div>
            )}
            
          </div>
        </div>

        <div style={{ background: 'var(--color-surface)', padding: 'var(--space-6)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-6)', paddingBottom: 'var(--space-4)', borderBottom: '1px solid var(--color-border)' }}>
            <Activity size={24} style={{ color: 'var(--color-green)' }} />
            <h2 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)' }}>Performance Engine</h2>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Enrichment Concurrency (Threads)
            </label>
            <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)', marginBottom: 'var(--space-3)' }}>
              How many pages should be sent to the LLM for semantic enrichment simultaneously.
            </div>
            <input 
              type="number" 
              name="ENRICHMENT_CONCURRENCY" 
              value={settings.ENRICHMENT_CONCURRENCY || '5'} 
              onChange={handleChange} 
              style={{ width: '120px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', padding: '8px', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }} 
              min="1"
              max="50"
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--space-4)', borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-6)', marginTop: 'var(--space-8)' }}>
          {success && <span style={{ color: 'var(--color-green)', fontSize: 'var(--font-size-sm)', fontWeight: 500 }}>Settings saved successfully!</span>}
          <button 
            type="submit" 
            disabled={saving}
            className="btn-gradient"
          >
            {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={16} />}
            Save Configuration
          </button>
        </div>
      </form>
    </div>
  );
};
