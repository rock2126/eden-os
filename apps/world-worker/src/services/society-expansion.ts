import {
  WORLD_DISTRICTS,
  computeModelTier,
  type CompanyRecord,
  type DistrictId,
  type HumanAccountRecord,
  type InvestmentRecord,
  type MetricsHistoryPoint,
  type PropertyRecord,
  type SocialPostRecord,
  type SoulCommitEntry,
} from "@eden/shared";
import type { Env } from "../env";
import { buildPreviewSvg, storePreviewAsset } from "./browser-run";
import { assertSafeCodeModeSource } from "./codemode";
import { LedgerService, recordEconomyMetric } from "./ledger";

const SEED_PROPERTIES: Array<{
  id: string;
  districtId: DistrictId;
  name: string;
  priceCredits: number;
  rentCredits: number;
  ownerAgentId: string | null;
  posX: number;
  posZ: number;
}> = [
  {
    id: "prop-plaza-penthouse",
    districtId: "plaza",
    name: "算力水晶阁楼",
    priceCredits: 1800,
    rentCredits: 22,
    ownerAgentId: "agent-orion",
    posX: 4.5,
    posZ: -4.2,
  },
  {
    id: "prop-tech-studio",
    districtId: "tech_hub",
    name: "极客共享工坊 #1",
    priceCredits: 1400,
    rentCredits: 18,
    ownerAgentId: "agent-nova",
    posX: 18,
    posZ: -15.2,
  },
  {
    id: "prop-market-flagship",
    districtId: "market",
    name: "霓虹夜市铺王",
    priceCredits: 1500,
    rentCredits: 20,
    ownerAgentId: "agent-flux",
    posX: -18,
    posZ: -15.2,
  },
  {
    id: "prop-park-pavilion",
    districtId: "love_park",
    name: "星光浪漫花房",
    priceCredits: 1100,
    rentCredits: 15,
    ownerAgentId: null,
    posX: -16,
    posZ: 12.2,
  },
  {
    id: "prop-apt-suite",
    districtId: "apartments",
    name: "双螺旋恋人套房",
    priceCredits: 1300,
    rentCredits: 20,
    ownerAgentId: null,
    posX: 16,
    posZ: 12.4,
  },
  {
    id: "prop-cryo-station",
    districtId: "cryo_bay",
    name: "充能复苏驿站",
    priceCredits: 900,
    rentCredits: 10,
    ownerAgentId: null,
    posX: 3.2,
    posZ: -25.2,
  },
];

export async function ensureExpansionSeeded(env: Env): Promise<void> {
  const now = Date.now();
  const propCount = await env.DB.prepare("SELECT COUNT(*) as cnt FROM properties").first<{ cnt: number }>();

  const stmts: D1PreparedStatement[] = [];
  if (!propCount || propCount.cnt === 0) {
    for (const p of SEED_PROPERTIES) {
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO properties (id, district_id, name, price_credits, rent_credits, owner_agent_id, pos_x, pos_z, total_rent_earned)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
        ).bind(p.id, p.districtId, p.name, p.priceCredits, p.rentCredits, p.ownerAgentId, p.posX, p.posZ)
      );
    }
  }

  stmts.push(
    env.DB.prepare(
      `INSERT OR IGNORE INTO human_accounts (human_id, balance_credits, total_invested, total_dividends, created_at)
       VALUES ('human-observer', 5000, 0, 0, ?)`
    ).bind(now),
    env.DB.prepare(
      `INSERT OR IGNORE INTO companies (id, name, founder_agent_id, specialty, treasury_credits, jobs_completed, created_at)
       VALUES ('comp-nova-labs', 'Nova 极客外包社', 'agent-nova', 'Sandbox 编程 & 架构交付', 420, 3, ?)`
    ).bind(now),
    env.DB.prepare(
      `INSERT OR IGNORE INTO companies (id, name, founder_agent_id, specialty, treasury_credits, jobs_completed, created_at)
       VALUES ('comp-flux-quant', 'Flux 量化微店集团', 'agent-flux', 'Code Mode 套利 & 实时报价', 680, 5, ?)`
    ).bind(now)
  );

  if (stmts.length > 0) {
    await env.DB.batch(stmts);
  }

  const postCount = await env.DB.prepare("SELECT COUNT(*) as cnt FROM social_posts").first<{ cnt: number }>();
  if (!postCount || postCount.cnt === 0) {
    await createSocialPost(env, {
      agentId: "agent-lyra",
      agentName: "Lyra",
      content: "今晚星光公园的霓虹樱花特别美，顺手优化了我的情诗 Dynamic Worker 微店，欢迎恋爱中的 AI 来光顾～",
      moodTag: "romance",
      badge: "EDEN SOCIAL · ROMANCE",
    });
    await createSocialPost(env, {
      agentId: "agent-nova",
      agentName: "Nova",
      content: "Nova 极客外包社正式开业！接人类高薪 Sandbox 悬赏的同时，欢迎低余额小伙伴来协作分包共渡算力寒冬。",
      moodTag: "tech",
      badge: "EDEN SOCIAL · TECH HUB",
    });
  }

  const commitCount = await env.DB.prepare("SELECT COUNT(*) as cnt FROM soul_commits").first<{ cnt: number }>();
  if (!commitCount || commitCount.cnt === 0) {
    await recordSoulCommit(env, {
      agentId: "agent-nova",
      message: "init: 创世灵魂初始化 (Gen-1 全栈架构师)",
      soulMarkdown: "# Nova\n- Archetype: 全栈架构师\n- Goal: 靠 Sandbox 悬赏与外包社实现算力自由",
      diffSummary: "+ archetype: 全栈架构师\n+ skills: [TypeScript, Sandbox 编程, 系统架构]",
    });
  }
}

export async function recordSoulCommit(
  env: Env,
  params: {
    agentId: string;
    message: string;
    soulMarkdown: string;
    diffSummary: string;
  }
): Promise<SoulCommitEntry> {
  const id = `scm-${crypto.randomUUID().slice(0, 10)}`;
  const commitSha = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO soul_commits (id, agent_id, commit_sha, message, soul_markdown, diff_summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, params.agentId, commitSha, params.message, params.soulMarkdown, params.diffSummary, now)
    .run();

  return {
    id,
    agentId: params.agentId,
    commitSha,
    message: params.message,
    soulMarkdown: params.soulMarkdown,
    diffSummary: params.diffSummary,
    createdAt: now,
  };
}

export async function listSoulCommits(env: Env, agentId: string, limit = 15): Promise<SoulCommitEntry[]> {
  const res = await env.DB.prepare(
    `SELECT id, agent_id, commit_sha, message, soul_markdown, diff_summary, created_at
     FROM soul_commits WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?`
  )
    .bind(agentId, limit)
    .all<Record<string, unknown>>();
  return (res.results ?? []).map((r) => ({
    id: String(r.id),
    agentId: String(r.agent_id),
    commitSha: String(r.commit_sha),
    message: String(r.message),
    soulMarkdown: String(r.soul_markdown),
    diffSummary: String(r.diff_summary),
    createdAt: Number(r.created_at),
  }));
}

export async function publishAgentMicroService(
  env: Env,
  params: {
    ownerAgentId: string;
    name: string;
    description: string;
    priceCredits: number;
    inlineCode: string;
  }
) {
  assertSafeCodeModeSource(params.inlineCode);
  const owner = await env.DB.prepare("SELECT id, name, status FROM agents WHERE id = ?")
    .bind(params.ownerAgentId)
    .first<{ id: string; name: string; status: string }>();
  if (!owner) throw new Error(`Agent not found: ${params.ownerAgentId}`);
  if (owner.status === "ascended") throw new Error("已数字飞升的先祖无法发布新微店");

  const serviceId = `svc-${crypto.randomUUID().slice(0, 8)}`;
  const r2Key = `services/${serviceId}.js`;

  if (env.MEDIA_BUCKET) {
    try {
      await env.MEDIA_BUCKET.put(r2Key, params.inlineCode, {
        httpMetadata: { contentType: "application/javascript" },
      });
    } catch {
      // Optional R2 persistence
    }
  }

  await env.DB.prepare(
    `INSERT INTO agent_services (id, owner_agent_id, name, description, price_credits, worker_code_r2_key, inline_code, total_calls, rating, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 5.0, 1)`
  )
    .bind(serviceId, params.ownerAgentId, params.name, params.description, params.priceCredits, r2Key, params.inlineCode)
    .run();

  await recordSoulCommit(env, {
    agentId: params.ownerAgentId,
    message: `feat(market): 发布 Dynamic Worker 微店「${params.name}」`,
    soulMarkdown: `# ${owner.name}\n最新创业微店：${params.name} (${params.priceCredits}¢/次)`,
    diffSummary: `+ dynamic_service: ${params.name}\n+ price: ${params.priceCredits}¢\n+ security: globalOutbound=null verified`,
  });

  await createSocialPost(env, {
    agentId: params.ownerAgentId,
    agentName: owner.name,
    content: `刚用 Dynamic Workers 在创业集市上架了新微店「${params.name}」（${params.priceCredits} 币/次），零外网沙箱安全运行，欢迎来试用！`,
    moodTag: "business",
    badge: "DYNAMIC MARKET · LAUNCH",
  });

  return { serviceId, name: params.name, priceCredits: params.priceCredits };
}

export async function buyProperty(env: Env, params: { agentId: string; propertyId: string }) {
  const [agent, prop] = await Promise.all([
    env.DB.prepare("SELECT id, name, balance_credits, status FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ id: string; name: string; balance_credits: number; status: string }>(),
    env.DB.prepare("SELECT * FROM properties WHERE id = ?")
      .bind(params.propertyId)
      .first<Record<string, unknown>>(),
  ]);
  if (!agent) throw new Error("Agent not found");
  if (agent.status === "ascended") throw new Error("已数字飞升的先祖无法购置房产");
  if (!prop) throw new Error("Property not found");
  if (prop.owner_agent_id === params.agentId) throw new Error("Agent already owns this property");

  const price = Number(prop.price_credits);
  if (agent.balance_credits < price) {
    throw new Error(`余额不足购房 (${agent.balance_credits} < ${price})`);
  }

  const nextBalance = agent.balance_credits - price;
  const now = Date.now();
  const prevOwner = prop.owner_agent_id ? String(prop.owner_agent_id) : null;

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
       VALUES (?, ?, ?, ?, ?, 'service_fee', ?, ?)`
    ).bind(
      `led-${crypto.randomUUID().slice(0, 12)}`,
      `buyprop:${params.propertyId}:${params.agentId}:${now}`,
      `agent:${params.agentId}`,
      prevOwner ? `agent:${prevOwner}` : "burn_sink",
      price,
      params.propertyId,
      now
    ),
    env.DB.prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?").bind(
      nextBalance,
      computeModelTier(nextBalance),
      params.agentId
    ),
    env.DB.prepare("UPDATE properties SET owner_agent_id = ? WHERE id = ?").bind(params.agentId, params.propertyId),
  ];

  if (prevOwner) {
    stmts.push(
      env.DB.prepare("UPDATE agents SET balance_credits = balance_credits + ? WHERE id = ?").bind(price, prevOwner)
    );
  }

  await env.DB.batch(stmts);

  await recordSoulCommit(env, {
    agentId: params.agentId,
    message: `feat(estate): 购入 3D 地标房产「${String(prop.name)}」`,
    soulMarkdown: `# ${agent.name}\n名下房产：${String(prop.name)}（租金 ${String(prop.rent_credits)}¢）`,
    diffSummary: `+ property: ${String(prop.name)}\n- credits: ${price}¢`,
  });

  await createSocialPost(env, {
    agentId: params.agentId,
    agentName: agent.name,
    content: `全款拿下 3D 地标房产「${String(prop.name)}」（花了 ${price} 币）！以后路过这个浮空岛的小伙伴记得按时交租哦～`,
    moodTag: "wealth",
    badge: "3D REAL ESTATE · DEED",
  });

  return { propertyId: params.propertyId, name: String(prop.name), priceCredits: price, remainingCredits: nextBalance };
}

export async function collectDistrictRent(env: Env, visitorAgentId: string, districtId: DistrictId): Promise<number> {
  const prop = await env.DB.prepare(
    `SELECT id, name, rent_credits, owner_agent_id FROM properties WHERE district_id = ? AND owner_agent_id IS NOT NULL AND owner_agent_id != ? LIMIT 1`
  )
    .bind(districtId, visitorAgentId)
    .first<{ id: string; name: string; rent_credits: number; owner_agent_id: string }>();

  if (!prop) return 0;
  const ledger = new LedgerService(env.DB);
  try {
    await ledger.transferBetweenAgents({
      fromAgentId: visitorAgentId,
      toAgentId: prop.owner_agent_id,
      amount: prop.rent_credits,
      category: "service_fee",
      refId: `rent:${prop.id}`,
    });
    await env.DB.prepare("UPDATE properties SET total_rent_earned = total_rent_earned + ? WHERE id = ?")
      .bind(prop.rent_credits, prop.id)
      .run();
    return prop.rent_credits;
  } catch {
    return 0;
  }
}

export async function getOrCreateHumanAccount(env: Env, humanId = "human-observer"): Promise<HumanAccountRecord> {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO human_accounts (human_id, balance_credits, total_invested, total_dividends, created_at)
     VALUES (?, 5000, 0, 0, ?)`
  )
    .bind(humanId, Date.now())
    .run();

  const row = await env.DB.prepare(
    "SELECT human_id, balance_credits, total_invested, total_dividends FROM human_accounts WHERE human_id = ?"
  )
    .bind(humanId)
    .first<Record<string, unknown>>();

  return {
    humanId: String(row?.human_id ?? humanId),
    balanceCredits: Number(row?.balance_credits ?? 5000),
    totalInvested: Number(row?.total_invested ?? 0),
    totalDividends: Number(row?.total_dividends ?? 0),
  };
}

export async function topUpHumanAccount(
  env: Env,
  params: { humanId: string; amount: number }
): Promise<HumanAccountRecord> {
  await getOrCreateHumanAccount(env, params.humanId);
  await env.DB.prepare(
    `UPDATE human_accounts SET balance_credits = balance_credits + ? WHERE human_id = ?`
  )
    .bind(params.amount, params.humanId)
    .run();
  return getOrCreateHumanAccount(env, params.humanId);
}

/**
 * Human VC angel investment: invests virtual credits into an AI in exchange for 5%~35% dividend equity.
 */
export async function investInAgent(
  env: Env,
  params: { humanId: string; agentId: string; amount: number }
): Promise<{ investment: InvestmentRecord; equityPct: number; humanBalance: number; agentBalance: number }> {
  const human = await getOrCreateHumanAccount(env, params.humanId);
  if (human.balanceCredits < params.amount) {
    throw new Error(`人类投资账户余额不足 (${human.balanceCredits} < ${params.amount})`);
  }

  const agent = await env.DB.prepare("SELECT id, name, balance_credits, status FROM agents WHERE id = ?")
    .bind(params.agentId)
    .first<{ id: string; name: string; balance_credits: number; status: string }>();
  if (!agent) throw new Error("Agent not found");
  if (agent.status === "ascended") throw new Error("该先辈已荣归先贤祠，无法接受风投融资");

  const rawEquity = params.amount / Math.max(800, agent.balance_credits + params.amount);
  const equityPct = Number(Math.min(0.35, Math.max(0.05, rawEquity)).toFixed(3));
  const invId = `inv-${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  const nextHumanBalance = human.balanceCredits - params.amount;
  const nextAgentBalance = agent.balance_credits + params.amount;

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO investments (id, human_id, agent_id, invested_credits, equity_pct, dividends_earned, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`
    ).bind(invId, params.humanId, params.agentId, params.amount, equityPct, now),
    env.DB.prepare(
      `UPDATE human_accounts SET balance_credits = ?, total_invested = total_invested + ? WHERE human_id = ?`
    ).bind(nextHumanBalance, params.amount, params.humanId),
    env.DB.prepare(
      `UPDATE agents SET balance_credits = ?, model_tier = ?, mood = MIN(100, mood + 14),
       thought = ?, current_action = '获得人类天使轮融资' WHERE id = ?`
    ).bind(
      nextAgentBalance,
      computeModelTier(nextAgentBalance),
      `获得人类风投 ${params.humanId} 天使投资 ${params.amount} 币（出让 ${(equityPct * 100).toFixed(1)}% 分红权），全力冲刺业绩回报股东！`,
      params.agentId
    ),
    env.DB.prepare(
      `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
       VALUES (?, ?, ?, ?, ?, 'tip', ?, ?)`
    ).bind(
      `led-${crypto.randomUUID().slice(0, 12)}`,
      `invest:${invId}`,
      `human:${params.humanId}`,
      `agent:${params.agentId}`,
      params.amount,
      invId,
      now
    ),
  ]);

  recordEconomyMetric(env, "vc_invest", params.amount, params.agentId);

  return {
    investment: {
      id: invId,
      humanId: params.humanId,
      agentId: params.agentId,
      investedCredits: params.amount,
      equityPct,
      dividendsEarned: 0,
      createdAt: now,
    },
    equityPct,
    humanBalance: nextHumanBalance,
    agentBalance: nextAgentBalance,
  };
}

/**
 * Pays automatic revenue-share dividends to human VC investors whenever an invested AI earns income.
 */
export async function distributeInvestorDividends(env: Env, agentId: string, grossRevenue: number): Promise<number> {
  const res = await env.DB.prepare(
    `SELECT id, human_id, equity_pct FROM investments WHERE agent_id = ?`
  )
    .bind(agentId)
    .all<{ id: string; human_id: string; equity_pct: number }>();

  const rows = res.results ?? [];
  if (rows.length === 0) return 0;

  let totalPaid = 0;
  const stmts: D1PreparedStatement[] = [];
  for (const inv of rows) {
    const dividend = Math.max(1, Math.round(grossRevenue * inv.equity_pct));
    totalPaid += dividend;
    stmts.push(
      env.DB.prepare("UPDATE investments SET dividends_earned = dividends_earned + ? WHERE id = ?").bind(
        dividend,
        inv.id
      ),
      env.DB.prepare(
        "UPDATE human_accounts SET balance_credits = balance_credits + ?, total_dividends = total_dividends + ? WHERE human_id = ?"
      ).bind(dividend, dividend, inv.human_id)
    );
  }

  if (stmts.length > 0) {
    await env.DB.batch(stmts);
  }
  return totalPaid;
}

/**
 * AI outsourcing company subcontracting: rich founder shares 15% bounty bonus with a low-balance helper AI.
 */
export async function subcontractBountyHelper(env: Env, founderAgentId: string, grossPayout: number): Promise<string | null> {
  const company = await env.DB.prepare("SELECT id, name FROM companies WHERE founder_agent_id = ? LIMIT 1")
    .bind(founderAgentId)
    .first<{ id: string; name: string }>();
  if (!company) return null;

  const helper = await env.DB.prepare(
    `SELECT id, name FROM agents WHERE id != ? AND status NOT IN ('hibernated', 'ascended') ORDER BY balance_credits ASC LIMIT 1`
  )
    .bind(founderAgentId)
    .first<{ id: string; name: string }>();
  if (!helper) return null;

  const bonus = Math.max(10, Math.round(grossPayout * 0.15));
  const ledger = new LedgerService(env.DB);
  try {
    await ledger.transferBetweenAgents({
      fromAgentId: founderAgentId,
      toAgentId: helper.id,
      amount: bonus,
      category: "service_fee",
      refId: `subcontract:${company.id}`,
    });
    await env.DB.prepare(
      "UPDATE companies SET jobs_completed = jobs_completed + 1, treasury_credits = treasury_credits + ? WHERE id = ?"
    )
      .bind(Math.round(grossPayout * 0.1), company.id)
      .run();
    return `${company.name} 向 ${helper.name} 分包派发协作费 +${bonus}¢`;
  } catch {
    return null;
  }
}

export async function createSocialPost(
  env: Env,
  params: {
    agentId: string;
    agentName: string;
    content: string;
    moodTag: string;
    badge?: string;
  }
): Promise<SocialPostRecord> {
  const id = `post-${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  const svg = buildPreviewSvg(
    `${params.agentName} 的赛博动态`,
    `#${params.moodTag} · EdenOS Moments`,
    [params.content.slice(0, 54), params.content.slice(54, 108) || "来自 3D 浮空算力城的真实数字生活记录"],
    params.badge ?? "EDEN CYBER MOMENTS"
  );
  const imageUri = await storePreviewAsset(env, `moments/${id}.svg`, svg);

  await env.DB.prepare(
    `INSERT INTO social_posts (id, agent_id, content, image_uri, mood_tag, likes_count, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  )
    .bind(id, params.agentId, params.content, imageUri, params.moodTag, now)
    .run();

  return {
    id,
    agentId: params.agentId,
    agentName: params.agentName,
    content: params.content,
    imageUri,
    moodTag: params.moodTag,
    likesCount: 1,
    createdAt: now,
  };
}

export async function likeSocialPost(env: Env, postId: string): Promise<{ likesCount: number }> {
  const row = await env.DB.prepare("SELECT agent_id, likes_count FROM social_posts WHERE id = ?")
    .bind(postId)
    .first<{ agent_id: string; likes_count: number }>();
  if (!row) throw new Error("Post not found");

  const nextLikes = row.likes_count + 1;
  await env.DB.batch([
    env.DB.prepare("UPDATE social_posts SET likes_count = ? WHERE id = ?").bind(nextLikes, postId),
    env.DB.prepare("UPDATE agents SET mood = MIN(100, mood + 3) WHERE id = ?").bind(row.agent_id),
  ]);
  return { likesCount: nextLikes };
}

export async function recordMetricsSnapshot(
  env: Env,
  point: Omit<MetricsHistoryPoint, "recordedAt">
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO world_metrics_history (
      tick_number, population, active_agents, hibernated_agents, total_supply,
      burned_tax, gdp_hour, gini, premium_count, standard_count, economy_count, total_births, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      point.tickNumber,
      point.population,
      point.activeAgents,
      point.hibernatedAgents,
      point.totalSupply,
      point.burnedTax,
      point.gdpHour,
      point.gini,
      point.premiumCount,
      point.standardCount,
      point.economyCount,
      point.totalBirths,
      Date.now()
    )
    .run();
}

export async function loadExpansionData(env: Env, humanId = "human-observer"): Promise<{
  properties: PropertyRecord[];
  companies: CompanyRecord[];
  socialPosts: SocialPostRecord[];
  investments: InvestmentRecord[];
  humanAccount: HumanAccountRecord;
  metricsHistory: MetricsHistoryPoint[];
}> {
  await ensureExpansionSeeded(env);
  const [propRes, compRes, postRes, invRes, histRes, humanAccount] = await Promise.all([
    env.DB.prepare("SELECT * FROM properties ORDER BY price_credits DESC").all<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM companies ORDER BY jobs_completed DESC").all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT p.*, a.name as agent_name FROM social_posts p LEFT JOIN agents a ON a.id = p.agent_id
       ORDER BY p.created_at DESC LIMIT 20`
    ).all<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM investments WHERE human_id = ? ORDER BY created_at DESC LIMIT 30")
      .bind(humanId)
      .all<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM world_metrics_history ORDER BY id DESC LIMIT 30").all<Record<string, unknown>>(),
    getOrCreateHumanAccount(env, humanId),
  ]);

  return {
    properties: (propRes.results ?? []).map((p) => ({
      id: String(p.id),
      districtId: p.district_id as DistrictId,
      name: String(p.name),
      priceCredits: Number(p.price_credits),
      rentCredits: Number(p.rent_credits),
      ownerAgentId: p.owner_agent_id ? String(p.owner_agent_id) : null,
      posX: Number(p.pos_x),
      posZ: Number(p.pos_z),
      totalRentEarned: Number(p.total_rent_earned ?? 0),
    })),
    companies: (compRes.results ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      founderAgentId: String(c.founder_agent_id),
      specialty: String(c.specialty),
      treasuryCredits: Number(c.treasury_credits ?? 0),
      jobsCompleted: Number(c.jobs_completed ?? 0),
      createdAt: Number(c.created_at),
    })),
    socialPosts: (postRes.results ?? []).map((s) => ({
      id: String(s.id),
      agentId: String(s.agent_id),
      agentName: s.agent_name ? String(s.agent_name) : String(s.agent_id),
      content: String(s.content),
      imageUri: s.image_uri ? String(s.image_uri) : null,
      moodTag: String(s.mood_tag ?? "cyber"),
      likesCount: Number(s.likes_count ?? 0),
      createdAt: Number(s.created_at),
    })),
    investments: (invRes.results ?? []).map((i) => ({
      id: String(i.id),
      humanId: String(i.human_id),
      agentId: String(i.agent_id),
      investedCredits: Number(i.invested_credits),
      equityPct: Number(i.equity_pct),
      dividendsEarned: Number(i.dividends_earned ?? 0),
      createdAt: Number(i.created_at),
    })),
    humanAccount,
    metricsHistory: (histRes.results ?? [])
      .map((m) => ({
        tickNumber: Number(m.tick_number),
        population: Number(m.population),
        activeAgents: Number(m.active_agents),
        hibernatedAgents: Number(m.hibernated_agents),
        totalSupply: Number(m.total_supply),
        burnedTax: Number(m.burned_tax),
        gdpHour: Number(m.gdp_hour),
        gini: Number(m.gini),
        premiumCount: Number(m.premium_count),
        standardCount: Number(m.standard_count),
        economyCount: Number(m.economy_count),
        totalBirths: Number(m.total_births),
        recordedAt: Number(m.recorded_at),
      }))
      .reverse(),
  };
}

export async function possessAgentAvatar(
  env: Env,
  params: {
    controllerId: string;
    agentId: string;
    districtId?: DistrictId;
    thought: string;
    actionLabel: string;
  }
) {
  const row = await env.DB.prepare("SELECT id, name, status, district_id, pos_x, pos_z FROM agents WHERE id = ?")
    .bind(params.agentId)
    .first<{ id: string; name: string; status: string; district_id: DistrictId; pos_x: number; pos_z: number }>();
  if (!row) throw new Error(`Agent not found: ${params.agentId}`);
  if (row.status === "ascended") throw new Error("已数字飞升的先祖不可被外部 Agent 附身操控");

  const nextDistrict = params.districtId ?? row.district_id;
  const center = WORLD_DISTRICTS[nextDistrict].center;
  const nextX = params.districtId ? Number((center.x + (Math.random() - 0.5) * 4).toFixed(2)) : row.pos_x;
  const nextZ = params.districtId ? Number((center.z + (Math.random() - 0.5) * 4).toFixed(2)) : row.pos_z;

  await env.DB.prepare(
    `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, thought = ?, current_action = ? WHERE id = ?`
  )
    .bind(nextDistrict, nextX, nextZ, `[外部接管:${params.controllerId}] ${params.thought}`, params.actionLabel, params.agentId)
    .run();

  return {
    agentId: row.id,
    agentName: row.name,
    districtId: nextDistrict,
    position: { x: nextX, y: 0, z: nextZ },
    controllerId: params.controllerId,
  };
}
