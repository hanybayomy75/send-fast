import React, { useState } from 'react';
import { Camera, Check, User, Save, X, Smile } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface UserProfileModalProps {
  currentUsername: string;
  currentAvatarUrl: string | null;
  currentCustomStatus: string | null;
  onClose: () => void;
  onUpdate: (newAvatarUrl: string, newCustomStatus: string | null) => void;
}

// Preset luxury avatars that are immediately available
const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
];

const STATUS_PRESETS = [
  { text: 'في اجتماع 📱' },
  { text: 'مشغول 🔴' },
  { text: 'متاح للدردشة 💬' },
  { text: 'في الطريق 🚗' },
  { text: 'في العمل 🏫' },
  { text: 'نائم 🛌' },
  { text: 'استراحة قهوة ☕' },
];

export default function UserProfileModal({
  currentUsername,
  currentAvatarUrl,
  currentCustomStatus,
  onClose,
  onUpdate,
}: UserProfileModalProps) {
  const [selectedAvatar, setSelectedAvatar] = useState<string>(currentAvatarUrl || AVATAR_PRESETS[0]);
  const [customStatus, setCustomStatus] = useState<string>(currentCustomStatus || '');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Compress and convert custom upload to base64
  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('الحد الأقصى لحجم الصورة هو 2 ميجابايت لتوفير سرعة إرسال فائقة.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      // Create canvas to compress image size
      const img = new Image();
      img.src = reader.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 250;
        const MAX_HEIGHT = 250;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7); // Compress quality
        setSelectedAvatar(compressedBase64);
        setErrorMsg(null);
      };
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMsg(null);

    try {
      // Update avatar_url, custom_status, and last_seen in database
      const { error } = await supabase
        .from('fastsend_profiles')
        .update({ 
          avatar_url: selectedAvatar, 
          custom_status: customStatus.trim() || null,
          last_seen: new Date().toISOString() 
        })
        .eq('username', currentUsername);

      if (error) throw error;

      // Save custom status to localStorage so it works locally without database schema constraints
      if (customStatus.trim()) {
        localStorage.setItem(`fastsend_custom_status_${currentUsername}`, customStatus.trim());
      } else {
        localStorage.removeItem(`fastsend_custom_status_${currentUsername}`);
      }

      onUpdate(selectedAvatar, customStatus.trim() || null);
      onClose();
    } catch (err: any) {
      console.error('Error saving profile:', err);
      setErrorMsg('فشل حفظ التغييرات. يرجى التأكد من اتصالك بشبكة الإنترنت.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl relative" dir="rtl">
        
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-white/10 shrink-0">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Camera className="w-5 h-5 text-white" />
            <span>تعديل الملف الشخصي والحالة</span>
          </h2>
          <button
            onClick={onClose}
            className="text-white/60 hover:text-white transition bg-white/5 hover:bg-white/10 rounded-full p-1.5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="bg-red-500/20 border border-red-500/30 text-red-200 p-3 rounded-xl text-xs text-center">
              {errorMsg}
            </div>
          )}

          {/* Current Avatar State */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative group">
              <img
                src={selectedAvatar}
                alt="Selected Avatar"
                className="w-24 h-24 rounded-full object-cover border-4 border-white/20 ring-4 ring-white/10 shadow-lg"
                referrerPolicy="no-referrer"
              />
              <label
                htmlFor="avatar-upload"
                className="absolute bottom-0 right-0 p-2 bg-white/20 hover:bg-white/30 border border-white/20 text-white rounded-full cursor-pointer shadow-md hover:scale-105 transition"
                title="تحميل صورة مخصصة"
              >
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  id="avatar-upload"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCustomUpload}
                />
              </label>
            </div>
            <div className="text-center mt-2">
              <h3 className="font-bold text-white text-base flex items-center justify-center gap-1.5">
                <User className="w-4 h-4 text-white/70" />
                {currentUsername}
              </h3>
              <p className="text-xs text-white/50 mt-0.5">الحساب نشط ومتصل بقاعدة البيانات</p>
            </div>
          </div>

          {/* Custom Status Input */}
          <div className="space-y-2 text-right">
            <label className="text-xs font-semibold text-white/70 flex items-center gap-1.5">
              <Smile className="w-4 h-4 text-teal-300" />
              <span>الحالة النصية الخاصة بك (Custom Status)</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={customStatus}
                onChange={(e) => setCustomStatus(e.target.value)}
                placeholder="مثال: في اجتماع، مشغول، إلخ..."
                maxLength={40}
                className="w-full bg-white/5 border border-white/10 text-white placeholder-white/45 rounded-xl py-2.5 px-3 pl-12 text-xs text-right focus:outline-none focus:border-white/25"
              />
              {customStatus && (
                <button
                  type="button"
                  onClick={() => setCustomStatus('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 transition text-[10px] cursor-pointer bg-white/10 px-1.5 py-0.5 rounded"
                >
                  مسح
                </button>
              )}
            </div>

            {/* Presets Grid */}
            <div className="flex flex-wrap gap-1.5 pt-1 justify-start" dir="rtl">
              {STATUS_PRESETS.map((preset) => (
                <button
                  key={preset.text}
                  type="button"
                  onClick={() => setCustomStatus(preset.text)}
                  className={`text-[10px] px-2.5 py-1 rounded-full border transition cursor-pointer ${
                    customStatus === preset.text
                      ? 'bg-teal-500/20 border-teal-400 text-teal-300'
                      : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {preset.text}
                </button>
              ))}
            </div>
          </div>

          {/* Preset options */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-white/70 block text-right">اختر من الرمزيات المميزة الجاهزة:</label>
            <div className="grid grid-cols-4 gap-3">
              {AVATAR_PRESETS.map((preset, index) => (
                <button
                  key={index}
                  onClick={() => setSelectedAvatar(preset)}
                  className={`relative rounded-full overflow-hidden aspect-square border-2 transition hover:scale-105 cursor-pointer ${
                    selectedAvatar === preset ? 'border-white/40 ring-2 ring-white/10 shadow-md' : 'border-white/10'
                  }`}
                >
                  <img src={preset} alt={`Preset ${index}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  {selectedAvatar === preset && (
                    <div className="absolute inset-0 bg-white/10 flex items-center justify-center text-white backdrop-blur-[1px]">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Developer Credits */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 text-center text-xs space-y-1" dir="rtl">
            <span className="text-teal-300 font-extrabold block text-sm">إعداد المهندس هاني بيومي</span>
            <span className="text-white/90 font-mono font-bold block tracking-wider text-sm">01276502639</span>
          </div>

          {/* Action buttons */}
          <div className="flex gap-3 pt-4 border-t border-white/10">
            <button
              onClick={onClose}
              disabled={isSaving}
              className="grow py-2.5 rounded-xl text-sm font-medium bg-transparent hover:bg-white/5 border border-white/5 hover:border-white/10 text-white/80 transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="grow py-2.5 rounded-xl text-sm font-medium bg-white/20 hover:bg-white/30 border border-white/15 text-white flex items-center justify-center gap-2 transition shadow-lg cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
