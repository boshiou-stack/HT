import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, doc, getDoc, getDocs, updateDoc, addDoc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, parseISO } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { zhTW } from 'date-fns/locale';
import { Loader2, Calendar, Clock, User, CheckCircle, XCircle, Edit2, Star, MessageSquare } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { addMinutes, parse, isSameDay, startOfDay } from 'date-fns';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function AppointmentList() {
  const { user, profile, isAdmin, isTeacher } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [reviewAppt, setReviewAppt] = useState<any>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!user || !profile) return;

    let q;
    if (isAdmin) {
      q = query(collection(db, 'appointments'));
    } else if (isTeacher) {
      q = query(collection(db, 'appointments'), where('teacherId', '==', user.uid));
    } else {
      q = query(collection(db, 'appointments'), where('clientId', '==', user.uid));
    }

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const data = await Promise.all(snapshot.docs.map(async (d) => {
        const appt = { ...d.data(), id: d.id } as any;
        
        // Convert Firestore Timestamps to JS Dates for display
        const startTime = appt.startTime instanceof Timestamp ? appt.startTime.toDate() : parseISO(appt.startTime);
        
        // Fetch related info (teacher/client/service name)
        // In a real app, you'd denormalize this or use a more efficient way
        const [teacherDoc, clientDoc, serviceDoc, reviewSnapshot] = await Promise.all([
          getDoc(doc(db, 'users', appt.teacherId)),
          getDoc(doc(db, 'users', appt.clientId)),
          getDoc(doc(db, 'services', appt.serviceId)),
          getDocs(query(collection(db, 'reviews'), where('appointmentId', '==', appt.id)))
        ]);

        const serviceData = serviceDoc.data();

        return {
          ...appt,
          displayTime: startTime,
          teacherName: teacherDoc.data()?.name || '未知療癒師',
          clientName: clientDoc.data()?.name || '未知個案',
          serviceName: appt.serviceName || serviceData?.name || '未知服務',
          hasReview: !reviewSnapshot.empty
        };
      }));

      // Sort by start time
      data.sort((a, b) => b.displayTime.getTime() - a.displayTime.getTime());
      setAppointments(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'appointments');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, profile, isAdmin, isTeacher]);

  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const handleCancelClick = (id: string) => {
    console.log('AppointmentList: handleCancelClick triggered for id:', id);
    setCancelId(id);
  };

  const updateStatus = async (id: string, status: string) => {
    console.log(`AppointmentList: updateStatus called for id: ${id}, status: ${status}`);
    try {
      if (status === 'cancelled') {
        console.log('AppointmentList: Requesting backend cancellation for:', id);
        setCancelling(true);
        const response = await fetch('/api/cancel-appointment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appointmentId: id, userId: user?.uid, reason: '用戶取消預約' }),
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
        console.log('AppointmentList: Cancellation response:', data);
        if (!data.success) throw new Error(data.error || '取消失敗');
        toast.success('預約已取消，點數已退還');
        setCancelId(null);
      } else {
        const apptRef = doc(db, 'appointments', id);
        await updateDoc(apptRef, { 
          status,
          updatedAt: Timestamp.now()
        });
        toast.success(`預約狀態已更新為 ${status === 'confirmed' ? '已確認' : '已完成'}`);
      }
    } catch (error: any) {
      console.error('AppointmentList: Update status error:', error);
      toast.error('更新失敗：' + error.message);
    } finally {
      setCancelling(false);
    }
  };

  const handleReviewSubmit = async () => {
    if (!reviewAppt || !comment.trim()) return;
    setSubmittingReview(true);
    try {
      const response = await fetch('/api/submit-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: reviewAppt.id,
          clientId: user.uid,
          teacherId: reviewAppt.teacherId,
          serviceId: reviewAppt.serviceId,
          rating,
          comment
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Review submission failed:', response.status, errorText);
        throw new Error(errorText || '提交失敗');
      }
      
      const data = await response.json();
      if (!data.success) throw new Error(data.error || '提交失敗');

      toast.success('感謝您的評價！');
      setReviewAppt(null);
      setComment('');
      setRating(5);
    } catch (error: any) {
      console.error('Review error:', error);
      let errorMessage = error.message;
      try {
        const parsed = JSON.parse(error.message);
        if (parsed.error) errorMessage = parsed.error;
      } catch (e) {
        // Not JSON, use as is
      }
      toast.error('評價失敗: ' + errorMessage);
    } finally {
      setSubmittingReview(false);
    }
  };

  const confirmCompleted = async (id: string) => {
    try {
      const response = await fetch(`/api/appointments/${id}/confirm-client-completed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user?.uid }),
      });
      
      if (!response.ok) throw new Error('確認失敗');
      const data = await response.json();
      if (data.success) {
        toast.success('已確認服務完成');
      }
    } catch (error: any) {
      toast.error('操作失敗: ' + error.message);
    }
  };

  const [rescheduleAppt, setRescheduleAppt] = useState<any>(null);
  const [newDate, setNewDate] = useState<Date | undefined>(new Date());
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState(false);

  // Fetch available slots for rescheduling
  useEffect(() => {
    if (!rescheduleAppt || !newDate) return;

    const fetchSlots = async () => {
      const teacherId = rescheduleAppt.teacherId;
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
  }, [rescheduleAppt, newDate]);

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

  const getStatusBadge = (appt: any) => {
    if (appt.status === 'confirmed') {
      if (appt.teacherMarkedCompleted && !appt.clientConfirmedCompleted) {
         return <Badge variant="outline" className="text-blue-600 border-blue-600">待確認服務完成</Badge>;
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
        <h1 className="text-3xl font-bold tracking-tight">預約記錄</h1>
        <p className="text-slate-500">查看與管理所有的療癒時程</p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>時間</TableHead>
                <TableHead>{isTeacher ? '個案' : '療癒師'}</TableHead>
                <TableHead>服務項目</TableHead>
                <TableHead>點數</TableHead>
                <TableHead>狀態</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-slate-500">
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
                        <span>{isTeacher ? appt.clientName : appt.teacherName}</span>
                      </div>
                    </TableCell>
                    <TableCell>{appt.serviceName}</TableCell>
                    <TableCell>{appt.points} Pts</TableCell>
                    <TableCell>{getStatusBadge(appt)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {appt.status === 'completed' && !isTeacher && !appt.hasReview && (
                          <Button variant="outline" size="sm" onClick={() => setReviewAppt(appt)}>
                            <MessageSquare className="mr-1 h-4 w-4" />
                            評價服務
                          </Button>
                        )}
                        {(appt.status === 'confirmed' || appt.status === 'pending') && !isTeacher && (
                          <div className="flex gap-2">
                            {appt.status === 'confirmed' && appt.teacherMarkedCompleted && !appt.clientConfirmedCompleted && (
                              <Button variant="default" size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => confirmCompleted(appt.id)}>
                                <CheckCircle className="mr-1 h-4 w-4" />
                                確認完成
                              </Button>
                            )}
                            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => handleCancelClick(appt.id)}>
                              <XCircle className="mr-1 h-4 w-4" />
                              取消預約
                            </Button>
                          </div>
                        )}
                        {appt.status === 'confirmed' && (
                          <Button variant="outline" size="sm" onClick={() => {
                            setRescheduleAppt(appt);
                            setNewDate(appt.displayTime);
                            setSelectedSlot(format(appt.displayTime, 'HH:mm'));
                          }}>
                            <Edit2 className="mr-1 h-4 w-4" />
                            更改時間
                          </Button>
                        )}
                        {(isTeacher || isAdmin) && appt.status === 'pending' && (
                          <>
                            <Button variant="ghost" size="icon" className="text-green-600" onClick={() => updateStatus(appt.id, 'confirmed')}>
                              <CheckCircle className="h-5 w-5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="text-red-600" onClick={() => updateStatus(appt.id, 'cancelled')}>
                              <XCircle className="h-5 w-5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!rescheduleAppt} onOpenChange={(open) => !open && setRescheduleAppt(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>更改預約時間</DialogTitle>
            <DialogDescription>
              請選擇新的日期與時段。更改後療癒師將會收到通知。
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

      <Dialog open={!!reviewAppt} onOpenChange={(open) => !open && setReviewAppt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>分享療癒心得</DialogTitle>
            <DialogDescription>
              您的評價將會顯示在療癒師的個人頁面中，幫助其他個案做選擇。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>評分</Label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Button 
                    key={s} 
                    variant="ghost" 
                    size="icon" 
                    onClick={() => setRating(s)}
                    className={rating >= s ? 'text-yellow-500' : 'text-slate-300'}
                  >
                    <Star className="h-6 w-6 fill-current" />
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="comment">心得內容</Label>
              <Textarea 
                id="comment" 
                placeholder="請分享您的療癒體驗..." 
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewAppt(null)}>取消</Button>
            <Button onClick={handleReviewSubmit} disabled={!comment.trim() || submittingReview}>
              {submittingReview && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              送出評價
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelId} onOpenChange={(open) => !open && setCancelId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>取消預約</DialogTitle>
            <DialogDescription>
              確定要取消此預約嗎？點數將會全額退回至您的帳戶。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelId(null)}>返回</Button>
            <Button variant="destructive" onClick={() => cancelId && updateStatus(cancelId, 'cancelled')} disabled={cancelling}>
              {cancelling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              確認取消
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
