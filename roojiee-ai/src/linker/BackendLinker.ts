import { log } from '../log';
import { EntityRegistry, type BackendPolicy, type Skipped } from './EntityRegistry';
import { toolsFor, type Tool } from './toolFactory';
import type { BackendAdapter, Entity, RawEntity } from './types';

export interface LinkedBackend {
  name: string;
  adapter: BackendAdapter;
  policy: BackendPolicy;
}
export interface BackendStatus {
  name: string;
  kind: string;
  status: 'up' | 'down';
  entities: number;
  ms: number;
  error?: string;
}
export interface LinkHealth {
  status: 'linked' | 'degraded' | 'down';
  fingerprint: string;
  /** True when this run found a schema different from the last one */
  drift: boolean;
  changes: string[];
  linkedAt: string;
  backends: BackendStatus[];
  entities: { name: string; backend: string; visibility: string; scopedBy: string; tools: string[] }[];
  skipped: Skipped[];
}

/**
 * The link between the chatbot and the real backends.
 *   introspect every backend -> normalise into the EntityRegistry -> generate one Zod-validated tool per operation
 * link() is also the health check: each call reads the live schema again, and rebuilds the tools if it changed.
 */
export class BackendLinker {
  private registry = EntityRegistry.empty();
  private tools = new Map<string, Tool>();
  private running?: Promise<LinkHealth>;
  private last?: LinkHealth;
  private timer?: NodeJS.Timeout;

  constructor(private readonly backends: LinkedBackend[]) {}

  /** Calls that overlap share one run */
  link(): Promise<LinkHealth> {
    this.running ??= this.run().finally(() => { this.running = undefined; });
    return this.running;
  }

  private async run(): Promise<LinkHealth> {
    const found: { name: string; raw: RawEntity[]; policy: BackendPolicy }[] = [];
    const backends = await Promise.all(this.backends.map(async ({ name, adapter, policy }): Promise<BackendStatus> => {
      const start = Date.now();
      try {
        const raw = await adapter.introspect();
        found.push({ name, raw, policy });
        return { name, kind: adapter.kind, status: 'up', entities: raw.length, ms: Date.now() - start };
      } catch (err) {
        // Its tools disappear until it is back. The other backends keep working.
        return { name, kind: adapter.kind, status: 'down', entities: 0, ms: Date.now() - start, error: (err as Error).message };
      }
    }));

    const order = new Map(this.backends.map((b, i) => [b.name, i]));
    const registry = EntityRegistry.build(found.sort((a, b) => order.get(a.name)! - order.get(b.name)!));
    const first = !this.last;
    const drift = !first && registry.fingerprint !== this.registry.fingerprint;
    const changes = drift ? registry.diff(this.registry) : [];

    if (first || drift) {
      const tools = new Map<string, Tool>();
      for (const entity of registry.all()) {
        for (const tool of toolsFor(entity)) {
          // Two backends may both have "orders": the first keeps the plain name
          const name = tools.has(tool.name) ? `${entity.backend.replace(/\W/g, '_')}_${tool.name}` : tool.name;
          tools.set(name, { ...tool, name });
        }
      }
      // Swapped in one step, so a running request never sees half a registry
      this.registry = registry;
      this.tools = tools;
    }

    const up = backends.filter((b) => b.status === 'up').length;
    const health: LinkHealth = {
      status: up === backends.length ? 'linked' : up ? 'degraded' : 'down',
      fingerprint: registry.fingerprint, drift, changes, linkedAt: new Date().toISOString(), backends,
      entities: registry.all().map((e) => ({
        name: e.key, backend: e.backend, visibility: e.visibility, scopedBy: scopedBy(e),
        tools: [...this.tools.values()].filter((t) => t.entity.key === e.key && t.entity.backend === e.backend).map((t) => t.name),
      })),
      skipped: registry.skipped,
    };
    if (first || drift || health.status !== this.last?.status) this.report(health, first);
    this.last = health;
    return health;
  }

  private report(h: LinkHealth, first: boolean) {
    log.info({ status: h.status, fingerprint: h.fingerprint }, first ? 'BackendLinker: linked on startup' : h.drift ? 'BackendLinker: schema changed, tools rebuilt' : 'BackendLinker: status changed');
    for (const c of h.changes) log.info(`  ${c}`);
    for (const b of h.backends) log[b.status === 'up' ? 'info' : 'error']({ backend: b.name, kind: b.kind, ms: b.ms, error: b.error }, `  backend ${b.name} is ${b.status}`);
    for (const e of h.entities) log.info(`  ${e.backend}:${e.name} [${e.visibility}, limited by ${e.scopedBy}] -> ${e.tools.join(', ')}`);
    for (const s of h.skipped) log.warn(`  ${s.backend}:${s.source} not linked: ${s.reason}`);
  }

  /** Keeps watching for schema changes while the service runs */
  watch(everyMs: number) {
    if (!everyMs) return;
    this.timer = setInterval(() => { this.link().catch((err) => log.error({ err }, 'link check failed')); }, everyMs);
    this.timer.unref();
  }

  get health() { return this.last; }
  allTools(): Tool[] { return [...this.tools.values()]; }
  tool(name: string): Tool | undefined { return this.tools.get(name); }
  entity = (key: string, backend: string): Entity | undefined => this.registry.find(key, backend);
  adapter(backend: string): BackendAdapter {
    return this.backends.find((b) => b.name === backend)!.adapter;
  }
  async close() {
    clearInterval(this.timer);
    await this.running?.catch(() => undefined);
    await Promise.all(this.backends.map((b) => b.adapter.close()));
  }
}

const scopedBy = (e: Entity): string =>
  e.via ? `its ${e.via.parent}` : [e.visibility === 'owned' && e.ownerField, e.tenantField ?? `single tenant ${e.singleTenant}`].filter(Boolean).join(' + ');
