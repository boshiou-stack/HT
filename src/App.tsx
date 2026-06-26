import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import Login from './Login';
import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { 
  Calendar, 
  LayoutDashboard, 
  Settings, 
  Users, 
  LogOut, 
  Clock, 
  Briefcase,
  Menu,
  X,
  User,
  History,
  Coins,
  Wallet
} from 'lucide-react';
import { auth } from './lib/firebase';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';

import ClientBooking from './components/ClientBooking';
import TeacherDashboard from './components/TeacherDashboard';
import AvailabilitySettings from './components/AvailabilitySettings';
import AdminDashboard from './components/AdminDashboard';
import AppointmentList from './components/AppointmentList';
import BuyPoints from './components/BuyPoints';
import PointsHistory from './components/PointsHistory';

import ProfileSettings from './components/ProfileSettings';
import TeacherAppointments from './components/TeacherAppointments';
import TeacherHistory from './components/TeacherHistory';
import SystemSettings from './components/SystemSettings';
import ErrorBoundary from './components/ErrorBoundary';

function PrivateRoute({ children, role }: { children: React.ReactNode, role?: string }) {
  const { user, profile, loading } = useAuth();

  if (loading) return <div className="flex items-center justify-center h-screen">載入中...</div>;
  if (!user) return <Navigate to="/login" />;
  
  if (profile?.status === 'suspended') {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-slate-50 p-4 text-center">
        <h1 className="text-2xl font-bold text-red-600 mb-2">帳號已停權</h1>
        <p className="text-slate-600 mb-4">您的帳號已被系統管理員停權，請聯繫管理員了解詳情。</p>
        <Button onClick={() => auth.signOut()}>登出</Button>
      </div>
    );
  }

  if (role && profile?.role !== role && profile?.role !== 'admin') {
    return <Navigate to="/" />;
  }

  return <>{children}</>;
}

function SidebarContent() {
  const { profile, isAdmin, isTeacher } = useAuth();
  
  return (
    <div className="flex flex-col h-full bg-slate-900 text-white p-4">
      <div className="mb-8 px-2">
        <h1 className="text-2xl font-bold text-blue-400">癒約時光</h1>
        <p className="text-xs text-slate-400">身心靈預約服務平台</p>
      </div>
      
      <nav className="flex-1 space-y-1">
        <Link to="/">
          <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
            <LayoutDashboard className="mr-2 h-5 w-5" />
            首頁
          </Button>
        </Link>
        
        <Link to="/appointments">
          <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
            <Calendar className="mr-2 h-5 w-5" />
            我的預約
          </Button>
        </Link>

        <Link to="/profile">
          <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
            <User className="mr-2 h-5 w-5" />
            個人資料
          </Button>
        </Link>

        <Link to="/buy-points">
          <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
            <Coins className="mr-2 h-5 w-5" />
            購買點數
          </Button>
        </Link>
        <Link to="/points-history">
          <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
            <History className="mr-2 h-5 w-5" />
            點數紀錄
          </Button>
        </Link>

        {(isTeacher || isAdmin) && (
          <>
            <div className="pt-4 pb-2 px-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              療癒師管理
            </div>
            <Link to="/teacher/appointments">
              <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
                <Calendar className="mr-2 h-5 w-5" />
                預約管理
              </Button>
            </Link>
            <Link to="/teacher/history">
              <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
                <History className="mr-2 h-5 w-5" />
                歷史訂單
              </Button>
            </Link>
            <Link to="/teacher">
              <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
                <Briefcase className="mr-2 h-5 w-5" />
                服務項目管理
              </Button>
            </Link>
            <Link to="/availability">
              <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
                <Clock className="mr-2 h-5 w-5" />
                可用時間設定
              </Button>
            </Link>
          </>
        )}

        {isAdmin && (
          <>
            <div className="pt-4 pb-2 px-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              系統管理
            </div>
            <Link to="/admin">
              <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
                <Users className="mr-2 h-5 w-5" />
                後臺管理
              </Button>
            </Link>
            <Link to="/settings">
              <Button variant="ghost" className="w-full justify-start text-slate-300 hover:text-white hover:bg-slate-800">
                <Settings className="mr-2 h-5 w-5" />
                系統設定
              </Button>
            </Link>
          </>
        )}
      </nav>

      <div className="mt-auto pt-4 border-t border-slate-800">
        <div className="px-2 mb-4">
          <div className="flex items-center gap-2 px-3 py-2 bg-blue-900/40 rounded-lg border border-blue-800/50">
            <Wallet className="h-4 w-4 text-blue-400" />
            <div className="flex-1">
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">點數餘額</p>
              <p className="text-sm font-bold text-blue-100">{profile?.points || 0} Pts</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 px-2 mb-4">
          <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-sm font-bold">
            {profile?.name?.[0] || 'U'}
          </div>
          <div className="overflow-hidden">
            <p className="text-sm font-medium truncate">{profile?.name}</p>
            <p className="text-xs text-slate-500 truncate">{profile?.role === 'admin' ? '管理員' : profile?.role === 'teacher' ? '療癒師' : '個案/客戶'}</p>
          </div>
        </div>
        <Button 
          variant="ghost" 
          className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-900/20"
          onClick={() => auth.signOut()}
        >
          <LogOut className="mr-2 h-5 w-5" />
          登出
        </Button>
      </div>
    </div>
  );
}

function Layout({ children }: { children: React.ReactNode }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user } = useAuth();

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Desktop Sidebar */}
      {user && (
        <aside className="hidden md:flex w-64 flex-col shrink-0">
          <SidebarContent />
        </aside>
      )}

      {/* Mobile Header & Sidebar */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {user && (
          <header className="md:hidden flex items-center justify-between p-4 bg-slate-900 text-white">
            <h1 className="text-xl font-bold text-blue-400">癒約時光</h1>
            <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(true)}>
              <Menu className="h-6 w-6" />
            </Button>
          </header>
        )}
        
        {!user && (
          <header className="flex items-center justify-between p-4 bg-white border-b shadow-sm sticky top-0 z-50">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <Calendar className="h-5 w-5 text-white" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">癒約時光</h1>
            </div>
            <Link to="/login">
              <Button variant="ghost" className="text-blue-600">登入</Button>
            </Link>
          </header>
        )}

        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetContent side="left" className="p-0 w-64 bg-slate-900 border-r-slate-800">
            <SidebarContent />
          </SheetContent>
        </Sheet>

        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Router>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={
              <Layout>
                <ClientBooking />
              </Layout>
            } />
            <Route path="/appointments" element={
              <PrivateRoute>
                <Layout>
                  <AppointmentList />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/buy-points" element={
              <PrivateRoute>
                <Layout>
                  <BuyPoints />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/points-history" element={
              <PrivateRoute>
                <Layout>
                  <PointsHistory />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/teacher" element={
              <PrivateRoute role="teacher">
                <Layout>
                  <TeacherDashboard />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/teacher/appointments" element={
              <PrivateRoute role="teacher">
                <Layout>
                  <TeacherAppointments />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/teacher/history" element={
              <PrivateRoute role="teacher">
                <Layout>
                  <TeacherHistory />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/availability" element={
              <PrivateRoute role="teacher">
                <Layout>
                  <AvailabilitySettings />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/admin" element={
              <PrivateRoute role="admin">
                <Layout>
                  <AdminDashboard />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/settings" element={
              <PrivateRoute role="admin">
                <Layout>
                  <SystemSettings />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="/profile" element={
              <PrivateRoute>
                <Layout>
                  <ProfileSettings />
                </Layout>
              </PrivateRoute>
            } />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Router>
        <Toaster />
      </AuthProvider>
    </ErrorBoundary>
  );
}
