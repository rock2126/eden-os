import { ageLabel, citizenCode, matchesCitizenCode } from "../residents";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Compass,
  Dna,
  Eye,
  Home,
  Landmark,
  MapPin,
  Search,
  Sprout,
  StepForward,
  User,
  X,
} from "lucide-react";
import { BIOME_META, getProfessionMeta, WORLD_DISTRICTS, type DistrictId, type MapSectorRecord, type WorldSnapshot } from "@eden/shared";
import { apiRequest, useEdenStore } from "../store";
import { ENTERABLE_INTERIORS } from "../scene/worldPhysics";

interface CommandEntry {
  id: string;
  group: "居民" | "建筑与地标" | "快捷指令";
  title: string;
  subtitle: string;
  code?: string;
  icon: React.ReactNode;
  run: () => void;
}

/**
 * Industrial ⌘K Command & Spatial Teleport Palette:
 * Jump to any AI Resident, 3D Landmark, Built House, or Civilization Module in milliseconds.
 */
export function CommandPalette() {
  const open = useEdenStore((s) => s.commandPaletteOpen);
  const setOpen = useEdenStore((s) => s.setCommandPaletteOpen);
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const flyToPreset = useEdenStore((s) => s.flyToPreset);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setBusy = useEdenStore((s) => s.setBusy);
  const setToast = useEdenStore((s) => s.setToast);
  const returnToTitle = useEdenStore((s) => s.returnToTitle);

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const entries = useMemo<CommandEntry[]>(() => {
    const items: CommandEntry[] = [];
    const careerMap = new Map((snapshot?.careers ?? []).map((c) => [c.agentId, c]));

    // Quick Commands
    items.push(
      {
        id: "cmd-human-avatar",
        group: "快捷指令",
        title: "👤 创建 / 打开我的数字分身中枢",
        subtitle: "以人类数字分身身份加入伊甸城，与 AI 居民聊天、约会、种菜、建房与创业",
        icon: <User size={14} color="#facc15" />,
        run: () => setActiveModal("avatar"),
      },
      {
        id: "cmd-tick",
        group: "快捷指令",
        title: "推演世界一回合",
        subtitle: "立即执行自主决策、农田生长、社交与算力结算",
        icon: <StepForward size={14} color="#38bdf8" />,
        run: async () => {
          setOpen(false);
          setBusy(true, "推演世界一回合...");
          try {
            const res = await apiRequest<{ snapshot: WorldSnapshot; tick: number }>("/api/world/tick", {
              method: "POST",
            });
            setSnapshot(res.snapshot);
            setToast(`⏩ 世界推进至第 #${res.tick} 回合`, "success");
          } catch (e) {
            setToast(`推进失败: ${e instanceof Error ? e.message : String(e)}`, "error");
          } finally {
            setBusy(false);
          }
        },
      },
      {
        id: "cmd-expand",
        group: "快捷指令",
        title: "🧭 开拓生成全新地图板块",
        subtitle: "向外围程序化生成新地貌群落、建筑地标、物理物体与连通大桥",
        icon: <Compass size={14} color="#34d399" />,
        run: async () => {
          setOpen(false);
          setBusy(true, "开拓全新疆域...");
          try {
            const res = await apiRequest<{ sector: MapSectorRecord; snapshot: WorldSnapshot }>("/api/world/expand", {
              method: "POST",
              body: JSON.stringify({}),
            });
            setSnapshot(res.snapshot);
            flyToPoint(res.sector.centerX, res.sector.centerZ, res.sector.name, 20);
            setToast(`🗺️ 新地图「${res.sector.name}」已开拓落成！`, "success");
          } catch (e) {
            setToast(`开拓失败: ${e instanceof Error ? e.message : String(e)}`, "error");
          } finally {
            setBusy(false);
          }
        },
      },
      {
        id: "cmd-fps",
        group: "快捷指令",
        title: "进入第一人称街头漫步模式",
        subtitle: "WASD 自由行走 · 鼠标拖拽环顾 · 零遮挡观察 AI 生活",
        icon: <Eye size={14} color="#f472b6" />,
        run: () => {
          setOpen(false);
          setCameraMode("first_person");
        },
      },
      {
        id:"cmd-careers",group:"快捷指令",title:"职业意愿与邀请",subtitle:"自选职业、转行与委托接单",
        icon:<User size={14} color="#5eead4"/>,run:()=>setActiveModal("careers"),
      },
      {
        id: "cmd-workshop",
        group: "快捷指令",
        title: "打开城乡生活工坊",
        subtitle: "生态农庄种菜 / 手工料理 / 3D 建房 / 自由职业选择",
        icon: <Sprout size={14} color="#4ade80" />,
        run: () => setActiveModal("workshop"),
      },
      {
        id: "cmd-cityhall",
        group: "快捷指令",
        title: "打开市政议会与赛博法庭",
        subtitle: "提案立法、AI 陪审团宣判、气象操控与《Eden 晨报》",
        icon: <Landmark size={14} color="#fbbf24" />,
        run: () => setActiveModal("city_hall"),
      },
      {
        id: "cmd-family",
        group: "快捷指令",
        title: "打开家族演化谱系树",
        subtitle: "查看多代基因遗传关系",
        icon: <Dna size={14} color="#e879f9" />,
        run: () => setActiveModal("family"),
      },
      {
        id: "cmd-sociology",
        group: "快捷指令",
        title: "打开数字社会学大盘 & MCP 接入",
        subtitle: "GDP 曲线、基尼系数、AI 外包工作室与 MCP JSON-RPC",
        icon: <BarChart3 size={14} color="#2dd4bf" />,
        run: () => setActiveModal("sociology"),
      },
      {
        id: "cmd-title",
        group: "快捷指令",
        title: "返回游戏首页主菜单",
        subtitle: "切换回实时航拍首页并重新选择进入视角",
        icon: <Home size={14} color="#94a3b8" />,
        run: () => returnToTitle(),
      }
    );

    // AI & Human Residents (active living first, then hibernated, then ascended ancestors)
    const sortedAgents = [...(snapshot?.agents ?? [])].sort((a, b) => {
      const rank = (s: string) => (s === "ascended" ? 2 : s === "hibernated" ? 1 : 0);
      return rank(a.status) - rank(b.status) || b.balanceCredits - a.balanceCredits;
    });
    for (const a of sortedAgents) {
      const c = careerMap.get(a.id);
      const pm = getProfessionMeta(c?.profession,c?.service);
      const statusTag =
        a.status === "ascended"
          ? "🌌 先贤祠"
          : a.status === "hibernated"
            ? "❄️ 休眠舱"
            : a.traits.isHumanAvatar
              ? "👤 人类分身"
              : ageLabel(a);
      items.push({
        id: `agent-${a.id}`,
        group: "居民",
        code: citizenCode(a),
        title: `${a.name} · ${citizenCode(a)} · ${statusTag} · ${pm.emoji} ${pm.zhName}`,
        subtitle:
          a.status === "ascended"
            ? `已数字飞升（享年 ${a.ageYears} 岁）· 家族先祖档案`
            : `${a.balanceCredits}¢ · 心情 ${Math.round(a.mood)} · ${c?.service || a.currentAction || WORLD_DISTRICTS[a.districtId].zhName}`,
        icon: <User size={14} color={a.status === "ascended" ? "#94a3b8" : a.traits.primaryColor} />,
        run: () => {
          setOpen(false);
          selectAgent(a.id, a.status !== "ascended");
        },
      });
    }

    // Districts + Eco-Farm
    items.push({
      id: "loc-farm",
      group: "建筑与地标",
      title: "🌾 东岸生态农村 · 有机农庄",
      subtitle: "飞往东岸风车红谷仓与 9 块生态农田",
      icon: <MapPin size={14} color="#4ade80" />,
      run: () => {
        setOpen(false);
        flyToPreset("countryside");
      },
    });
    for (const id of Object.keys(WORLD_DISTRICTS) as DistrictId[]) {
      const d = WORLD_DISTRICTS[id];
      items.push({
        id: `dist-${id}`,
        group: "建筑与地标",
        title: `${d.zhName} (${d.name})`,
        subtitle: d.description,
        icon: <MapPin size={14} color={d.accent} />,
        run: () => {
          setOpen(false);
          flyToPoint(d.center.x, d.center.z, d.zhName, 14);
        },
      });
    }

    // Walkable Open-Door Interiors
    for (const room of ENTERABLE_INTERIORS) {
      items.push({
        id: `room-${room.id}`,
        group: "建筑与地标",
        title: `🚪 ${room.zhName}（可步入室内）`,
        subtitle: `飞往门口 · 第一视角可直接步入参观室内家具与灯光`,
        icon: <Home size={14} color={room.accent} />,
        run: () => {
          setOpen(false);
          useEdenStore.getState().visitRoom(room);
        },
      });
    }

    // Pioneered Procedural Frontier Map Sectors
    for (const sec of snapshot?.mapSectors ?? []) {
      const bm = BIOME_META[sec.biome] ?? BIOME_META.eco_valley;
      items.push({
        id: `sec-${sec.id}`,
        group: "建筑与地标",
        title: `${bm.emoji} ${sec.name}（新开拓地图）`,
        subtitle: `${bm.zhName} · 先驱 ${sec.pioneerName ?? "AI"} · 坐标 (${sec.centerX}, ${sec.centerZ})`,
        icon: <Compass size={14} color={bm.accent} />,
        run: () => {
          setOpen(false);
          flyToPoint(sec.centerX, sec.centerZ, sec.name, 18);
        },
      });
    }

    // Built 3D Houses
    for (const b of snapshot?.builtStructures ?? []) {
      items.push({
        id: `build-${b.id}`,
        group: "建筑与地标",
        title: `🏠 ${b.name} (${b.roomsCount}室)`,
        subtitle: `建造者 ${b.builderName ?? b.builderAgentId} · 坐标 (${b.posX}, ${b.posZ})`,
        icon: <Home size={14} color={b.accentColor} />,
        run: () => {
          setOpen(false);
          flyToPoint(b.posX, b.posZ, b.name, 9);
        },
      });
    }

    return items;
  }, [snapshot, selectAgent, flyToPoint, flyToPreset, setCameraMode, setActiveModal, setSnapshot, setBusy, setToast, setOpen, returnToTitle]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    // Keep a complete or abbreviated citizen number ahead of incidental matches in balances or coordinates.
    const codes: typeof entries = [];
    const others: typeof entries = [];
    for (const entry of entries) {
      if (entry.code && matchesCitizenCode(entry.code, q)) codes.push(entry);
      else if ([entry.title, entry.subtitle, entry.group].some(text => text.toLowerCase().includes(q))) {
        others.push(entry);
      }
    }
    return [...codes, ...others];
  }, [entries, query]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(2, 6, 23, 0.72)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "max(16px, min(10dvh, 84px))",
        paddingInline: 10,
      }}
      onClick={() => setOpen(false)}
    >
      <div
        className="hud-glass-strong animate-in"
        style={{
          width: "min(600px, calc(100vw - 20px))",
          maxHeight: "min(74dvh, calc(100dvh - 48px))",
          borderRadius: 16,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          borderColor: "rgba(56, 189, 248, 0.4)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Search size={16} color="#38bdf8" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered[0]) {
                filtered[0].run();
              }
            }}
            placeholder="搜索市民号、居民、地标或指令"
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              padding: 0,
              fontSize: 14,
              boxShadow: "none",
            }}
          />
          <span className="kbd-hint">ESC</span>
          <button
            onClick={() => setOpen(false)}
            style={{ background: "transparent", color: "#64748b", display: "grid", placeItems: "center" }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="hud-scroll" style={{ padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
          {filtered.length === 0 && (
            <div style={{ padding: 28, textAlign: "center", fontSize: 12, color: "#64748b" }}>
              未找到匹配「{query}」的居民或指令
            </div>
          )}
          {filtered.map((item) => (
            <button
              key={item.id}
              onClick={item.run}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "9px 11px",
                borderRadius: 10,
                background: "rgba(15, 23, 42, 0.55)",
                border: "1px solid rgba(255, 255, 255, 0.06)",
                textAlign: "left",
                color: "#f8fafc",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: "rgba(255,255,255,0.05)",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  {item.icon}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>{item.title}</div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "#94a3b8",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {item.subtitle}
                  </div>
                </div>
              </div>
              <span
                style={{
                  fontSize: 10,
                  color: "#64748b",
                  padding: "2px 7px",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.04)",
                  flexShrink: 0,
                }}
              >
                {item.group}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
