import React, { useState } from 'react';
import { X, Lock, ShieldCheck, AlertCircle } from 'lucide-react';

interface AdminVerificationModalProps {
  onClose: () => void;
  onVerifySuccess: () => void;
  themeMode: 'light' | 'dark';
}

export default function AdminVerificationModal({
  onClose,
  onVerifySuccess,
  themeMode,
}: AdminVerificationModalProps) {
  const [securityCode, setSecurityCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (securityCode.trim() === '552211') {
      onVerifySuccess();
    } else {
      setError('رمز الأمان المدخل غير صحيح! يرجى التحقق وإعادة المحاولة.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/60" dir="rtl">
      <div className={`w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border transition-all duration-300 ${
        themeMode === 'light'
          ? 'bg-white border-slate-200 text-slate-800'
          : 'bg-slate-900 border-white/10 text-white'
      }`}>
        {/* Header */}
        <div className={`p-5 border-b flex justify-between items-center ${
          themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/20 text-teal-400">
              <Lock className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold">تأكيد رمز أمان المسؤول</h3>
              <p className="text-[10px] opacity-70">التحقق الثنائي لـ Hany</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5 font-bold text-xs ${
              themeMode === 'light' ? 'bg-slate-200 hover:bg-rose-600 hover:text-white text-slate-800' : 'bg-white/10 hover:bg-rose-600 hover:text-white text-white/90'
            }`}
            title="إغلاق النافذة"
          >
            <span>إغلاق</span>
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 bg-teal-500/15 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6 text-teal-400" />
            </div>
            <p className="text-xs opacity-80 leading-relaxed">
              يرجى إدخال رمز الأمان الرئيسي والخاص بـ <span className="text-teal-400 font-bold">هاني (Hany)</span> لإتاحة صلاحيات إضافة، تفعيل، أو حذف الأعضاء.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-bold opacity-70 block">رمز الأمان المطلوب</label>
            <input
              type="password"
              required
              autoFocus
              placeholder="أدخل رمز المرور الأمني"
              value={securityCode}
              onChange={(e) => setSecurityCode(e.target.value)}
              className={`w-full text-center text-sm py-2.5 px-3 rounded-xl focus:outline-none border font-mono tracking-[0.4em] ${
                themeMode === 'light'
                  ? 'bg-white border-slate-300 text-slate-800'
                  : 'bg-slate-950/40 border-white/10 text-white'
              }`}
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
          >
            <span>تأكيد الرمز وفتح لوحة التحكم</span>
          </button>
        </form>
      </div>
    </div>
  );
}
