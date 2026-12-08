import { EDGES, type WorldEdge } from '../data/world';

export interface Step {
  edge: WorldEdge;
  /** true if traversed from edge.from to edge.to */
  forward: boolean;
}

const ADJ: Record<string, WorldEdge[]> = {};
for (const e of EDGES) {
  (ADJ[e.from] ??= []).push(e);
  (ADJ[e.to] ??= []).push(e);
}

export function neighbors(node: string): WorldEdge[] {
  return ADJ[node] ?? [];
}

export function edgeBetween(a: string, b: string): Step | null {
  for (const e of neighbors(a)) {
    if (e.from === a && e.to === b) return { edge: e, forward: true };
    if (e.to === a && e.from === b) return { edge: e, forward: false };
  }
  return null;
}

/**
 * Shortest path by drive minutes. `allow` filters usable edges
 * (e.g. skip closed roads when rerouting). Returns null if unreachable.
 */
export function shortestPath(
  from: string,
  to: string,
  allow: (e: WorldEdge) => boolean = () => true,
): Step[] | null {
  if (from === to) return [];
  const dist: Record<string, number> = { [from]: 0 };
  const prev: Record<string, Step & { node: string }> = {};
  const done = new Set<string>();
  // Graph is ~40 nodes: a linear-scan priority queue is plenty.
  const open = new Set<string>([from]);
  while (open.size) {
    let u = '';
    let best = Infinity;
    for (const n of open) if (dist[n] < best) { best = dist[n]; u = n; }
    open.delete(u);
    if (u === to) break;
    done.add(u);
    for (const e of neighbors(u)) {
      if (!allow(e)) continue;
      const forward = e.from === u;
      const v = forward ? e.to : e.from;
      if (done.has(v)) continue;
      const nd = dist[u] + e.minutes;
      if (nd < (dist[v] ?? Infinity)) {
        dist[v] = nd;
        prev[v] = { edge: e, forward, node: u };
        open.add(v);
      }
    }
  }
  if (dist[to] === undefined) return null;
  const path: Step[] = [];
  let cur = to;
  while (cur !== from) {
    const p = prev[cur];
    path.unshift({ edge: p.edge, forward: p.forward });
    cur = p.node;
  }
  return path;
}

export function pathMinutes(path: Step[]): number {
  return path.reduce((s, p) => s + p.edge.minutes, 0);
}

export function stepEnd(s: Step): string {
  return s.forward ? s.edge.to : s.edge.from;
}
export function stepStart(s: Step): string {
  return s.forward ? s.edge.from : s.edge.to;
}
