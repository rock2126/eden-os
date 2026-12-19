import { ResidentPortrait } from "./ResidentPortrait";
import { useState } from "react";
import { Briefcase, Car, Hammer, Home, MapPin, Sparkles, Sprout } from "lucide-react";
import {
  BUILD_STYLE_META,
  CRAFT_RECIPES,
  CROP_META,
  getProfessionMeta,
  type BuildStyle,
  type CraftItemType,
  type CropType,

  type WorldSnapshot,
} from "@eden/shared";
import { apiRequest, useEdenStore } from "../store";
import { CareerEditor } from "./CareerFields";
import { citizenCode } from "../residents";
import { ModalShell } from "./ModalShell";

type LifeTab = "farm" | "craft" | "build" | "careers";

const CROP_KEYS = Object.keys(CROP_META) as Array<Exclude<CropType, "empty">>;
const CRAFT_KEYS = Object.keys(CRAFT_RECIPES) as CraftItemType[];
const BUILD_KEYS = Object.keys(BUILD_STYLE_META) as BuildStyle[];


export function LifeWorkshopModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setToast = useEdenStore((s) => s.setToast);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);

  const openCareers = useEdenStore(s=>s.activeModal==="careers");
  const selectedAgentId=useEdenStore(s=>s.selectedAgentId);
  const [tab, setTab] = useState<LifeTab>(openCareers?"careers":"farm");
  const agents = snapshot?.agents ?? [];
  const activeAgents = agents.filter((a) => a.status !== "hibernated" && a.status !== "ascended");
  const [selectedWorkerId, setSelectedWorkerId] = useState(openCareers?selectedAgentId??"":"");
  const [selectedCrop, setSelectedCrop] = useState<Exclude<CropType, "empty">>("strawberry");
  const [selectedCraft, setSelectedCraft] = useState<CraftItemType>("ceramic_vase");
  const [craftCustomName, setCraftCustomName] = useState("");
  const [buildStyle, setBuildStyle] = useState<BuildStyle>("cozy_cabin");
  const [buildName, setBuildName] = useState("海景向日葵阳光木屋");
  const [roomsCount, setRoomsCount] = useState(3);
  const [accentColor, setAccentColor] = useState("#f59e0b");

  const farmPlots = snapshot?.farmPlots ?? [];
  const craftedItems = snapshot?.craftedItems ?? [];
  const builtStructures = snapshot?.builtStructures ?? [];
  const careers = snapshot?.careers ?? [];
  const workerId =
    selectedWorkerId && activeAgents.some((a) => a.id === selectedWorkerId)
      ? selectedWorkerId
      : myAvatarId && activeAgents.some((a) => a.id === myAvatarId)
        ? myAvatarId
        : activeAgents[0]?.id ?? "agent-nova";

  const worker=activeAgents.find(a=>a.id===workerId);
  const refresh = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const handleFarm = async (plotId: string, action: "plant" | "water" | "harvest") => {
    setBusy(true, action === "plant" ? "生态农庄播种中..." : action === "water" ? "浇水催熟中..." : "丰收采摘中...");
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
        setToast(`🌾 大丰收！采摘 ${res.cropName} 售出赚得 +${res.payoutCredits}¢！`, "success");
      } else if (action === "plant") {
        setToast(`🌱 已在农村菜地 ${plotId} 种下 ${res.cropName}（3D 农庄已实时长出嫩芽）`, "success");
      } else {
        setToast(`💧 浇水成功！${plotId} 生长至第 ${res.growthStage}/3 阶段`, "info");
      }
    } catch (e) {
      setToast(`农作失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCraft = async () => {
    setBusy(true, "工坊手工打磨中...");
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
      setToast(`🧶 手工打造完成！「${res.item.name}」（${res.item.quality} · 定价 ${res.item.priceCredits}¢）`, "success");
    } catch (e) {
      setToast(`制作失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleBuyCraft = async (itemId: string) => {
    setBusy(true, "购买手工作品...");
    try {
      const res = await apiRequest<{ name: string; priceCredits: number }>(`/api/life/craft/${itemId}/buy`, {
        method: "POST",
        body: JSON.stringify({ buyerId: "human-observer" }),
      });
      await refresh();
      setToast(`🛍️ 收藏成功！「${res.name}」已付 ${res.priceCredits}¢ 给作者！`, "success");
    } catch (e) {
      setToast(`购买失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleBuild = async () => {
    setBusy(true, "3D 建筑破土动工...");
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
        `🏗️ 竣工落成！3D 新建筑「${res.structure.name}」(${res.structure.roomsCount}室) 已建成！`,
        "success"
      );
    } catch (e) {
      setToast(`建房失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDailyEvent = async (kind: string) => {
    setBusy(true, "触发日常烟火事件...");
    try {
      const res = await apiRequest<{ label: string }>("/api/life/daily-event", {
        method: "POST",
        body: JSON.stringify({ agentId: workerId, kind }),
      });
      await refresh();
      setToast(res.label, "info");
    } catch (e) {
      setToast(`触发失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const locateIn3D = (x: number, z: number, label: string) => {
    onClose();
    flyToPoint(x, z, label, 10);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      accent="#4ade80"
      icon={<Sprout size={18} />}
      title="城乡生活工坊"
      subtitle="种植、手作、建造，或和居民聊聊他们想做的事"
      headerRight={
        <label style={{ fontSize: 11, color: "#cbd5e1", display: "flex", alignItems: "center", gap: 6, minWidth: 0, width: "100%", maxWidth: 380 }}>
          <span style={{ flexShrink: 0 }}>当前居民</span>
          <select aria-label="当前居民" value={workerId} onChange={(e) => setSelectedWorkerId(e.target.value)} style={{ fontSize: 12, minWidth: 0, flex: 1, maxWidth: "100%" }}>
            {activeAgents.map((a) => {
              const c = careers.find((x) => x.agentId === a.id);
              const pm = getProfessionMeta(c?.profession,c?.service);
              return (
                <option key={a.id} value={a.id}>
                  {pm.emoji} {a.name} · {citizenCode(a)} ({pm.zhName} Lv.{c?.level ?? 1} · {a.balanceCredits}¢)
                </option>
              );
            })}
          </select>
        </label>
      }
    >
      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => setTab("farm")} style={tabStyle(tab === "farm", "#22c55e")}>
          <Sprout size={14} /> 生态农村种菜 ({farmPlots.filter((p) => p.cropType !== "empty").length}/{farmPlots.length})
        </button>
        <button onClick={() => setTab("craft")} style={tabStyle(tab === "craft", "#fb923c")}>
          <Hammer size={14} /> 手工与料理 ({craftedItems.filter((i) => !i.sold).length} 在售)
        </button>
        <button onClick={() => setTab("build")} style={tabStyle(tab === "build", "#38bdf8")}>
          <Home size={14} /> 3D 建造房间 ({builtStructures.length} 栋)
        </button>
        <button onClick={() => setTab("careers")} style={tabStyle(tab === "careers", "#e879f9")}>
          <Briefcase size={14} /> 职业与日常
        </button>
      </div>

      {/* TAB 1: ECO-FARM */}
      {tab === "farm" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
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
                    fontSize: 11,
                    fontWeight: 700,
                    background: active ? "rgba(34,197,94,0.28)" : "rgba(15,23,42,0.75)",
                    color: active ? "#bbf7d0" : "#cbd5e1",
                    border: `1px solid ${active ? "#4ade80" : "rgba(148,163,184,0.22)"}`,
                  }}
                >
                  {m.emoji} {m.zhName} ({m.seedCost}¢ → {m.harvestValue}¢)
                </button>
              );
            })}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 240px), 1fr))", gap: 10 }}>
            {farmPlots.map((p) => {
              const cm = p.cropType !== "empty" ? CROP_META[p.cropType] : null;
              const ripe = p.cropType !== "empty" && p.growthStage >= 3;
              return (
                <div key={p.id} className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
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
                  <div style={{ display: "flex", gap: 6, justifyContent: "space-between", alignItems: "center" }}>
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
                        🌾 采摘 (+{cm?.harvestValue}¢+)
                      </button>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => handleFarm(p.id, "water")}
                        style={actionBtn("rgba(56,189,248,0.24)", "#7dd3fc")}
                      >
                        💧 浇水 (+1 阶段)
                      </button>
                    )}
                    <button
                      onClick={() => locateIn3D(p.posX, p.posZ, `农田 ${p.id}`)}
                      className="btn-soft"
                      style={{ padding: "5px 8px", fontSize: 10 }}
                    >
                      <MapPin size={11} /> 定位
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: ARTISAN CRAFT */}
      {tab === "craft" && (
        <div className="modal-two-col">
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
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
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}>
              对应职业（匠人/主厨/艺术家）制作有极高概率爆出 <strong style={{ color: "#facc15" }}>Masterwork 传世品质 (1.65x 溢价)</strong>！
            </div>
            <button disabled={busy} onClick={handleCraft} className="btn-primary">
              开始手工打磨并上架集市
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {craftedItems.map((it) => (
              <div
                key={it.id}
                className="hud-card"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}
              >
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
        <div className="modal-two-col">
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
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
            <div className="responsive-two-col">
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
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}>
              建筑设计师享 85 折造价！落成后立即在 3D 城中渲染并加入物理碰撞体积，第一视角可实地步行参观。
            </div>
            <button disabled={busy} onClick={handleBuild} className="btn-primary">
              破土动工 · 立即在 3D 城建成！
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {builtStructures.map((b) => (
              <div key={b.id} className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong style={{ color: "#f8fafc", fontSize: 13 }}>
                    {BUILD_STYLE_META[b.style]?.emoji ?? "🏠"} {b.name}
                  </strong>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 11, color: "#38bdf8" }}>
                      {b.roomsCount} 室 · 租 {b.rentCredits}¢
                    </span>
                    <button
                      onClick={() => locateIn3D(b.posX, b.posZ, b.name)}
                      className="btn-soft"
                      style={{ padding: "4px 8px", fontSize: 10 }}
                    >
                      <MapPin size={11} /> 飞往参观
                    </button>
                  </div>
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
          <div className="career-intro">
            <strong>每个居民都能选择自己的职业</strong>
            <span>分身可以自由填写职业，也能暂时放下工作。AI 居民会自己发现兴趣，也可以接受或婉拒你的邀请。</span>
          </div>
          {worker && <CareerEditor key={worker.id} agent={worker} career={careers.find(c=>c.agentId===worker.id)} onRefresh={refresh}/>}
          <div className="career-roster">
            {activeAgents.map(a=>{
              const c=careers.find(x=>x.agentId===a.id);
              const pm=getProfessionMeta(c?.profession,c?.service);
              return <button type="button" key={a.id} aria-pressed={a.id===workerId} onClick={()=>setSelectedWorkerId(a.id)}
                title={c?.motivation || pm.specialty}>
                <ResidentPortrait className="resident-portrait" person={a}/>
                <span><strong>{a.name} <span className="citizen-number">{citizenCode(a)}</span></strong>
                  <span style={{color:pm.color}}>{pm.zhName} · Lv.{c?.level??1} {c?.service?" · 接单中":""}</span></span>
              </button>;
            })}
          </div>
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#f472b6", display: "flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={14} /> 一键触发日常烟火气事件（城市 + 农村 + 敞篷跑车）
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button disabled={busy} onClick={() => handleDailyEvent("drive")} style={actionBtn("rgba(236,72,153,0.22)", "#fbcfe8")}>
                <Car size={12} /> 敞篷跑车城乡兜风
              </button>
              <button disabled={busy} onClick={() => handleDailyEvent("rural_market")} style={actionBtn("rgba(34,197,94,0.22)", "#86efac")}>
                🧺 农村早市摆摊卖菜
              </button>
              <button disabled={busy} onClick={() => handleDailyEvent("coffee_party")} style={actionBtn("rgba(251,146,60,0.22)", "#fed7aa")}>
                ☕ 小木屋手冲茶话会
              </button>
              <button disabled={busy} onClick={() => handleDailyEvent("beach_concert")} style={actionBtn("rgba(56,189,248,0.22)", "#bae6fd")}>
                🎸 海滨草坪露天音乐节
              </button>
              <button disabled={busy} onClick={() => handleDailyEvent("feed_cat")} style={actionBtn("rgba(250,204,21,0.22)", "#fef08a")}>
                🐈 街角喂赛博流浪橘猫
              </button>
            </div>
          </div>

        </div>
      )}
    </ModalShell>
  );
}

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
    border: `1px solid ${active ? accent : "rgba(148,163,184,0.24)"}`,
  };
}
