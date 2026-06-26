import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Coins, Check, History } from 'lucide-react';
import { toast } from 'sonner';

export default function BuyPoints() {
  const { user } = useAuth();
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [useDemo, setUseDemo] = useState(true); // Default to demo for easy testing

  const DEFAULT_PACKAGES = [
    { id: 'p500', name: '基礎方案', points: 500, price: 500, bonus: 0 },
    { id: 'p1000', name: '超值方案', points: 1050, price: 1000, bonus: 5, isHot: true },
    { id: 'p2000', name: '進階方案', points: 2200, price: 2000, bonus: 10 },
    { id: 'p5000', name: '白金方案', points: 5750, price: 5000, bonus: 15 },
  ];

  useEffect(() => {
    const q = query(collection(db, 'pointPackages'), where('active', '==', true));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPackages(data.length > 0 ? data : DEFAULT_PACKAGES);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleBuy = async (pkg: any) => {
    if (!user) return;
    setBuyingId(pkg.id);
    
    if (useDemo) {
      try {
        const response = await fetch('/api/demo-add-points', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: user.uid,
            points: pkg.points,
            packageId: pkg.id
          }),
        });
        const data = await response.json();
        if (data.success) {
          toast.success(`(測試模式) 成功充值 ${pkg.points} 點！`);
          // Redirect to history after short delay
          setTimeout(() => {
            window.location.href = '/points-history?success=true';
          }, 1500);
        } else {
          throw new Error(data.error || '測試充值失敗');
        }
      } catch (error: any) {
        toast.error(error.message);
        setBuyingId(null);
      }
      return;
    }

    try {
      const response = await fetch('/api/create-point-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          packageId: pkg.id,
          packageName: pkg.name,
          points: pkg.points,
          amount: pkg.price,
          userId: user.uid,
          successUrl: `${window.location.origin}/points-history?success=true`,
          cancelUrl: `${window.location.origin}/buy-points?cancel=true`,
        }),
      });

      const data = await response.json();
      if (data.url) {
        // Use window.top to escape iframe if possible
        try {
          window.top!.location.href = data.url;
        } catch (e) {
          window.location.href = data.url;
        }
      } else {
        throw new Error(data.error || '無法建立付款視窗');
      }
    } catch (error: any) {
      toast.error('Stripe 支付請求失敗：' + error.message);
      setBuyingId(null);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-blue-500" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">購買點數</h1>
        <p className="text-slate-500 max-w-2xl mx-auto">
          購買點數以預約您心儀的老師。點數永不過期，隨時可以使用。
          <br />
          <a href="/points-history" className="text-blue-600 hover:underline inline-flex items-center gap-1 mt-2">
            查看我的點數紀錄 <History className="h-3 w-3" />
          </a>
        </p>

        {/* Demo Mode Toggle */}
        <div className="mt-4 flex items-center justify-center gap-2">
          <label className="flex items-center cursor-pointer gap-3 bg-slate-100 px-4 py-2 rounded-full border border-slate-200 hover:bg-slate-200 transition-colors">
            <input 
              type="checkbox" 
              checked={useDemo} 
              onChange={(e) => setUseDemo(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
            />
            <span className="text-sm font-medium text-slate-700">測試模式 (不需 Stripe)</span>
          </label>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {packages.length === 0 ? (
          <div className="col-span-3 text-center py-12 bg-white rounded-xl border border-dashed text-slate-400">
            目前暫無可購買的方案，請洽管理員。
          </div>
        ) : (
          packages.sort((a,b) => a.price - b.price).map((pkg) => (
            <Card key={pkg.id} className={`relative overflow-hidden flex flex-col border-2 transition-all duration-300 hover:shadow-lg ${pkg.isHot ? 'border-blue-500 scale-105 z-10' : 'hover:border-blue-300'}`}>
              {pkg.isHot && (
                <div className="absolute top-0 right-0 bg-blue-500 text-white text-[10px] font-bold px-3 py-1 rounded-bl-lg uppercase tracking-widest">
                  最受歡迎
                </div>
              )}
              {pkg.bonus > 0 && (
                <div className="absolute top-0 left-0 bg-orange-500 text-white text-[10px] font-bold px-3 py-1 rounded-br-lg uppercase tracking-widest">
                  贈 {pkg.bonus}%
                </div>
              )}
              <CardHeader className="text-center pb-2">
                <div className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-4 ${pkg.isHot ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-600'}`}>
                  <Coins className="h-6 w-6" />
                </div>
                <CardTitle className="text-xl font-bold">{pkg.name}</CardTitle>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-2xl font-bold text-blue-600">{pkg.points.toLocaleString()}</span>
                  <span className="text-slate-400 text-sm font-medium">Pts</span>
                </div>
                {pkg.bonus > 0 && (
                  <p className="text-xs text-orange-600 font-semibold bg-orange-50 inline-block px-2 py-0.5 rounded-full mx-auto">
                    內含 {((pkg.points * pkg.bonus) / (100 + pkg.bonus)).toFixed(0)} 點贈分
                  </p>
                )}
              </CardHeader>
              <CardContent className="flex-1 text-center py-6">
                <div className="text-4xl font-extrabold text-slate-900 mb-1">
                  ${pkg.price}
                </div>
                <p className="text-xs text-slate-400">TWD (含稅)</p>
                
                <ul className="mt-6 space-y-3 text-sm text-left inline-block">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    <span>立即到帳</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    <span>全平台通用</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    <span>安全加密支付</span>
                  </li>
                </ul>
              </CardContent>
              <CardFooter className="pt-0">
                <Button 
                  className="w-full bg-blue-600 hover:bg-blue-700 h-11"
                  onClick={() => handleBuy(pkg)}
                  disabled={buyingId !== null}
                >
                  {buyingId === pkg.id ? <Loader2 className="h-4 w-4 animate-spin" /> : '立即購買'}
                </Button>
              </CardFooter>
            </Card>
          ))
        )}
      </div>

      <Card className="bg-slate-50 border-none">
        <CardContent className="p-6">
          <div className="flex gap-4">
            <div className="p-3 bg-white rounded-lg shadow-sm">
              <Coins className="h-6 w-6 text-yellow-500" />
            </div>
            <div className="space-y-1">
              <h4 className="font-semibold">關於點數使用</h4>
              <p className="text-sm text-slate-500">
                點數一旦購買後，將存入您的個人錢包。預約服務時將自動從錢包中扣除對應點數。
                點數無法直接兌換回現金。如遇預約取消，點數將自動退還至您的帳號。
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
