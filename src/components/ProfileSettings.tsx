import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Loader2, Save, User, X, Plus, Settings } from 'lucide-react';
import { toast } from 'sonner';

export default function ProfileSettings() {
  const { user, profile } = useAuth();
  const [formData, setFormData] = useState({
    name: '',
    bio: '',
    photoURL: '',
    avatar: '',
    detailedBio: '',
  });
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setFormData({
        name: profile.name || '',
        bio: profile.bio || '',
        photoURL: profile.photoURL || '',
        avatar: profile.avatar || '',
        detailedBio: profile.detailedBio || '',
      });
      setSpecialties(profile.specialties || []);
      setBankName(profile.bankName || '');
      setBankAccount(profile.bankAccount || '');
      setLoading(false);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        name: formData.name,
        bio: formData.bio,
        photoURL: formData.photoURL,
        avatar: formData.avatar,
        detailedBio: formData.detailedBio,
        specialties: specialties,
        bankName: (profile?.role === 'teacher' || profile?.role === 'admin') ? bankName : null,
        bankAccount: (profile?.role === 'teacher' || profile?.role === 'admin') ? bankAccount : null,
        updatedAt: new Date().toISOString()
      });
      toast.success('個人資料已更新');
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error('更新失敗');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">個人資料設定</h1>
        <p className="text-slate-500">管理您的公開資訊與帳號設定</p>
        <div className="mt-2 flex items-center gap-2">
          <Badge variant="outline" className="bg-blue-50">身分：{profile?.role === 'admin' ? '管理員' : profile?.role === 'teacher' ? '療癒師' : '個案/客戶'}</Badge>
          {profile?.role === 'admin' && (
             <span className="text-[10px] text-slate-400 font-mono">DEBUG: {profile?.uid}</span>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基本資料</CardTitle>
          <CardDescription>這些資訊將會顯示在預約頁面中</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex flex-col items-center gap-4 mb-6">
              <div className="w-24 h-24 rounded-full bg-slate-100 border-2 border-slate-200 flex items-center justify-center overflow-hidden">
                {(formData.avatar || formData.photoURL) ? (
                  <img src={formData.avatar || formData.photoURL} alt="Avatar" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <User className="w-12 h-12 text-slate-400" />
                )}
              </div>
              <div className="grid w-full max-w-sm items-center gap-1.5">
                <Label htmlFor="avatar">展示照片 URL (療癒師個人頁面使用)</Label>
                <Input 
                  id="avatar" 
                  type="url" 
                  placeholder="https://example.com/photo.jpg"
                  value={formData.avatar}
                  onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                />
              </div>
            </div>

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
              <Label htmlFor="email">Email (不可修改)</Label>
              <Input 
                id="email" 
                value={profile?.email} 
                disabled 
                className="bg-slate-50"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="bio">一句話簡介 (首頁卡片顯示)</Label>
              <Input 
                id="bio" 
                placeholder="例如：資深身心靈引導師，與您一同探索內在力量"
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              />
            </div>

            {(profile?.role === 'teacher' || profile?.role === 'admin') ? (
              <div className="space-y-6 pt-4 border-t">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-1.5 h-6 bg-blue-600 rounded-full"></div>
                  <h3 className="text-lg font-bold">療癒師專業設定</h3>
                </div>
                
                <div className="grid gap-2">
                  <Label>專長標籤 (核心服務領域)</Label>
                  <div className="flex flex-wrap gap-2 p-4 bg-slate-50 rounded-xl border border-slate-200 min-h-[60px]">
                    {specialties.length > 0 ? (
                      specialties.map((tag, index) => (
                        <Badge key={index} variant="secondary" className="bg-blue-600 text-white hover:bg-blue-700 gap-1 px-3 py-1.5 text-sm rounded-lg">
                          {tag}
                          <button 
                            type="button" 
                            onClick={() => setSpecialties(specialties.filter((_, i) => i !== index))}
                            className="ml-1 hover:text-red-200 transition-colors"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))
                    ) : (
                      <span className="text-slate-400 text-sm italic">尚未設定標籤。標籤能幫助個案快速認識您的服務特色。</span>
                    )}
                  </div>
                  <div className="flex gap-2 mt-1">
                    <Input 
                      placeholder="新增標籤，如：希塔療癒, 靈氣, 牌卡諮詢" 
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newTag.trim();
                          if (trimmed && !specialties.includes(trimmed)) {
                            setSpecialties([...specialties, trimmed]);
                            setNewTag('');
                          }
                        }
                      }}
                      className="bg-white"
                    />
                    <Button 
                      type="button" 
                      variant="outline" 
                      className="shrink-0"
                      onClick={() => {
                        const trimmed = newTag.trim();
                        if (trimmed && !specialties.includes(trimmed)) {
                          setSpecialties([...specialties, trimmed]);
                          setNewTag('');
                        }
                      }}
                    >
                      <Plus className="h-4 w-4 mr-1" /> 新增
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-500 px-1">填寫後按 Enter 或點擊新增。個案可透過這些標籤搜尋到您的服務。</p>
                </div>
                
                <div className="grid gap-2">
                  <Label htmlFor="detailedBio">專業背景與介紹 (呈現在個人頁面)</Label>
                  <Textarea 
                    id="detailedBio" 
                    placeholder="描述您的療癒理念、服務特色、過去經驗與針對個案的溫馨叮嚀..."
                    className="min-h-[250px] bg-white resize-none"
                    value={formData.detailedBio}
                    onChange={(e) => setFormData({ ...formData, detailedBio: e.target.value })}
                  />
                  <p className="text-[11px] text-slate-500">建議詳細填寫，內容越溫暖詳細越能幫助個案更安心地預約服務。</p>
                </div>

                <div className="pt-6 border-t space-y-4">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-1.5 h-6 bg-slate-400 rounded-full"></div>
                    <h3 className="text-md font-bold">提領帳戶設定</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="bankName">銀行名稱 / 分行代碼</Label>
                      <Input 
                        id="bankName" 
                        placeholder="例如：822 中國信託 站前分行" 
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="bg-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bankAccount">收款銀行帳號</Label>
                      <Input 
                        id="bankAccount" 
                        placeholder="請輸入完整匯款帳號" 
                        value={bankAccount}
                        onChange={(e) => setBankAccount(e.target.value)}
                        className="bg-white"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-amber-600 bg-amber-50 p-2 rounded border border-amber-100">
                    * 請確保聯絡與銀行資料正確。平台將於每月固定時間結算並匯入此帳戶。
                  </p>
                </div>
              </div>
            ) : (
                <div className="pt-4 border-t">
                  <p className="text-sm text-slate-500 mb-4 italic">如果您是專業療癒導師並希望在這裡開啟服務，請聯繫管理員升級權限。</p>
                  {profile?.role === 'client' && (
                    <Button 
                      type="button"
                      variant="outline" 
                      className="w-full text-blue-600 border-blue-200 hover:bg-blue-50"
                      onClick={() => {
                        toast.info('感謝您的興趣！請聯繫客服：support@healingtime.com 以申請成為合作療癒師。', { duration: 5000 });
                      }}
                    >
                      申請成為合作療癒師
                    </Button>
                  )}
                </div>
            )}

            <div className="pt-6">
              <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-lg rounded-xl shadow-lg shadow-blue-500/20" disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />}
                儲存所有變更
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {profile?.role === 'admin' && (
        <Card className="border-red-100 bg-red-50/30">
          <CardHeader>
            <CardTitle className="text-red-700 text-lg flex items-center gap-2">
              <Settings className="h-5 w-5" /> 管理員調試工具
            </CardTitle>
            <CardDescription>僅管理員可見，用於快速切換身分進行功能測試</CardDescription>
          </CardHeader>
          <CardContent className="flex gap-4">
            <Button 
              type="button"
              variant="outline" 
              size="sm"
              onClick={async () => {
                try {
                  await updateDoc(doc(db, 'users', user.uid), { role: 'teacher' });
                  toast.success('身分已切換為：療癒師 (重新整理頁面生效)');
                } catch (e) {
                  toast.error('切換失敗');
                }
              }}
            >
              切換為療癒師 (Healer)
            </Button>
            <Button 
              type="button"
              variant="outline" 
              size="sm"
              onClick={async () => {
                try {
                  await updateDoc(doc(db, 'users', user.uid), { role: 'client' });
                  toast.success('身分已切換為：個案 (重新整理頁面生效)');
                } catch (e) {
                  toast.error('切換失敗');
                }
              }}
            >
              切換為個案 (Client)
            </Button>
            <Button 
              type="button"
              variant="outline" 
              size="sm"
              onClick={async () => {
                try {
                  await updateDoc(doc(db, 'users', user.uid), { role: 'admin' });
                  toast.success('身分已切換為：管理員 (重新整理頁面生效)');
                } catch (e) {
                  toast.error('切換失敗');
                }
              }}
            >
              恢復為管理員 (Admin)
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
