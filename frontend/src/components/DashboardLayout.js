import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTrigger } from "./ui/sheet";
import { ScrollArea } from "./ui/scroll-area";
import { cn } from "@/lib/utils";
import { 
  Menu, 
  X, 
  ChevronLeft, 
  ChevronRight,
  LayoutDashboard,
  Users,
  AlertTriangle,
  MessageSquare,
  Calendar,
  FileText,
  Award,
  BarChart3,
  ClipboardList,
  Clock,
  UserCircle,
  LogOut,
  RefreshCw
} from "lucide-react";

// Menu items configuration
const getMenuItems = (role) => {
  const adminItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "users", label: "Users", icon: Users },
    { id: "errors", label: "Errors", icon: AlertTriangle },
    { id: "private", label: "Private Messages", icon: MessageSquare },
    { id: "roaster", label: "Roaster", icon: Calendar },
    { id: "requests", label: "Requests", icon: FileText },
    { id: "achievements", label: "Awards", icon: Award },
    { id: "performance", label: "Performance", icon: BarChart3 },
  ];

  const employeeItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "tasks", label: "My Tasks", icon: ClipboardList },
    { id: "private", label: "Private Messages", icon: MessageSquare },
    { id: "roaster", label: "Roaster", icon: Calendar },
    { id: "shifts", label: "My Shifts", icon: Clock },
    { id: "requests", label: "Requests", icon: FileText },
    { id: "achievements", label: "Awards", icon: Award },
  ];

  return role === "admin" ? adminItems : employeeItems;
};

// Get display role label
const getRoleLabel = (role) => {
  return role === "admin" ? "Admin" : "Employee";
};

// Sidebar component for desktop
function Sidebar({ 
  isCollapsed, 
  setIsCollapsed, 
  activeSection, 
  setActiveSection, 
  menuItems,
  user,
  onLogout,
  onRefresh,
  navigate
}) {
  return (
    <div 
      className={cn(
        "fixed left-0 top-0 z-40 h-full bg-slate-900 text-white transition-all duration-300 ease-in-out hidden lg:flex flex-col",
        isCollapsed ? "w-16" : "w-64"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-700">
        {!isCollapsed && (
          <div className="flex items-center gap-3">
            <img 
              src="https://images.unsplash.com/photo-1729830375022-b0248100c501?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzh8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtaW5pbWFsaXN0JTIwY29tcGFueSUyMGxvZ28lMjBnZW9tZXRyaWN8ZW58MHx8fHwxNzY1NzgzMjMwfDA&ixlib=rb-4.1.0&q=85"
              alt="Logo"
              className="w-8 h-8 rounded-full object-cover"
            />
            <span className="font-bold text-lg">ShiftFlow</span>
          </div>
        )}
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="text-slate-400 hover:text-white hover:bg-slate-800"
        >
          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>

      {/* User info */}
      {!isCollapsed && (
        <div className="p-4 border-b border-slate-700">
          <p className="text-sm text-slate-400">Welcome,</p>
          <p className="font-semibold truncate">{user.display_name || user.name}</p>
          <p className="text-xs text-slate-500">{getRoleLabel(user.role)}</p>
        </div>
      )}

      {/* Navigation */}
      <ScrollArea className="flex-1 py-4">
        <nav className="space-y-1 px-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
                  activeSection === item.id 
                    ? "bg-primary text-primary-foreground" 
                    : "text-slate-400 hover:text-white hover:bg-slate-800"
                )}
                data-testid={`nav-${item.id}`}
              >
                <Icon className="h-5 w-5 flex-shrink-0" />
                {!isCollapsed && <span className="text-sm">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </ScrollArea>

      {/* Footer actions */}
      <div className="p-2 border-t border-slate-700 space-y-1">
        <button
          onClick={onRefresh}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          )}
          data-testid="sidebar-refresh-btn"
        >
          <RefreshCw className="h-5 w-5 flex-shrink-0" />
          {!isCollapsed && <span className="text-sm">Refresh</span>}
        </button>
        <button
          onClick={() => navigate('/profile')}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          )}
          data-testid="sidebar-profile-btn"
        >
          <UserCircle className="h-5 w-5 flex-shrink-0" />
          {!isCollapsed && <span className="text-sm">Profile</span>}
        </button>
        <button
          onClick={onLogout}
          className={cn(
            "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
          )}
          data-testid="sidebar-logout-btn"
        >
          <LogOut className="h-5 w-5 flex-shrink-0" />
          {!isCollapsed && <span className="text-sm">Logout</span>}
        </button>
      </div>
    </div>
  );
}

// Mobile drawer menu
function MobileMenu({ 
  isOpen, 
  setIsOpen, 
  activeSection, 
  setActiveSection, 
  menuItems,
  user,
  onLogout,
  onRefresh,
  navigate
}) {
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetContent side="left" className="w-72 p-0 bg-slate-900 text-white border-slate-700 flex flex-col h-full max-h-[100dvh]">
        {/* Header - Fixed */}
        <div className="flex-shrink-0 flex items-center gap-3 p-4 border-b border-slate-700">
          <img 
            src="https://images.unsplash.com/photo-1729830375022-b0248100c501?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzh8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtaW5pbWFsaXN0JTIwY29tcGFueSUyMGxvZ28lMjBnZW9tZXRyaWN8ZW58MHx8fHwxNzY1NzgzMjMwfDA&ixlib=rb-4.1.0&q=85"
            alt="Logo"
            className="w-8 h-8 rounded-full object-cover"
          />
          <span className="font-bold text-lg">ShiftFlow</span>
        </div>

        {/* User info - Fixed */}
        <div className="flex-shrink-0 p-4 border-b border-slate-700">
          <p className="text-sm text-slate-400">Welcome,</p>
          <p className="font-semibold">{user.display_name || user.name}</p>
          <p className="text-xs text-slate-500">{getRoleLabel(user.role)}</p>
        </div>

        {/* Navigation - Scrollable */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <nav className="space-y-1 p-2">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveSection(item.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-colors",
                    activeSection === item.id 
                      ? "bg-primary text-primary-foreground" 
                      : "text-slate-400 hover:text-white hover:bg-slate-800"
                  )}
                  data-testid={`mobile-nav-${item.id}`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer actions - Fixed at bottom */}
        <div className="flex-shrink-0 p-2 border-t border-slate-700 bg-slate-900 space-y-1 safe-area-bottom">
          <button
            onClick={() => { onRefresh(); setIsOpen(false); }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="h-5 w-5" />
            <span className="text-sm">Refresh</span>
          </button>
          <button
            onClick={() => { navigate('/profile'); setIsOpen(false); }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <UserCircle className="h-5 w-5" />
            <span className="text-sm">Profile</span>
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
          >
            <LogOut className="h-5 w-5" />
            <span className="text-sm">Logout</span>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function DashboardLayout({ 
  user, 
  onLogout, 
  onRefresh,
  activeSection,
  setActiveSection,
  children 
}) {
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  const menuItems = getMenuItems(user.role);

  // Remember collapsed state
  useEffect(() => {
    const saved = localStorage.getItem('sidebarCollapsed');
    if (saved !== null) {
      setIsCollapsed(JSON.parse(saved));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', JSON.stringify(isCollapsed));
  }, [isCollapsed]);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        menuItems={menuItems}
        user={user}
        onLogout={onLogout}
        onRefresh={onRefresh}
        navigate={navigate}
      />

      {/* Mobile Menu */}
      <MobileMenu
        isOpen={mobileMenuOpen}
        setIsOpen={setMobileMenuOpen}
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        menuItems={menuItems}
        user={user}
        onLogout={onLogout}
        onRefresh={onRefresh}
        navigate={navigate}
      />

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-700">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => setMobileMenuOpen(true)}
              className="text-white hover:bg-slate-800"
              data-testid="mobile-menu-btn"
            >
              <Menu className="h-6 w-6" />
            </Button>
            <div className="flex items-center gap-2">
              <img 
                src="https://images.unsplash.com/photo-1729830375022-b0248100c501?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzh8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtaW5pbWFsaXN0JTIwY29tcGFueSUyMGxvZ28lMjBnZW9tZXRyaWN8ZW58MHx8fHwxNzY1NzgzMjMwfDA&ixlib=rb-4.1.0&q=85"
                alt="Logo"
                className="w-8 h-8 rounded-full object-cover"
              />
              <span className="font-bold">ShiftFlow</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={onRefresh}
              className="text-white hover:bg-slate-800"
            >
              <RefreshCw className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main 
        className={cn(
          "min-h-screen transition-all duration-300",
          "lg:ml-64",
          isCollapsed && "lg:ml-16"
        )}
      >
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}

export { getMenuItems };
