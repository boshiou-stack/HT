import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, getDoc, getDocs, doc, Timestamp } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Calendar } from '@/components/ui/calendar';
import { Loader2, ChevronRight, CheckCircle2, Star, MessageSquare, Award, BookOpen, Clock3, PlayCircle, User, ShieldCheck, Zap, Globe } from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { format, addMinutes, parse, isSameDay, startOfDay } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useNavigate } from 'react-router-dom';

export default function ClientBooking() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [teachers, setTeachers] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [step, setStep] = useState(1); // 1: Select Teacher, 2: Select Service, 3: Select Time, 4: Confirm
  const [selectedTeacher, setSelectedTeacher] = useState<any>(null);
  const [selectedService, setSelectedService] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  
  const [bookingLoading, setBookingLoading] = useState(false);
  const [viewingTeacher, setViewingTeacher] = useState<any>(null);

  // Fetch teachers and their reviews
  useEffect(() => {
    const usersRef = collection(db, 'users');
    const q = query(usersRef, where('role', 'in', ['teacher', 'admin']));
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const allUsers = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const teacherUsers = allUsers.filter((u: any) => u.role === 'teacher' || u.role === 'admin');
      
      const teachersWithReviews = await Promise.all(teacherUsers.map(async (teacher: any) => {
        const reviewsQuery = query(
          collection(db, 'reviews'),
          where('teacherId', '==', teacher.id),
          where('status', '==', 'visible')
        );
        const reviewsSnapshot = await getDocs(reviewsQuery);
        const reviews = reviewsSnapshot.docs.map(d => d.data());
        const avgRating = reviews.length > 0 
          ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length 
          : 0;
        
        return {
          ...teacher,
          reviews,
          avgRating
        };
      }));

      setTeachers(teachersWithReviews);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });
    return () => unsubscribe();
  }, []);

  // Fetch services when teacher is selected
  useEffect(() => {
    if (!selectedTeacher) return;
    const q = query(collection(db, 'services'), where('teacherId', '==', selectedTeacher.id), where('active', '==', true));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setServices(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
    });
    return () => unsubscribe();
  }, [selectedTeacher]);

  // Calculate available slots
  useEffect(() => {
    if (!selectedTeacher || !selectedDate || !selectedService) return;

    const teacherId = selectedTeacher.id;

    const fetchAvailability = async () => {
      const availDoc = await getDoc(doc(db, 'availability', teacherId));
      
      const startOfSelectedDay = startOfDay(selectedDate);
      const endOfSelectedDay = new Date(startOfSelectedDay);
      endOfSelectedDay.setDate(endOfSelectedDay.getDate() + 1);

      const appointmentsQuery = query(
        collection(db, 'appointments'),
        where('teacherId', '==', teacherId),
        where('startTime', '>=', Timestamp.fromDate(startOfSelectedDay)),
        where('startTime', '<', Timestamp.fromDate(endOfSelectedDay)),
        where('status', 'in', ['pending', 'confirmed'])
      );
      
      const appointmentsSnapshot = await getDocs(appointmentsQuery);
      const bookedRanges = appointmentsSnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          start: data.startTime.toDate(),
          end: data.endTime.toDate()
        };
      });

      if (availDoc.exists()) {
        const data = availDoc.data();
        const dateKey = format(selectedDate, 'yyyy-MM-dd');
        const dayIndex = selectedDate.getDay().toString();
        
        let daySlots: any[] = [];
        if (data.exceptions && data.exceptions[dateKey]) {
          daySlots = data.exceptions[dateKey];
        } else if (data.weekly && data.weekly[dayIndex]) {
          daySlots = data.weekly[dayIndex];
        } else if (data.schedule && data.schedule[dayIndex]) {
          daySlots = data.schedule[dayIndex];
        }
        
        if (!Array.isArray(daySlots)) {
          daySlots = [];
        }
        
        const slots: string[] = [];
        const duration = selectedService.duration;

        daySlots.forEach((timeStr: any) => {
          if (typeof timeStr !== 'string') return;
          const current = parse(timeStr, 'HH:mm', selectedDate);
          let allAvailable = true;
          const serviceDuration = selectedService.duration;
          const serviceEndTime = addMinutes(current, serviceDuration);

          // Check if the entire service duration is within teacher's available slots
          for (let t = 0; t < serviceDuration; t += 30) {
            const checkTimeStr = format(addMinutes(current, t), 'HH:mm');
            if (!daySlots.includes(checkTimeStr)) {
              allAvailable = false;
              break;
            }
          }

          if (!allAvailable) return;

          // Check if the proposed appointment [current, serviceEndTime] overlaps with any booked range
          const isOverlapping = bookedRanges.some(range => {
            // Overlap condition: start1 < end2 && start2 < end1
            return current < range.end && range.start < serviceEndTime;
          });

          if (!isOverlapping) {
            slots.push(timeStr);
          }
        });
        setAvailableSlots(slots);
      } else {
        setAvailableSlots([]);
      }
    };

    fetchAvailability();
  }, [selectedTeacher, selectedDate, selectedService]);

  const handleBooking = async () => {
    if (!user) {
      toast.info('請先登入以進行預約');
      navigate('/login?redirect=/');
      return;
    }
    
    if (!selectedTeacher || !selectedService || !selectedDate || !selectedSlot) return;
    
    if ((profile?.points || 0) < selectedService.points) {
      toast.error('點數不足，請先儲值');
      return;
    }

    setBookingLoading(true);
    try {
      const startTime = parse(selectedSlot, 'HH:mm', selectedDate);
      const endTime = addMinutes(startTime, selectedService.duration);

      const response = await fetch('/api/book-with-points', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.uid,
          teacherId: selectedTeacher.id,
          serviceId: selectedService.id,
          serviceName: selectedService.name,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          points: selectedService.points
        }),
      });

      const data = await response.json();
      if (data.success) {
        setStep(5);
        toast.success('預約成功，已扣除點數');
      } else {
        throw new Error(data.error || '預約失敗');
      }
    } catch (error: any) {
      console.error('Booking error:', error);
      toast.error(error.message || '預約失敗，請稍後再試');
    } finally {
      setBookingLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('success') === 'true') {
      setStep(5);
      // Clean up URL
      window.history.replaceState({}, '', window.location.pathname);
    } else if (params.get('cancel') === 'true') {
      toast.error('付款已取消');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      {step === 1 && (
        <div className="relative overflow-hidden bg-slate-900 py-24 md:py-32 text-white">
          <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=2071&auto=format&fit=crop')] opacity-20 bg-cover bg-center"></div>
          <div className="absolute inset-0 bg-gradient-to-b from-blue-600/20 via-slate-900/60 to-slate-900"></div>
          <div className="relative z-10 p-4 md:p-8 max-w-5xl mx-auto text-center space-y-8">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="inline-block px-4 py-1.5 mb-2 bg-blue-500/20 border border-blue-500/30 rounded-full text-blue-400 text-sm font-semibold tracking-wide"
            >
              🧘 靈感湧現，開啟內在對話
            </motion.div>
            <motion.h1 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.1]"
            >
              喚醒您的 <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-300">內在能量</span>
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-xl md:text-2xl text-slate-300 max-w-3xl mx-auto font-light leading-relaxed"
            >
              我們連結了全球資深的身心靈療癒師，為您提供專業的能量平衡與靈性諮詢。
              今天就開始您的私人療癒時光。
            </motion.p>
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="flex flex-wrap justify-center gap-6 pt-6"
            >
              <Button size="lg" className="bg-blue-600 hover:bg-blue-700 text-white px-10 h-14 text-xl rounded-full shadow-lg shadow-blue-500/30 transition-all hover:scale-105" onClick={() => {
                const element = document.getElementById('teacher-list');
                element?.scrollIntoView({ behavior: 'smooth' });
              }}>
                尋找療癒師
              </Button>
              {!user && (
                <Button size="lg" variant="outline" className="border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 px-10 h-14 text-xl rounded-full bg-transparent transition-all" onClick={() => navigate('/login')}>
                  免費註冊
                </Button>
              )}
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="pt-16 grid grid-cols-2 md:grid-cols-4 gap-8 opacity-60 grayscale hover:grayscale-0 transition-all"
            >
              <div className="flex flex-col items-center gap-1">
                <span className="text-3xl font-bold">500+</span>
                <span className="text-xs uppercase tracking-widest text-slate-400 font-bold">療癒導師</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-3xl font-bold">10k+</span>
                <span className="text-xs uppercase tracking-widest text-slate-400 font-bold">心靈諮詢</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-3xl font-bold">4.9/5</span>
                <span className="text-xs uppercase tracking-widest text-slate-400 font-bold">安心好評</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-3xl font-bold">24/7</span>
                <span className="text-xs uppercase tracking-widest text-slate-400 font-bold">預約導引</span>
              </div>
            </motion.div>
          </div>
        </div>
      )}

      <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-16">
        {user && (
          <div className="flex items-center gap-4 mb-4 overflow-x-auto pb-2 no-scrollbar border-b">
            {[1, 2, 3, 4].map((s) => (
              <div key={s} className="flex items-center shrink-0">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${step >= s ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'}`}>
                  {s}
                </div>
                <div className={`ml-2 text-sm font-medium ${step === s ? 'text-blue-600' : 'text-slate-500'}`}>
                  {s === 1 ? '選擇老師' : s === 2 ? '選擇服務' : s === 3 ? '選擇時間' : '確認預約'}
                </div>
                {s < 4 && <ChevronRight className="mx-4 h-4 w-4 text-slate-300" />}
              </div>
            ))}
          </div>
        )}

      {step === 1 && (
        <>
          {/* Why Choose Us Section */}
          <div className="py-12 grid grid-cols-1 md:grid-cols-3 gap-8 border-y border-slate-100">
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="font-bold text-lg">嚴選師資</h3>
              <p className="text-sm text-slate-500">所有療癒師皆經過實名認證與背景審核，服務品質有保障。</p>
            </div>
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-cyan-100 text-cyan-600 rounded-2xl flex items-center justify-center mx-auto">
                <Zap className="h-6 w-6" />
              </div>
              <h3 className="font-bold text-lg">快速癒約</h3>
              <p className="text-sm text-slate-500">透明的預約系統，讓您在 30 秒內找到平靜，不受時空限制。</p>
            </div>
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
                <Globe className="h-6 w-6" />
              </div>
              <h3 className="font-bold text-lg">多元途徑</h3>
              <p className="text-sm text-slate-500">從能量療癒到牌卡諮詢，滿足您全方位的靈魂成長需求。</p>
            </div>
          </div>

          <div id="teacher-list" className="space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 text-center md:text-left">推薦導師</h2>
              <p className="text-slate-500 text-center md:text-left">嚴選優質療癒導師，給您最深沉的轉化體驗</p>
            </div>
            <div className="flex justify-center gap-2">
              <Badge variant="outline" className="cursor-pointer hover:bg-slate-100 px-4 py-1">熱門</Badge>
              <Badge variant="outline" className="cursor-pointer hover:bg-slate-100 px-4 py-1">最新</Badge>
              <Badge variant="outline" className="cursor-pointer hover:bg-slate-100 px-4 py-1">高評價</Badge>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {teachers.map((teacher, idx) => (
              <motion.div
                key={teacher.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05 }}
              >
                <Card className="hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 group flex flex-col h-full border-slate-200 overflow-hidden">
                  <div 
                    className="relative h-48 bg-slate-100 overflow-hidden cursor-pointer"
                    onClick={() => setViewingTeacher(teacher)}
                  >
                    {teacher.avatar || teacher.photoURL ? (
                      <img 
                        src={teacher.avatar || teacher.photoURL} 
                        alt={teacher.name} 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-slate-200 text-slate-400">
                        <User className="h-16 w-16" />
                      </div>
                    )}
                    <div className="absolute bottom-4 left-4">
                      <Badge className="bg-white/90 text-slate-900 border-none shadow-sm backdrop-blur-sm">
                        <Star className="h-3 w-3 fill-yellow-500 text-yellow-500 mr-1" />
                        {teacher.avgRating.toFixed(1)}
                      </Badge>
                    </div>
                  </div>

                  <CardHeader className="relative">
                    <CardTitle className="text-xl font-bold group-hover:text-blue-600 transition-colors">{teacher.name}</CardTitle>
                    <p className="text-sm font-medium text-blue-600/80">{teacher.bio || "專業療癒師"}</p>
                  </CardHeader>
                  
                  <CardContent className="flex-1 space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {(teacher.specialties || ['能量療癒', '靈性諮詢']).slice(0, 3).map((spec: string) => (
                        <Badge key={spec} variant="secondary" className="bg-slate-100 text-[10px] text-slate-600 font-normal">
                          {spec}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                  
                  <CardFooter className="pt-0 flex gap-2">
                    <Button 
                      variant="outline" 
                      className="flex-1 border-slate-200 hover:bg-slate-50"
                      onClick={() => setViewingTeacher(teacher)}
                    >
                      查看詳情
                    </Button>
                    <Button 
                      className="flex-1 bg-slate-900 hover:bg-slate-800 text-white"
                      onClick={() => {
                        setSelectedTeacher(teacher);
                        setStep(2);
                      }}
                    >
                      立即預約
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </>
      )}

      {/* Teacher Profile Detail Modal */}
      <Dialog open={!!viewingTeacher} onOpenChange={(open) => !open && setViewingTeacher(null)}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden rounded-2xl border-none">
          {viewingTeacher && (
            <div className="flex flex-col md:flex-row h-full max-h-[90vh] overflow-y-auto overflow-x-hidden no-scrollbar">
              <div className="md:w-2/5 relative h-64 md:h-auto overflow-hidden">
                {viewingTeacher.avatar || viewingTeacher.photoURL ? (
                  <img src={viewingTeacher.avatar || viewingTeacher.photoURL} alt={viewingTeacher.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100">
                    <User className="h-20 w-20 text-slate-300" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent md:hidden"></div>
                <div className="absolute bottom-4 left-4 md:hidden text-white">
                  <h3 className="text-xl font-bold">{viewingTeacher.name}</h3>
                  <div className="flex items-center gap-1">
                    <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" />
                    <span>{viewingTeacher.avgRating.toFixed(1)}</span>
                  </div>
                </div>
              </div>
              
              <div className="md:w-3/5 p-6 md:p-8 space-y-6">
                <div>
                  <div className="hidden md:flex justify-between items-start mb-2">
                    <h3 className="text-3xl font-bold text-slate-900">{viewingTeacher.name}</h3>
                    <Badge className="bg-yellow-100 text-yellow-700 border-none px-3">
                      <Star className="h-4 w-4 fill-yellow-600 text-yellow-600 mr-1" />
                      {viewingTeacher.avgRating.toFixed(1)}
                    </Badge>
                  </div>
                  <p className="text-lg font-medium text-blue-600">{viewingTeacher.bio || "專業導師分享心靈契機"}</p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-slate-500 font-medium border-b pb-2">
                    <Award className="h-5 w-5 text-blue-500" />
                    <span>領域與特長</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(viewingTeacher.specialties || ['能量平衡', '脈輪調整', '靜心冥想']).map((spec: string) => (
                      <Badge key={spec} variant="outline" className="text-blue-600 border-blue-200 bg-blue-50 px-3 py-1">
                        {spec}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-slate-500 font-medium border-b pb-2">
                    <BookOpen className="h-5 w-5 text-blue-500" />
                    <span>自我介紹</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {viewingTeacher.detailedBio || viewingTeacher.bio || "這位導師目前尚未提供詳細介紹。"}
                  </p>
                </div>

                <div className="pt-6 flex gap-4">
                  <Button 
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white h-12 text-lg rounded-xl"
                    onClick={() => {
                      setSelectedTeacher(viewingTeacher);
                      setStep(2);
                      setViewingTeacher(null);
                    }}
                  >
                    現在預約
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {step === 2 && (
        <div className="space-y-6">
          <Button variant="ghost" onClick={() => setStep(1)} className="mb-4">← 返回選擇老師</Button>
          <div className="grid md:grid-cols-2 gap-6">
            {services.map((service) => (
              <Card key={service.id} className="hover:border-blue-500 cursor-pointer transition-all" onClick={() => {
                setSelectedService(service);
                setStep(3);
              }}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <CardTitle>{service.name}</CardTitle>
                    <Badge variant="secondary">{service.points} Pts</Badge>
                  </div>
                  <CardDescription>{service.duration} 分鐘</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-600">{service.description}</p>
                </CardContent>
                <CardFooter>
                  <Button variant="outline" className="w-full">選擇此服務</Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          <Button variant="ghost" onClick={() => setStep(2)} className="mb-4">← 返回選擇服務</Button>
          <div className="grid md:grid-cols-2 gap-8">
            <Card>
              <CardHeader>
                <CardTitle>選擇日期</CardTitle>
              </CardHeader>
              <CardContent>
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  className="rounded-md border"
                  disabled={(date) => date < startOfDay(new Date())}
                  locale={zhTW}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>選擇時段</CardTitle>
                <CardDescription>{selectedDate ? format(selectedDate, 'yyyy/MM/dd') : '請先選擇日期'}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-2">
                  {availableSlots.length === 0 ? (
                    <p className="col-span-3 text-center py-8 text-slate-500 italic">此日無可用時段</p>
                  ) : (
                    availableSlots.map((slot) => (
                      <Button 
                        key={slot} 
                        variant={selectedSlot === slot ? 'default' : 'outline'}
                        onClick={() => setSelectedSlot(slot)}
                        className="text-sm"
                      >
                        {slot}
                      </Button>
                    ))
                  )}
                </div>
              </CardContent>
              <CardFooter>
                <Button 
                  className="w-full" 
                  disabled={!selectedSlot} 
                  onClick={() => setStep(4)}
                >
                  下一步
                </Button>
              </CardFooter>
            </Card>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="max-w-md mx-auto space-y-6">
          <Button variant="ghost" onClick={() => setStep(3)} className="mb-4">← 返回選擇時間</Button>
          <Card>
            <CardHeader>
              <CardTitle>確認預約資訊</CardTitle>
              <CardDescription>請確認以下資訊是否正確</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between py-2 border-b">
                <span className="text-slate-500">老師</span>
                <span className="font-medium">{selectedTeacher?.name}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-slate-500">服務</span>
                <span className="font-medium">{selectedService?.name}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-slate-500">日期</span>
                <span className="font-medium">{selectedDate && format(selectedDate, 'yyyy/MM/dd')}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-slate-500">時間</span>
                <span className="font-medium">{selectedSlot}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-slate-500">時長</span>
                <span className="font-medium">{selectedService?.duration} 分鐘</span>
              </div>
              <div className="flex justify-between py-4 text-lg font-bold">
                <span>所需點數</span>
                <span className="text-blue-600">{selectedService?.points} Pts</span>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-3">
              <Button 
                className="w-full h-12 text-lg" 
                onClick={handleBooking}
                disabled={bookingLoading}
              >
                {bookingLoading ? <Loader2 className="animate-spin" /> : '確認預約'}
              </Button>
              {(profile?.points || 0) < selectedService?.points && (
                <p className="text-xs text-red-500 text-center">
                  點數不足，請先購買點數
                </p>
              )}
            </CardFooter>
          </Card>
        </div>
      )}

      {step === 5 && (
        <div className="max-w-md mx-auto text-center space-y-6 py-12">
          <div className="flex justify-center">
            <CheckCircle2 className="h-24 w-24 text-green-500" />
          </div>
          <h2 className="text-3xl font-bold">預約成功！</h2>
          <p className="text-slate-600">您的預約已完成，老師將會收到通知。</p>
          <Button className="w-full" onClick={() => {
            setStep(1);
            setSelectedTeacher(null);
            setSelectedService(null);
            setSelectedSlot(null);
          }}>
            返回首頁
          </Button>
        </div>
      )}

    </div>
  </div>
  );
}
