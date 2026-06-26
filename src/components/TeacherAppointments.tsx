import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, doc, getDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, parseISO } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { Loader2, Calendar, Clock, User, CheckCircle, XCircle, Edit2, Trash2, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { addMinutes, parse, isSameDay, startOfDay } from 'date-fns';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { deleteDoc } from 'firebase/firestore';

export default function TeacherAppointments() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppt, setSelectedAppt] = useState<any>(null);
  const [rescheduleAppt, setRescheduleAppt] = useState<any>(null);
  const [newDate, setNewDate] = useState<Date | undefined>(new Date());
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState(false);

  useEffect(() => {
    if (!user) return;

    const q = query(collection(db, 'appointments'), where('teacherId', '==', user.uid));
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const data = await Promise.all(snapshot.docs.map(async (d) => {
        const appt = { ...d.data(), id: d.id } as any;
        const startTime = appt.startTime instanceof Timestamp ? appt.startTime.toDate() : parseISO(appt.startTime);
        
        const [clientDoc, serviceDoc] = await Promise.all([
          getDoc(doc(db, 'users', appt.clientId)),
          getDoc(doc(db, 'services', appt.serviceId))
        ]);

        const clientData = clientDoc.data();
        const serviceData = serviceDoc.data();
        const name = clientData?.name || '未知客戶';
        const email = clientData?.email || '無 Email';
        
        return {
          ...appt,
          displayTime: startTime,
          clientName: name === '未知客戶' ? email : name,
          clientEmail: email,
          clientBio: clientData?.bio || '無簡介',
          serviceName: appt.serviceName || serviceData?.name || '未知服務'
        };
      }));

      data.sort((a, b) => b.displayTime.getTime() - a.displayTime.getTime());
      setAppointments(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'appointments');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // Fetch available slots for rescheduling
  useEffect(() => {
    if (!rescheduleAppt || !newDate || !user) return;

    const fetchSlots = async () => {
      const teacherId = user.uid;
      const serviceId = rescheduleAppt.serviceId;
      
      const [availDoc, serviceDoc] = await Promise.all([
        getDoc(doc(db, 'availability', teacherId)),
        getDoc(doc(db, 'services', serviceId))
      ]);

      if (availDoc.exists() && serviceDoc.exists()) {
        const data = availDoc.data();
        const service = serviceDoc.data();
        const dateKey = format(newDate, 'yyyy-MM-dd');
        const dayIndex = newDate.getDay().toString();
        
        let daySlots = [];
        if (data.exceptions && data.exceptions[dateKey]) {
          daySlots = data.exceptions[dateKey];
        } else if (data.weekly && data.weekly[dayIndex]) {
          daySlots = data.weekly[dayIndex];
        } else if (data.schedule && data.schedule[dayIndex]) {
          daySlots = data.schedule[dayIndex];
        }

        const slots: string[] = [];
        const duration = service.duration;

        daySlots.forEach((timeStr: string) => {
          const current = parse(timeStr, 'HH:mm', newDate);
          let allAvailable = true;
          for (let t = 0; t < duration; t += 30) {
            const checkTime = format(addMinutes(current, t), 'HH:mm');
            if (!daySlots.includes(checkTime)) {
              allAvailable = false;
              break;
            }
          }
          if (allAvailable) slots.push(timeStr);
        });
        setAvailableSlots(slots);
      }
    };

    fetchSlots();
  }, [rescheduleAppt, newDate, user]);

  const handleReschedule = async () => {
    if (!rescheduleAppt || !newDate || !selectedSlot) return;
    setRescheduling(true);
    try {
      const startTime = parse(selectedSlot, 'HH:mm', newDate);
      const serviceDoc = await getDoc(doc(db, 'services', rescheduleAppt.serviceId));
      const duration = serviceDoc.data()?.duration || 30;
      const endTime = addMinutes(startTime, duration);

      await updateDoc(doc(db, 'appointments', rescheduleAppt.id), {
        startTime: Timestamp.fromDate(startTime),
        endTime: Timestamp.fromDate(endTime),
        updatedAt: Timestamp.now()
      });

      toast.success('預約時間已成功更改');
      setRescheduleAppt(null);
    } catch (error) {
      console.error('Reschedule error:', error);
      toast.error('更改失敗，請稍後再試');
    } finally {
      setRescheduling(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    console.log(`TeacherAppointments: updateStatus called for id: ${id}, status: ${status}`);
    try {
      if (status === 'cancelled') {
        console.log('TeacherAppointments: Requesting backend cancellation for:', id);
        const response = await fetch('/api/cancel-appointment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appointmentId: id, userId: user?.uid, reason: '老師取消預約' }),
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          let errorMessage = '取消失敗';
          try {
            const errorJson = JSON.parse(errorText);
            errorMessage = errorJson.error || errorMessage;
          } catch (e) {
            errorMessage = `伺服器錯誤 (${response.status})`;
          }
          throw new Error(errorMessage);
        }
        
        const data = await response.json();
        console.log('TeacherAppointments: Cancellation response:', data);
        if (!data.success) throw new Error(data.error || '取消失敗');
        toast.success('預約已取消，點數已退還給客戶');
      } else {
        await updateDoc(doc(db, 'appointments', id), { 
          status,
          updatedAt: Timestamp.now()
        });
        toast.success(`預約狀態已更新`);
      }
    } catch (error: any) {
      console.error('TeacherAppointments: Update status error:', error);
      toast.error('更新失敗: ' + error.message);
    }
  };

  const markCompleted = async (id: string) => {
    try {
      const response = await fetch(`/api/appointments/${id}/mark-teacher-completed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user?.uid }),
      });
      
      if (!response.ok) throw new Error('更新失敗');
      const data = await response.json();
      if (data.success) {
        toast.success('已標記為完成，等待客戶確認');
      }
    } catch (error: any) {
      toast.error('操作失敗: ' + error.message);
    }
  };

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const deleteAppointment = async () => {
    console.log('TeacherAppointments: deleteAppointment triggered for id:', deleteId);
    if (!deleteId) {
      console.warn('TeacherAppointments: Attempted delete with no ID');
      return;
    }
    
    setDeleting(true);
    try {
      console.log('TeacherAppointments: Attempting to cancel via API first for:', deleteId);
      // First try to cancel via API to ensure points are refunded
      const response = await fetch('/api/cancel-appointment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId: deleteId, userId: user?.uid, reason: '老師刪除預約' }),
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = '取消失敗';
        try {
          const errorJson = JSON.parse(errorText);
          errorMessage = errorJson.error || errorMessage;
        } catch (e) {
          errorMessage = `伺服器錯誤 (${response.status})`;
        }
        throw new Error(errorMessage);
      }
      
      const data = await response.json();
      console.log('TeacherAppointments: API cancellation response:', data);
      
      // If cancellation succeeded or was already cancelled, we can proceed to delete the doc
      if (data.success || (data.error && data.error.includes('已取消'))) {
        console.log('TeacherAppointments: Proceeding to delete firestore doc for:', deleteId);
        await deleteDoc(doc(db, 'appointments', deleteId));
        console.log('TeacherAppointments: Delete success');
        toast.success('預約記錄已刪除');
        setDeleteId(null);
      } else {
        throw new Error(data.error || '無法取消預約，刪除終止');
      }
    } catch (error: any) {
      console.error('TeacherAppointments: Delete appointment error:', error);
      toast.error('操作失敗: ' + error.message);
    } finally {
      setDeleting(false);
    }
  };

  const getStatusBadge = (appt: any) => {
    if (appt.status === 'confirmed') {
      if (appt.teacherMarkedCompleted && !appt.clientConfirmedCompleted) {
        return <Badge variant="outline" className="text-blue-600 border-blue-600">等待客戶確認</Badge>;
      }
      return <Badge className="bg-green-500">已確認</Badge>;
    }
    switch (appt.status) {
      case 'pending': return <Badge variant="outline" className="text-orange-500 border-orange-500">待確認</Badge>;
      case 'cancelled': return <Badge variant="destructive">已取消</Badge>;
      case 'completed': return <Badge variant="secondary">已完成</Badge>;
      default: return <Badge>{appt.status}</Badge>;
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">預約管理</h1>
        <p className="text-slate-500">查看並管理客戶向您發起的預約</p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>時間</TableHead>
                <TableHead>客戶</TableHead>
                <TableHead>服務項目</TableHead>
                <TableHead>狀態</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12 text-slate-500">
                    目前沒有預約記錄
                  </TableCell>
                </TableRow>
              ) : (
                appointments.map((appt) => (
                  <TableRow key={appt.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{format(appt.displayTime, 'yyyy/MM/dd', { locale: zhTW })}</span>
                        <span className="text-xs text-slate-500">{format(appt.displayTime, 'HH:mm')}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-slate-400" />
                        <span>{appt.clientName}</span>
                      </div>
                    </TableCell>
                    <TableCell>{appt.serviceName}</TableCell>
                    <TableCell>{getStatusBadge(appt)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setSelectedAppt(appt)}>
                          <Info className="h-5 w-5" />
                        </Button>
                        {appt.status === 'confirmed' && (
                          <>
                            {!appt.teacherMarkedCompleted && (
                              <Button variant="ghost" size="icon" className="text-green-600" title="標記為完成" onClick={() => markCompleted(appt.id)}>
                                <CheckCircle className="h-5 w-5" />
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" className="text-blue-600" onClick={() => {
                              setRescheduleAppt(appt);
                              setNewDate(appt.displayTime);
                              setSelectedSlot(format(appt.displayTime, 'HH:mm'));
                            }}>
                              <Edit2 className="h-5 w-5" />
                            </Button>
                          </>
                        )}
                        {appt.status === 'pending' && (
                          <>
                            <Button variant="ghost" size="icon" className="text-green-600" onClick={() => updateStatus(appt.id, 'confirmed')}>
                              <CheckCircle className="h-5 w-5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="text-red-600" onClick={() => updateStatus(appt.id, 'cancelled')}>
                              <XCircle className="h-5 w-5" />
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" size="icon" className="text-slate-400 hover:text-red-600" onClick={() => setDeleteId(appt.id)}>
                          <Trash2 className="h-5 w-5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>確定要刪除預約嗎？</DialogTitle>
            <DialogDescription>
              此操作將取消並永久刪除此預約記錄。若尚未取消，點數將自動退回給客戶。此操作不可復原。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>取消</Button>
            <Button variant="destructive" onClick={deleteAppointment} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              確認刪除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedAppt} onOpenChange={(open) => !open && setSelectedAppt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>預約詳細資訊</DialogTitle>
            <DialogDescription>
              查看客戶的詳細資料與預約內容
            </DialogDescription>
          </DialogHeader>
          {selectedAppt && (
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 uppercase">客戶姓名</p>
                  <p className="font-medium">{selectedAppt.clientName}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 uppercase">客戶 Email</p>
                  <p className="font-medium">{selectedAppt.clientEmail}</p>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-slate-500 uppercase">客戶簡介</p>
                <p className="text-sm bg-slate-50 p-3 rounded-md border italic">
                  {selectedAppt.clientBio}
                </p>
              </div>
              <div className="border-t pt-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">預約服務</span>
                  <span className="font-medium">{selectedAppt.serviceName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">預約時間</span>
                  <span className="font-medium">{format(selectedAppt.displayTime, 'yyyy/MM/dd HH:mm')}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">預約狀態</span>
                  <span>{getStatusBadge(selectedAppt)}</span>
                </div>
                {selectedAppt.amount && (
                  <div className="border-t pt-3 mt-3 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">訂單總額</span>
                      <span className="font-medium">{selectedAppt.points || selectedAppt.amount} 點</span>
                    </div>
                    {selectedAppt.platformFee !== undefined && (
                      <div className="flex justify-between text-sm text-red-500">
                        <span>平台抽成 ({selectedAppt.commissionRate}%)</span>
                        <span>-{selectedAppt.platformFee} 點</span>
                      </div>
                    )}
                    {selectedAppt.teacherEarnings !== undefined && (
                      <div className="flex justify-between text-sm font-bold text-green-600 border-t pt-2">
                        <span>老師實收</span>
                        <span>{selectedAppt.teacherEarnings} 點</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!rescheduleAppt} onOpenChange={(open) => !open && setRescheduleAppt(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>更改預約時間 (老師端)</DialogTitle>
            <DialogDescription>
              協助客戶調整預約時段。更改後系統將自動更新記錄。
            </DialogDescription>
          </DialogHeader>
          <div className="grid md:grid-cols-2 gap-6 py-4">
            <div className="space-y-4">
              <h4 className="font-medium text-sm">選擇新日期</h4>
              <CalendarComponent
                mode="single"
                selected={newDate}
                onSelect={setNewDate}
                className="rounded-md border"
                disabled={(date) => date < startOfDay(new Date())}
                locale={zhTW}
              />
            </div>
            <div className="space-y-4">
              <h4 className="font-medium text-sm">選擇新時段</h4>
              <div className="grid grid-cols-3 gap-2 max-h-[300px] overflow-y-auto p-1">
                {availableSlots.length === 0 ? (
                  <p className="col-span-3 text-center py-8 text-slate-500 italic text-sm">此日無可用時段</p>
                ) : (
                  availableSlots.map((slot) => (
                    <Button 
                      key={slot} 
                      variant={selectedSlot === slot ? 'default' : 'outline'}
                      onClick={() => setSelectedSlot(slot)}
                      className="text-xs h-8"
                    >
                      {slot}
                    </Button>
                  ))
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleAppt(null)}>取消</Button>
            <Button onClick={handleReschedule} disabled={!selectedSlot || rescheduling}>
              {rescheduling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              確認更改
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
