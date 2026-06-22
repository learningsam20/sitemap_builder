import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useSelectedCrawl } from '../hooks/useCrawls';
import { useGraph } from '../hooks/useGraph';
import cytoscape from 'cytoscape';
import coseBilkent from 'cytoscape-cose-bilkent';
import { api } from '../api/client';
import { PageEntity, ControlEntity } from '../types';
import { ZoomIn, ZoomOut, Maximize2, Search, Settings, Map as MapIcon, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Move, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';

// Register layout
cytoscape.use(coseBilkent);

export const GraphView: React.FC = () => {
  const selectedCrawlId = useStore(s => s.selectedCrawlId);
  const crawl = useSelectedCrawl();
  const { graphData, isLoading, error } = useGraph(selectedCrawlId);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  
  const [layout, setLayout] = useState('cose-bilkent');
  const [showControls, setShowControls] = useState(false);
  const [authOnly, setAuthOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusPageId, setFocusPageId] = useState<string>('');
  
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  
  const [selectedPage, setSelectedPage] = useState<PageEntity | null>(null);
  const [selectedPageControls, setSelectedPageControls] = useState<ControlEntity[]>([]);
  const [selectedControl, setSelectedControl] = useState<ControlEntity | null>(null);
  
  const [activeControlTab, setActiveControlTab] = useState<string>('all');
  const [controlSearchQuery, setControlSearchQuery] = useState('');

  // Path finding state
  const [pathStart, setPathStart] = useState<string | null>(null);
  const [pathEnd, setPathEnd] = useState<string | null>(null);

  // Pre-filter elements to avoid crashing cytoscape with 5000+ invisible control nodes
  const activeElements = React.useMemo(() => {
    if (!graphData) return null;
    let nodes = graphData.nodes;
    let edges = graphData.edges;

    // Apply page focus filter
    if (focusPageId) {
      // Find all edges connected to the focus page
      const connectedEdges = edges.filter((e: any) => e.data.source === focusPageId || e.data.target === focusPageId);
      // Find all nodes involved in those edges
      const connectedNodeIds = new Set(connectedEdges.flatMap((e: any) => [e.data.source, e.data.target]));
      connectedNodeIds.add(focusPageId);
      
      nodes = nodes.filter((n: any) => connectedNodeIds.has(n.data.id));
      edges = connectedEdges;
    }

    // If controls are hidden or no focus page is selected (to prevent hanging), completely remove them
    if (!showControls || !focusPageId) {
      nodes = nodes.filter((n: any) => n.data.type !== 'control');
      edges = edges.filter((e: any) => e.data.type !== 'CONTAINS');
    }

    // Safety filter to prevent dangling edges
    const nodeIds = new Set(nodes.map((n: any) => n.data.id));
    edges = edges.filter((e: any) => nodeIds.has(e.data.source) && nodeIds.has(e.data.target));

    // Calculate degree centrality
    const degreeMap: Record<string, number> = {};
    for (const e of edges) {
      if (e.data.type !== 'CONTAINS') {
        degreeMap[e.data.source] = (degreeMap[e.data.source] || 0) + 1;
        degreeMap[e.data.target] = (degreeMap[e.data.target] || 0) + 1;
      }
    }

    nodes = nodes.map((n: any) => {
      if (n.data.type === 'page') {
        return {
          ...n,
          data: {
            ...n.data,
            degree: degreeMap[n.data.id] || 0
          }
        };
      }
      return n;
    });

    return { nodes, edges };
  }, [graphData, showControls, focusPageId]);

  // Initialize graph
  useEffect(() => {
    if (!containerRef.current || !activeElements || activeElements.nodes.length === 0) return;

    // Use a fast layout for large graphs to prevent browser hanging
    const appliedLayout = activeElements.nodes.length > 400 ? 'concentric' : layout;

    const cy = cytoscape({
      container: containerRef.current,
      elements: activeElements,
      style: [
        {
          selector: 'node[type="page"]',
          style: {
            'shape': 'ellipse',
            'background-color': (ele: any) => {
              if (ele.data('authRequired')) return '#F59E0B';
              const deg = ele.data('degree') || 0;
              if (deg > 15) return '#EF4444'; // Highly connected (red)
              if (deg > 5) return '#8B5CF6';  // Medium connected (purple)
              return '#3B82F6';               // Lightly connected (blue)
            },
            'border-width': 2,
            'border-color': '#1A1A27',
            'label': 'data(label)',
            'color': '#E2E8F0',
            'text-valign': 'bottom',
            'text-margin-y': 6,
            'text-outline-width': 2,
            'text-outline-color': '#0A0A0F',
            'font-size': '6px',
            'font-weight': 'normal',
            'width': (ele: any) => Math.min(60, Math.max(20, 16 + (ele.data('degree') || 0) * 1.5)),
            'height': (ele: any) => Math.min(60, Math.max(20, 16 + (ele.data('degree') || 0) * 1.5)),
            'transition-property': 'background-color, border-color, width, height',
            'transition-duration': 0.2
          }
        },
        {
          selector: 'node[type="control"]',
          style: {
            'shape': 'ellipse',
            'background-color': '#10B981',
            'border-width': 1,
            'border-color': '#064E3B',
            'label': 'data(label)',
            'color': '#9CA3AF',
            'font-size': '8px',
            'text-outline-width': 1,
            'text-outline-color': '#0A0A0F',
            'width': 10,
            'height': 10,
            'text-valign': 'bottom',
            'text-margin-y': 4
          }
        },
        {
          selector: 'edge',
          style: {
            'width': 1.5,
            'curve-style': 'bezier',
            'target-arrow-shape': 'triangle',
            'arrow-scale': 0.8,
            'opacity': 0.6
          }
        },
        {
          selector: 'edge[type="LINKS_TO"]',
          style: { 'line-color': '#6B7280', 'target-arrow-color': '#6B7280' }
        },
        {
          selector: 'edge[type="NAVIGATES_TO"]',
          style: { 'line-color': '#3B82F6', 'target-arrow-color': '#3B82F6', 'line-style': 'dashed' }
        },
        {
          selector: 'edge[type="CONTAINS"]',
          style: { 'line-color': '#374151', 'target-arrow-color': '#374151', 'line-style': 'dotted' }
        },
        {
          selector: 'edge[type="TRIGGERS_MODAL"]',
          style: { 'line-color': '#F59E0B', 'target-arrow-color': '#F59E0B', 'line-style': 'dashed' }
        },
        {
          selector: '.highlighted',
          style: {
            'background-color': '#A855F7',
            'line-color': '#A855F7',
            'target-arrow-color': '#A855F7',
            'transition-property': 'background-color, line-color, target-arrow-color',
            'transition-duration': 0.2,
            'border-width': 3,
            'border-color': '#fff'
          }
        },
        {
          selector: '.dimmed',
          style: {
            'opacity': 0.15
          }
        },
        {
          selector: '.hidden',
          style: {
            'display': 'none'
          }
        }
      ],
      layout: { 
        name: appliedLayout, 
        animate: false,
        nodeRepulsion: 15000,
        idealEdgeLength: 150,
        edgeElasticity: 0.45,
        nestingFactor: 0.1,
        gravity: 0.25,
        numIter: 2500,
        tile: true,
        spacingFactor: 1.75
      } as any
    });

    cy.on('tap', 'node', async (evt) => {
      const node = evt.target;
      const type = node.data('type');
      const id = node.data('id');
      
      cy.elements().removeClass('highlighted dimmed');
      node.addClass('highlighted');
      node.connectedEdges().addClass('highlighted');
      node.connectedEdges().connectedNodes().addClass('highlighted');
      cy.elements().not('.highlighted').addClass('dimmed');

      if (type === 'page' && selectedCrawlId) {
        setSelectedControl(null);
        const uuid = id.replace('page:', '');
        try {
          const detail = await api.getPage(selectedCrawlId, uuid);
          setSelectedPage(detail);
          setSelectedPageControls(detail.controls);
        } catch (e) {
          console.error(e);
        }
      } else if (type === 'control') {
        setSelectedPage(null);
        // In full app, fetch control detail. 
        // For MVP, just use node data.
        setSelectedControl(node.data() as any);
      }
    });

    cy.on('tap', (evt) => {
      if (evt.target === cy) {
        cy.elements().removeClass('highlighted dimmed');
        setSelectedPage(null);
        setSelectedControl(null);
      }
    });



    cyRef.current = cy;

    return () => {
      cy.destroy();
    };
  }, [activeElements]); // Re-init when elements change (e.g. data loads, or showControls toggles)

  // Apply filters
  useEffect(() => {
    if (!cyRef.current) return;
    const cy = cyRef.current;
    
    cy.elements().removeClass('dimmed hidden');
    let toDim = cy.collection();
    let toHide = cy.collection();

    if (authOnly) {
      toDim = toDim.union(cy.nodes('[type="page"]').filter(n => {
        const val = n.data('authRequired');
        return !(val === true || val === 'true' || val === 1);
      }));
    }

    if (searchQuery) {
      const lower = searchQuery.toLowerCase();
      const nonMatches = cy.nodes().filter(n => {
        const d = n.data();
        return !(
          (d.label || '').toLowerCase().includes(lower) || 
          (d.url || '').toLowerCase().includes(lower) || 
          (d.action || '').toLowerCase().includes(lower)
        );
      });
      toHide = toHide.union(nonMatches);
      // Also hide edges connected to hidden nodes
      toHide = toHide.union(nonMatches.connectedEdges());
    }

    if (toDim.length > 0) toDim.addClass('dimmed');
    if (toHide.length > 0) toHide.addClass('hidden');
    
    // Layout re-run if layout changes from dropdown
    if (activeElements && activeElements.nodes.length < 300) {
       cy.layout({ name: layout, animate: true } as any).run();
    }
  }, [authOnly, searchQuery, layout]);

  // Path finding
  useEffect(() => {
    if (!pathStart || !pathEnd || !selectedCrawlId || !cyRef.current) return;
    
    api.getPath(selectedCrawlId, pathStart, pathEnd).then(pathSteps => {
      const cy = cyRef.current!;
      cy.elements().removeClass('highlighted dimmed').addClass('dimmed');
      
      const ids = pathSteps.map(s => s.id);
      ids.forEach(id => {
        cy.getElementById(id).removeClass('dimmed').addClass('highlighted');
      });
    }).catch(console.error);
  }, [pathStart, pathEnd, selectedCrawlId]);


  if (!selectedCrawlId || !crawl) {
    return <EmptyState icon={<MapIcon className="w-8 h-8" />} title="No crawl selected" description="Go to History to select a crawl or start a new one." />;
  }

  if (isLoading) return <div className="p-8 text-gray-400">Loading graph data...</div>;
  if (error) return <div className="p-8 text-red-400">Error: {error}</div>;

  if (graphData && graphData.nodes.length === 0) {
    return <EmptyState icon={<MapIcon className="w-8 h-8" />} title="Graph is empty" description="This crawl did not discover any pages or it failed before generating the graph." />;
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: 'calc(100vh - 64px)', overflow: 'hidden', background: 'var(--color-bg)' }}>
      {/* Toolbar overlay */}
      {showLeftPanel ? (
      <div className="graph-panel graph-panel-left">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--font-size-md)', fontWeight: 600, color: 'var(--text-primary)' }}><Settings size={18} /> Graph Controls</div>
          <button onClick={() => setShowLeftPanel(false)} className="graph-panel-close" title="Hide Panel"><ChevronLeft size={18} /></button>
        </div>
        
        <div className="graph-control-group">
          <label className="graph-control-label">Layout</label>
          <select 
            value={layout} 
            onChange={e => setLayout(e.target.value)}
            className="graph-select"
          >
            <option value="cose-bilkent">Force Directed</option>
            <option value="concentric">Concentric</option>
            <option value="breadthfirst">Hierarchical</option>
          </select>
        </div>

        <div className="graph-control-group">
          <label className="graph-control-label">Focus Page</label>
          <select 
            value={focusPageId} 
            onChange={e => setFocusPageId(e.target.value)}
            className="graph-select"
          >
            <option value="">All Pages</option>
            {graphData?.nodes.filter(n => n.data.type === 'page').map(n => (
              <option key={n.data.id} value={n.data.id}>{n.data.label || n.data.url}</option>
            ))}
          </select>
        </div>

        <div className="graph-control-group" style={{ marginTop: 'var(--space-2)' }}>
          <label className={`graph-checkbox-label ${!focusPageId || crawl?.scanType === 'Pages Only' ? 'disabled' : ''}`} title={crawl?.scanType === 'Pages Only' ? "Controls not available in Pages Only scan" : (!focusPageId ? "Select a focus page first to view controls" : "")}>
            <input type="checkbox" checked={showControls && !!focusPageId && crawl?.scanType !== 'Pages Only'} onChange={e => setShowControls(e.target.checked)} disabled={!focusPageId || crawl?.scanType === 'Pages Only'} />
            Show Controls {!focusPageId && crawl?.scanType !== 'Pages Only' && <span style={{ fontSize: '10px', color: 'var(--color-red)' }}>(Needs Focused Page)</span>}
          </label>
          <label className="graph-checkbox-label">
            <input type="checkbox" checked={authOnly} onChange={e => setAuthOnly(e.target.checked)} />
            Auth-Required Only
          </label>
        </div>

        <div className="graph-control-group">
          <label className="graph-control-label">Search Nodes</label>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              placeholder="Search..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="graph-select"
              style={{ paddingLeft: '32px' }}
            />
          </div>
        </div>

        <div className="graph-panel-actions" style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
          <button onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 1.2)} title="Zoom In" style={{ flex: 1, padding: 'var(--space-2)', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'center', color: 'var(--text-secondary)', cursor: 'pointer' }}><ZoomIn size={16} /></button>
          <button onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 0.8)} title="Zoom Out" style={{ flex: 1, padding: 'var(--space-2)', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'center', color: 'var(--text-secondary)', cursor: 'pointer' }}><ZoomOut size={16} /></button>
          <button onClick={() => cyRef.current?.fit()} title="Fit to Screen" style={{ flex: 1, padding: 'var(--space-2)', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'center', color: 'var(--text-secondary)', cursor: 'pointer' }}><Maximize2 size={16} /></button>
        </div>

        <div className="graph-control-group" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', marginTop: 'var(--space-2)', padding: 'var(--space-2)', background: 'var(--color-bg)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', alignItems: 'center' }}>
          <div className="graph-control-label" style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}><Move size={12}/> Pan Graph</div>
          <div className="graph-pan-controls" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 24px)', gap: '4px' }}>
            <div />
            <button onClick={() => cyRef.current?.panBy({ x: 0, y: 50 })} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', height: '24px' }}><ArrowUp size={14} /></button>
            <div />
            <button onClick={() => cyRef.current?.panBy({ x: 50, y: 0 })} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', height: '24px' }}><ArrowLeft size={14} /></button>
            <button onClick={() => cyRef.current?.panBy({ x: 0, y: -50 })} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', height: '24px' }}><ArrowDown size={14} /></button>
            <button onClick={() => cyRef.current?.panBy({ x: -50, y: 0 })} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', height: '24px' }}><ArrowRight size={14} /></button>
          </div>
        </div>
        


      </div>
      ) : (
        <button onClick={() => setShowLeftPanel(true)} className="graph-panel-toggle-left" title="Show Graph Controls">
          <Settings size={20} />
        </button>
      )}

      {/* Main Cytoscape Container */}
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Side Panel Overlay */}
      {selectedPage && showRightPanel && (
        <div className="graph-panel graph-panel-right">
          <div className="graph-panel-header">
            <h2 className="graph-panel-title">{selectedPage.title}</h2>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button onClick={() => setShowRightPanel(false)} className="graph-panel-close" title="Hide Panel"><ChevronRight size={20} /></button>
              <button onClick={() => setSelectedPage(null)} className="graph-panel-close" title="Close">✕</button>
            </div>
          </div>
          
          <a href={selectedPage.url} target="_blank" rel="noreferrer" style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-blue)', textDecoration: 'none', wordBreak: 'break-all', display: 'block', marginBottom: 'var(--space-4)', fontWeight: 500 }}>
            {selectedPage.url}
          </a>

          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-6)' }}>
            {selectedPage.functionalityCategory && <span className="badge badge-default">{selectedPage.functionalityCategory}</span>}
            {selectedPage.authRequired && <span className="badge badge-accent" style={{ background: 'var(--color-gold-dim)', color: 'var(--color-gold)', borderColor: 'rgba(245,158,11,0.3)' }}>Auth Required</span>}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            {selectedPage.functionalitySummary && (
              <div className="graph-detail-section">
                <h3 className="graph-control-label" style={{ marginBottom: 'var(--space-2)' }}>Purpose</h3>
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', lineHeight: 1.6 }}>{selectedPage.functionalitySummary}</p>
              </div>
            )}

            {selectedPage.keyAttributes && selectedPage.keyAttributes.length > 0 && (
              <div className="graph-detail-section">
                <h3 className="graph-control-label" style={{ marginBottom: 'var(--space-2)' }}>Key Attributes</h3>
                <ul style={{ paddingLeft: 'var(--space-4)', margin: 0, fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {selectedPage.keyAttributes.map((attr, i) => (
                    <li key={i}>
                      <strong style={{ color: 'var(--color-purple-light)' }}>{attr.name}:</strong> {attr.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedPage.primaryActions && selectedPage.primaryActions.length > 0 && (
              <div className="graph-detail-section">
                <h3 className="graph-control-label" style={{ marginBottom: 'var(--space-2)' }}>Primary Actions</h3>
                <ul style={{ paddingLeft: 'var(--space-4)', margin: 0, fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {selectedPage.primaryActions.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </div>
            )}

            {selectedPage.destructiveActions && selectedPage.destructiveActions.length > 0 && (
              <div className="graph-detail-section">
                <h3 className="graph-control-label" style={{ color: 'var(--color-red)', marginBottom: 'var(--space-2)' }}>Destructive</h3>
                <ul style={{ paddingLeft: 'var(--space-4)', margin: 0, fontSize: 'var(--font-size-sm)', color: '#FCA5A5', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {selectedPage.destructiveActions.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </div>
            )}

            {crawl?.scanType !== 'Pages Only' && (
              <div className="graph-detail-section" style={{ paddingTop: 'var(--space-4)', borderTop: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                  <h3 className="graph-control-label" style={{ margin: 0 }}>Controls ({selectedPageControls.length})</h3>
                </div>
                
                <div style={{ position: 'relative', marginBottom: 'var(--space-3)' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input 
                    type="text" 
                    placeholder="Search controls..." 
                    value={controlSearchQuery}
                    onChange={e => setControlSearchQuery(e.target.value)}
                    className="graph-select"
                    style={{ paddingLeft: '32px', width: '100%' }}
                  />
                </div>

                {(() => {
                  const filtered = selectedPageControls.filter(c => {
                    if (!controlSearchQuery) return true;
                    const q = controlSearchQuery.toLowerCase();
                    return (c.label || '').toLowerCase().includes(q) || (c.action || '').toLowerCase().includes(q) || (c.selector || '').toLowerCase().includes(q);
                  });

                  const groups = filtered.reduce((acc, c) => {
                    const t = c.type || 'other';
                    if (!acc[t]) acc[t] = [];
                    acc[t].push(c);
                    return acc;
                  }, {} as Record<string, ControlEntity[]>);
                  
                  const types = Object.keys(groups).sort();
                  if (types.length > 0 && !types.includes(activeControlTab) && activeControlTab !== 'all') {
                    setActiveControlTab('all');
                  }

                  return (
                    <>
                      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '12px' }} className="hide-scrollbar">
                        <button
                          onClick={() => setActiveControlTab('all')}
                          className={`badge ${activeControlTab === 'all' ? 'badge-primary' : 'badge-default'}`}
                          style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          All ({filtered.length})
                        </button>
                        {types.map(t => (
                          <button
                            key={t}
                            onClick={() => setActiveControlTab(t)}
                            className={`badge ${activeControlTab === t ? 'badge-primary' : 'badge-default'}`}
                            style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            {t} ({groups[t].length})
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                        {(activeControlTab === 'all' ? filtered : groups[activeControlTab] || []).slice(0, 50).map(c => (
                          <div key={c.controlId} className="graph-control-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>{c.label || c.type}</span>
                              <span className="badge badge-default" style={{ fontSize: '10px' }}>{c.action}</span>
                            </div>
                            {c.normalizedAction && <div style={{ marginBottom: '4px' }}><span className="badge badge-accent" style={{ fontSize: '10px' }}>{c.normalizedAction}</span></div>}
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'monospace', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }} title={c.selector}>{c.selector}</div>
                          </div>
                        ))}
                        {(activeControlTab === 'all' ? filtered : groups[activeControlTab] || []).length > 50 && (
                          <div style={{ fontSize: '10px', textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            ...and {(activeControlTab === 'all' ? filtered : groups[activeControlTab] || []).length - 50} more
                          </div>
                        )}
                        {filtered.length === 0 && (
                          <div style={{ fontSize: '12px', textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0' }}>No controls found</div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedPage && !showRightPanel && (
        <button onClick={() => setShowRightPanel(true)} style={{ position: 'absolute', top: 'var(--space-4)', right: 'var(--space-4)', zIndex: 10, background: 'var(--color-surface)', border: '1px solid var(--color-border)', padding: 'var(--space-2)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', cursor: 'pointer', boxShadow: 'var(--shadow-md)' }} title="Show Page Details">
          <ChevronLeft size={20} />
        </button>
      )}
      
      {/* Bottom right minimap removed */}
    </div>
  );
};
