import { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Save, Percent } from 'lucide-react';
import { toast } from 'sonner';

export default function SystemSettings() {
  const [commission, setCommission] = useState<number>(10);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const settingsDoc = await getDoc(doc(db, 'system', 'settings'));
        if (settingsDoc.exists()) {
          setCommission(settingsDoc.data().commissionRate || 10);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'system/settings');
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'system', 'settings'), {
        commissionRate: commission,
        updatedAt: Timestamp.now()
      }, { merge: true });
      toast.success('系統設定已更新');
    } catch (error) {
      console.error('Save settings error:', error);
      toast.error('儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">系統設定</h1>
        <p className="text-slate-500">管理平台的全局參數與抽成比例</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5 text-blue-600" />
            平台抽成設定
          </CardTitle>
          <CardDescription>
            設定平台從每筆預約中抽取的比例（百分比）。此設定將影響新預約的計算。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-2 max-w-xs">
            <Label htmlFor="commission">抽成比例 (%)</Label>
            <div className="relative">
              <Input
                id="commission"
                type="number"
                min="0"
                max="100"
                value={commission}
                onChange={(e) => setCommission(Number(e.target.value))}
                className="pr-8"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">%</span>
            </div>
          </div>
          
          <div className="pt-4 border-t">
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              儲存設定
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-blue-50 border-blue-100">
        <CardContent className="pt-6">
          <p className="text-sm text-blue-800">
            <strong>說明：</strong> 抽成比例將用於計算老師的實收點數。例如：預約點數 1000 點，抽成 10%，平台將收取 100 點，老師實收 900 點。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
