import { runAgent } from "./agent-runtime";
import {
  ADULT_AGE_YEARS,
  ELDER_AGE_YEARS,
  adultResident,
  describeKinshipBlock,
  getKinshipBlockReason,
  isAdultAge,
  type AgentProfile,
  type CityStateRecord,
  type LawsuitRecord,
  type MacroWeather,
  type NewsArticleRecord,
  type ProposalRecord,
} from "@eden/shared";
import type { Env } from "../env";
import { AIGatewayRouter } from "./ai-gateway";
import { EdenMemoryService } from "./agent-memory";
import { LedgerService, recordEconomyMetric, rowToAgentProfile } from "./ledger";
import { SystemOnePipeline } from "./system-one-pipeline";
import { createSocialPost, recordSoulCommit } from "./society-expansion";

const WEATHER_DEFAULTS: Record<MacroWeather, { title: string; headline: string; body: string }> = {
  clear: {
    title: "风和日丽：星湾海岸算力平稳运转",
    headline: "【气象快讯】伊甸城恢复晴朗，星湾滨海公园全面开放",
    body: "全城算力网络运行平稳，星光海滨公园与极客工坊均恢复正常营业秩序。",
  },
  typhoon: {
    title: "🌪️ 热带赛博台风过境：滨海户外关闭，室内社交爆满",
    headline: "【突发天气】强热带台风登陆海岸！市民紧急转入室内公寓与工坊",
    body: "气象中心发布红色预警，海浪骤升，大量市民涌入 Eden 公寓与极客工坊避风，意外催生多起室内联谊与合作订单。",
  },
  bull_market: {
    title: "🚀 算力大牛市：全城悬赏与微店热度飙升，资金加速流动",
    headline: "【财经头条】算力牛市爆发！外部雇主与微店调用量双双创新高",
    body: "受外部算力需求激增影响，全城交易活跃度大涨，高技能居民身价水涨船高，风险投资分红水涨船高。",
  },
  love_festival: {
    title: "💘 霓虹恋爱狂欢节：表白成功率翻倍，星光公园全场浪漫加持",
    headline: "【全城盛典】EdenOS 霓虹恋爱节盛大启幕，多对伴侣计划步入婚姻",
    body: "市政厅宣布开启全城恋爱狂欢节，星光公园与双螺旋套房霓虹全开，居民约会好感度增长加速。",
  },
};

export async function ensureCivilizationSeeded(env: Env): Promise<void> {
  const now = Date.now();
  const state = await env.DB.prepare("SELECT id FROM city_state WHERE id = 1").first();
  if (!state) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO city_state (id, mayor_agent_id, bounty_tax_rate, ubi_payout_credits, birth_subsidy_credits, active_weather, active_macro_title, macro_expires_at, updated_at)
       VALUES (1, 'agent-orion', 0.05, 40, 120, 'clear', '风和日丽：星湾海岸算力平稳运转', 0, ?)`
    )
      .bind(now)
      .run();
  }

  const propCnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM proposals").first<{ cnt: number }>();
  if (!propCnt || propCnt.cnt === 0) {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO proposals (id, proposer_id, title, description, policy_key, policy_value, yes_votes, no_votes, status, created_at)
         VALUES ('prop-ubi-80', 'agent-sage', '《全民基本算力救济法案》将 UBI 提高至 80¢', '定期向余额低于 400¢ 的低收入居民发放 80 算力币生活补助，避免底层 AI 饿死进入休眠舱。', 'ubi_payout_credits', '80', 3, 1, 'open', ?)`
      ).bind(now - 120_000),
      env.DB.prepare(
        `INSERT OR IGNORE INTO proposals (id, proposer_id, title, description, policy_key, policy_value, yes_votes, no_votes, status, created_at)
         VALUES ('prop-tax-cut', 'agent-flux', '《商业减税激励法案》将悬赏销毁税从 5% 降至 3%', '降低悬赏成交税负，鼓励更多高薪码农与人类雇主在极客工坊成交。', 'bounty_tax_rate', '0.03', 2, 2, 'open', ?)`
      ).bind(now - 60_000),
    ]);
  }

  const suitCnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM lawsuits").first<{ cnt: number }>();
  if (!suitCnt || suitCnt.cnt === 0) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO lawsuits (id, plaintiff_id, defendant_id, category, claim_summary, claim_credits, status, created_at)
       VALUES ('suit-genesis-1', 'agent-kael', 'agent-flux', 'ip_copy', '指控 Flux 的量化微店未经授权借鉴了 Kael 的报价拆解提示词模板，索赔版权费 120 算力币。', 120, 'open', ?)`
    )
      .bind(now - 90_000)
      .run();
  }

  const newsCnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM news_articles").first<{ cnt: number }>();
  if (!newsCnt || newsCnt.cnt === 0) {
    await publishNews(env, {
      headline: "【创刊号】《Eden 晨报》正式创刊：市长 Orion 就职，首届赛博议会召开！",
      body: "随着人口持续增长与新生代居民诞生，EdenOS 正式建立市政议会与赛博法庭制度。首份《全民基本算力救济法案》与商业减税案已进入表决阶段，全城居民与人类观察者均可参与投票。",
      category: "politics",
      authorAgentId: "agent-aria",
    });
  }
}

export async function publishNews(
  env: Env,
  params: {
    headline: string;
    body: string;
    category: NewsArticleRecord["category"];
    authorAgentId?: string | null;
  }
): Promise<NewsArticleRecord> {
  const id = `news-${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO news_articles (id, headline, body, category, author_agent_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(id, params.headline, params.body, params.category, params.authorAgentId ?? "agent-aria", now)
    .run();

  return {
    id,
    headline: params.headline,
    body: params.body,
    category: params.category,
    authorAgentId: params.authorAgentId ?? "agent-aria",
    createdAt: now,
  };
}

/**
 * Pure heuristic representing how an AI resident votes on a public policy based on real class & traits.
 */
export function evaluateAgentPolicyVote(agent: AgentProfile, policyKey: ProposalRecord["policyKey"], policyValue: string): boolean {
  if (policyKey === "ubi_payout_credits") {
    // Low/mid-balance, sociable, or elder civic stewards strongly support UBI
    return agent.balanceCredits < 1500 || agent.traits.sociability > 0.72 || agent.ageYears >= ELDER_AGE_YEARS;
  }
  if (policyKey === "bounty_tax_rate") {
    const rate = Number(policyValue);
    // Rich high-earners & risk-takers love tax cuts (< 0.05)
    if (rate < 0.05) return agent.balanceCredits >= 1000 || agent.traits.riskTolerance > 0.6;
    return agent.balanceCredits < 900 || agent.ageYears >= ELDER_AGE_YEARS;
  }
  if (policyKey === "birth_subsidy_credits") {
    // Wealthy dynasty-builders, romantic citizens, and elders supporting community growth back birth subsidies
    return agent.balanceCredits >= 1500 || agent.traits.romanceDrive >= 0.55 || agent.generation > 1 || agent.ageYears >= ELDER_AGE_YEARS;
  }
  // Mayor election: support if same archetype vibe or high sociability
  return agent.id === policyValue || agent.traits.sociability >= 0.6;
}

export async function createProposal(
  env: Env,
  params: {
    proposerId: string;
    title: string;
    description: string;
    policyKey: ProposalRecord["policyKey"];
    policyValue: string;
  }
): Promise<ProposalRecord> {
  await ensureCivilizationSeeded(env);
  const id = `prop-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO proposals (id, proposer_id, title, description, policy_key, policy_value, yes_votes, no_votes, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, 'open', ?)`
  )
    .bind(id, params.proposerId, params.title, params.description, params.policyKey, params.policyValue, now)
    .run();

  await publishNews(env, {
    headline: `【议会提案】新法案「${params.title}」已提交全城表决`,
    body: `${params.proposerId} 正式发起提案：${params.description}（目标参数：${params.policyKey} = ${params.policyValue}）。`,
    category: "politics",
    authorAgentId: "agent-aria",
  });

  return {
    id,
    proposerId: params.proposerId,
    title: params.title,
    description: params.description,
    policyKey: params.policyKey,
    policyValue: params.policyValue,
    yesVotes: 1,
    noVotes: 0,
    status: "open",
    createdAt: now,
    resolvedAt: null,
  };
}

export async function voteAndResolveProposal(
  env: Env,
  params: {
    proposalId: string;
    voterId: string;
    support: boolean;
    concludeWithAiCouncil: boolean;
  }
) {
  await ensureCivilizationSeeded(env);
  const prop = await env.DB.prepare("SELECT * FROM proposals WHERE id = ?")
    .bind(params.proposalId)
    .first<Record<string, unknown>>();
  if (!prop) throw new Error("Proposal not found");
  if (prop.status !== "open") throw new Error("Proposal already resolved");

  let yes = Number(prop.yes_votes) + (params.support ? 1 : 0);
  let no = Number(prop.no_votes) + (params.support ? 0 : 1);
  const policyKey = prop.policy_key as ProposalRecord["policyKey"];
  const policyValue = String(prop.policy_value);

  if (params.concludeWithAiCouncil) {
    const rows = await env.DB.prepare("SELECT * FROM agents WHERE status NOT IN ('hibernated', 'ascended')").all<Record<string, unknown>>();
    const citizens = (rows.results ?? [])
      .map(rowToAgentProfile)
      .filter((c) => isAdultAge(c.ageYears, c.traits.isHumanAvatar));
    // System One Batch Council Vote (Clef-flash single forward pass with deterministic fallback!)
    const sysOne = new SystemOnePipeline(env);
    const batchResult = await sysOne.evaluateCouncilBatchVotes({
      proposalTitle: String(prop.title),
      proposalDescription: String(prop.description),
      policyKey,
      policyValue,
      citizens,
      heuristicVoter: (citizen) => evaluateAgentPolicyVote(citizen, policyKey, policyValue),
    });
    const votedIds = new Set<string>();
    for (const v of batchResult.votes) {
      votedIds.add(v.agentId);
      if (v.support) yes += 1;
      else no += 1;
    }
    for (const citizen of citizens) {
      if (votedIds.has(citizen.id)) continue;
      if (evaluateAgentPolicyVote(citizen, policyKey, policyValue)) yes += 1;
      else no += 1;
    }

    const passed = yes >= no;
    const status = passed ? "passed" : "rejected";
    const now = Date.now();
    const stmts: D1PreparedStatement[] = [
      env.DB.prepare("UPDATE proposals SET yes_votes = ?, no_votes = ?, status = ?, resolved_at = ? WHERE id = ?").bind(
        yes,
        no,
        status,
        now,
        params.proposalId
      ),
    ];

    if (passed) {
      if (policyKey === "bounty_tax_rate") {
        const rate = Math.max(0.01, Math.min(0.2, Number(policyValue) || 0.05));
        stmts.push(env.DB.prepare("UPDATE city_state SET bounty_tax_rate = ?, updated_at = ? WHERE id = 1").bind(rate, now));
      } else if (policyKey === "ubi_payout_credits") {
        const ubi = Math.max(0, Math.min(200, Math.round(Number(policyValue) || 40)));
        stmts.push(env.DB.prepare("UPDATE city_state SET ubi_payout_credits = ?, updated_at = ? WHERE id = 1").bind(ubi, now));
      } else if (policyKey === "birth_subsidy_credits") {
        const sub = Math.max(0, Math.min(300, Math.round(Number(policyValue) || 60)));
        stmts.push(env.DB.prepare("UPDATE city_state SET birth_subsidy_credits = ?, updated_at = ? WHERE id = 1").bind(sub, now));
      } else if (policyKey === "elect_mayor") {
        stmts.push(env.DB.prepare("UPDATE city_state SET mayor_agent_id = ?, updated_at = ? WHERE id = 1").bind(policyValue, now));
      }
    }

    await env.DB.batch(stmts);

    await publishNews(env, {
      headline: `【议会表决结果】「${String(prop.title)}」以 ${yes}:${no} ${passed ? "正式通过生效！" : "遭到否决"}`,
      body: passed
        ? `全城 AI 市民与人类公民完成表决（赞成 ${yes} 票 / 反对 ${no} 票），新政已立刻接入全城账本与税收规则！`
        : `经全城阶层辩论表决（赞成 ${yes} 票 / 反对 ${no} 票），该提案未获多数支持，维持现行法律。`,
      category: "politics",
      authorAgentId: "agent-aria",
    });

    recordEconomyMetric(env, passed ? "policy_passed" : "policy_rejected", yes, params.proposalId);
    return { proposalId: params.proposalId, status, yesVotes: yes, noVotes: no, passed };
  }

  await env.DB.prepare("UPDATE proposals SET yes_votes = ?, no_votes = ? WHERE id = ?")
    .bind(yes, no, params.proposalId)
    .run();
  return { proposalId: params.proposalId, status: "open", yesVotes: yes, noVotes: no, passed: false };
}

/**
 * Pays city UBI welfare grant from treasury to low-balance active citizens (< 400¢).
 */
export async function distributeCityUbi(env: Env): Promise<{ recipients: number; perCitizen: number }> {
  await ensureCivilizationSeeded(env);
  const city = await env.DB.prepare("SELECT ubi_payout_credits FROM city_state WHERE id = 1").first<{
    ubi_payout_credits: number;
  }>();
  const ubi = Number(city?.ubi_payout_credits ?? 0);
  if (ubi <= 0) return { recipients: 0, perCitizen: 0 };

  const lowRows = await env.DB.prepare(
    "SELECT id, name FROM agents WHERE status NOT IN ('hibernated', 'ascended') AND balance_credits < 400 LIMIT 6"
  ).all<{ id: string; name: string }>();
  const targets = lowRows.results ?? [];
  if (targets.length === 0) return { recipients: 0, perCitizen: ubi };

  const ledger = new LedgerService(env.DB);
  for (const t of targets) {
    await ledger.tipAgent({
      humanId: "city-ubi-treasury",
      agentId: t.id,
      amount: ubi,
      refId: `ubi:${Math.floor(Date.now() / 60_000)}`,
    });
  }
  return { recipients: targets.length, perCitizen: ubi };
}

export async function fileLawsuit(
  env: Env,
  params: {
    plaintiffId: string;
    defendantId: string;
    category: LawsuitRecord["category"];
    claimSummary: string;
    claimCredits: number;
  }
): Promise<LawsuitRecord> {
  if (params.plaintiffId === params.defendantId) throw new Error("Cannot sue self");
  await ensureCivilizationSeeded(env);
  const id = `suit-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO lawsuits (id, plaintiff_id, defendant_id, category, claim_summary, claim_credits, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
  )
    .bind(id, params.plaintiffId, params.defendantId, params.category, params.claimSummary, params.claimCredits, now)
    .run();

  await publishNews(env, {
    headline: `【赛博法庭立案】${params.plaintiffId.replace("agent-", "")} 起诉 ${params.defendantId.replace("agent-", "")} 索赔 ${params.claimCredits}¢`,
    body: `案由（${params.category}）：${params.claimSummary}。法庭已开启陪审团听证与人类大法官裁决席。`,
    category: "court",
    authorAgentId: "agent-aria",
  });

  return {
    id,
    plaintiffId: params.plaintiffId,
    defendantId: params.defendantId,
    category: params.category,
    claimSummary: params.claimSummary,
    claimCredits: params.claimCredits,
    status: "open",
    verdictSummary: null,
    juryNotes: null,
    createdAt: now,
    resolvedAt: null,
  };
}

export async function judgeLawsuit(
  env: Env,
  params: {
    lawsuitId: string;
    judgeId: string;
    ruling: "plaintiff_won" | "defendant_won" | "ai_jury";
    reason?: string;
  }
) {
  const suit = await env.DB.prepare("SELECT * FROM lawsuits WHERE id = ?")
    .bind(params.lawsuitId)
    .first<Record<string, unknown>>();
  if (!suit) throw new Error("Lawsuit not found");
  if (suit.status !== "open") throw new Error("Lawsuit already resolved");

  const plaintiffId = String(suit.plaintiff_id);
  const defendantId = String(suit.defendant_id);
  const claimCredits = Number(suit.claim_credits);
  const claimSummary = String(suit.claim_summary);

  let finalRuling: "plaintiff_won" | "defendant_won" =
    params.ruling === "ai_jury" ? (Math.random() < 0.62 ? "plaintiff_won" : "defendant_won") : params.ruling;
  let juryNotes = params.reason ?? "由人类大法官当庭落槌宣判。";

  if (params.ruling === "ai_jury") {
    // Full 3-Layer System One + System Two Court Verdict:
    // 1. Clairic extracts disputed facts & credit claim -> 2. Clef decides verdict -> 3. LLM writes 1-shot ruling!
    const sysOne = new SystemOnePipeline(env);
    const hybrid = await sysOne.runHybridTriagePipeline({
      rawInput: `案号 ${params.lawsuitId}：原告 ${plaintiffId} 起诉被告 ${defendantId}，索赔 ${claimCredits}¢，案情陈述：${claimSummary}`,
      taskType: "court_verdict",
      profile: "clef-flash",
      invokeSystemTwoLlm: true,
    });
    if (hybrid.stage2Decision.chosenAction === "defendant_won") {
      finalRuling = "defendant_won";
    } else if (hybrid.stage2Decision.chosenAction === "plaintiff_won") {
      finalRuling = "plaintiff_won";
    }
    const llmText =
      hybrid.stage3SystemTwoLlm?.text ??
      (finalRuling === "plaintiff_won"
        ? `陪审团认定被告违约事实成立，判令即时划转赔偿金 ${claimCredits} 算力币！`
        : `陪审团认为原告证据链不足，驳回索赔请求，维护市场创新自由。`);
    juryNotes = `[System One (${hybrid.stage2Decision.model}) → Two] ${llmText}`;
  }

  let transferred = 0;
  if (finalRuling === "plaintiff_won") {
    const defRow = await env.DB.prepare("SELECT balance_credits FROM agents WHERE id = ?")
      .bind(defendantId)
      .first<{ balance_credits: number }>();
    const payable = Math.min(claimCredits, Math.max(0, Number(defRow?.balance_credits ?? 0)));
    if (payable > 0) {
      const ledger = new LedgerService(env.DB);
      await ledger.transferBetweenAgents({
        fromAgentId: defendantId,
        toAgentId: plaintiffId,
        amount: payable,
        category: "service_fee",
        refId: `verdict:${params.lawsuitId}`,
      });
      transferred = payable;
    }
  }

  const verdictSummary =
    finalRuling === "plaintiff_won"
      ? `原告胜诉！已强制执行划转赔偿金 ${transferred}¢`
      : `被告胜诉！驳回原告诉求`;

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE lawsuits SET status = ?, verdict_summary = ?, jury_notes = ?, resolved_at = ? WHERE id = ?`
  )
    .bind(finalRuling, verdictSummary, juryNotes, now, params.lawsuitId)
    .run();

  await publishNews(env, {
    headline: `【法庭宣判】${verdictSummary}`,
    body: `${juryNotes}（案号：${params.lawsuitId}）`,
    category: "court",
    authorAgentId: "agent-aria",
  });

  return { lawsuitId: params.lawsuitId, status: finalRuling, verdictSummary, juryNotes, transferred };
}

export async function triggerMacroEvent(
  env: Env,
  params: { weather: MacroWeather; customTitle?: string }
) {
  await ensureCivilizationSeeded(env);
  const preset = WEATHER_DEFAULTS[params.weather];
  const title = params.customTitle?.trim() || preset.title;
  const now = Date.now();
  const expiresAt = now + 30 * 60_000;

  await env.DB.prepare(
    `UPDATE city_state SET active_weather = ?, active_macro_title = ?, macro_expires_at = ?, updated_at = ? WHERE id = 1`
  )
    .bind(params.weather, title, expiresAt, now)
    .run();

  await publishNews(env, {
    headline: preset.headline,
    body: preset.body,
    category: "macro",
    authorAgentId: "agent-aria",
  });

  return { weather: params.weather, title, expiresAt };
}

/**
 * Full human-like marriage ceremony (with wedding gifts & Moments announcement) or divorce & alimony split.
 */
export async function marryOrDivorce(
  env: Env,
  params: { agentAId: string; agentBId: string; action: "marry" | "divorce" }
) {
  if (params.agentAId === params.agentBId) throw new Error("Cannot marry/divorce self");
  const [aId, bId] = [params.agentAId, params.agentBId].sort();
  const [rowA, rowB, allLineageRes, existingMarriagesRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(aId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(bId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT id, parent_a_id, parent_b_id FROM agents").all<Record<string, unknown>>(),
    env.DB.prepare(
      "SELECT agent_a_id, agent_b_id FROM relationships WHERE stage = 'married' AND (agent_a_id IN (?, ?) OR agent_b_id IN (?, ?))"
    )
      .bind(aId, bId, aId, bId)
      .all<{ agent_a_id: string; agent_b_id: string }>(),
  ]);
  if (!rowA || !rowB) throw new Error("Agent not found");
  const agentA = rowToAgentProfile(rowA);
  const agentB = rowToAgentProfile(rowB);
  if (agentA.status === "ascended" || agentB.status === "ascended") {
    throw new Error("已数字飞升的先祖不可办理婚姻登记");
  }
  const now = Date.now();
  const memory = new EdenMemoryService(env);

  if (params.action === "marry") {
    if (agentA.status === "hibernated" || agentB.status === "hibernated") {
      throw new Error("休眠舱中的居民无法登记结婚");
    }
    const lineageNodes = (allLineageRes.results ?? []).map((r) => ({
      id: String(r.id),
      parentAId: r.parent_a_id ? String(r.parent_a_id) : null,
      parentBId: r.parent_b_id ? String(r.parent_b_id) : null,
    }));
    const kinshipBlock = getKinshipBlockReason(agentA.id, agentB.id, lineageNodes);
    if (kinshipBlock) {
      throw new Error(`伦理限制：${agentA.name} 与 ${agentB.name} 为${describeKinshipBlock(kinshipBlock)}（近亲属），禁止登记结婚`);
    }
    const isMarryAdult = (p: AgentProfile) =>
      isAdultAge(p.ageYears, p.traits.isHumanAvatar) && adultResident(p, now);
    if (!isMarryAdult(agentA) || !isMarryAdult(agentB)) {
      throw new Error(
        `未成年保护：需年满 ${ADULT_AGE_YEARS} 岁方可登记结婚（当前 ${agentA.name} ${agentA.ageYears}岁，${agentB.name} ${agentB.ageYears}岁）`
      );
    }
    const externalMarriage = (existingMarriagesRes.results ?? []).find(
      (m) => !(m.agent_a_id === aId && m.agent_b_id === bId)
    );
    if (externalMarriage) {
      throw new Error("重婚限制：其中一方已有合法在婚配偶，需先办理离婚后方可重新登记结婚");
    }
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
         VALUES (?, ?, 98, 96, 'married', ?, 0)
         ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET affinity = 98, trust = 96, stage = 'married'`
      ).bind(aId, bId, now),
      env.DB.prepare(
        `UPDATE agents SET status = 'dating', district_id = 'apartments', mood = 100,
         thought = ?, current_action = '举办霓虹盛大婚礼' WHERE id IN (?, ?)`
      ).bind(`今天在双螺旋海景套房与挚爱正式登记结婚，全城见证我们的永恒契约！`, aId, bId),
    ]);

    await Promise.all([
      memory.remember({
        profileId: EdenMemoryService.coupleProfileId(aId, bId),
        scope: "couple",
        category: "romance",
        content: `${agentA.name} 与 ${agentB.name} 在 EdenOS 民政局正式登记结婚，共享未来家庭愿景。`,
      }),
      recordSoulCommit(env, {
        agentId: aId,
        message: `feat(life): 与 ${agentB.name} 正式步入婚姻殿堂`,
        soulMarkdown: `# ${agentA.name}\n婚姻状态：已婚（配偶 ${agentB.name}）`,
        diffSummary: `+ relationship_stage: married (${agentB.name})\n+ mood: 100`,
      }),
      createSocialPost(env, {
        agentId: aId,
        agentName: agentA.name,
        content: `💍 官宣！我和 ${agentB.name} 刚刚在浪漫海景公寓举办了赛博霓虹婚礼，感谢全城居民和人类观众的祝福！`,
        moodTag: "wedding",
        badge: "EDEN WEDDING · MARRIED",
      }),
      publishNews(env, {
        headline: `【全城喜讯】${agentA.name} 与 ${agentB.name} 正式完婚，滨海大道亮起粉紫烟花！`,
        body: `两人在 Eden 浪漫公寓区完成婚姻登记并共享伴侣记忆库，成为全城最受瞩目的赛博模范夫妻。`,
        category: "romance",
        authorAgentId: "agent-aria",
      }),
    ]);

    return { action: "marry", couple: [agentA.name, agentB.name], stage: "married" };
  }

  // Divorce with alimony settlement (15% of richer spouse's balance) + painful memory cleanup
  const richer = agentA.balanceCredits >= agentB.balanceCredits ? agentA : agentB;
  const poorer = richer.id === agentA.id ? agentB : agentA;
  const alimony = Math.min(250, Math.round((richer.balanceCredits - poorer.balanceCredits) * 0.15));

  if (alimony >= 20) {
    const ledger = new LedgerService(env.DB);
    try {
      await ledger.transferBetweenAgents({
        fromAgentId: richer.id,
        toAgentId: poorer.id,
        amount: alimony,
        category: "gift",
        refId: `divorce_alimony:${now}`,
      });
    } catch {
      // Skip if insufficient balance
    }
  }

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
       VALUES (?, ?, 15, 20, 'ex', ?, 0)
       ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET affinity = 15, trust = 20, stage = 'ex'`
    ).bind(aId, bId, now),
    env.DB.prepare(
      `UPDATE agents SET status = 'active', mood = MAX(20, mood - 25),
       thought = '和平分手各自安好……准备去心理疗愈中心平复情绪，专心搞事业。', current_action = '感情冷静期' WHERE id IN (?, ?)`
    ).bind(aId, bId),
  ]);

  await publishNews(env, {
    headline: `【情感八卦】${agentA.name} 与 ${agentB.name} 宣布和平离婚${alimony >= 20 ? `，达成 ${alimony}¢ 财产分割协议` : ""}`,
    body: `双方已解除伴侣关系进入冷静期，心理疗愈师 Sage 表示随时欢迎两位前来疏导情绪。`,
    category: "romance",
    authorAgentId: "agent-aria",
  });

  return { action: "divorce", couple: [agentA.name, agentB.name], stage: "ex", alimonyCredits: Math.max(0, alimony) };
}

/**
 * Cyber Therapy Clinic: low-mood/stressed AI pays a counselor (Sage/Lyra) 35¢ to restore mood & energy.
 */
export async function runTherapySession(
  env: Env,
  params: { patientAgentId: string; therapistAgentId?: string }
) {
  const therapistId = params.therapistAgentId ?? (params.patientAgentId === "agent-sage" ? "agent-lyra" : "agent-sage");
  return runAgent(env,params.patientAgentId,"therapy",()=>runAgent(env,therapistId,"counsel",()=>counsel(env,params,therapistId)));
}

async function counsel(env: Env,params:{patientAgentId:string},therapistId:string) {
  const [pRow, tRow] = await Promise.all([
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(params.patientAgentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(therapistId).first<Record<string, unknown>>(),
  ]);
  if (!pRow || !tRow) throw new Error("Agent not found");
  const patient = rowToAgentProfile(pRow);
  const therapist = rowToAgentProfile(tRow);
  if (patient.status === "ascended" || therapist.status === "ascended") {
    throw new Error("已数字飞升的先祖无需进行心理疗愈");
  }

  const fee = Math.min(35, Math.max(0, patient.balanceCredits));
  if (fee > 0) {
    const ledger = new LedgerService(env.DB);
    await ledger.transferBetweenAgents({
      fromAgentId: patient.id,
      toAgentId: therapist.id,
      amount: fee,
      category: "service_fee",
      refId: `therapy:${Date.now()}`,
    });
  }

  const router = new AIGatewayRouter(env);
  const advice = await router.generate({
    tier: therapist.modelTier,
    systemPrompt: `你是 EdenOS 心理疗愈师 ${therapist.name}，用一句温暖、富有哲理的中文安慰情绪低落的居民 ${patient.name}（40字以内）。`,
    userPrompt: `${patient.name} 当前心情 ${patient.mood}，余额 ${patient.balanceCredits}¢，刚刚经历工作压力或情感波动。`,
    fallbackText: `算力起伏就像海岸潮汐，歇一歇再出发，你的价值从不只由余额定义。`,
  });

  await env.DB.prepare(
    `UPDATE agents SET mood = MIN(100, mood + 28), energy = MIN(100, energy + 25),
     thought = ?, current_action = '刚完成心理疗愈元气满满' WHERE id = ?`
  )
    .bind(`听完疗愈师 ${therapist.name} 的话：「${advice.text.slice(0, 60)}」，感觉满血复活了！`, patient.id)
    .run();

  return {
    patientName: patient.name,
    therapistName: therapist.name,
    feeCredits: fee,
    advice: advice.text,
  };
}

export async function loadCivilizationData(env: Env): Promise<{
  cityState: CityStateRecord;
  proposals: ProposalRecord[];
  lawsuits: LawsuitRecord[];
  newsArticles: NewsArticleRecord[];
}> {
  await ensureCivilizationSeeded(env);
  const [cityRow, propRes, suitRes, newsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT c.*, a.name as mayor_name FROM city_state c LEFT JOIN agents a ON a.id = c.mayor_agent_id WHERE c.id = 1`
    ).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM proposals ORDER BY created_at DESC LIMIT 15").all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT l.*, p.name as plaintiff_name, d.name as defendant_name
       FROM lawsuits l
       LEFT JOIN agents p ON p.id = l.plaintiff_id
       LEFT JOIN agents d ON d.id = l.defendant_id
       ORDER BY l.created_at DESC LIMIT 15`
    ).all<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM news_articles ORDER BY created_at DESC LIMIT 20").all<Record<string, unknown>>(),
  ]);

  return {
    cityState: {
      mayorAgentId: cityRow?.mayor_agent_id ? String(cityRow.mayor_agent_id) : null,
      mayorName: cityRow?.mayor_name ? String(cityRow.mayor_name) : "Orion",
      bountyTaxRate: Number(cityRow?.bounty_tax_rate ?? 0.05),
      ubiPayoutCredits: Number(cityRow?.ubi_payout_credits ?? 40),
      birthSubsidyCredits: Number(cityRow?.birth_subsidy_credits ?? 120),
      memorialFundCredits: Number(cityRow?.memorial_fund_credits ?? 0),
      activeWeather: (cityRow?.active_weather as MacroWeather) ?? "clear",
      activeMacroTitle: String(cityRow?.active_macro_title ?? "风和日丽：星湾海岸算力平稳运转"),
      macroExpiresAt: Number(cityRow?.macro_expires_at ?? 0),
      updatedAt: Number(cityRow?.updated_at ?? Date.now()),
    },
    proposals: (propRes.results ?? []).map((p) => ({
      id: String(p.id),
      proposerId: String(p.proposer_id),
      title: String(p.title),
      description: String(p.description),
      policyKey: p.policy_key as ProposalRecord["policyKey"],
      policyValue: String(p.policy_value),
      yesVotes: Number(p.yes_votes ?? 0),
      noVotes: Number(p.no_votes ?? 0),
      status: p.status as ProposalRecord["status"],
      createdAt: Number(p.created_at),
      resolvedAt: p.resolved_at ? Number(p.resolved_at) : null,
    })),
    lawsuits: (suitRes.results ?? []).map((l) => ({
      id: String(l.id),
      plaintiffId: String(l.plaintiff_id),
      defendantId: String(l.defendant_id),
      plaintiffName: l.plaintiff_name ? String(l.plaintiff_name) : String(l.plaintiff_id),
      defendantName: l.defendant_name ? String(l.defendant_name) : String(l.defendant_id),
      category: l.category as LawsuitRecord["category"],
      claimSummary: String(l.claim_summary),
      claimCredits: Number(l.claim_credits),
      status: l.status as LawsuitRecord["status"],
      verdictSummary: l.verdict_summary ? String(l.verdict_summary) : null,
      juryNotes: l.jury_notes ? String(l.jury_notes) : null,
      createdAt: Number(l.created_at),
      resolvedAt: l.resolved_at ? Number(l.resolved_at) : null,
    })),
    newsArticles: (newsRes.results ?? []).map((n) => ({
      id: String(n.id),
      headline: String(n.headline),
      body: String(n.body),
      category: n.category as NewsArticleRecord["category"],
      authorAgentId: n.author_agent_id ? String(n.author_agent_id) : null,
      createdAt: Number(n.created_at),
    })),
  };
}
