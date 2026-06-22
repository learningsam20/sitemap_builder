import Graph from 'graphology';
import { PageEntity, ControlEntity, EdgeEntity, GraphPathStep } from '../schemas.js';

export class GraphBuilder {
  private graph = new (Graph as any)({ type: 'directed', multi: true });
  private edges: EdgeEntity[] = [];

  addPage(page: PageEntity): void {
    if (!this.graph.hasNode(`page:${page.pageId}`)) {
      this.graph.addNode(`page:${page.pageId}`, {
        type: 'page',
        label: page.title || page.url,
        url: page.url,
        authRequired: page.authRequired,
        functionalityCategory: page.functionalityCategory
      });
    }
  }

  addControl(control: ControlEntity): void {
    if (!this.graph.hasNode(`control:${control.controlId}`)) {
      this.graph.addNode(`control:${control.controlId}`, {
        type: 'control',
        label: control.label || control.type,
        action: control.action,
        normalizedAction: control.normalizedAction
      });
      
      this.addEdge(`page:${control.pageId}`, `control:${control.controlId}`, 'CONTAINS');
    }
  }

  addEdge(sourceId: string, targetId: string, edgeType: string): void {
    if (this.graph.hasNode(sourceId) && this.graph.hasNode(targetId)) {
      if (!this.graph.hasEdge(sourceId, targetId)) {
        this.graph.addEdge(sourceId, targetId, { type: edgeType });
        this.edges.push({
          edgeId: 'temp',
          crawlId: 'temp',
          sourceId,
          targetId,
          edgeType: edgeType as any
        });
      }
    }
  }

  resolveNavigatesTo(controls: ControlEntity[], pages: PageEntity[]): void {
    for (const c of controls) {
      if (c.action === 'navigate' || c.href) {
        const href = c.href || '';
        const targetPage = pages.find(p => p.url === href || p.url.endsWith(href));
        if (targetPage) {
          this.addEdge(`control:${c.controlId}`, `page:${targetPage.pageId}`, 'NAVIGATES_TO');
          this.addEdge(`page:${c.pageId}`, `page:${targetPage.pageId}`, 'LINKS_TO');
        }
      }
    }
  }

  getEdges(): EdgeEntity[] {
    return this.edges;
  }

  serialize(): object {
    return this.graph.export();
  }

  findShortestPath(fromId: string, toId: string): GraphPathStep[] {
    // Basic fallback BFS if shortest path library is tricky
    if (!this.graph.hasNode(fromId) || !this.graph.hasNode(toId)) return [];
    
    const queue = [[fromId]];
    const visited = new Set([fromId]);
    
    while (queue.length > 0) {
      const path = queue.shift()!;
      const node = path[path.length - 1];
      
      if (node === toId) {
        return path.map(nodeId => {
          const attrs = this.graph.getNodeAttributes(nodeId);
          return {
            type: attrs.type,
            id: nodeId,
            label: attrs.label,
            url: attrs.url
          } as GraphPathStep;
        });
      }
      
      const neighbors = this.graph.outNeighbors(node);
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push([...path, neighbor]);
        }
      }
    }
    
    return [];
  }
}
