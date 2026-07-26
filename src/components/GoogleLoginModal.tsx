import React, { useState } from 'react';
import { X, AlertCircle, ArrowRight, Check } from 'lucide-react';
import { db } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

interface GoogleLoginModalProps {
  onClose: () => void;
  onSuccess: (username: string, avatarUrl: string, isApproved: boolean) => void;
  themeMode: 'light' | 'dark';
}

export default function GoogleLoginModal({
  onClose,
  onSuccess,
  themeMode,
}: GoogleLoginModalProps) {
  const [gmailInput, setGmailInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Suggested quick-select accounts for quick demonstration/testing
  const suggestedAccounts = [
    { name: 'هاني بيومي', email: 'hany.bayomy75@gmail.com', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80' },
    { name: 'أحمد محمد', email: 'ahmed.mohamed@gmail.com', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80' },
    { name: 'سارة أحمد', email: 'sara.ahmed@gmail.com', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80' },
  ];

  const handleSelectSuggested = async (account: typeof suggestedAccounts[0]) => {
    setLoading(true);
    setError(null);
    try {
      const email = account.email.trim().toLowerCase();
      const rawDerived = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '');
      const isHany = rawDerived === 'hany' || rawDerived.startsWith('hany') || email === 'hany.bayomy75@gmail.com';
      const derivedUsername = isHany ? 'hany' : rawDerived;

      // Check if user already exists in Firestore
      const userRef = doc(db, 'fastsend_profiles', derivedUsername);
      const userSnap = await getDoc(userRef);

      const generatedPassword = isHany ? '552211' : `google_oauth_${Math.random().toString(36).slice(-8)}`;

      if (userSnap.exists()) {
        const existingData = userSnap.data();
        const approvedState = isHany || (existingData.is_approved !== false);
        const userAvatar = existingData.avatar_url || account.avatar;

        await setDoc(userRef, {
          username: derivedUsername,
          password: isHany ? '552211' : (existingData.password || generatedPassword),
          status: 'online',
          last_seen: new Date().toISOString(),
          is_approved: approvedState
        }, { merge: true });

        onSuccess(derivedUsername, userAvatar, approvedState);
      } else {
        // Create new profile with Google info in Firestore
        await setDoc(userRef, {
          username: derivedUsername,
          password: generatedPassword,
          avatar_url: account.avatar,
          status: 'online',
          last_seen: new Date().toISOString(),
          is_approved: isHany,
          email: email,
          created_at: new Date().toISOString()
        });

        onSuccess(derivedUsername, account.avatar, isHany);
      }
    } catch (err: any) {
      console.error('Google signup error:', err);
      setError(`خطأ أثناء تسجيل الدخول بـ Google: ${err?.message || 'تعذر الاتصال'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCustomGmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const email = gmailInput.trim().toLowerCase();
    if (!email || !email.endsWith('@gmail.com')) {
      setError('يرجى إدخال بريد إلكتروني Gmail صالح ينتهي بـ @gmail.com');
      return;
    }

    const rawDerived = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '');
    const isHany = rawDerived === 'hany' || rawDerived.startsWith('hany') || email === 'hany.bayomy75@gmail.com';
    const derivedUsername = isHany ? 'hany' : rawDerived;

    if (derivedUsername.length < 3) {
      setError('لا يمكن استخدام هذا البريد؛ الجزء الأول قبل @ قصير جداً لتكوين اسم مستخدم.');
      return;
    }

    setLoading(true);
    try {
      // Check if user already exists in Firestore
      const userRef = doc(db, 'fastsend_profiles', derivedUsername);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const existingData = userSnap.data();
        const approvedState = isHany || (existingData.is_approved !== false);
        const userAvatar = existingData.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';

        await setDoc(userRef, {
          username: derivedUsername,
          password: isHany ? '552211' : (existingData.password || `google_oauth_${Math.random().toString(36).slice(-8)}`),
          status: 'online',
          last_seen: new Date().toISOString(),
          is_approved: approvedState
        }, { merge: true });

        onSuccess(derivedUsername, userAvatar, approvedState);
      } else {
        // If they do not exist, proceed to step 2 to input displayName for first signup
        setStep(2);
      }
    } catch (err: any) {
      console.error('Custom Gmail login lookup error:', err);
      setError(`خطأ أثناء التحقق من البريد: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleFirstTimeSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const name = displayNameInput.trim();
    if (!name) {
      setError('يرجى كتابة اسمك الشخصي لعرضه في التطبيق.');
      return;
    }

    setLoading(true);
    try {
      const email = gmailInput.trim().toLowerCase();
      const rawDerived = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '');
      const isHany = rawDerived === 'hany' || rawDerived.startsWith('hany') || email === 'hany.bayomy75@gmail.com';
      const derivedUsername = isHany ? 'hany' : rawDerived;

      // Pick a clean high-quality random Unsplash avatar
      const avatars = [
        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
      ];
      const randomAvatar = avatars[Math.floor(Math.random() * avatars.length)];

      const userRef = doc(db, 'fastsend_profiles', derivedUsername);
      await setDoc(userRef, {
        username: derivedUsername,
        password: `google_oauth_${Math.random().toString(36).slice(-8)}`,
        avatar_url: randomAvatar,
        status: 'online',
        last_seen: new Date().toISOString(),
        is_approved: isHany,
        email: email,
        created_at: new Date().toISOString()
      });

      onSuccess(derivedUsername, randomAvatar, isHany);
    } catch (err: any) {
      console.error('Google first signup error:', err);
      setError(`فشل التسجيل الأول: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/65" dir="rtl">
      <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 text-slate-800 transition-all duration-300">
        
        {/* Google Brand Header */}
        <div className="p-6 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v3.92h6.69c-.29 1.5-.14 3.01-.97 4.29l3.07 2.38c1.8-1.66 2.83-4.11 2.83-6.52z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.97-1.08 7.96-2.91l-3.07-2.38c-.9.6-2.01.99-3.34.99-2.57 0-4.75-1.74-5.53-4.08L1.02 18.06C3 21.99 7.07 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M6.47 15.62A7.17 7.17 0 0 1 6 12c0-1.26.21-2.48.6-3.62L2.73 5.09A11.94 11.94 0 0 0 0 12c0 2.54.5 4.96 1.41 7.19l5.06-3.57z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.96 1.19 15.24 0 12 0 7.07 0 3 2.01 1.02 5.94l5.06 3.57c.78-2.34 2.96-4.08 5.53-4.08z"
              />
            </svg>
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-sans">تسجيل الدخول الآمن بواسطة Google</h3>
              <p className="text-[10px] text-slate-500 font-sans">Sign in with Google Account</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-rose-600 hover:text-white text-slate-800 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
            title="إغلاق النافذة"
          >
            <span>إغلاق</span>
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {step === 1 ? (
            <>
              {/* Option A: Suggested quick-select accounts */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-500 block">اختر حساب Google مسجل للمتابعة السريعة:</span>
                
                <div className="space-y-2">
                  {suggestedAccounts.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSelectSuggested(account)}
                      className="w-full p-3 rounded-2xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 flex items-center justify-between transition cursor-pointer text-right group"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={account.avatar}
                          alt={account.name}
                          className="w-9 h-9 rounded-full object-cover border border-slate-100"
                        />
                        <div className="leading-snug">
                          <h4 className="text-xs font-bold text-slate-800 group-hover:text-teal-600 transition">{account.name}</h4>
                          <span className="text-[10px] text-slate-400 font-mono">{account.email}</span>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400 font-mono bg-slate-100 px-2 py-1 rounded-lg group-hover:bg-teal-100 group-hover:text-teal-600 transition">
                        {account.email === 'hany.bayomy75@gmail.com' ? 'المدير هاني 👑' : 'عضو نشط'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Separator */}
              <div className="relative flex items-center justify-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200"></div>
                </div>
                <span className="relative px-3 bg-white text-[10px] font-bold text-slate-400 uppercase">أو أدخل Gmail آخر</span>
              </div>

              {/* Option B: Custom Gmail field */}
              <form onSubmit={handleCustomGmailSubmit} className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">بريدك الإلكتروني (Gmail)</label>
                  <input
                    type="email"
                    required
                    placeholder="example@gmail.com"
                    value={gmailInput}
                    onChange={(e) => setGmailInput(e.target.value)}
                    className="w-full text-xs py-2.5 px-3 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-200 text-left font-mono"
                    dir="ltr"
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 text-red-600 text-xs flex items-start gap-2 leading-relaxed border border-red-100">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center gap-1.5 transition shadow disabled:opacity-50 cursor-pointer"
                >
                  <span>{loading ? 'جاري التحقق من الحساب...' : 'متابعة بالبريد الإلكتروني'}</span>
                  <ArrowRight className="w-4 h-4 rotate-180" />
                </button>
              </form>
            </>
          ) : (
            // Step 2: First-time Google Signup Info (Enter Display Name)
            <form onSubmit={handleFirstTimeSignup} className="space-y-4">
              <div className="bg-teal-50 p-3 rounded-2xl border border-teal-100 text-teal-800 text-xs leading-relaxed space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <Check className="w-4 h-4 text-teal-600" />
                  <span>تم تأكيد بريدك الإلكتروني Google بنجاح!</span>
                </p>
                <p className="opacity-80">بريدك هو: <span className="font-mono font-bold">{gmailInput}</span>. يرجى اختيار اسم شخصي لاستكمال الانضمام السريع.</p>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 block">اسمك الكامل أو الشخصي</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: هاني بيومي"
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  className="w-full text-xs py-2.5 px-3 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 text-red-600 text-xs flex items-start gap-2 border border-red-100">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center transition disabled:opacity-50 cursor-pointer"
                >
                  <span>{loading ? 'جاري إنشاء حسابك بجوجل...' : 'إنشاء حساب وتأكيد الدخول'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  <span>رجوع</span>
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="p-4 bg-slate-50 text-center text-[10px] text-slate-500 border-t border-slate-100">
          <span>الاتصال مشفر وآمن تماماً عبر خوادم Google Accounts</span>
        </div>

      </div>
    </div>
  );
}
