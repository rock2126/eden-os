import { useEffect, useRef } from "react";
import {
  Activity, BarChart3, Briefcase, ChevronRight, ClipboardList, Dna, Landmark,
  Sprout, TrendingUp, X,
} from "lucide-react";
import { useEdenStore } from "../store";
import "./task-menu.css";

const tasks = [
  { tab: "events", label: "动态社交", icon: Activity, color: "#38bdf8" },
  { tab: "bounties", label: "悬赏集市", icon: Briefcase, color: "#facc15" },
  { tab: "vc", label: "风投房产", icon: TrendingUp, color: "#34d399" },
  { modal: "workshop", label: "城乡工坊", icon: Sprout, color: "#4ade80" },
  { modal: "city_hall", label: "市政法庭", icon: Landmark, color: "#fbbf24" },
  { modal: "family", label: "家族谱系", icon: Dna, color: "#f472b6" },
  { modal: "sociology", label: "社会大盘", icon: BarChart3, color: "#2dd4bf" },
] as const;

export function TaskMenu() {
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const open = useEdenStore((s) => s.activeModal === "tasks");
  const setModal = useEdenStore((s) => s.setActiveModal);
  const setTab = useEdenStore((s) => s.setLeftTab);
  const leftTab = useEdenStore((s) => s.leftDrawerOpen ? s.leftTab : null);
  const bounties = useEdenStore((s) => s.snapshot?.stats.openBounties ?? 0);
  const civic = useEdenStore((s) =>
    (s.snapshot?.proposals ?? []).filter((p) => p.status === "open").length +
    (s.snapshot?.lawsuits ?? []).filter((l) => l.status === "open").length
  );
  const pending = bounties + civic;
  const activeTab = leftTab === "moments" ? "events" : leftTab === "market" ? "bounties" : leftTab;

  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setModal(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open, setModal]);

  function close() {
    setModal(null);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <nav className="task-menu" aria-label="任务导航" ref={root}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}>
      <button className="task-trigger" type="button" ref={trigger} aria-label="任务"
        title={pending ? `任务 · ${pending} 项待办` : "任务"}
        aria-controls={open ? "task-list" : undefined} aria-expanded={open}
        onClick={() => open ? close() : setModal("tasks")}>
        <ClipboardList size={18} />
        <span>任务</span>
        {pending > 0 && <span className="task-badge">{pending}</span>}
      </button>
      {open && (
        <div className="task-panel hud-scroll" id="task-list">
          <header>
            <h2>任务</h2>
            <button type="button" aria-label="收起任务" title="收起任务 (Esc)" onClick={close}><X size={16} /></button>
          </header>
          {tasks.map((task) => {
            const Icon = task.icon;
            const id = "tab" in task ? task.tab : task.modal;
            const count = id === "bounties" ? bounties : id === "city_hall" ? civic : 0;
            return (
              <button type="button" key={id} className="task-link"
                aria-current={activeTab === id ? "page" : undefined}
                onClick={() => {
                  if ("tab" in task) {
                    close();
                    setTab(task.tab);
                  } else {
                    setModal(task.modal);
                  }
                }}>
                <Icon size={18} color={task.color} />
                <span>{task.label}</span>
                {count > 0 && <span className={id === "bounties" ? "task-badge bounty" : "task-badge"}>{count}</span>}
                <ChevronRight size={15} />
              </button>
            );
          })}
        </div>
      )}
    </nav>
  );
}
