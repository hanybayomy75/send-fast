import React, { useState } from 'react';
import { X, Mail, ShieldQuestion, Check, AlertCircle, Copy, User } from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';

interface ForgotPasswordModalProps {
  onClose: () => void;
  themeMode: 'light' | 'dark';
}

export default function ForgotPasswordModal({ onClose, themeMode }: ForgotPasswordModalProps) {
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveredUser, setRecoveredUser] = useState<{ username: string; email: string | null; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRecoveredUser(null);
    setCopied(false);

    const term = inputValue.trim().toLowerCase();
    if (!term) {
      setError('يرجى إدخال اسم المستخدم أو البريد الإلكتروني الخاص بك.');
      return;
    }

    setLoading(true);
    try {
      let foundData: { username: string; email?: string | null; password?: string } | null = null;

      // 1. Search by email first in Firestore
      const emailQuery = query(collection(db, 'fastsend_profiles'), where('email', '==', term));
      const emailSnap = await getDocs(emailQuery);
      
      if (!emailSnap.empty) {
        const docData = emailSnap.docs[0].data();
        foundData = {
          username: docData.username || emailSnap.docs[0].id,
          email: docData.email || null,
          password: docData.password || '••••••••',
        };
      } else {
        // 2. Search by username in Firestore
        const userDocRef = doc(db, 'fastsend_profiles', term);
        const userSnap = await getDoc(userDocRef);
        if (userSnap.exists()) {
          const docData = userSnap.data();
          foundData = {
            username: docData.username || userSnap.id,
            email: docData.email || null,
            password: docData.password || '••••••••',
          };
        }
      }

      if (!foundData) {
        setError('عذراً، لم نجد أي حساب مسجل بهذا البريد الإلكتروني أو اسم المستخدم.');
      } else {
        setRecoveredUser({
          username: foundData.username,
          email: foundData.email || null,
          password: foundData.password || '••••••••',
        });
      }
    } catch (err: any) {
      console.error('Password recovery error:', err);
      setError(`حدث خطأ أثناء البحث والاسترجاع: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPassword = () => {
    if (recoveredUser) {
      navigator.clipboard.writeText(recoveredUser.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/60" dir="rtl">
      <div className={`w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border transition-all duration-300 ${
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
              <ShieldQuestion className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold">استرجاع كلمة المرور</h3>
              <p className="text-[10px] opacity-70">أدخل البريد الإلكتروني أو اسم المستخدم لاستلام كلمة المرور</p>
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
        <div className="p-6 space-y-4">
          {!recoveredUser ? (
            <form onSubmit={handleRecover} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold opacity-70 block">البريد الإلكتروني أو اسم المستخدم</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="أدخل البريد الإلكتروني أو اسم المستخدم للاسترجاع"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    className={`w-full text-xs py-2.5 px-3 pl-3 pr-10 rounded-xl focus:outline-none border ${
                      themeMode === 'light'
                        ? 'bg-white border-slate-300 text-slate-800 focus:border-slate-400'
                        : 'bg-slate-950/40 border-white/10 text-white focus:border-white/20'
                    }`}
                  />
                  <Mail className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50" />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-md"
              >
                <span>{loading ? 'جاري البحث والتحقق...' : 'بحث واسترجاع كلمة المرور'}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 bg-green-500/20 border border-green-500/40 rounded-full flex items-center justify-center mx-auto animate-bounce">
                <Check className="w-6 h-6 text-green-400" />
              </div>

              <div className="space-y-1">
                <h4 className="text-sm font-bold text-green-400">تم الاسترجاع بنجاح!</h4>
                <p className="text-xs opacity-70 leading-relaxed px-2">
                  {recoveredUser.email 
                    ? `تم إرسال رسالة تحتوي على كلمة المرور الخاصة بك إلى البريد الإلكتروني المسجل: ${recoveredUser.email}`
                    : 'لقد تم العثور على حسابك بنجاح. يرجى نسخ كلمة المرور أدناه وتحديث بريدك الإلكتروني لاحقاً لتسهيل الاسترجاع التلقائي.'}
                </p>
              </div>

              <div className={`p-4 rounded-2xl border space-y-2.5 text-right font-mono text-xs ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
              }`}>
                <div className="flex justify-between items-center border-b pb-1.5 border-dashed border-slate-500/20">
                  <span className="opacity-60 text-[11px] font-sans">اسم المستخدم:</span>
                  <span className="font-bold text-teal-400 font-mono text-left">@{recoveredUser.username}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="opacity-60 text-[11px] font-sans">كلمة المرور الحالية:</span>
                  <span className="font-bold text-yellow-300 font-mono text-left tracking-wider">{recoveredUser.password}</span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={handleCopyPassword}
                  className="flex-1 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>{copied ? 'تم النسخ!' : 'نسخ كلمة المرور'}</span>
                </button>
                <button
                  onClick={onClose}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    themeMode === 'light'
                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  <span>العودة للدخول</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
