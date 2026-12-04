"use client";

import { useEffect, useState } from "react";
import {
  Activity, ArrowUpRight, ChevronRight, CircleAlert, Eye, FileText, GalleryVerticalEnd,
  Image, BookOpen, Layers, Menu, Moon, PanelLeftClose, PanelLeftOpen, PanelsTopLeft, RefreshCw, Square, Sun, Users
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const sections = [
  { id: "composition", label: "페이지 구성", icon: PanelsTopLeft },
  { id: "registry", label: "서비스 문구", icon: FileText },
  { id: "notes", label: "노트 지도", icon: BookOpen },
  { id: "images", label: "이미지 보관함", icon: Image },
  { id: "users", label: "유저 관리", icon: Users },
  { id: "activity", label: "활동 기록", icon: Activity }
];

function Brand() {
  return <div className="workspace-brand">
    <span className="workspace-mark"><GalleryVerticalEnd size={19} strokeWidth={2.25} /></span>
    <span className="rail-label">Control Center</span>
  </div>;
}

function Navigation({ current, onSelect }) {
  return <nav aria-label="CMS 메뉴" className="workspace-links">
    {sections.map(({ id, icon: Icon, label }) => (
      <a key={id} href={`?tab=${id}`} aria-label={label} title={label}
        aria-current={id === current ? "page" : undefined}
        onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          event.preventDefault();
          onSelect(id);
        }}>
        <Icon size={18} /><span className="rail-label">{label}</span>
      </a>
    ))}
  </nav>;
}

export function WorkspaceShell({ tab, select, dark, toggleDark, refresh, loading, stats, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const resize = () => { if (wide.matches) setMobileOpen(false); };
    wide.addEventListener("change", resize);
    return () => wide.removeEventListener("change", resize);
  }, []);
  const current = sections.find(section => section.id === tab) || sections[0];
  const selectMobile = id => { select(id); setMobileOpen(false); };
  const metrics = [
    ["페이지", stats.surface, Layers], ["카드", stats.card, Square],
    ["공개 항목", stats.visible, Eye], ["이슈", stats.down, CircleAlert]
  ];
  const statusLink = <a className="workspace-external" href="https://status.aws.shdkej.com" target="_blank" rel="noreferrer" title="공개 Status 열기" aria-label="공개 Status 열기">
    <ArrowUpRight size={18} /><span className="rail-label">공개 Status 열기</span>
  </a>;
  return <div className={cn("workspace", collapsed && "rail-collapsed")}>
    <aside className="workspace-rail">
      <Brand />
      <Navigation current={tab} onSelect={select} />
      <div className="rail-footer">{statusLink}</div>
    </aside>
    <div className="workspace-inset">
      <header className="workspace-topbar">
        <Button className="hidden lg:inline-flex" variant="ghost" size="icon" aria-expanded={!collapsed} aria-label="사이드바 전환" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild><Button className="lg:hidden" variant="ghost" size="icon" aria-label="메뉴 열기"><Menu /></Button></SheetTrigger>
          <SheetContent side="left" className="workspace-drawer" aria-describedby={undefined}>
            <SheetTitle className="sr-only">CMS 메뉴</SheetTitle>
            <Brand /><Navigation current={tab} onSelect={selectMobile} />
            <div className="rail-footer">{statusLink}</div>
          </SheetContent>
        </Sheet>
        <span className="topbar-divider" />
        <span className="text-muted-foreground">운영 CMS</span><ChevronRight size={14} className="text-muted-foreground" />
        <span className="font-medium">{current.label}</span>
        <div className="ml-auto">
          <Button variant="ghost" size="icon" aria-label="테마 전환" onClick={toggleDark}>{dark ? <Sun /> : <Moon />}</Button>
        </div>
      </header>
      <main className="workspace-main cms-main">
        <div className="workspace-heading">
          <h1>{current.label}</h1>
          {["composition","registry","activity"].includes(tab) && <Button variant="outline" size="sm" onClick={refresh} disabled={loading} aria-label="새로고침"><RefreshCw className={cn(loading && "animate-spin")} /><span className="hidden sm:inline">새로고침</span></Button>}
        </div>
        {tab === "composition" && <dl className="workspace-metrics">{metrics.map(([label, value, Icon]) =>
          <div key={label}><dt><Icon size={15} />{label}</dt><dd>{loading ? "—" : value}</dd></div>)}</dl>}
        {children}
      </main>
    </div>
  </div>;
}
