import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc, addDoc, setDoc, Timestamp } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Loader2, Users, Briefcase, Calendar, DollarSign, UserPlus, Pencil, Trash2, Ban, CheckCircle, Wallet, History, Star, EyeOff, Eye, Coins, LayoutGrid } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';

export default function AdminDashboard() {
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [pointPackages, setPointPackages] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [allServices, setAllServices] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalHealers: 0,
    totalAppointments: 0,
    totalPointsPurchased: 0,
    totalRevenue: 0
  });
  const [loading, setLoading] = useState(true);
  
  // User Form State
  const [isUserDialogOpen, setIsUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: 'client',
    status: 'active'
  });
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;

    const unsubscribeUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      const userData = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setUsers(userData);
      
      const teachers = userData.filter(u => u.role === 'teacher').length;
      setStats(prev => ({ ...prev, totalUsers: userData.length, totalHealers: teachers }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    const unsubscribeAppts = onSnapshot(collection(db, 'appointments'), (snapshot) => {
      const appts = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setAppointments(appts);
      setStats(prev => ({ ...prev, totalAppointments: appts.length }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'appointments');
    });

    const unsubscribeReviews = onSnapshot(collection(db, 'reviews'), (snapshot) => {
      const reviewData = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setReviews(reviewData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'reviews');
    });

    const unsubscribeTemplates = onSnapshot(collection(db, 'serviceTemplates'), (snapshot) => {
      const templateData = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setTemplates(templateData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'serviceTemplates');
    });

    const unsubscribePackages = onSnapshot(collection(db, 'pointPackages'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setPointPackages(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'pointPackages');
    });

    const unsubscribeTransactions = onSnapshot(collection(db, 'transactions'), (snapshot) => {
      const txs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setTransactions(txs);
      
      const purchaseTxs = txs.filter(t => t.type === 'purchase');
      const points = purchaseTxs.reduce((acc, curr) => acc + (curr.points || 0), 0);
      setStats(prev => ({ ...prev, totalPointsPurchased: points }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    });

    const unsubscribeAllServices = onSnapshot(collection(db, 'services'), (snapshot) => {
      const services = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as any[];
      setAllServices(services);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'services');
    });

    return () => {
      unsubscribeUsers();
      unsubscribeAppts();
      unsubscribeReviews();
      unsubscribeTemplates();
      unsubscribePackages();
      unsubscribeTransactions();
      unsubscribeAllServices();
    };
  }, [isAdmin]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormData({ name: '', email: '', role: 'client', status: 'active' });
    setIsUserDialogOpen(true);
  };

  const handleOpenEdit = (user: any) => {
    setEditingUser(user);
    setFormData({
      name: user.name || '',
      email: user.email || '',
      role: user.role || 'client',
      status: user.status || 'active'
    });
    setIsUserDialogOpen(true);
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    try {
      if (editingUser) {
        await updateDoc(doc(db, 'users', editingUser.id), {
          ...formData,
          updatedAt: new Date().toISOString()
        });
        toast.success('使用者資料已更新');
      } else {
        await addDoc(collection(db, 'users'), {
          ...formData,
          uid: '', // Will be linked on first sign-in
          createdAt: new Date().toISOString()
        });
        toast.success('使用者已新增，系統將在該使用者登入時自動連結帳號');
      }
      setIsUserDialogOpen(false);
    } catch (error) {
      console.error('User submit error:', error);
      toast.error('操作失敗');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('確定要刪除此使用者嗎？此操作不可恢復。')) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
      toast.success('使用者已刪除');
    } catch (error) {
      console.error('Delete user error:', error);
      toast.error('刪除失敗');
    }
  };

  const toggleUserStatus = async (user: any) => {
    const newStatus = user.status === 'suspended' ? 'active' : 'suspended';
    try {
      await updateDoc(doc(db, 'users', user.id), { status: newStatus });
      toast.success(newStatus === 'suspended' ? '使用者已停權' : '使用者已恢復');
    } catch (error) {
      console.error('Toggle status error:', error);
      toast.error('操作失敗');
    }
  };

  const updateUserRole = async (userId: string, newRole: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      toast.success('使用者權限已更新');
    } catch (error) {
      console.error('Update role error:', error);
      toast.error('更新失敗');
    }
  };

  const toggleReviewVisibility = async (review: any) => {
    const newStatus = review.status === 'hidden' ? 'visible' : 'hidden';
    try {
      await updateDoc(doc(db, 'reviews', review.id), { status: newStatus });
      toast.success(newStatus === 'hidden' ? '評價已隱藏' : '評價已顯示');
    } catch (error) {
      console.error('Toggle review error:', error);
      toast.error('操作失敗');
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm('確定要刪除此評價嗎？此操作不可恢復。')) return;
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      toast.success('評價已刪除');
    } catch (error) {
      console.error('Delete review error:', error);
      toast.error('刪除失敗');
    }
  };

  const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [templateFormData, setTemplateFormData] = useState({
    name: '',
    description: '',
    defaultDuration: 60,
    category: '',
    active: true
  });

  const handleSaveTemplate = async () => {
    if (!templateFormData.name) return;
    setFormLoading(true);
    try {
      if (editingTemplate) {
        await updateDoc(doc(db, 'serviceTemplates', editingTemplate.id), {
          ...templateFormData,
          updatedAt: Timestamp.now()
        });
        toast.success('服務項目已更新');
      } else {
        const id = crypto.randomUUID();
        await setDoc(doc(db, 'serviceTemplates', id), {
          ...templateFormData,
          id,
          createdAt: Timestamp.now()
        });
        toast.success('服務項目已新增');
      }
      setIsTemplateDialogOpen(false);
      setEditingTemplate(null);
      setTemplateFormData({ name: '', description: '', defaultDuration: 60, category: '', active: true });
    } catch (error) {
      console.error('Save template error:', error);
      toast.error('儲存失敗');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('確定要刪除此服務項目嗎？')) return;
    try {
      await deleteDoc(doc(db, 'serviceTemplates', id));
      toast.success('服務項目已刪除');
    } catch (error) {
      console.error('Delete template error:', error);
      toast.error('刪除失敗');
    }
  };

  const [isPackageDialogOpen, setIsPackageDialogOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<any>(null);
  const [packageFormData, setPackageFormData] = useState({
    name: '',
    points: 100,
    price: 100,
    active: true
  });

  const handleSavePackage = async () => {
    if (!packageFormData.name) return;
    setFormLoading(true);
    try {
      if (editingPackage) {
        await updateDoc(doc(db, 'pointPackages', editingPackage.id), {
          ...packageFormData,
          updatedAt: Timestamp.now()
        });
        toast.success('點數方案已更新');
      } else {
        const id = crypto.randomUUID();
        await setDoc(doc(db, 'pointPackages', id), {
          ...packageFormData,
          id,
          createdAt: Timestamp.now()
        });
        toast.success('點數方案已新增');
      }
      setIsPackageDialogOpen(false);
      setEditingPackage(null);
      setPackageFormData({ name: '', points: 100, price: 100, active: true });
    } catch (error) {
      console.error('Save package error:', error);
      toast.error('儲存失敗');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeletePackage = async (id: string) => {
    if (!confirm('確定要刪除此點數方案嗎？')) return;
    try {
      await deleteDoc(doc(db, 'pointPackages', id));
      toast.success('點數方案已刪除');
    } catch (error) {
      console.error('Delete package error:', error);
      toast.error('刪除失敗');
    }
  };

  const seedDefaultPackages = async () => {
    if (!confirm('確定要生成預設的 4 個點數方案嗎？(500, 1000+50%, 2000+10%, 5000+15%)')) return;
    setLoading(true);
    try {
      const defaults = [
        { name: '基礎方案', points: 500, price: 500, active: true },
        { name: '超值方案 (贈5%)', points: 1050, price: 1000, active: true },
        { name: '進階方案 (贈10%)', points: 2200, price: 2000, active: true },
        { name: '白金方案 (贈15%)', points: 5750, price: 5000, active: true },
      ];

      for (const pkg of defaults) {
        const id = crypto.randomUUID();
        await setDoc(doc(db, 'pointPackages', id), {
          ...pkg,
          id,
          createdAt: Timestamp.now()
        });
      }
      toast.success('預設方案已生成');
    } catch (error) {
      console.error('Seed error:', error);
      toast.error('生成失敗');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  const teachers = users.filter(u => u.role === 'teacher');

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">系統管理總覽</h1>
          <p className="text-slate-500">監控系統運行狀況與管理使用者權限</p>
        </div>
        <Button onClick={handleOpenAdd}>
          <UserPlus className="mr-2 h-4 w-4" />
          新增使用者
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">總使用者</CardTitle>
            <Users className="h-4 w-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalUsers}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">療癒師數量</CardTitle>
            <Briefcase className="h-4 w-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalHealers}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">總預約數</CardTitle>
            <Calendar className="h-4 w-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalAppointments}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">總營收</CardTitle>
            <DollarSign className="h-4 w-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalRevenue.toLocaleString()} 點</div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="users" className="space-y-6">
        <TabsList>
          <TabsTrigger value="users" className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            使用者管理
          </TabsTrigger>
          <TabsTrigger value="teachers" className="flex items-center gap-2">
            <Briefcase className="h-4 w-4" />
            療癒師提領管理
          </TabsTrigger>
          <TabsTrigger value="reviews" className="flex items-center gap-2">
            <Star className="h-4 w-4" />
            評價管理
          </TabsTrigger>
          <TabsTrigger value="templates" className="flex items-center gap-2">
            <Briefcase className="h-4 w-4" />
            服務項目選單管理
          </TabsTrigger>
          <TabsTrigger value="all-services" className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4" />
            療癒師服務管理
          </TabsTrigger>
          <TabsTrigger value="packages" className="flex items-center gap-2">
            <Coins className="h-4 w-4" />
            點數方案管理
          </TabsTrigger>
          <TabsTrigger value="transactions" className="flex items-center gap-2">
            <History className="h-4 w-4" />
            交易紀錄
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle>使用者管理</CardTitle>
              <CardDescription>管理系統中的所有使用者及其權限狀態</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>使用者</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>狀態</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id} className={u.status === 'suspended' ? 'opacity-60 bg-slate-50' : ''}>
                      <TableCell className="font-medium">{u.name}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>
                        <Badge variant={u.role === 'admin' ? 'default' : u.role === 'teacher' ? 'secondary' : 'outline'}>
                          {u.role === 'admin' ? '管理員' : u.role === 'teacher' ? '療癒師' : '個案/客戶'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.status === 'suspended' ? 'destructive' : 'outline'} className={u.status !== 'suspended' ? 'text-green-600 border-green-600' : ''}>
                          {u.status === 'suspended' ? '已停權' : '正常'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button variant="ghost" size="icon" onClick={() => handleOpenEdit(u)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className={u.status === 'suspended' ? 'text-green-600' : 'text-orange-600'}
                          onClick={() => toggleUserStatus(u)}
                        >
                          {u.status === 'suspended' ? <CheckCircle className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDeleteUser(u.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="teachers">
          <Card>
            <CardHeader>
              <CardTitle>療癒師提領與統計</CardTitle>
              <CardDescription>查看療癒師的帳戶資訊與訂單金額統計</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>療癒師姓名</TableHead>
                    <TableHead>帳戶資訊</TableHead>
                    <TableHead>訂單總額</TableHead>
                    <TableHead>平台抽成</TableHead>
                    <TableHead className="text-right">療癒師實收</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teachers.map((teacher) => {
                    const teacherAppts = appointments.filter(a => a.teacherId === teacher.uid);
                    const totalAmount = teacherAppts.reduce((sum, a) => sum + (a.amount || 0), 0);
                    const totalFee = teacherAppts.reduce((sum, a) => sum + (a.platformFee || 0), 0);
                    const totalEarnings = teacherAppts.reduce((sum, a) => sum + (a.teacherEarnings || 0), 0);

                    return (
                      <TableRow key={teacher.id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium">{teacher.name}</span>
                            <span className="text-xs text-slate-500">{teacher.email}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {teacher.bankName ? (
                            <div className="flex flex-col text-xs">
                              <span className="flex items-center gap-1">
                                <Wallet className="h-3 w-3" />
                                {teacher.bankName}
                              </span>
                              <span className="text-slate-500">{teacher.bankAccount}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">未填寫</span>
                          )}
                        </TableCell>
                        <TableCell>${totalAmount.toLocaleString()}</TableCell>
                        <TableCell className="text-red-500">-${totalFee.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-bold text-green-600">
                          ${totalEarnings.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reviews">
          <Card>
            <CardHeader>
              <CardTitle>評價管理</CardTitle>
              <CardDescription>監控與管理客戶對服務的評價內容</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>評分</TableHead>
                    <TableHead>評價內容</TableHead>
                    <TableHead>個案</TableHead>
                    <TableHead>療癒師</TableHead>
                    <TableHead>狀態</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reviews.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-slate-500">
                        目前尚無評價記錄
                      </TableCell>
                    </TableRow>
                  ) : (
                    reviews.map((review) => {
                      const client = users.find(u => u.uid === review.clientId);
                      const teacher = users.find(u => u.uid === review.teacherId);
                      return (
                        <TableRow key={review.id} className={review.status === 'hidden' ? 'opacity-60 bg-slate-50' : ''}>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />
                              <span className="font-bold">{review.rating}</span>
                            </div>
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className="text-sm line-clamp-2">{review.comment}</p>
                          </TableCell>
                          <TableCell className="text-xs">{client?.name || '未知'}</TableCell>
                          <TableCell className="text-xs">{teacher?.name || '未知'}</TableCell>
                          <TableCell>
                            <Badge variant={review.status === 'hidden' ? 'destructive' : 'outline'}>
                              {review.status === 'hidden' ? '隱藏' : '顯示'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-2">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => toggleReviewVisibility(review)}
                              title={review.status === 'hidden' ? '顯示評價' : '隱藏評價'}
                            >
                              {review.status === 'hidden' ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                            </Button>
                            <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDeleteReview(review.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>服務項目選單管理</CardTitle>
                <CardDescription>定義系統中可供老師選擇的服務項目清單</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={async () => {
                  if (!confirm('確定要生成預設服務項目嗎？(包含希塔療癒、靈氣、牌卡、諮詢)')) return;
                  setLoading(true);
                  try {
                    const defaults = [
                      { name: '希塔療癒', active: true },
                      { name: '靈氣傳導', active: true },
                      { name: '塔羅諮詢', active: true },
                      { name: '正念引導', active: true },
                    ];
                    for (const template of defaults) {
                      const id = crypto.randomUUID();
                      await setDoc(doc(db, 'serviceTemplates', id), { 
                        ...template, 
                        id, 
                        createdAt: Timestamp.now() 
                      });
                    }
                    toast.success('預設項目已生成');
                  } catch (error) {
                    console.error('Seed templates error:', error);
                    toast.error('生成失敗');
                  } finally {
                    setLoading(false);
                  }
                }}>
                  生成預設項目
                </Button>
                <Button onClick={() => {
                  setEditingTemplate(null);
                  setTemplateFormData({ name: '', description: '', defaultDuration: 60, category: '', active: true });
                  setIsTemplateDialogOpen(true);
                }}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  新增項目
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>項目名稱</TableHead>
                    <TableHead>狀態</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-12 text-slate-500">
                        目前尚無服務項目，請點擊右上方按鈕新增。
                      </TableCell>
                    </TableRow>
                  ) : (
                    templates.map((template) => (
                      <TableRow key={template.id}>
                        <TableCell className="font-medium">{template.name}</TableCell>
                        <TableCell>
                          <Badge variant={template.active ? 'default' : 'secondary'}>
                            {template.active ? '啟用中' : '已停用'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button variant="ghost" size="icon" onClick={() => {
                            setEditingTemplate(template);
                            setTemplateFormData({
                              name: template.name,
                              description: '',
                              defaultDuration: 60,
                              category: '',
                              active: template.active ?? true
                            });
                            setIsTemplateDialogOpen(true);
                          }}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDeleteTemplate(template.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="all-services">
          <Card>
            <CardHeader>
              <CardTitle>療癒師發布服務管理</CardTitle>
              <CardDescription>直接管理所有療癒師發布的具體服務內容</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>服務名稱</TableHead>
                    <TableHead>所屬療癒師</TableHead>
                    <TableHead>價格 (Pts)</TableHead>
                    <TableHead>時長</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allServices.map((service) => {
                    const teacher = users.find(u => u.uid === service.teacherId);
                    return (
                      <TableRow key={service.id}>
                        <TableCell className="font-medium">
                          <div>{service.name}</div>
                          <div className="text-xs text-slate-500">{service.description}</div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{teacher?.name || '未知療癒師'}</span>
                            <span className="text-[10px] text-slate-500">{service.teacherId}</span>
                          </div>
                        </TableCell>
                        <TableCell>{service.points} Pts</TableCell>
                        <TableCell>{service.duration} 分鐘</TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button variant="ghost" size="icon" className="text-red-600" onClick={async () => {
                            if (!confirm('確定要刪除此老師的服務項目嗎？')) return;
                            try {
                              await deleteDoc(doc(db, 'services', service.id));
                              toast.success('服務已刪除');
                            } catch (error) {
                              console.error('Delete service error:', error);
                              toast.error('刪除失敗');
                            }
                          }}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="packages">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>點數方案管理</CardTitle>
                <CardDescription>管理客戶可以購買的點數儲值方案</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={seedDefaultPackages}>
                  生成預設方案
                </Button>
                <Button onClick={() => {
                  setEditingPackage(null);
                  setPackageFormData({ name: '', points: 100, price: 100, active: true });
                  setIsPackageDialogOpen(true);
                }}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  新增方案
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>方案名稱</TableHead>
                    <TableHead>點數</TableHead>
                    <TableHead>價格 (TWD)</TableHead>
                    <TableHead>狀態</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pointPackages.map((pkg) => (
                    <TableRow key={pkg.id}>
                      <TableCell className="font-medium">{pkg.name}</TableCell>
                      <TableCell>{pkg.points} Pts</TableCell>
                      <TableCell>${pkg.price}</TableCell>
                      <TableCell>
                        <Badge variant={pkg.active ? 'default' : 'secondary'}>
                          {pkg.active ? '啟用中' : '已下架'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button variant="ghost" size="icon" onClick={() => {
                          setEditingPackage(pkg);
                          setPackageFormData({
                            name: pkg.name,
                            points: pkg.points,
                            price: pkg.price,
                            active: pkg.active ?? true
                          });
                          setIsPackageDialogOpen(true);
                        }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDeletePackage(pkg.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transactions">
          <Card>
            <CardHeader>
              <CardTitle>系統交易紀錄</CardTitle>
              <CardDescription>所有點數的購買、消耗與調整紀錄</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>時間</TableHead>
                    <TableHead>使用者</TableHead>
                    <TableHead>類型</TableHead>
                    <TableHead>點數變動</TableHead>
                    <TableHead>說明</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)).map((tx) => {
                    const user = users.find(u => u.uid === tx.userId);
                    return (
                      <TableRow key={tx.id}>
                        <TableCell className="text-xs">
                          {tx.createdAt?.toDate ? tx.createdAt.toDate().toLocaleString() : '-'}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{user?.name || '未知使用者'}</span>
                            <span className="text-[10px] text-slate-500">{tx.userId}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={
                            tx.type === 'purchase' ? 'default' : 
                            tx.type === 'spend' ? 'destructive' : 
                            'outline'
                          }>
                            {tx.type === 'purchase' ? '購買' : tx.type === 'spend' ? '扣款' : tx.type === 'refund' ? '退款' : '調整'}
                          </Badge>
                        </TableCell>
                        <TableCell className={`font-bold ${tx.points > 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {tx.points > 0 ? '+' : ''}{tx.points}
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">
                          {tx.description}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isUserDialogOpen} onOpenChange={setIsUserDialogOpen}>
        <DialogContent>
          <form onSubmit={handleUserSubmit}>
            <DialogHeader>
              <DialogTitle>{editingUser ? '編輯使用者' : '新增使用者'}</DialogTitle>
              <DialogDescription>
                {editingUser ? '修改使用者的基本資料與權限。' : '手動新增一個使用者。當該使用者使用此 Email 登入時，系統會自動連結。'}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">姓名</Label>
                <Input 
                  id="name" 
                  value={formData.name} 
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                  required 
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input 
                  id="email" 
                  type="email"
                  value={formData.email} 
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })} 
                  required 
                  disabled={!!editingUser}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="role">角色</Label>
                  <Select 
                    value={formData.role} 
                    onValueChange={(val) => setFormData({ ...formData, role: val })}
                  >
                    <SelectTrigger id="role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="client">客戶</SelectItem>
                      <SelectItem value="teacher">老師</SelectItem>
                      <SelectItem value="admin">管理員</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="status">狀態</Label>
                  <Select 
                    value={formData.status} 
                    onValueChange={(val) => setFormData({ ...formData, status: val })}
                  >
                    <SelectTrigger id="status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">正常</SelectItem>
                      <SelectItem value="suspended">停權</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsUserDialogOpen(false)}>取消</Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                儲存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isTemplateDialogOpen} onOpenChange={setIsTemplateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTemplate ? '編輯服務項目' : '新增服務項目'}</DialogTitle>
            <DialogDescription>
              設定服務項目的基本資訊，供老師在建立服務時挑選。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="t-name">項目名稱</Label>
              <Input 
                id="t-name" 
                value={templateFormData.name} 
                onChange={(e) => setTemplateFormData({ ...templateFormData, name: e.target.value })}
                placeholder="例如：瑜珈課程、數學家教"
              />
            </div>
            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="t-active" 
                checked={templateFormData.active}
                onChange={(e) => setTemplateFormData({ ...templateFormData, active: e.target.checked })}
              />
              <Label htmlFor="t-active">啟用此項目</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsTemplateDialogOpen(false)}>取消</Button>
            <Button onClick={handleSaveTemplate} disabled={formLoading || !templateFormData.name}>
              {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              儲存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isPackageDialogOpen} onOpenChange={setIsPackageDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPackage ? '編輯點數方案' : '新增點數方案'}</DialogTitle>
            <DialogDescription>
              設定點數購買方案的名稱、點數與售價。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="p-name">方案名稱</Label>
              <Input 
                id="p-name" 
                value={packageFormData.name} 
                onChange={(e) => setPackageFormData({ ...packageFormData, name: e.target.value })}
                placeholder="例如：基礎儲值包"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="p-points">獲得點數</Label>
                <Input 
                  id="p-points" 
                  type="number"
                  value={packageFormData.points} 
                  onChange={(e) => setPackageFormData({ ...packageFormData, points: parseInt(e.target.value) })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="p-price">售價 (TWD)</Label>
                <Input 
                  id="p-price" 
                  type="number"
                  value={packageFormData.price} 
                  onChange={(e) => setPackageFormData({ ...packageFormData, price: parseInt(e.target.value) })}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="p-active" 
                checked={packageFormData.active}
                onChange={(e) => setPackageFormData({ ...packageFormData, active: e.target.checked })}
              />
              <Label htmlFor="p-active">點數購買開放中</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPackageDialogOpen(false)}>取消</Button>
            <Button onClick={handleSavePackage} disabled={formLoading || !packageFormData.name}>
              {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              儲存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
