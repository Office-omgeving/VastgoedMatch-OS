import { useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  LayoutGrid,
  UserRound,
  UsersRound,
  FileInput,
  FolderInput,
  Route,
  Workflow,
  Map,
  MapPinned,
  Search,
  Eye,
  Receipt,
  ReceiptText,
  BadgeEuro,
  Settings,
  Settings2,
  LogOut,
  Activity,
  SquareActivity,
  CreditCard,
  Sun,
  Moon,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";

function SidebarNavIcon({
  icon: Icon,
  hoverIcon: HoverIcon,
}: {
  icon: LucideIcon;
  hoverIcon: LucideIcon;
}) {
  return (
    <span className="sidebar-nav-icon-wrap" aria-hidden="true">
      <Icon className="sidebar-nav-icon sidebar-nav-icon-primary h-4 w-4" strokeWidth={1.85} />
      <HoverIcon className="sidebar-nav-icon sidebar-nav-icon-secondary h-4 w-4" strokeWidth={1.85} />
    </span>
  );
}

const navItems = [
  { title: "Dashboard", icon: LayoutDashboard, hoverIcon: LayoutGrid, path: "/" },
  { title: "Partners", icon: UserRound, hoverIcon: UsersRound, path: "/partners" },
  { title: "Leads", icon: FileInput, hoverIcon: FolderInput, path: "/leads" },
  { title: "Distributie", icon: Route, hoverIcon: Workflow, path: "/distributions" },
  { title: "Dekking", icon: Map, hoverIcon: MapPinned, path: "/coverage" },
  { title: "Screening", icon: Search, hoverIcon: Eye, path: "/screening" },
  { title: "Facturatie", icon: Receipt, hoverIcon: ReceiptText, path: "/invoices" },
  { title: "Crediteringen", icon: CreditCard, hoverIcon: BadgeEuro, path: "/credits" },
  { title: "Activiteit", icon: Activity, hoverIcon: SquareActivity, path: "/activity" },
  { title: "Instellingen", icon: Settings, hoverIcon: Settings2, path: "/settings" },
];

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-3">
          <BrandLogo className="h-9 w-9" />
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-sidebar-foreground">VastgoedMatch</span>
            <span className="text-xs text-sidebar-foreground/60">OS</span>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigatie</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={location.pathname === item.path}
                    onClick={() => navigate(item.path)}
                    tooltip={item.title}
                    className="sidebar-nav-button gap-3 rounded-xl px-3 py-2.5"
                  >
                    <SidebarNavIcon icon={item.icon} hoverIcon={item.hoverIcon} />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4">
        <div className="flex flex-col gap-2">
          <p className="truncate text-xs text-sidebar-foreground/60">{user?.email}</p>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-sidebar-foreground/60 hover:text-sidebar-foreground"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <SidebarMenuButton onClick={signOut} className="flex-1">
              <LogOut className="h-4 w-4" />
              <span>Uitloggen</span>
            </SidebarMenuButton>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
