import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Book, Wallet, BarChart2, LogOut, Plane, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFinance } from '@/context/FinanceContext';
import { Button } from '@/components/ui/button';

interface LayoutProps {
  children: React.ReactNode;
}

const navigation = [
  { to: '/', icon: Book, label: 'Home' },
  { to: '/wallet', icon: Wallet, label: 'Wallet' },
  { to: '/analysis', icon: BarChart2, label: 'Analysis' },
  { to: '/travel', icon: Plane, label: 'Travel' },
];

const Layout = ({ children }: LayoutProps) => {
  const { signOut, user } = useFinance();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  const brand = (
    <div className="flex items-center gap-2.5">
      <img src="/favicon.ico" alt="Pocket Scribe Logo" className="h-8 w-8" />
      <span className="text-lg font-bold tracking-tight text-foreground">Pocket Scribe</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-card px-3 py-6 md:flex">
        <div className="px-3">
          <NavLink to="/" aria-label="Pocket Scribe Home">{brand}</NavLink>
        </div>

        <nav aria-label="Primary" className="mt-8 flex flex-col gap-1">
          {navigation.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto space-y-3 border-t border-border pt-4">
          <div className="flex items-center gap-3 px-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserRound className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{user?.email ?? 'Signed in'}</p>
              <p className="text-xs text-muted-foreground">Personal finance</p>
            </div>
          </div>
          {user && (
            <Button
              variant="ghost"
              className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground"
              onClick={handleSignOut}
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          )}
        </div>
      </aside>

      {/* Mobile header */}
      <header className="border-b border-border bg-card py-3 px-4 md:hidden">
        <div className="container max-w-5xl mx-auto flex justify-between items-center">
          {brand}
          {user && (
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          )}
        </div>
      </header>

      <div className="md:pl-64">
        <main className="container max-w-5xl mx-auto pb-28 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile: floating pill at the bottom, icons only */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center justify-around gap-1 rounded-2xl border border-border bg-card/95 p-2 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/80 md:hidden"
      >
        {navigation.map(({ to, icon: Icon, label }) => (
          <MobileNavItem key={to} to={to} label={label}>
            <Icon className="h-5 w-5" />
          </MobileNavItem>
        ))}
      </nav>
    </div>
  );
};

interface NavItemProps {
  to: string;
  label: string;
  children: React.ReactNode;
}

const navItemClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex h-11 w-11 items-center justify-center rounded-xl transition-colors',
    isActive
      ? 'bg-primary/10 text-primary'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  );

const MobileNavItem = ({ to, label, children }: NavItemProps) => (
  <NavLink to={to} aria-label={label} title={label} className={navItemClass}>
    {children}
  </NavLink>
);

export default Layout;
