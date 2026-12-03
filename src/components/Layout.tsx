import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Book, Wallet, BarChart2, LogOut, Plane } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFinance } from '@/context/FinanceContext';
import { Button } from '@/components/ui/button';

interface LayoutProps {
  children: React.ReactNode;
}

const Layout = ({ children }: LayoutProps) => {
  const { signOut, user } = useFinance();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 py-3 px-4">
        <div className="container max-w-5xl mx-auto flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <img
              src="/favicon.ico"
              alt="Pocket Scribe Logo"
              className="w-6 h-6"
            />
            <h1 className="text-lg font-semibold text-gray-800">
              Pocket Scribe
            </h1>
          </div>
          {user && (
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          )}
        </div>
      </header>
      <main className="container max-w-5xl mx-auto pb-20">
        {children}
      </main>
      
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 py-2">
        <div className="container max-w-5xl mx-auto flex justify-around items-center">
          <NavItem to="/" icon={<Book />} label="Home" />
          <NavItem to="/wallet" icon={<Wallet />} label="Wallet" />
          <NavItem to="/analysis" icon={<BarChart2 />} label="Analysis" />
          <NavItem to="/travel" icon={<Plane />} label="Travel" />
        </div>
      </nav>
    </div>
  );
};

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
}

const NavItem = ({ to, icon, label }: NavItemProps) => {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex flex-col items-center px-4 py-2 text-sm font-medium rounded-md',
          isActive
            ? 'text-primary'
            : 'text-gray-500 hover:text-gray-700'
        )
      }
    >
      <div className="w-6 h-6">{icon}</div>
      <span className="mt-1">{label}</span>
    </NavLink>
  );
};

export default Layout;
