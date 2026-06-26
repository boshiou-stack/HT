import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Pencil, Trash2, Loader2, ChevronDown, Wallet, ArrowUpRight } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export default function TeacherDashboard() {
  const { user, profile } = useAuth();
  const [services, setServices] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingService, setEditingService] = useState<any>(null);
  const [formLoading, setFormLoading] = useState(false);

  const [isRedeemOpen, setIsRedeemOpen] = useState(false);
  const [redeemPoints, setRedeemPoints] = useState<string>('');
  const [bankInfo, setBankInfo] = useState<string>('');

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [customPoints, setCustomPoints] = useState<string>('');
  const [customDuration, setCustomDuration] = useState<string>('');
  const [customDescription, setCustomDescription] = useState<string>('');

  useEffect(() => {
    if (!user) return;

    const q = query(collection(db, 'services'), where('teacherId', '==', user.uid));
    const unsubscribeServices = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      setServices(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'services');
    });

    const unsubscribeTemplates = onSnapshot(collection(db, 'serviceTemplates'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter((t: any) => t.active);
      setTemplates(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'serviceTemplates');
    });

    return () => {
      unsubscribeServices();
      unsubscribeTemplates();
    };
  }, [user]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !redeemPoints) return;

    setFormLoading(true);
    try {
      const response = await fetch('/api/redeem-points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          points: Number(redeemPoints),
          bankInfo
        })
      });

      const data = await response.json();
      if (data.success) {
        toast.success(`已提交兌換申請：${redeemPoints} 點`);
        setIsRedeemOpen(false);
        setRedeemPoints('');
      } else {
        throw new Error(data.error || '兌換失敗');
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setFormLoading(false);
    }
  };

  useEffect(() => {
    if (editingService) {
      const template = templates.find(t => t.name === editingService.name);
      setSelectedTemplateId(template?.id || '');
      setCustomPoints(editingService.points?.toString() || '');
      setCustomDuration(editingService.duration?.toString() || '');
      setCustomDescription(editingService.description || '');
    } else {
      setSelectedTemplateId('');
      setCustomPoints('');
      setCustomDuration('');
      setCustomDescription('');
    }
  }, [editingService, templates]);

  const handleTemplateChange = (id: string) => {
    setSelectedTemplateId(id);
    const template = templates.find(t => t.id === id);
    if (template) {
      setCustomDuration(template.defaultDuration?.toString() || '60');
      setCustomDescription(template.description || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedTemplateId) return;

    setFormLoading(true);
    const template = templates.find(t => t.id === selectedTemplateId);
    const serviceData = {
      name: template.name,
      description: customDescription,
      points: Number(customPoints),
      duration: Number(customDuration),
      teacherId: user.uid,
      active: true,
    };

    try {
      if (editingService) {
        await updateDoc(doc(db, 'services', editingService.id), {
          ...serviceData,
          id: editingService.id
        });
        toast.success('服務已更新');
      } else {
        const servicesRef = collection(db, 'services');
        const newDocRef = doc(servicesRef);
        await setDoc(newDocRef, {
          ...serviceData,
          id: newDocRef.id,
        });
        toast.success('服務已新增');
      }
      setIsAddOpen(false);
      setEditingService(null);
    } catch (error) {
      console.error('Error saving service:', error);
      toast.error('儲存失敗');
    } finally {
      setFormLoading(false);
    }
  };

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async () => {
    console.log('TeacherDashboard: handleDelete triggered for id:', deletingId);
    if (!deletingId) {
      console.warn('TeacherDashboard: Attempted delete with no ID');
      return;
    }
    
    setFormLoading(true);
    toast.info('正在刪除服務...');
    try {
      console.log('TeacherDashboard: Deleting service with ID:', deletingId);
      await deleteDoc(doc(db, 'services', deletingId));
      console.log('TeacherDashboard: Delete success');
      toast.success('服務已刪除');
      setIsDeleteOpen(false);
    } catch (error: any) {
      console.error('TeacherDashboard: Delete failed', error);
      const msg = error.message || String(error);
      if (msg.toLowerCase().includes('permission-denied') || msg.toLowerCase().includes('permissions')) {
        toast.error('權限不足，請確認您是該服務的擁有者，且角色為老師');
      } else {
        toast.error('刪除失敗：' + msg);
      }
    } finally {
      setFormLoading(false);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-medium flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              我的療癒能量收益
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold">{(profile?.points || 0).toLocaleString()} <span className="text-xl font-normal opacity-80">點</span></div>
            <div className="mt-4 flex gap-4">
              <Dialog open={isRedeemOpen} onOpenChange={setIsRedeemOpen}>
                <DialogTrigger 
                  render={
                    <Button variant="secondary" className="w-full">
                      <ArrowUpRight className="mr-2 h-4 w-4" />
                      申請提領收益
                    </Button>
                  }
                />
                <DialogContent>
                  <form onSubmit={handleRedeem}>
                    <DialogHeader>
                      <DialogTitle>提領靈魂收益</DialogTitle>
                      <DialogDescription>
                        將您的點數收益兌換為實際報酬 (匯率 1:1)。最低提領 100 點。
                      </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div className="grid gap-2">
                        <Label>可兌換點數：{(profile?.points || 0).toLocaleString()} 點</Label>
                        <Input 
                          type="number" 
                          placeholder="輸入欲兌換點數" 
                          value={redeemPoints}
                          onChange={(e) => setRedeemPoints(e.target.value)}
                          max={profile?.points || 0}
                          min={100}
                          required
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>銀行帳戶資訊 (代碼-帳號-姓名)</Label>
                        <Input 
                          placeholder="例如: 822-1234567890-王大明" 
                          value={bankInfo}
                          onChange={(e) => setBankInfo(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="submit" disabled={formLoading || Number(redeemPoints) < 100}>
                        {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        確認送出申請
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>

        <Card className="flex items-center justify-between p-6">
          <div className="space-y-1">
            <h3 className="text-lg font-medium">療癒項目管理</h3>
            <p className="text-sm text-slate-500">設定您的服務名稱、能量點數與時長</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => {
              setEditingService(null);
              setIsAddOpen(true);
            }}>
              <Plus className="mr-2 h-4 w-4" />
              新增服務
            </Button>
            <Dialog open={isAddOpen} onOpenChange={(open) => {
              setIsAddOpen(open);
              if (!open) setEditingService(null);
            }}>
              <DialogContent>
                <form onSubmit={handleSubmit}>
                  <DialogHeader>
                    <DialogTitle>{editingService ? '編輯服務' : '新增服務'}</DialogTitle>
                    <DialogDescription>
                      請從選單中挑選服務項目並設定價格。
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="template">服務項目</Label>
                      <Select value={selectedTemplateId} onValueChange={handleTemplateChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="請選擇服務項目" />
                        </SelectTrigger>
                        <SelectContent>
                          {templates.map((t) => (
                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="description">描述 (可自訂)</Label>
                      <Input 
                        id="description" 
                        value={customDescription} 
                        onChange={(e) => setCustomDescription(e.target.value)} 
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="points">點數</Label>
                        <Input 
                          id="points" 
                          type="number" 
                          value={customPoints} 
                          onChange={(e) => setCustomPoints(e.target.value)} 
                          required 
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="duration">時長 (分鐘)</Label>
                        <Input 
                          id="duration" 
                          type="number" 
                          value={customDuration} 
                          onChange={(e) => setCustomDuration(e.target.value)} 
                          required 
                        />
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="submit" disabled={formLoading || !selectedTemplateId}>
                      {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {editingService ? '更新' : '新增'}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
                <TableRow>
                  <TableHead>名稱</TableHead>
                  <TableHead>時長</TableHead>
                  <TableHead>點數</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
              {services.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-slate-500">
                    尚未建立任何服務
                  </TableCell>
                </TableRow>
              ) : (
                services.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="font-medium">
                      <div>{service.name}</div>
                      <div className="text-xs text-slate-500">{service.description}</div>
                    </TableCell>
                    <TableCell>{service.duration} 分鐘</TableCell>
                    <TableCell>{service.points} Pts</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => {
                          setEditingService(service);
                          setIsAddOpen(true);
                        }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-500" onClick={() => {
                          setDeletingId(service.id);
                          setIsDeleteOpen(true);
                        }}>
                          <Trash2 className="h-4 w-4" />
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

      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>確定要刪除嗎？</DialogTitle>
            <DialogDescription>
              此操作將永久刪除此服務項目，且無法復原。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>取消</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={formLoading}>
              {formLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              確認刪除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
