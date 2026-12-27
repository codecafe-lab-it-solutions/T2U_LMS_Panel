import { useAppStore } from '../store/useAppStore';
import {
  Home, BookOpen, Video, Wallet, ShieldCheck, Tv, FolderOpen,
  LayoutDashboard, Users, ArrowUpRight, Network, Settings, Lock,
} from 'lucide-react';
import { ActiveTab } from '../types';
import { INSTRUCTOR_MANAGEMENT_TABS } from '../constants/instructorGating';

type BottomNavProps = {
  /** False while an instructor's account is pending admin approval — locks LMS nav items. */
  instructorApproved?: boolean;
};

export default function BottomNav({ instructorApproved = true }: BottomNavProps) {
  const { activeTab, setActiveTab, userRole } = useAppStore();

  // Mobile Bottom items for Student
  const studentItems = [
    { id: 'home' as ActiveTab, label: 'Home', icon: Home },
    { id: 'courses' as ActiveTab, label: 'Courses', icon: BookOpen },
    { id: 'live-classes' as ActiveTab, label: 'Live', icon: Video },
    { id: 'income-dashboard' as ActiveTab, label: 'Income', icon: Wallet },
    { id: 'kyc' as ActiveTab, label: 'KYC', icon: ShieldCheck },
  ];

  // Mobile Bottom items for Instructor
  const instructorItems = [
    { id: 'home' as ActiveTab, label: 'Home', icon: Home },
    { id: 'course-management' as ActiveTab, label: 'Courses', icon: FolderOpen },
    { id: 'live-class-management' as ActiveTab, label: 'Live Mgr', icon: Tv },
    { id: 'instructor-earnings' as ActiveTab, label: 'Earnings', icon: Wallet },
    { id: 'kyc' as ActiveTab, label: 'KYC', icon: ShieldCheck },
  ];

  // Mobile Bottom items for Admin
  const adminItems = [
    { id: 'admin-dashboard' as ActiveTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'admin-users' as ActiveTab, label: 'Users', icon: Users },
    { id: 'admin-withdrawals' as ActiveTab, label: 'Payouts', icon: ArrowUpRight },
    { id: 'admin-mlm' as ActiveTab, label: 'Network', icon: Network },
    { id: 'admin-settings' as ActiveTab, label: 'Settings', icon: Settings },
  ];

  const currentItems =
    userRole === 'admin'      ? adminItems :
    userRole === 'instructor' ? instructorItems :
    studentItems;

  return (
    <nav id="mobile-bottom-nav" aria-label="Mobile navigation" className="fixed bottom-0 left-0 right-0 z-50 bg-card/90 backdrop-blur-md border-t border-border flex items-center justify-around min-h-16 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] select-none transition-colors duration-300 lg:hidden">
      {currentItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        const isLocked = userRole === 'instructor' && !instructorApproved && INSTRUCTOR_MANAGEMENT_TABS.has(item.id);
        return (
          <button
            key={item.id}
            id={`mobile-nav-${item.id}`}
            aria-current={isActive ? 'page' : undefined}
            title={isLocked ? 'Locked — pending admin approval' : undefined}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-all text-center relative ${
              isActive ? 'text-primary' : isLocked ? 'text-amber-500/60' : 'text-muted-foreground'
            }`}
          >
            {isActive && (
              <span className="absolute top-1 w-1 h-1 rounded-full bg-primary" />
            )}
            {isLocked && (
              <Lock className="absolute top-0.5 right-[22%] w-2.5 h-2.5 text-amber-500" />
            )}
            <Icon className={`w-4.5 h-4.5 mb-0.5 transition-transform ${isActive ? 'scale-110' : 'scale-100'}`} />
            <span className="text-[9px] font-semibold tracking-tight font-sans leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
