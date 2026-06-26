import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, orderBy, getDoc, doc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { Loader2, History, TrendingUp, Calendar as CalendarIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function TeacherHistory() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string>(format(new Date(), 'yyyy-MM'));

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'appointments'),
      where('teacherId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const appts = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id,
        displayTime: doc.data().startTime?.toDate() || new Date()
      }))
      .filter((appt: any) => ['confirmed', 'completed'].includes(appt.status))
      .sort((a: any, b: any) => b.displayTime.getTime() - a.displayTime.getTime());

      // Resolve missing client names
      const apptsWithNames = await Promise.all(appts.map(async (appt: any) => {
        if (appt.clientName && appt.clientName !== '未知客戶') return appt;
        try {
          const userDoc = await getDoc(doc(db, 'users', appt.clientId));
          const userData = userDoc.data();
          const name = userData?.name || '未知客戶';
          const email = userData?.email || '未知客戶';
          return { ...appt, clientName: name === '未知客戶' ? email : name };
        } catch (e) {
          return { ...appt, clientName: '未知客戶' };
        }
      }));
      
      setAppointments(apptsWithNames);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'appointments');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // Get unique months from appointments for the filter
  const months = Array.from(new Set(appointments.map(appt => 
    format(appt.displayTime, 'yyyy-MM')
  ))).sort().reverse();

  // If current month is not in the list, add it
  const currentMonth = format(new Date(), 'yyyy-MM');
  if (!months.includes(currentMonth)) {
    months.unshift(currentMonth);
  }

  const filteredAppointments = appointments.filter(appt => 
    format(appt.displayTime, 'yyyy-MM') === selectedMonth
  );

  const monthlyTotal = filteredAppointments.reduce((sum, appt) => sum + (appt.teacherEarnings || 0), 0);
  const monthlyCount = filteredAppointments.length;

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">歷史訂單</h1>
          <p className="text-slate-500">查看過往預約記錄與實收金額統計</p>
        </div>
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-5 w-5 text-slate-400" />
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="選擇月份" />
            </SelectTrigger>
            <SelectContent>
              {months.map((month: string) => (
                <SelectItem key={month} value={month}>
                  {month.replace('-', '年')}月
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="bg-blue-50 border-blue-100">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-blue-600 flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              本月實收總計
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-900">{monthlyTotal.toLocaleString()} 點</div>
            <p className="text-xs text-blue-600 mt-1">共 {monthlyCount} 筆完成訂單</p>
          </CardContent>
        </Card>
        
        <Card className="bg-slate-50 border-slate-100">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
              <History className="h-4 w-4" />
              累計訂單數
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900">{appointments.length}</div>
            <p className="text-xs text-slate-500 mt-1">自帳號啟用以來</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>訂單明細 - {selectedMonth.replace('-', '年')}月</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>日期</TableHead>
                  <TableHead>客戶</TableHead>
                  <TableHead>服務項目</TableHead>
                  <TableHead>訂單點數</TableHead>
                  <TableHead>平台抽成</TableHead>
                  <TableHead className="text-right">老師實收點數</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAppointments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-slate-500">
                      此月份尚無訂單記錄
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAppointments.map((appt) => (
                    <TableRow key={appt.id}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">{format(appt.displayTime, 'MM/dd')}</span>
                          <span className="text-xs text-slate-500">{format(appt.displayTime, 'HH:mm')}</span>
                        </div>
                      </TableCell>
                      <TableCell>{appt.clientName || '未知客戶'}</TableCell>
                      <TableCell>{appt.serviceName}</TableCell>
                      <TableCell>{appt.points?.toLocaleString() || appt.amount?.toLocaleString()} 點</TableCell>
                      <TableCell className="text-red-500">
                        -{appt.platformFee?.toLocaleString()} 點
                        <span className="text-[10px] ml-1">({appt.commissionRate}%)</span>
                      </TableCell>
                      <TableCell className="text-right font-bold text-green-600">
                        {appt.teacherEarnings?.toLocaleString()} 點
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
