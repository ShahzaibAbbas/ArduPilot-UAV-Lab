import { Activity, Boxes, Cable, CircuitBoard, FileJson, FolderOpen, Gauge, GitCompareArrows, Grid3x3, MapPin, Play, Radio, ScanLine, ScrollText, Search, Settings2, ShieldCheck, Terminal, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LabRunbook, type WorkflowStage } from "./LabWorkspaceChrome";

export type WorkbenchTab = "inspector" | "validation" | "simulation" | "mission" | "survey" | "telemetry" | "firmware" | "trace" | "logs" | "terminal" | "performance" | "bom" | "params" | "compare" | "connections" | "files";

export const workbenchToolLabels: Record<WorkbenchTab, string> = {
  inspector: "Inspect",
  validation: "Validate",
  performance: "Performance",
  bom: "BOM",
  simulation: "SITL",
  mission: "Mission",
  survey: "Survey",
  telemetry: "Live",
  firmware: "Firmware",
  trace: "Trace",
  connections: "Ports & setup",
  files: "Workspace files",
  params: "Params",
  compare: "Compare",
  logs: "Logs",
  terminal: "Terminal"
};

interface WorkbenchTool {
  id: WorkbenchTab;
  icon: LucideIcon;
  keywords: string;
}

const groups: Array<{ label: string; items: WorkbenchTool[] }> = [
  { label: "DESIGN", items: [
    { id: "inspector", icon: Settings2, keywords: "component properties connection inspector" },
    { id: "bom", icon: FileJson, keywords: "bill of materials parts list" }
  ] },
  { label: "VERIFY", items: [
    { id: "validation", icon: ShieldCheck, keywords: "validation acceptance checks errors issues" },
    { id: "performance", icon: Gauge, keywords: "weight mass power estimates" },
    { id: "compare", icon: GitCompareArrows, keywords: "design revisions differences diff" }
  ] },
  { label: "SIMULATE & CONNECT", items: [
    { id: "simulation", icon: Play, keywords: "simulation simulator software in the loop" },
    { id: "mission", icon: MapPin, keywords: "plan route waypoints" },
    { id: "survey", icon: Grid3x3, keywords: "mapping grid coverage" },
    { id: "telemetry", icon: Radio, keywords: "telemetry MAVLink listener vehicles" },
    { id: "trace", icon: ScanLine, keywords: "MAVLink packets messages" }
  ] },
  { label: "WORKSPACE", items: [
    { id: "connections", icon: Cable, keywords: "connections UDP TCP setup GCS" },
    { id: "files", icon: FolderOpen, keywords: "projects saved designs library snapshots" },
    { id: "params", icon: ScrollText, keywords: "ArduPilot parameters configuration export" },
    { id: "firmware", icon: CircuitBoard, keywords: "build binary metadata" },
    { id: "logs", icon: Activity, keywords: "log messages history diagnostics" },
    { id: "terminal", icon: Terminal, keywords: "shell console commands" }
  ] }
];

interface WorkbenchNavigationProps {
  activeTab: WorkbenchTab | null;
  onSelect: (tab: WorkbenchTab) => void;
  onOpenLibrary: () => void;
  activeStage: WorkflowStage;
  onSelectStage: (stage: WorkflowStage) => void;
  domainProgress: string;
  connected: boolean;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function WorkbenchNavigation({ activeTab, onSelect, onOpenLibrary, activeStage, onSelectStage, domainProgress, connected, mobileOpen = false, onMobileClose }: WorkbenchNavigationProps) {
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const searchTerms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filteredGroups = groups.map((group) => ({
    ...group,
    items: group.items.filter(({ id, keywords }) => {
      const searchableText = `${group.label} ${workbenchToolLabels[id]} ${keywords}`.toLowerCase();
      return searchTerms.every((term) => searchableText.includes(term));
    })
  })).filter((group) => group.items.length > 0);
  const singleMatch = filteredGroups.length === 1 && filteredGroups[0].items.length === 1
    ? filteredGroups[0].items[0]
    : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) {
      dialog.showModal();
      mobileSearchRef.current?.focus();
    }
    if (!mobileOpen && dialog.open) dialog.close();
  }, [mobileOpen]);

  const closeMobileTools = () => {
    dialogRef.current?.close();
    onMobileClose?.();
  };

  const selectTool = (nextTab: WorkbenchTab, mobile: boolean) => {
    onSelect(nextTab);
    if (mobile) closeMobileTools();
  };

  const openLibrary = (mobile: boolean) => {
    onOpenLibrary();
    if (mobile) closeMobileTools();
  };

  const selectStage = (stage: WorkflowStage, mobile: boolean) => {
    onSelectStage(stage);
    if (mobile) closeMobileTools();
  };

  const renderTools = (mobile: boolean) => <>
    <button className="navigation-library" type="button" title="Component library" aria-label="Component library" onClick={() => openLibrary(mobile)}><Boxes size={17} aria-hidden="true" /><span>Component library</span><span aria-hidden="true">+</span></button>
    <div className="navigation-search">
      <label>
        <Search size={15} aria-hidden="true" />
        <input
          ref={mobile ? mobileSearchRef : desktopSearchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && singleMatch) {
              event.preventDefault();
              selectTool(singleMatch.id, mobile);
            }
          }}
          aria-label="Find a tool"
          placeholder="Find a tool"
          autoFocus={mobile}
        />
      </label>
      {query ? <button className="navigation-search-clear" type="button" aria-label="Clear tool search" title="Clear tool search" onClick={() => {
        setQuery("");
        (mobile ? mobileSearchRef : desktopSearchRef).current?.focus();
      }}><X size={15} aria-hidden="true" /></button> : null}
    </div>
    <nav aria-label="Workspace tools">{filteredGroups.map((group) => <section className="navigation-group" key={group.label}>
      <h2>{group.label}</h2>
      {group.items.map(({ id, icon: Icon }) => <button key={id} type="button" title={workbenchToolLabels[id]} aria-controls="workspace-inspector" aria-current={activeTab === id ? "page" : undefined} className={activeTab === id ? "active" : ""} onClick={() => selectTool(id, mobile)}>
        <Icon size={16} aria-hidden="true" /><span>{workbenchToolLabels[id]}</span>{id === "telemetry" && connected ? <i className="connection-dot" role="img" aria-label="Listener active" /> : null}
      </button>)}
    </section>)}</nav>
    {filteredGroups.length === 0 ? <p className="navigation-empty" role="status">No tools match “{query.trim()}”. Clear the search to see all tools.</p> : null}
    <details className="navigation-runbook"><summary>Mission runbook</summary><LabRunbook domainProgress={domainProgress} activeStage={activeStage} onOpenLibrary={() => openLibrary(mobile)} onSelectStage={(stage) => selectStage(stage, mobile)} /></details>
    <div className="navigation-footer"><span className={`connection-dot${connected ? "" : " inactive"}`} aria-hidden="true" /><span>Local engineering lab</span></div>
  </>;

  return <>
    <aside id="workbench-navigation" className="workbench-navigation" aria-label="Workspace navigation">
      <div className="navigation-intro"><span className="navigation-monogram"><Boxes size={20} aria-hidden="true" /></span><div><strong>Engineering workspace</strong><small>Design · verify · fly</small></div></div>
      {renderTools(false)}
    </aside>
    <dialog
      id="workbench-tool-dialog"
      ref={dialogRef}
      className="workbench-tool-dialog"
      aria-labelledby="workbench-tool-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        closeMobileTools();
      }}
    >
      <header className="mobile-tools-heading">
        <h2 id="workbench-tool-dialog-title">Workspace tools</h2>
        <button type="button" onClick={closeMobileTools}><X size={18} aria-hidden="true" /><span>Close tools</span></button>
      </header>
      <div className="mobile-tools-navigation">{renderTools(true)}</div>
    </dialog>
  </>;
}
