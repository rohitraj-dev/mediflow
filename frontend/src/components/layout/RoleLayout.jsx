import { NavLink, Outlet } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import {
  BarChart3, CalendarDays, ClipboardList, Cpu, CreditCard,
  FileText, Home, LayoutGrid, LifeBuoy, Pencil, Phone,
  Tag, User, UserPlus, Users,
} from 'lucide-react';

const navMap = {
  patient: [
    { label: 'Dashboard', to: '/patient', icon: Home },
    { label: 'Appointments', to: '/patient/appointments', icon: CalendarDays },
    { label: 'Records', to: '/patient/records', icon: FileText },
    { label: 'Prescriptions', to: '/patient/prescriptions', icon: ClipboardList },
    { label: 'Bills', to: '/patient/bills', icon: CreditCard },
    { label: 'AI Check', to: '/patient/ai-check', icon: Cpu },
    { label: 'Emergency', to: '/patient/emergency', icon: LifeBuoy },
  ],
  doctor: [
    { label: 'Dashboard', to: '/doctor', icon: Home },
    { label: 'Queue', to: '/doctor/queue', icon: CalendarDays },
    { label: 'Prescribe', to: '/doctor/prescribe', icon: Pencil },
    { label: 'Calls', to: '/doctor/calls', icon: Phone },
  ],
  receptionist: [
    { label: 'Dashboard', to: '/receptionist', icon: Home },
    { label: 'Register', to: '/receptionist/register', icon: UserPlus },
    { label: 'Tokens', to: '/receptionist/tokens', icon: LayoutGrid },
    { label: 'Billing', to: '/receptionist/billing', icon: CreditCard },
  ],
  admin: [
    { label: 'Dashboard', to: '/admin', icon: Home },
    { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
    { label: 'Pricing', to: '/admin/pricing', icon: Tag },
    { label: 'Staff', to: '/admin/staff', icon: Users },
  ],
};

const roleNames = {
  patient: 'Patient',
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  admin: 'Admin',
};

export default function RoleLayout() {
  const { user, logout } = useAuthStore();
  if (!user) return null;

  const navItems = navMap[user.role] || [];
  const mobileNav = navItems.slice(0, 5);
  const isMobile = window.innerWidth < 768;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f9fafb' }}>

      {/* SIDEBAR — always visible on desktop */}
      <aside style={{
        position: 'fixed', top: 0, left: 0, width: '256px', height: '100vh',
        backgroundColor: '#ffffff', borderRight: '1px solid #e5e7eb',
        display: 'flex', flexDirection: 'column', zIndex: 50,
        transform: isMobile ? 'translateX(-256px)' : 'translateX(0)',
      }}>
        <div style={{ padding: '24px' }}>
          <div style={{ color: '#2563eb', fontWeight: 700, fontSize: '20px' }}>MediFlow</div>
          <span style={{
            display: 'inline-block', marginTop: '6px',
            backgroundColor: '#eff6ff', color: '#1d4ed8',
            fontSize: '11px', borderRadius: '9999px', padding: '2px 10px',
          }}>{roleNames[user.role]}</span>
        </div>

        <nav style={{ flex: 1, padding: '8px', overflowY: 'auto' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                to={item.to}
                key={item.to}
                end={item.to === `/${user.role}`}
                style={({ isActive }) => ({
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '10px 16px', borderRadius: '12px', marginBottom: '4px',
                  fontWeight: isActive ? 600 : 500, fontSize: '14px',
                  backgroundColor: isActive ? '#eff6ff' : 'transparent',
                  color: isActive ? '#1d4ed8' : '#4b5563',
                  textDecoration: 'none',
                })}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div style={{ padding: '16px', borderTop: '1px solid #e5e7eb' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: '8px',
              backgroundColor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <User size={18} color="#1d4ed8" />
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>{user.name || 'MediFlow User'}</div>
              <div style={{ fontSize: '11px', color: '#6b7280' }}>{roleNames[user.role]}</div>
            </div>
          </div>
          <button onClick={logout} style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: '8px',
            padding: '10px 16px', borderRadius: '12px', border: 'none',
            backgroundColor: 'transparent', color: '#ef4444',
            fontSize: '14px', fontWeight: 500, cursor: 'pointer',
          }}>
            Logout
          </button>
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      {isMobile && (
        <header style={{
          position: 'fixed', top: 0, left: 0, right: 0,
          backgroundColor: '#ffffff', borderBottom: '1px solid #e5e7eb',
          padding: '12px 16px', display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', zIndex: 40,
        }}>
          <div style={{ color: '#2563eb', fontWeight: 700, fontSize: '18px' }}>MediFlow</div>
          <button onClick={logout} style={{
            color: '#ef4444', fontSize: '13px', padding: '6px 12px',
            borderRadius: '8px', border: 'none', backgroundColor: 'transparent', cursor: 'pointer',
          }}>Logout</button>
        </header>
      )}

      {/* MAIN CONTENT */}
      <main style={{
        marginLeft: isMobile ? '0' : '256px',
        padding: '24px',
        paddingTop: isMobile ? '76px' : '24px',
        paddingBottom: isMobile ? '80px' : '24px',
        minHeight: '100vh',
      }}>
        <Outlet />
      </main>

      {/* MOBILE BOTTOM NAV */}
      {isMobile && (
        <nav style={{
          position: 'fixed', bottom: 0, left: 0, right: 0,
          backgroundColor: '#ffffff', borderTop: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-around',
          padding: '8px 0', zIndex: 50,
        }}>
          {mobileNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                to={item.to}
                key={item.to}
                end={item.to === `/${user.role}`}
                style={({ isActive }) => ({
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  gap: '4px', fontSize: '10px', fontWeight: 500,
                  color: isActive ? '#2563eb' : '#9ca3af',
                  textDecoration: 'none',
                })}
              >
                <Icon size={20} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
