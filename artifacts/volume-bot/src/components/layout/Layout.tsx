import { Link, useLocation } from "wouter";
import { useGetBotStatus, getGetBotStatusQueryKey } from "@workspace/api-client-react";
import { Activity, LayoutDashboard, Coins, Wallet, Settings, ListOrdered, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tokens", label: "Tokens", icon: Coins },
  { href: "/wallets", label: "Wallets", icon: Wallet },
  { href: "/config", label: "Config", icon: Settings },
  { href: "/transactions", label: "Transactions", icon: ListOrdered },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: status } = useGetBotStatus({ query: { refetchInterval: 3000, queryKey: getGetBotStatusQueryKey() } });

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground selection:bg-primary/30">
      <aside className="w-64 border-r border-border bg-sidebar flex flex-col">
        <div className="h-16 flex items-center px-6 border-b border-border">
          <div className="flex items-center gap-2 text-primary font-mono font-bold tracking-tight">
            <Activity className="h-5 w-5" />
            <span>LADYCHAIN<span className="text-foreground">_VOL</span></span>
          </div>
        </div>
        <nav className="flex-1 py-6 px-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-widest">System Status</span>
            <div className="flex items-center gap-2">
              <div className={cn("h-2 w-2 rounded-full", status?.running ? "bg-primary animate-pulse" : "bg-destructive")} />
              <span className="text-xs font-mono text-foreground">{status?.running ? "ONLINE" : "OFFLINE"}</span>
            </div>
          </div>
        </div>
      </aside>
      
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border flex items-center px-8 justify-between bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <span className="font-mono text-sm text-muted-foreground">/ {location.split('/')[1] || 'dashboard'}</span>
          </div>
          {status?.errorMessage && (
            <Badge variant="destructive" className="flex items-center gap-1 font-mono">
              <ShieldAlert className="h-3 w-3" />
              {status.errorMessage}
            </Badge>
          )}
        </header>
        <div className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-6xl mx-auto space-y-6">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
