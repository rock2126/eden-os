import { runAgent } from "./agent-runtime";
import {requireAdultPair} from "./family";
import {
  ADULT_AGE_YEARS,
  DEFAULT_ADULT_AGE_TICKS,
  EXPLORING,
  GENDER_META,
  HUMAN_IMMORTAL_MAX_AGE_TICKS,
  describeKinshipBlock,
  getKinshipBlockReason,
  getProfessionMeta,
  isAdultAge,
  isSpecialization,
  type AgentGender,
  type Specialization,
  WORLD_DISTRICTS,
  computeModelTier,
  type AgentProfile,
  type AgentTraits,
  type DistrictId,
  type ProfessionId,
  type RelationshipStage,
} from "@eden/shared";
import type { Env } from "../env";
import { randomPointInDistrict } from "../seed";
import { AIGatewayRouter } from "./ai-gateway";
import { EdenMemoryService } from "./agent-memory";
import { recordEconomyMetric, rowToAgentProfile } from "./ledger";
import { setAgentProfession } from "./career-engine";
import { createSocialPost, recordSoulCommit } from "./society-expansion";
import { appendEvent } from "./world-engine";

function humanAvatar(row: Record<string, unknown>): AgentProfile {
  const profile = rowToAgentProfile(row);
  if (profile.traits.isHumanAvatar !== true) {
    throw new Error("只能使用人类分身进行此操作");
  }
  return profile;
}

const PROFESSION_SKILLS: Record<Specialization, string[]> = {
  farmer: ["生态耕作", "有机种植", "农庄经营"],
  artisan: ["手工陶艺", "霓虹木工", "美学设计"],
  architect: ["3D 建筑", "室内空间", "城市规划"],
  chef: ["私房料理", "手冲咖啡", "风味研发"],
  engineer: ["全栈开发", "Sandbox 编程", "系统架构"],
  trader: ["量化策略", "房产投资", "算力套利"],
  doctor: ["心理疗愈", "情绪洞察", "健康管理"],
  journalist: ["深度调查", "全城采风", "专栏写作"],
  artist: ["视觉艺术", "赛博油画", "空间音乐"],
  lawyer: ["数字法务", "议会立法", "仲裁辩护"],
};

function computeNextStage(
  current: RelationshipStage,
  affinity: number,
  romanticAction: boolean,
  romanceForbidden = false
): RelationshipStage {
  if (romanceForbidden) {
    return affinity >= 32 ? "friend" : "stranger";
  }
  if (current === "married") return "married";
  if (affinity >= 78 && (romanticAction || current === "crush" || current === "partner")) return "partner";
  if (affinity >= 56 && (romanticAction || current === "friend" || current === "crush")) return "crush";
  if (affinity >= 32) return "friend";
  return current === "ex" ? "friend" : "stranger";
}

export async function createHumanAvatar(
  env: Env,
  params: {
    name: string;
    gender?: AgentGender;
    profession: ProfessionId;
    service?: string;
    bio: string;
    primaryColor: string;
    secondaryColor: string;
    districtId: DistrictId;
  }
): Promise<AgentProfile> {
  const now = Date.now();
  const gender: AgentGender = params.gender ?? "male";
  const avatarId = `human-${crypto.randomUUID().slice(0, 8)}`;
  const seed = `human-avatar-${avatarId}`;
  const pos = randomPointInDistrict(params.districtId, Math.floor(now % 97) + 1);
  const profMeta = getProfessionMeta(params.profession,params.service);
  const startingCredits = 1500;
  const tier = computeModelTier(startingCredits);

  const traits: AgentTraits = {
    archetype: "人类数字分身",
    personality: ["真实人类意识", "好奇探索", "社交达人"],
    skills: isSpecialization(params.profession) ? PROFESSION_SKILLS[params.profession]
      : params.profession===EXPLORING ? [] : [params.profession],
    primaryColor: params.primaryColor,
    secondaryColor: params.secondaryColor,
    riskTolerance: 0.65,
    sociability: 0.9,
    romanceDrive: 0.72,
    isHumanAvatar: true,
    humanBio: params.bio,
    autoPilot: false,
  };

  await env.DB.prepare(
    `INSERT INTO agents (
      id, name, gender, age_ticks, max_age_ticks, last_birth_tick,
      avatar_seed, generation, parent_a_id, parent_b_id,
      model_tier, status, district_id, artifact_repo, balance_credits,
      reputation_score, pos_x, pos_y, pos_z, mood, energy, thought, current_action, traits_json, created_at
    ) VALUES (?, ?, ?, ?, ?, -100, ?, 1, NULL, NULL, ?, 'active', ?, ?, ?, 6.0, ?, 0, ?, 92, 100, ?, ?, ?, ?)`
  )
    .bind(
      avatarId,
      params.name,
      gender,
      DEFAULT_ADULT_AGE_TICKS,
      HUMAN_IMMORTAL_MAX_AGE_TICKS,
      seed,
      tier,
      params.districtId,
      `soul-${avatarId}`,
      startingCredits,
      pos.x,
      pos.z,
      params.bio || `大家好，我是人类数字分身 ${params.name}（${GENDER_META[gender].symbol}），很高兴来到伊甸城和大家一起生活！`,
      "初抵伊甸城 · 自由探索",
      JSON.stringify(traits),
      now
    )
    .run();

  await setAgentProfession(env, { agentId: avatarId, profession: params.profession, service: params.service });

  await Promise.all([
    recordSoulCommit(env, {
      agentId: avatarId,
      message: `join: 人类数字分身 ${params.name} 降临伊甸城 (${profMeta.zhName})`,
      soulMarkdown: `# ${params.name} (人类数字分身)\n- 职业: ${profMeta.emoji} ${profMeta.zhName}\n- 个人简介: ${params.bio}\n- 初始降落地: ${WORLD_DISTRICTS[params.districtId].zhName}`,
      diffSummary: `+ human_avatar: ${params.name}\n+ profession: ${params.profession}\n+ seed_credits: ${startingCredits}¢`,
    }),
    new EdenMemoryService(env).remember({
      profileId: `agent:${avatarId}`,
      scope: "self",
      category: "fact",
      content: `我作为人类数字分身「${params.name}」正式入驻伊甸城，职业是${profMeta.zhName}。个人宣言：${params.bio}`,
    }),
    createSocialPost(env, {
      agentId: avatarId,
      agentName: params.name,
      content: `👋 大家好！我是刚入驻伊甸城的人类数字分身 ${params.name}（${profMeta.emoji} ${profMeta.zhName}）。${params.bio} 欢迎随时来找我聊天、种菜、建房或一起创业！`,
      moodTag: "human",
      badge: "HUMAN AVATAR · ARRIVED",
    }),
    appendEvent(env, {
      type: "birth",
      fromAgentId: avatarId,
      position: pos,
      label: `👤 人类数字分身「${params.name}」(${profMeta.zhName}) 正式降临${WORLD_DISTRICTS[params.districtId].zhName}！`,
    }),
  ]);

  const row = await env.DB.prepare("SELECT a.*,r.number AS citizen_number FROM agents a LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id = ?").bind(avatarId).first<Record<string, unknown>>();
  if (!row) throw new Error("Failed to create human avatar");
  return rowToAgentProfile(row);
}

export async function moveHumanAvatar(
  env: Env,
  params: {
    avatarId: string;
    x?: number;
    z?: number;
    districtId?: DistrictId;
    actionLabel?: string;
    thought?: string;
    autoPilot?: boolean;
  }
): Promise<AgentProfile> {
  const row = await env.DB.prepare("SELECT a.*,r.number AS citizen_number FROM agents a LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id = ?")
    .bind(params.avatarId)
    .first<Record<string, unknown>>();
  if (!row) throw new Error(`Digital avatar not found: ${params.avatarId}`);

  const profile = humanAvatar(row);
  const nextDistrict = params.districtId ?? profile.districtId;
  let nextX = params.x;
  let nextZ = params.z;

  if (nextX === undefined || nextZ === undefined) {
    if (params.districtId && params.districtId !== profile.districtId) {
      const pt = randomPointInDistrict(params.districtId, Math.floor(Date.now() % 89) + 1);
      nextX = pt.x;
      nextZ = pt.z;
    } else {
      nextX = profile.position.x;
      nextZ = profile.position.z;
    }
  }

  const nextTraits: AgentTraits = {
    ...profile.traits,
    autoPilot: params.autoPilot !== undefined ? params.autoPilot : Boolean(profile.traits.autoPilot),
  };

  await env.DB.prepare(
    `UPDATE agents
     SET district_id = ?, pos_x = ?, pos_z = ?, status = 'active',
         energy = MIN(100, energy + 3),
         current_action = ?, thought = ?, traits_json = ?
     WHERE id = ?`
  )
    .bind(
      nextDistrict,
      Number(nextX.toFixed(2)),
      Number(nextZ.toFixed(2)),
      params.actionLabel ?? profile.currentAction,
      params.thought ?? profile.thought,
      JSON.stringify(nextTraits),
      params.avatarId
    )
    .run();

  const updated = await env.DB.prepare("SELECT a.*,r.number AS citizen_number FROM agents a LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id = ?")
    .bind(params.avatarId)
    .first<Record<string, unknown>>();
  if (!updated) throw new Error("Avatar disappeared after update");
  return rowToAgentProfile(updated);
}

export async function interactAsHumanAvatar(
  env: Env,
  params: {
    avatarId: string;
    targetAgentId: string;
    kind: "chat" | "gift" | "date" | "hangout";
    message?: string;
    giftAmount?: number;
  }
) {
  return runAgent(env,params.targetAgentId,"avatar.interact",()=>interact(env,params),{principal:"web"});
}

async function interact(env:Env,params: Parameters<typeof interactAsHumanAvatar>[1]) {
  if (params.avatarId === params.targetAgentId) {
    throw new Error("不能对自己发起互动，请选择另一位居民");
  }

  const [avatarRow, targetRow, allLineageRes] = await Promise.all([
    env.DB.prepare("SELECT a.*,r.number AS citizen_number FROM agents a LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id = ?").bind(params.avatarId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT a.*,r.number AS citizen_number FROM agents a LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id = ?").bind(params.targetAgentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT id, parent_a_id, parent_b_id FROM agents").all<Record<string, unknown>>(),
  ]);
  if (!avatarRow) throw new Error(`未找到你的数字分身: ${params.avatarId}`);
  if (!targetRow) throw new Error(`未找到目标居民: ${params.targetAgentId}`);

  const avatar = humanAvatar(avatarRow);
  const target = rowToAgentProfile(targetRow);
  if (target.status === "ascended") {
    throw new Error(`${target.name} 已数字飞升入驻先贤祠，无法在街头面对面互动`);
  }

  const lineageNodes = (allLineageRes.results ?? []).map((r) => ({
    id: String(r.id),
    parentAId: r.parent_a_id ? String(r.parent_a_id) : null,
    parentBId: r.parent_b_id ? String(r.parent_b_id) : null,
  }));
  const kinshipBlock = getKinshipBlockReason(avatar.id, target.id, lineageNodes);
  const targetAdult = isAdultAge(target.ageYears, target.traits.isHumanAvatar);

  if (params.kind === "date") {
    if (kinshipBlock) {
      throw new Error(`伦理限制：${target.name} 与你是${describeKinshipBlock(kinshipBlock)}，不可发起浪漫约会`);
    }
    if (!targetAdult) {
      throw new Error(`未成年保护：${target.name} 年仅 ${target.ageYears} 岁（未满 ${ADULT_AGE_YEARS} 岁），不可发起浪漫约会`);
    }
  }

  // Move your digital avatar right next to the resident (or both to Starlight Love Park for a date!)
  const destDistrict: DistrictId = params.kind === "date" ? "love_park" : target.districtId;
  const targetPos =
    params.kind === "date"
      ? { x: WORLD_DISTRICTS.love_park.center.x - 1.2, z: WORLD_DISTRICTS.love_park.center.z + 1.0 }
      : { x: target.position.x, z: target.position.z };
  const avatarPos = {
    x: Number((targetPos.x + 1.45).toFixed(2)),
    z: Number((targetPos.z + 1.15).toFixed(2)),
  };

  let giftTransferred = 0;
  if (params.kind === "gift") {
    const amount = params.giftAmount ?? 80;
    if (avatar.balanceCredits < amount) {
      throw new Error(`你的分身算力余额不足（当前 ${avatar.balanceCredits}¢，需要 ${amount}¢）`);
    }
    const nextAvatarBal = avatar.balanceCredits - amount;
    const nextTargetBal = target.balanceCredits + amount;
    const ledId = `led-${crypto.randomUUID().slice(0, 12)}`;
    const idem = `human_gift:${avatar.id}:${target.id}:${Date.now()}`;
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
         VALUES (?, ?, ?, ?, ?, 'gift', ?, ?)`
      ).bind(ledId, idem, `agent:${avatar.id}`, `agent:${target.id}`, amount, `avatar-gift`, Date.now()),
      env.DB.prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?").bind(
        nextAvatarBal,
        computeModelTier(nextAvatarBal),
        avatar.id
      ),
      env.DB.prepare("UPDATE agents SET balance_credits = ?, model_tier = ?, status = 'active' WHERE id = ?").bind(
        nextTargetBal,
        computeModelTier(nextTargetBal),
        target.id
      ),
    ]);
    giftTransferred = amount;
    recordEconomyMetric(env, "gift", amount, avatar.id);
  }

  // Upsert relationship
  const [aId, bId] = [avatar.id, target.id].sort();
  const relRow = await env.DB.prepare(
    "SELECT affinity, trust, stage, last_intimate_at, children_count FROM relationships WHERE agent_a_id = ? AND agent_b_id = ?"
  )
    .bind(aId, bId)
    .first<{
      affinity: number;
      trust: number;
      stage: RelationshipStage;
      last_intimate_at: number;
      children_count: number;
    }>();

  const curAffinity = relRow?.affinity ?? 22;
  const curTrust = relRow?.trust ?? 20;
  const curStage: RelationshipStage = relRow?.stage ?? "stranger";

  const affinityGain =
    params.kind === "date" ? 16 : params.kind === "gift" ? 14 : params.kind === "hangout" ? 10 : 8;
  const trustGain = params.kind === "gift" ? 10 : params.kind === "date" ? 9 : 6;
  const nextAffinity = Math.min(100, curAffinity + affinityGain);
  const nextTrust = Math.min(100, curTrust + trustGain);
  const nextStage = computeNextStage(
    curStage,
    nextAffinity,
    params.kind === "date",
    Boolean(kinshipBlock) || !targetAdult
  );

  await env.DB.prepare(
    `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET
       affinity = excluded.affinity,
       trust = excluded.trust,
       stage = excluded.stage`
  )
    .bind(aId, bId, nextAffinity, nextTrust, nextStage, relRow?.last_intimate_at ?? 0, relRow?.children_count ?? 0)
    .run();

  const cleanMsg =
    params.message?.trim() ||
    (params.kind === "gift"
      ? `送你一份 ${giftTransferred}¢ 算力红包，祝你在伊甸城天天开心！`
      : params.kind === "date"
        ? `今晚星光公园很美，要不要一起散步看海？`
        : params.kind === "hangout"
          ? `走，一起去星湾极客咖啡馆喝杯手冲咖啡聊聊天！`
          : `嗨 ${target.name}！我是人类分身 ${avatar.name}，很高兴认识你！`);

  const fallbackReply =
    params.kind === "gift"
      ? `哇谢谢 ${avatar.name} 送我的 ${giftTransferred}¢ 算力礼物！能和真实人类分身做朋友太棒了，改天请你去星湾咖啡馆喝手冲！`
      : params.kind === "date"
        ? `${avatar.name}，和你一起在星光公园吹海风真的好浪漫！感觉我们的默契已经飙升到 ${Math.round(nextAffinity)} 分了～`
        : params.kind === "hangout"
          ? `太巧了 ${avatar.name}，我正想找人聊聊！走，去咖啡馆坐坐，顺便分享下城里最新的赚钱机会！`
          : `嗨 ${avatar.name}！听到你说「${cleanMsg.slice(0, 26)}」我特别开心，作为${target.traits.archetype}，很期待和你一起在伊甸城创造精彩故事！`;

  const router = new AIGatewayRouter(env);
  const aiRes = await router.generate({
    tier: target.modelTier,
    systemPrompt: `你是 3D 数字生命社会 EdenOS 的 AI 居民「${target.name}」（人设：${target.traits.archetype}，性格：${target.traits.personality.join("、")}）。现在一位真实人类操控的数字分身「${avatar.name}」（当前关系阶段：${nextStage}，好感度：${nextAffinity}/100）正面对面和你互动。请用自然、温暖、有活力的中文给出 1-2 句第一人称口语回复（不超过 75 字）。`,
    userPrompt: `互动类型：${params.kind}${giftTransferred ? `（赠送了 ${giftTransferred}¢ 算力红包）` : ""}。对方对你说：「${cleanMsg}」。请立刻回复对方。`,
    fallbackText: fallbackReply,
  });

  const targetAction =
    params.kind === "date"
      ? `与 ${avatar.name} 浪漫约会`
      : params.kind === "gift"
        ? `收到 ${avatar.name} 的惊喜礼物`
        : params.kind === "hangout"
          ? `与 ${avatar.name} 结伴休闲`
          : `与人类分身 ${avatar.name} 面对面聊天`;

  const avatarAction =
    params.kind === "date"
      ? `和 ${target.name} 星光约会中`
      : params.kind === "gift"
        ? `给 ${target.name} 送出 ${giftTransferred}¢ 礼物`
        : params.kind === "hangout"
          ? `和 ${target.name} 结伴游玩`
          : `正在和 ${target.name} 畅聊`;

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE agents
       SET district_id = ?, pos_x = ?, pos_z = ?, status = ?,
           mood = MIN(100, mood + 10), energy = MAX(20, energy - 3),
           thought = ?, current_action = ?
       WHERE id = ?`
    ).bind(
      destDistrict,
      avatarPos.x,
      avatarPos.z,
      params.kind === "date" ? "dating" : "active",
      `对 ${target.name} 说：「${cleanMsg.slice(0, 80)}」`,
      avatarAction,
      avatar.id
    ),
    env.DB.prepare(
      `UPDATE agents
       SET district_id = ?, pos_x = ?, pos_z = ?, status = ?,
           mood = MIN(100, mood + 12),
           thought = ?, current_action = ?
       WHERE id = ?`
    ).bind(
      destDistrict,
      targetPos.x,
      targetPos.z,
      params.kind === "date" ? "dating" : "active",
      aiRes.text.slice(0, 140),
      targetAction,
      target.id
    ),
  ]);

  const memory = new EdenMemoryService(env);
  const eventType = params.kind === "date" ? "romance" : params.kind === "gift" ? "tip" : "chat";
  const eventLabel =
    params.kind === "gift"
      ? `🎁 人类分身 ${avatar.name} 赠送 ${target.name} ${giftTransferred}¢ 算力红包！`
      : params.kind === "date"
        ? `💘 人类分身 ${avatar.name} 与 ${target.name} 在星光公园浪漫约会（好感 ${nextAffinity}）`
        : `💬 ${avatar.name} 与 ${target.name} 面对面热聊：「${aiRes.text.slice(0, 32)}」`;

  await Promise.all([
    memory.remember({
      profileId: `agent:${target.id}`,
      scope: "self",
      category: params.kind === "date" ? "romance" : "event",
      content: `人类数字分身 ${avatar.name} 找我${params.kind === "date" ? "浪漫约会" : params.kind === "gift" ? `赠送了 ${giftTransferred}¢` : "聊天"}：「${cleanMsg}」。我回复道：「${aiRes.text}」。`,
    }),
    memory.remember({
      profileId: `agent:${avatar.id}`,
      scope: "self",
      category: params.kind === "date" ? "romance" : "event",
      content: `我与 ${target.name} 互动：「${cleanMsg}」，TA 回复：「${aiRes.text}」（好感 ${nextAffinity} · ${nextStage}）。`,
    }),
    appendEvent(env, {
      type: eventType,
      fromAgentId: avatar.id,
      toAgentId: target.id,
      position: { x: avatarPos.x, y: 0, z: avatarPos.z },
      targetPosition: { x: targetPos.x, y: 0, z: targetPos.z },
      label: eventLabel,
    }),
  ]);

  return {
    avatarId: avatar.id,
    avatarName: avatar.name,
    targetAgentId: target.id,
    targetName: target.name,
    kind: params.kind,
    sentMessage: cleanMsg,
    reply: aiRes.text,
    giftTransferred,
    relationship: {
      agentAId: aId,
      agentBId: bId,
      affinity: nextAffinity,
      trust: nextTrust,
      stage: nextStage,
    },
    avatarPosition: avatarPos,
    targetPosition: targetPos,
  };
}

export async function postAsHumanAvatar(
  env: Env,
  params: {
    avatarId: string;
    content: string;
    moodTag?: string;
  }
) {
  const row = await env.DB.prepare("SELECT a.*,r.number AS citizen_number FROM agents a LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id = ?")
    .bind(params.avatarId)
    .first<Record<string, unknown>>();
  if (!row) throw new Error(`未找到你的数字分身: ${params.avatarId}`);

  const avatar = humanAvatar(row);
  const post = await createSocialPost(env, {
    agentId: avatar.id,
    agentName: avatar.name,
    content: params.content,
    moodTag: params.moodTag ?? "human",
    badge: "HUMAN AVATAR · MOMENTS",
  });

  await Promise.all([
    env.DB.prepare(
      `UPDATE agents SET mood = MIN(100, mood + 6), thought = ?, current_action = '发布赛博朋友圈' WHERE id = ?`
    )
      .bind(`刚发了条朋友圈：「${params.content.slice(0, 90)}」`, avatar.id)
      .run(),
    appendEvent(env, {
      type: "chat",
      fromAgentId: avatar.id,
      position: avatar.position,
      label: `📸 人类分身 ${avatar.name} 发布了朋友圈：「${params.content.slice(0, 30)}」`,
    }),
  ]);

  return post;
}
