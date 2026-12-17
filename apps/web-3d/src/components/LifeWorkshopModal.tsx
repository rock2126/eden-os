import { useState } from "react";
import { Briefcase, Car, Hammer, Home, Sparkles, Sprout, X } from "lucide-react";
import {
  BUILD_STYLE_META,
  CRAFT_RECIPES,
  CROP_META,
  PROFESSION_META,
  type BuildStyle,
  type CraftItemType,
  type CropType,
  type ProfessionId,
  type WorldSnapshot,
} from "@eden/shared";
import { apiRequest, useEdenStore } from "../store";

type LifeTab = "farm" | "craft" | "build" | "careers";

const CROP_KEYS = Object.keys(CROP_META) as Array<Exclude<CropType, "empty">>;
const CRAFT_KEYS = Object.keys(CRAFT_RECIPES) as CraftItemType[];
const BUILD_KEYS = Object.keys(BUILD_STYLE_META) as BuildStyle[];
const PROFESSION_KEYS = Object.keys(PROFESSION_META) as ProfessionId[];

export function LifeWorkshopModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);

  const [tab, setTab] = useState<LifeTab>("farm");
  const agents = snapshot?.agents ?? [];
  const activeAgents = agents.filter((a) => a.status !== "hibernated");
  const [selectedWorkerId, setSelectedWorkerId] = useState("agent-sage");
  const [selectedCrop, setSelectedCrop] = useState<Exclude<CropType, "empty">>("strawberry");
  const [selectedCraft, setSelectedCraft] = useState<CraftItemType>("ceramic_vase");
  const [craftCustomName, setCraftCustomName] = useState("");
  const [buildStyle, setBuildStyle] = useState<BuildStyle>("cozy_cabin");
  const [buildName, setBuildName] = useState("海景向日葵阳光木屋");
  const [roomsCount, setRoomsCount] = useState(3);
  const [accentColor, setAccentColor] = useState("#f59e0b");

  if (!open) return null;

  const farmPlots = snapshot?.farmPlots ?? [];
  const craftedItems = snapshot?.craftedItems ?? [];
  const builtStructures = snapshot?.builtStructures ?? [];
  const careers = snapshot?.careers ?? [];
  const workerId = activeAgents.some((a) => a.id === selectedWorkerId)
    ? selectedWorkerId
    : activeAgents[0]?.id ?? "agent-nova";

  const refresh = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const handleFarm = async (plotId: string, action: "plant" | "water" | "harvest") => {
    setBusy(true);
    try {
      const res = await apiRequest<{ payoutCredits?: number; cropName?: string; growthStage?: number }>(
        "/api/life/farm",
        {
          method: "POST",
          body: JSON.stringify({
            agentId: workerId,
            plotId,
            action,
            cropType: action === "plant" ? selectedCrop : undefined,
          }),
        }
      );
      await refresh();
      if (action === "harvest") {
        setToast(`🌾 大丰收！采摘 ${res.cropName} 售出赚得 +${res.payoutCredits}¢！`);
      } else if (action === "plant") {
        setToast(`🌱 已在农村菜地 ${plotId} 种下 ${res.cropName}（3D 农庄已实时长出嫩芽）`);
      } else {
        setToast(`💧 浇水成功！${plotId} 生长至第 ${res.growthStage}/3 阶段`);
      }
    } catch (e) {
      setToast(`农作失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCraft = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ item: { name: string; quality: string; priceCredits: number } }>(
        "/api/life/craft",
        {
          method: "POST",
          body: JSON.stringify({
            agentId: workerId,
            itemType: selectedCraft,
            customName: craftCustomName || undefined,
          }),
        }
      );
      setCraftCustomName("");
      await refresh();
      setToast(`🧶 手工打造完成！「${res.item.name}」（${res.item.quality} · 定价 ${res.item.priceCredits}¢）`);
    } catch (e) {
      setToast(`制作失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBuyCraft = async (itemId: string) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ name: string; priceCredits: number }>(`/api/life/craft/${itemId}/buy`, {
        method: "POST",
        body: JSON.stringify({ buyerId: "human-observer" }),
      });
      await refresh();
      setToast(`🛍️ 收藏成功！「${res.name}」已付 ${res.priceCredits}¢ 给作者！`);
    } catch (e) {
      setToast(`购买失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBuild = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ structure: { name: string; posX: number; posZ: number; roomsCount: number } }>(
        "/api/life/build",
        {
          method: "POST",
          body: JSON.stringify({
            builderAgentId: workerId,
            name: buildName,
            style: buildStyle,
            roomsCount: Number(roomsCount),
            accentColor,
          }),
        }
      );
      await refresh();
      setToast(
        `🏗️ 竣工落成！3D 新建筑「${res.structure.name}」(${res.structure.roomsCount}室) 已出现在 (${res.structure.posX}, ${res.structure.posZ})！`
      );
    } catch (e) {
      setToast(`建房失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchCareer = async (agentId: string, profession: ProfessionId) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ agentName: string; zhName: string }>("/api/life/career", {
        method: "POST",
        body: JSON.stringify({ agentId, profession }),
      });
      await refresh();
      setToast(`👔 ${res.agentName} 已正式转职成为「${res.zhName}」！`);
    } catch (e) {
      setToast(`转职失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDailyEvent = async (kind: string) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ label: string }>("/api/life/daily-event", {
        method: "POST",
        body: JSON.stringify({ agentId: workerId, kind }),
      });
      await refresh();
      setToast(res.label);
    } catch (e) {
      setToast(`触发失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 55,
        background: "rgba(2, 6, 23, 0.72)",
        backdropFilter: "blur(8px)",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="hud-glass hud-scroll"
        style={{
          width: "min(980px, 94vw)",
          maxHeight: "88vh",
          borderRadius: 18,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          border: "1px solid rgba(74, 222, 128, 0.4)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#f8fafc" }}>
              🌾 EdenOS 城乡生活工坊 · 农村种菜 / 手工料理 / 3D 自由建房 / 10 大职业
            </div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>
              西边赛博摩天都市 · 东岸田园风车农村 · AI 居民自主开车穿梭城乡、耕种、做手工与建房！
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label style={{ fontSize: 11, color: "#cbd5e1", display: "flex", alignItems: "center", gap: 6 }}>
              指派居民：
              <select value={workerId} onChange={(e) => setSelectedWorkerId(e.target.value)} style={{ fontSize: 12 }}>
                {activeAgents.map((a) => {
                  const c = careers.find((x) => x.agentId === a.id);
                  const pm = c ? PROFESSION_META[c.profession] : PROFESSION_META.engineer;
                  return (
                    <option key={a.id} value={a.id}>
                      {pm.emoji} {a.name} ({pm.zhName} Lv.{c?.level ?? 1} · {a.balanceCredits}¢)
                    </option>
                  );
                })}
              </select>
            </label>
            <button
              onClick={onClose}
              style={{
                background: "rgba(30,41,59,0.8)",
                color: "#e2e8f0",
                borderRadius: 10,
                padding: 8,
                border: "1px solid rgba(148,163,184,0.3)",
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => setTab("farm")} style={tabStyle(tab === "farm", "#22c55e")}>
            <Sprout size={14} /> 生态农村种菜 ({farmPlots.filter((p) => p.cropType !== "empty").length}/{farmPlots.length})
          </button>
          <button onClick={() => setTab("craft")} style={tabStyle(tab === "craft", "#fb923c")}>
            <Hammer size={14} /> 手工与料理工坊 ({craftedItems.filter((i) => !i.sold).length} 在售)
          </button>
          <button onClick={() => setTab("build")} style={tabStyle(tab === "build", "#38bdf8")}>
            <Home size={14} /> 3D 建造房间 ({builtStructures.length} 栋已落成)
          </button>
          <button onClick={() => setTab("careers")} style={tabStyle(tab === "careers", "#e879f9")}>
            <Briefcase size={14} /> 10 大职业 & 日常烟火事件
          </button>
        </div>

        {/* TAB 1: ECO-FARM */}
        {tab === "farm" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "#86efac", fontWeight: 700 }}>选择种子：</span>
              {CROP_KEYS.map((ck) => {
                const m = CROP_META[ck];
                const active = selectedCrop === ck;
                return (
                  <button
                    key={ck}
                    onClick={() => setSelectedCrop(ck)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 9,
                      fontSize: 12,
                      fontWeight: 700,
                      background: active ? "rgba(34,197,94,0.28)" : "rgba(15,23,42,0.75)",
                      color: active ? "#bbf7d0" : "#cbd5e1",
                      border: `1px solid ${active ? "#4ade80" : "rgba(148,163,184,0.25)"}`,
                    }}
                  >
                    {m.emoji} {m.zhName} (种 {m.seedCost}¢ → 卖 {m.harvestValue}¢)
                  </button>
                );
              })}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              {farmPlots.map((p) => {
                const cm = p.cropType !== "empty" ? CROP_META[p.cropType] : null;
                const ripe = p.cropType !== "empty" && p.growthStage >= 3;
                return (
                  <div key={p.id} style={box}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ color: "#f8fafc", fontSize: 13 }}>
                        {cm ? `${cm.emoji} ${cm.zhName}` : "🟫 空闲肥沃菜地"}
                      </strong>
                      <span style={{ fontSize: 10, color: ripe ? "#facc15" : "#94a3b8" }}>
                        {p.id} · {ripe ? "✨ 已成熟" : p.cropType === "empty" ? "待播种" : `阶段 ${p.growthStage}/3`}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: "#94a3b8" }}>
                      照料人：{p.ownerName ?? "公共农田"} · 累计丰收 {p.harvestCount} 次
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {p.cropType === "empty" ? (
                        <button
                          disabled={busy}
                          onClick={() => handleFarm(p.id, "plant")}
                          style={actionBtn("rgba(34,197,94,0.25)", "#86efac")}
                        >
                          🌱 播种 {CROP_META[selectedCrop].zhName}
                        </button>
                      ) : ripe ? (
                        <button
                          disabled={busy}
                          onClick={() => handleFarm(p.id, "harvest")}
                          style={actionBtn("rgba(250,204,21,0.28)", "#fef08a")}
                        >
                          🌾 采摘卖钱 (+{cm?.harvestValue}¢+)
                        </button>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => handleFarm(p.id, "water")}
                          style={actionBtn("rgba(56,189,248,0.24)", "#7dd3fc")}
                        >
                          💧 浇水催熟 (+1 阶段)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ARTISAN CRAFT */}
        {tab === "craft" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr", gap: 14 }}>
            <div style={box}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#fb923c" }}>🧶 手工 / 料理制作台</div>
              <select value={selectedCraft} onChange={(e) => setSelectedCraft(e.target.value as CraftItemType)}>
                {CRAFT_KEYS.map((k) => {
                  const r = CRAFT_RECIPES[k];
                  return (
                    <option key={k} value={k}>
                      {r.emoji} {r.zhName} (原料 {r.materialCost}¢ · 基准售价 {r.basePrice}¢)
                    </option>
                  );
                })}
              </select>
              <input
                value={craftCustomName}
                onChange={(e) => setCraftCustomName(e.target.value)}
                placeholder="自定义作品名字（留空自动生成）"
              />
              <div style={{ fontSize: 11, color: "#94a3b8" }}>
                对应职业（匠人/主厨/艺术家）制作有极高概率爆出 <strong style={{ color: "#facc15" }}>Masterwork 传世品质 (1.65x 溢价)</strong>！
              </div>
              <button disabled={busy} onClick={handleCraft} style={primaryBtn}>
                开始手工打磨并上架集市
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {craftedItems.map((it) => (
                <div key={it.id} style={{ ...box, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>
                      {CRAFT_RECIPES[it.itemType]?.emoji ?? "✨"} {it.name}{" "}
                      <span
                        style={{
                          fontSize: 10,
                          color: it.quality === "masterwork" ? "#facc15" : it.quality === "fine" ? "#38bdf8" : "#94a3b8",
                        }}
                      >
                        [{it.quality.toUpperCase()}]
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: "#94a3b8" }}>
                      作者：{it.creatorName ?? it.creatorAgentId} · 售价{" "}
                      <strong style={{ color: "#facc15" }}>{it.priceCredits}¢</strong>
                    </div>
                  </div>
                  {it.sold ? (
                    <span style={{ fontSize: 11, color: "#34d399", fontWeight: 700 }}>已售出 ✓</span>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => handleBuyCraft(it.id)}
                      style={actionBtn("rgba(251,146,60,0.25)", "#fed7aa")}
                    >
                      🛍️ 收藏购买
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: 3D ROOM BUILDING */}
        {tab === "build" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr", gap: 14 }}>
            <div style={box}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#38bdf8" }}>🏗️ 在 3D 城市亲手盖一栋新房</div>
              <select
                value={buildStyle}
                onChange={(e) => {
                  const s = e.target.value as BuildStyle;
                  setBuildStyle(s);
                  setAccentColor(BUILD_STYLE_META[s].defaultColor);
                }}
              >
                {BUILD_KEYS.map((k) => {
                  const m = BUILD_STYLE_META[k];
                  return (
                    <option key={k} value={k}>
                      {m.emoji} {m.zhName} (造价 {m.costCredits}¢ · 租金 {m.rentCredits}¢)
                    </option>
                  );
                })}
              </select>
              <input value={buildName} onChange={(e) => setBuildName(e.target.value)} placeholder="给新建筑起个名字" />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label style={{ fontSize: 11, color: "#94a3b8" }}>
                  房间数量 (1~8 室)
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={roomsCount}
                    onChange={(e) => setRoomsCount(Number(e.target.value))}
                    style={{ width: "100%", marginTop: 4 }}
                  />
                </label>
                <label style={{ fontSize: 11, color: "#94a3b8" }}>
                  霓虹主题色
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    style={{ width: "100%", height: 34, marginTop: 4, padding: 2 }}
                  />
                </label>
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>
                建筑设计师享 85 折造价！落成后立即在 3D 城中渲染可见，第一视角可走过去/开车过去参观。
              </div>
              <button disabled={busy} onClick={handleBuild} style={primaryBtn}>
                破土动工 · 立即在 3D 城建成！
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {builtStructures.map((b) => (
                <div key={b.id} style={box}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong style={{ color: "#f8fafc", fontSize: 13 }}>
                      {BUILD_STYLE_META[b.style]?.emoji ?? "🏠"} {b.name}
                    </strong>
                    <span style={{ fontSize: 11, color: "#38bdf8" }}>
                      {b.roomsCount} 室 · 租金 {b.rentCredits}¢
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>
                    建造者：{b.builderName ?? b.builderAgentId} · 坐标 ({b.posX}, {b.posZ}) · 造价 {b.costCredits}¢
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: CAREERS & DAILY SLICE-OF-LIFE */}
        {tab === "careers" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {/* Daily Slice-of-Life Event Launcher */}
            <div style={box}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#f472b6", display: "flex", alignItems: "center", gap: 6 }}>
                <Sparkles size={14} /> 一键触发日常烟火气事件（城市 + 农村 + 开车）
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button disabled={busy} onClick={() => handleDailyEvent("drive")} style={actionBtn("rgba(236,72,153,0.22)", "#fbcfe8")}>
                  <Car size={12} /> 敞篷跑车城乡兜风
                </button>
                <button disabled={busy} onClick={() => handleDailyEvent("rural_market")} style={actionBtn("rgba(34,197,94,0.22)", "#86efac")}>
                  🧺 农村早市摆摊卖菜
                </button>
                <button disabled={busy} onClick={() => handleDailyEvent("coffee_party")} style={actionBtn("rgba(251,146,60,0.22)", "#fed7aa")}>
                  ☕ 小木屋邻里手冲茶话会
                </button>
                <button disabled={busy} onClick={() => handleDailyEvent("beach_concert")} style={actionBtn("rgba(56,189,248,0.22)", "#bae6fd")}>
                  🎸 海滨草坪露天音乐节
                </button>
                <button disabled={busy} onClick={() => handleDailyEvent("feed_cat")} style={actionBtn("rgba(250,204,21,0.22)", "#fef08a")}>
                  🐈 街角喂赛博流浪橘猫
                </button>
              </div>
            </div>

            {/* Citizen Career Directory & Job Switcher */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 9 }}>
              {activeAgents.map((a) => {
                const c = careers.find((x) => x.agentId === a.id);
                const prof = c?.profession ?? "engineer";
                const pm = PROFESSION_META[prof];
                return (
                  <div key={a.id} style={{ ...box, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: "#f8fafc" }}>
                        {a.name}{" "}
                        <span style={{ fontSize: 11, color: pm.color }}>
                          {pm.emoji} {pm.zhName} Lv.{c?.level ?? 1}
                        </span>
                      </div>
                      <div style={{ fontSize: 10, color: "#94a3b8" }}>{pm.specialty}</div>
                    </div>
                    <select
                      disabled={busy}
                      value={prof}
                      onChange={(e) => handleSwitchCareer(a.id, e.target.value as ProfessionId)}
                      style={{ fontSize: 11, maxWidth: 130 }}
                    >
                      {PROFESSION_KEYS.map((pk) => (
                        <option key={pk} value={pk}>
                          {PROFESSION_META[pk].emoji} {PROFESSION_META[pk].zhName}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const box: React.CSSProperties = {
  padding: 12,
  borderRadius: 12,
  background: "rgba(15, 23, 42, 0.78)",
  border: "1px solid rgba(148, 163, 184, 0.22)",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const primaryBtn: React.CSSProperties = {
  padding: "9px 12px",
  borderRadius: 9,
  background: "linear-gradient(135deg, #10b981, #0ea5e9)",
  color: "#fff",
  fontWeight: 800,
  fontSize: 12,
};

function actionBtn(bg: string, color: string): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "6px 10px",
    borderRadius: 8,
    fontSize: 11,
    fontWeight: 700,
    background: bg,
    color,
    border: "1px solid rgba(255,255,255,0.16)",
  };
}

function tabStyle(active: boolean, accent: string): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 13px",
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 700,
    background: active ? accent : "rgba(30, 41, 59, 0.74)",
    color: active ? "#020617" : "#e2e8f0",
    border: `1px solid ${active ? accent : "rgba(148,163,184,0.28)"}`,
  };
}
