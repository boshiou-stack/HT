import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { Loader2, Save, Calendar as CalendarIcon, Clock, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { format, isBefore, startOfDay } from 'date-fns';
import { zhTW } from 'date-fns/locale';

const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2).toString().padStart(2, '0');
  const min = (i % 2 === 0 ? '00' : '30');
  return `${hour}:${min}`;
});

export default function AvailabilitySettings() {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [schedule, setSchedule] = useState<any>({ weekly: {}, exceptions: {} });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = onSnapshot(doc(db, 'availability', user.uid), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        // Handle migration from old format if necessary
        if (data.schedule && !data.weekly) {
          setSchedule({ weekly: data.schedule, exceptions: {} });
        } else {
          setSchedule({ 
            weekly: data.weekly || {}, 
            exceptions: data.exceptions || {} 
          });
        }
      } else {
        setSchedule({ weekly: {}, exceptions: {} });
      }
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `availability/${user.uid}`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const dateKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : '';
  const dayIndex = selectedDate ? selectedDate.getDay().toString() : '';
  
  // Current slots for the selected date (either exception or weekly default)
  const currentSlots = (selectedDate && schedule.exceptions?.[dateKey]) 
    ? schedule.exceptions[dateKey] 
    : (schedule.weekly?.[dayIndex] || []);

  const isException = !!(selectedDate && schedule.exceptions?.[dateKey]);

  const toggleSlot = (time: string) => {
    if (!selectedDate) return;
    
    const newSchedule = { ...schedule };
    const targetKey = dateKey;
    
    // If we are editing a day that doesn't have an exception yet, 
    // we initialize it with the weekly default so the user can modify it.
    if (!newSchedule.exceptions[targetKey]) {
      newSchedule.exceptions[targetKey] = [...(newSchedule.weekly[dayIndex] || [])];
    }
    
    const slots = newSchedule.exceptions[targetKey];
    const index = slots.indexOf(time);
    if (index > -1) {
      slots.splice(index, 1);
    } else {
      slots.push(time);
      slots.sort();
    }
    
    setSchedule(newSchedule);
  };

  const setAsDefault = () => {
    if (!selectedDate) return;
    const newSchedule = { ...schedule };
    newSchedule.weekly[dayIndex] = [...(schedule.exceptions[dateKey] || [])];
    setSchedule(newSchedule);
    toast.info(`已將此時段設為每週 ${format(selectedDate, 'EEEE', { locale: zhTW })} 的預設時段`);
  };

  const resetToDefault = () => {
    if (!selectedDate) return;
    const newSchedule = { ...schedule };
    delete newSchedule.exceptions[dateKey];
    setSchedule(newSchedule);
    toast.info('已恢復為每週預設時段');
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'availability', user.uid), {
        teacherId: user.uid,
        weekly: schedule.weekly,
        exceptions: schedule.exceptions,
        updatedAt: new Date().toISOString()
      });
      toast.success('可用時間已儲存');
    } catch (error) {
      console.error('Error saving availability:', error);
      toast.error('儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  const isPast = selectedDate ? isBefore(startOfDay(selectedDate), startOfDay(new Date())) : false;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">療癒服務時段設定</h1>
          <p className="text-slate-500">請選擇日期，並設定您可提供療癒服務的空檔時段</p>
        </div>
        <Button onClick={handleSave} disabled={saving} size="lg" className="w-full md:w-auto">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          儲存所有變更
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Calendar */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-blue-500" />
              選擇日期
            </CardTitle>
            <CardDescription>選擇您想要調整時段的日期</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center p-0 pb-6">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              className="rounded-md border shadow-sm"
              locale={zhTW}
            />
          </CardContent>
        </Card>

        {/* Right: Time Slots */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex justify-between items-start">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-500" />
                  {selectedDate ? format(selectedDate, 'yyyy年MM月dd日 (EEEE)', { locale: zhTW }) : '請選擇日期'}
                </CardTitle>
                <CardDescription>
                  {isException ? (
                    <span className="text-orange-600 font-medium flex items-center gap-1 mt-1">
                      <AlertCircle className="h-3 w-3" />
                      此日期已設定特殊時段
                    </span>
                  ) : (
                    <span className="text-slate-500">目前使用每週預設時段</span>
                  )}
                </CardDescription>
              </div>
              {selectedDate && !isPast && (
                <div className="flex gap-2">
                  {isException && (
                    <Button variant="outline" size="sm" onClick={resetToDefault}>
                      恢復預設
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={setAsDefault}>
                    設為每週預設
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isPast ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <AlertCircle className="h-12 w-12 mb-2 opacity-20" />
                <p>無法編輯過去日期的時段</p>
              </div>
            ) : selectedDate ? (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {TIME_SLOTS.map((time) => {
                  const isSelected = currentSlots.includes(time);
                  return (
                    <Button
                      key={time}
                      variant={isSelected ? "default" : "outline"}
                      size="sm"
                      className="text-xs px-1"
                      onClick={() => toggleSlot(time)}
                    >
                      {time}
                    </Button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-center py-12 text-slate-400 italic">
                請從左側日曆選擇一個日期
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
