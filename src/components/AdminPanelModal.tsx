import React, { useState } from 'react';
import { X, UserPlus, Check, Trash2, Shield, User, Lock, Users, Search, AlertCircle } from 'lucide-react';
import { db } from '../lib/firebase';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { Profile } from '../types';

interface AdminPanelModalProps {
  onClose: () => void;
  usersList: Profile[];
  onRefresh: () => void;
  themeMode: 'light' | 'dark';
  onOpenSetupModal?: () => void;
}

export default function AdminPanelModal({
  onClose,
  usersList,
  onRefresh,
  themeMode,
  onOpenSetupModal,
}: AdminPanelModalProps) {
  const [adminNewUsername, setAdminNewUsername] = useState('');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminAddError, setAdminAddError] = useState<string | null>(null);
  const [adminAddSuccess, setAdminAddSuccess] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const isUserOnline = (user: Profile) => {
    if (!user) return false;
    if (user.status === 'offline') return false;
    if (!user.last_seen) return false;
    const lastSeenDate = new Date(user.last_seen);
    const diffInSeconds = (new Date().getTime() - lastSeenDate.getTime()) / 1000;
    return diffInSeconds < 25; // Mark offline if no heartbeat for 25 seconds
  };

  // Segregate users: Approved vs Pending
  const pendingUsers = usersList.filter(
    (u) => u.username !== 'hany' && u.is_approved === false
  );
  const approvedUsers = usersList.filter(
    (u) => u.username !== 'hany' && u.is_approved !== false
  );

  const filteredApprovedUsers = approvedUsers.filter((u) =>
    u && u.username && u.username.toLowerCase().includes((searchQuery || '').toLowerCase())
  );

  const handleApproveUser = async (username: string) => {
    setLoadingAction(username);
    try {
      await setDoc(doc(db, 'fastsend_profiles', username), {
        is_approved: true
      }, { merge: true });
      onRefresh();
    } catch (err: any) {
      alert(`خطأ أثناء تفعيل المستخدم: ${err.message}`);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRemoveUser = async (username: string) => {
    if (!window.confirm(`هل أنت متأكد من رغبتك في حذف وإزالة العضو @${username} تماماً من التطبيق؟ سيمسح هذا كافة رسائله ومحادثاته.`)) return;
    setLoadingAction(username);
    try {
      await deleteDoc(doc(db, 'fastsend_profiles', username));
      onRefresh();
    } catch (err: any) {
      alert(`خطأ أثناء حذف المستخدم: ${err.message}`);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleAdminAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAddError(null);
    setAdminAddSuccess(null);
    const formatted = adminNewUsername.trim().toLowerCase();

    if (!formatted || !adminNewPassword) {
      setAdminAddError('يرجى ملء كافة الحقول المطلوبة.');
      return;
    }
    if (formatted.length < 3) {
      setAdminAddError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل.');
      return;
    }

    setLoadingAction('add');
    try {
      // Check if user already exists in current list
      const alreadyInList = usersList.some((u) => u && u.username && u.username.toLowerCase() === formatted);
      if (alreadyInList) {
        setAdminAddError('اسم المستخدم هذا مسجل مسبقاً بالفعل.');
        setLoadingAction(null);
        return;
      }

      const defaultAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';

      await setDoc(doc(db, 'fastsend_profiles', formatted), {
        username: formatted,
        password: adminNewPassword,
        avatar_url: defaultAvatar,
        status: 'offline',
        last_seen: new Date().toISOString(),
        is_approved: true,
        created_at: new Date().toISOString()
      });

      setAdminAddSuccess(`تم إضافة وتفعيل العضو @${formatted} بنجاح!`);
      setAdminNewUsername('');
      setAdminNewPassword('');
      onRefresh();
    } catch (err: any) {
      console.error('Error adding user:', err);
      const errMsg = err?.message || '';
      setAdminAddError(`فشل الإضافة: ${errMsg || 'خطأ أثناء الاتصال بقاعدة البيانات'}`);
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/60 overflow-y-auto" dir="rtl">
      <div className={`w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl border transition-all duration-300 my-8 ${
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
              <Shield className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold">لوحة تحكم المسؤول الرئيسي هاني (Hany)</h3>
              <p className="text-[10px] opacity-70">إدارة صلاحيات الأعضاء، تفعيل الحسابات، الحذف والإضافة</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenSetupModal && (
              <button
                type="button"
                onClick={onOpenSetupModal}
                className="px-3 py-1.5 rounded-xl bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer border border-teal-500/30"
                title="فتح نافذة تهيئة وتحديث قاعدة البيانات مباشرة"
              >
                <span>تهيئة قاعدة البيانات ⚙️</span>
              </button>
            )}
            <button
              onClick={onClose}
              className={`px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5 font-bold text-xs ${
                themeMode === 'light' 
                  ? 'bg-slate-200/80 hover:bg-rose-600 hover:text-white text-slate-800' 
                  : 'bg-white/10 hover:bg-rose-600 hover:text-white text-white/90'
              }`}
              title="إغلاق النافذة"
            >
              <span>إغلاق</span>
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Scrollable Container */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          
          {/* Section 1: Create approved user directly */}
          <div className={`p-4 rounded-2xl border ${
            themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
          }`}>
            <h4 className={`text-xs font-bold flex items-center gap-1.5 mb-3 ${
              themeMode === 'light' ? 'text-teal-800 font-extrabold' : 'text-teal-400'
            }`}>
              <UserPlus className={`w-4 h-4 ${themeMode === 'light' ? 'text-teal-700' : 'text-teal-300'}`} />
              <span>إضافة عضو جديد وتفعيله مباشرة</span>
            </h4>
            
            <form onSubmit={handleAdminAddUser} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className={`text-[10px] font-bold block mb-1 ${
                  themeMode === 'light' ? 'text-slate-800' : 'opacity-70'
                }`}>اسم المستخدم</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="مثال: hany_new"
                    value={adminNewUsername}
                    onChange={(e) => setAdminNewUsername(e.target.value)}
                    className={`w-full text-xs py-2 px-3 pl-3 pr-8 rounded-xl focus:outline-none border font-mono ${
                      themeMode === 'light'
                        ? 'bg-white border-slate-300 text-slate-900 font-bold'
                        : 'bg-slate-950/40 border-white/10 text-white'
                    }`}
                    dir="ltr"
                  />
                  <User className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-50" />
                </div>
              </div>

              <div>
                <label className={`text-[10px] font-bold block mb-1 ${
                  themeMode === 'light' ? 'text-slate-800' : 'opacity-70'
                }`}>كلمة المرور</label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    placeholder="كلمة المرور"
                    value={adminNewPassword}
                    onChange={(e) => setAdminNewPassword(e.target.value)}
                    className={`w-full text-xs py-2 px-3 pl-3 pr-8 rounded-xl focus:outline-none border font-mono ${
                      themeMode === 'light'
                        ? 'bg-white border-slate-300 text-slate-900 font-bold'
                        : 'bg-slate-950/40 border-white/10 text-white'
                    }`}
                    dir="ltr"
                  />
                  <Lock className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-50" />
                </div>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={loadingAction === 'add'}
                  className="w-full py-2 px-4 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-md"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{loadingAction === 'add' ? 'جاري الإضافة...' : 'إضافة وتفعيل'}</span>
                </button>
              </div>
            </form>

            {adminAddError && (
              <div className="space-y-2 mt-2">
                <p className="text-[11px] text-red-500 font-bold flex items-center gap-1 leading-relaxed">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{adminAddError}</span>
                </p>
                {onOpenSetupModal && (
                  <button
                    type="button"
                    onClick={onOpenSetupModal}
                    className="w-full mt-1.5 py-2 px-3 text-center text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-900 transition flex items-center justify-center gap-1 cursor-pointer shadow-md"
                  >
                    <span>فتح نافذة تهيئة قاعدة البيانات مباشرة لتفعيل الميزة ⚙️</span>
                  </button>
                )}
              </div>
            )}
            {adminAddSuccess && (
              <p className="text-[11px] text-emerald-600 font-bold mt-2 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>{adminAddSuccess}</span>
              </p>
            )}
          </div>

          {/* Section 2: Pending Approvals list */}
          <div>
            <h4 className={`text-xs font-bold flex items-center gap-1.5 mb-3 ${
              themeMode === 'light' ? 'text-amber-800 font-extrabold' : 'text-amber-400'
            }`}>
              <AlertCircle className={`w-4 h-4 ${themeMode === 'light' ? 'text-amber-700' : 'text-amber-300'}`} />
              <span>طلبات تفعيل الحسابات المعلقة ({pendingUsers.length})</span>
            </h4>

            {pendingUsers.length === 0 ? (
              <div className={`text-center py-6 rounded-2xl border text-xs font-medium ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-300 text-slate-700' : 'bg-white/5 border-white/5 opacity-60'
              }`}>
                لا توجد طلبات انضمام أو تفعيل معلقة حالياً.
              </div>
            ) : (
              <div className="space-y-2">
                {pendingUsers.map((user) => (
                  <div
                    key={user.username}
                    className={`p-3 rounded-2xl border flex items-center justify-between ${
                      themeMode === 'light' ? 'bg-amber-50/70 border-amber-300 text-slate-900' : 'bg-amber-500/5 border-amber-500/20 text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={user.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'}
                        alt={user.username}
                        className="w-9 h-9 rounded-xl object-cover border border-amber-300/50"
                        referrerPolicy="no-referrer"
                      />
                      <div className="text-right leading-tight">
                        <h5 className="text-xs font-bold font-mono">@{user.username}</h5>
                        <span className={`text-[9px] font-semibold ${themeMode === 'light' ? 'text-slate-700' : 'opacity-75'}`}>سجل في: {new Date(user.last_seen).toLocaleDateString('ar-EG')}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleApproveUser(user.username)}
                        disabled={loadingAction !== null}
                        className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-green-600 hover:bg-green-500 text-white flex items-center gap-1 transition disabled:opacity-50 cursor-pointer shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>موافقة وتفعيل</span>
                      </button>
                      <button
                        onClick={() => handleRemoveUser(user.username)}
                        disabled={loadingAction !== null}
                        className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1 transition disabled:opacity-50 cursor-pointer shadow-sm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>رفض وحذف</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Active Members list */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <h4 className={`text-xs font-bold flex items-center gap-1.5 ${
                themeMode === 'light' ? 'text-teal-800 font-extrabold' : 'text-teal-400'
              }`}>
                <Users className={`w-4 h-4 ${themeMode === 'light' ? 'text-teal-700' : 'text-teal-300'}`} />
                <span>الأعضاء المفعّلون والنشطون ({approvedUsers.length})</span>
              </h4>

              {/* Mini Search for Approved Users */}
              <div className="relative w-40">
                <input
                  type="text"
                  placeholder="بحث عن عضو مفعّل..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full text-[10px] py-1 px-2 pl-6 pr-2 rounded-lg focus:outline-none border ${
                    themeMode === 'light'
                      ? 'bg-white border-slate-300 text-slate-900 font-bold'
                      : 'bg-slate-950/40 border-white/10 text-white'
                  }`}
                />
                <Search className="absolute left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 opacity-50" />
              </div>
            </div>

            {filteredApprovedUsers.length === 0 ? (
              <div className={`text-center py-6 rounded-2xl border text-xs font-medium ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-300 text-slate-700' : 'bg-white/5 border-white/5 opacity-60'
              }`}>
                لا يوجد أعضاء مفعّلون يطابقون بحثك.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {filteredApprovedUsers.map((user) => (
                  <div
                    key={user.username}
                    className={`p-2.5 rounded-xl border flex items-center justify-between ${
                      themeMode === 'light' ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-950/20 border-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <img
                        src={user.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'}
                        alt={user.username}
                        className="w-8 h-8 rounded-lg object-cover border border-white/10"
                        referrerPolicy="no-referrer"
                      />
                      <div className="text-right leading-tight">
                        <h5 className="text-[11px] font-bold font-mono">@{user.username}</h5>
                        <span className={`text-[8px] font-bold ${isUserOnline(user) ? (themeMode === 'light' ? 'text-emerald-700' : 'text-green-400') : (themeMode === 'light' ? 'text-slate-600' : 'text-slate-400')}`}>
                          {isUserOnline(user) ? '• متصل الآن' : '• غير متصل'}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleRemoveUser(user.username)}
                      disabled={loadingAction !== null}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition cursor-pointer"
                      title="حذف العضو نهائياً"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className={`p-4 text-center text-[10px] opacity-60 border-t ${
          themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
        }`}>
          <span>تطبيق knock knock • تحكم ومصداقية كاملة تحت إشراف المسؤول هاني</span>
        </div>
      </div>
    </div>
  );
}
