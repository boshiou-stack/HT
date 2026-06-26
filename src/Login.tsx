import { useState, useEffect } from 'react';
import { auth } from './lib/firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LogIn, Loader2, Calendar } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './lib/AuthContext';
import { motion } from 'framer-motion';

export default function Login() {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && user) {
      navigate('/');
    }
  }, [user, authLoading, navigate]);

  const handleLogin = async () => {
    try {
      // Don't set loading yet to ensure user gesture is clean
      const provider = new GoogleAuthProvider();
      setLoading(true);
      await signInWithPopup(auth, provider);
      // navigation is handled by useEffect
    } catch (error: any) {
      setLoading(false);
      console.error('Login error:', error);
      if (error.code === 'auth/popup-blocked') {
        alert('登入視窗被瀏覽器封鎖了。請允許此網站開啟彈出視窗(通常在網址列右方)，然後再試一次。');
      } else if (error.code === 'auth/cancelled-popup-request') {
        // user closed the popup, ignore
      } else {
        alert('登入失敗：' + error.message);
      }
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 relative overflow-hidden p-4">
      {/* Background Decor */}
      <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=2071&auto=format&fit=crop')] opacity-10 bg-cover bg-center"></div>
      <div className="absolute inset-0 bg-gradient-to-br from-blue-600/20 via-slate-900/60 to-slate-900"></div>
      
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 w-full max-w-md"
      >
        <Card className="border-slate-800 bg-slate-900/50 backdrop-blur-xl text-white shadow-2xl overflow-hidden">
          <div className="h-2 bg-gradient-to-r from-blue-500 to-cyan-400"></div>
          <CardHeader className="text-center pt-8">
            <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-500/20">
              <Calendar className="h-8 w-8 text-white" />
            </div>
            <CardTitle className="text-4xl font-extrabold tracking-tight">癒約時光</CardTitle>
            <CardDescription className="text-slate-400 text-lg">開啟您的心靈療癒之旅</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6 pb-8 px-8">
            <Button 
              onClick={handleLogin} 
              disabled={loading}
              className="w-full h-14 text-xl bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {loading ? <Loader2 className="animate-spin" /> : (
                <>
                  <LogIn className="mr-3 h-6 w-6" />
                  使用 Google 帳號登入
                </>
              )}
            </Button>
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-500">
                <div className="h-px flex-1 bg-slate-800"></div>
                <span className="text-[10px] uppercase tracking-widest font-bold">安全加密連線</span>
                <div className="h-px flex-1 bg-slate-800"></div>
              </div>
              <p className="text-xs text-center text-slate-400 leading-relaxed px-4">
                登入即表示您同意我們的服務條款與隱私權政策。我們尊重您的資料隱私。
              </p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
