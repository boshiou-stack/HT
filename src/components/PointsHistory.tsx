import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, History, TrendingUp, TrendingDown, Wallet } from 'lucide-react';

export default function PointsHistory() {
  const { user, profile } = useAuth();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTransactions(data);
      setLoading(false);
    }, (error) => {
      console.error("Transactions error:", error);
      handleFirestoreError(error, OperationType.LIST, 'transactions');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-blue-500" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">點數帳戶</h1>
          <p className="text-slate-500">查看您的點數餘額與收支紀錄</p>
        </div>
        <Card className="bg-blue-600 text-white min-w-[200px]">
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/20 rounded-lg">
                <Wallet className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs text-blue-100 font-medium uppercase tracking-wider">目前可用餘額</p>
                <p className="text-3xl font-bold">{profile?.points || 0} <span className="text-sm font-normal">Pts</span></p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <History className="h-5 w-5" />
              收支紀錄
            </CardTitle>
            <CardDescription>最近 50 筆點數變動明細</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>時間</TableHead>
                <TableHead>類型</TableHead>
                <TableHead>項目</TableHead>
                <TableHead className="text-right">點數變動</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-12 text-slate-500">
                    目前尚無任何交易紀錄
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="text-slate-500 text-sm whitespace-nowrap">
                      {tx.createdAt?.toDate ? tx.createdAt.toDate().toLocaleString() : '處理中...'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {tx.points > 0 ? (
                          <div className="p-1 bg-green-100 rounded">
                            <TrendingUp className="h-3 w-3 text-green-600" />
                          </div>
                        ) : (
                          <div className="p-1 bg-red-100 rounded">
                            <TrendingDown className="h-3 w-3 text-red-600" />
                          </div>
                        )}
                        <Badge variant={
                          tx.type === 'purchase' ? 'default' : 
                          tx.type === 'spend' ? 'destructive' : 
                          'outline'
                        }>
                          {tx.type === 'purchase' ? '儲值' : tx.type === 'spend' ? '扣款' : tx.type === 'refund' ? '退還' : '調整'}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs truncate">
                      {tx.description}
                    </TableCell>
                    <TableCell className={`text-right font-bold ${tx.points > 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {tx.points > 0 ? '+' : ''}{tx.points}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="bg-slate-50 border-none">
          <CardContent className="p-6">
            <h4 className="font-semibold mb-2">如何增加點數？</h4>
            <p className="text-sm text-slate-500 mb-4">
              您可以透過「購買點數」頁面進行線上儲值。我們提供多種優惠方案，儲值越多贈送越多。
            </p>
            <Link to="/buy-points">
              <Button variant="outline" className="w-full bg-white">
                前往儲值
              </Button>
            </Link>
          </CardContent>
        </Card>
        <Card className="bg-slate-50 border-none">
          <CardContent className="p-6">
            <h4 className="font-semibold mb-2">點數使用規則</h4>
            <p className="text-sm text-slate-500">
              點數用於支付課程預約。預約成功後點數會先扣除；若預約被老師拒絕或在規定時間前取消，點數會全額退還。
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
