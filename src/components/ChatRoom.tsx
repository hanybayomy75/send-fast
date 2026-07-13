import React, { useState, useRef, useEffect } from 'react';
import { Message, Profile, Group } from '../types';
import { supabase } from '../lib/supabase';
import { 
  Send, 
  Paperclip, 
  Mic, 
  Image as ImageIcon, 
  File, 
  Download, 
  Play, 
  Pause, 
  ChevronLeft, 
  Smile, 
  CornerDownRight, 
  CheckCheck,
  User,
  X,
  Trash2,
  Users,
  UserPlus
} from 'lucide-react';
import AudioRecorder from './AudioRecorder';

interface ChatRoomProps {
  currentUser: string;
  activeChatId: string; // 'global', 'group_xxxx', or username of contact
  activeContact: Profile | null; // null for public or group chat
  activeGroup?: Group | null; // group data if active
  messages: Message[];
  onSendMessage: (text: string, fileData?: { base64: string; name: string; type: string } | null, voiceBase64?: string | null) => void;
  onDeleteMessage: (messageId: string) => void;
  onCreateGroup?: (name: string, members: string[]) => void;
  onAddMembersToGroup?: (groupId: string, members: string[]) => void;
  onBack?: () => void;
  usersList?: Profile[];
}

export default function ChatRoom({
  currentUser,
  activeChatId,
  activeContact,
  activeGroup,
  messages,
  onSendMessage,
  onDeleteMessage,
  onCreateGroup,
  onAddMembersToGroup,
  onBack,
  usersList = [],
}: ChatRoomProps) {
  const [inputText, setInputText] = useState('');
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  
  // Group creation modal states
  const [showAddGroupModal, setShowAddGroupModal] = useState(false);
  const [groupInputName, setGroupInputName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastMsgCountRef = useRef(messages.length);

  // Auto scroll to bottom with configurable behavior
  const scrollToBottom = (behavior: 'smooth' | 'auto' = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  // Scroll to bottom immediately on room/chat change
  useEffect(() => {
    scrollToBottom('auto');
    lastMsgCountRef.current = messages.length;
  }, [activeChatId]);

  // Handle smart auto-scroll on new messages
  useEffect(() => {
    const hasNewMessages = messages.length > lastMsgCountRef.current;
    lastMsgCountRef.current = messages.length;

    if (!hasNewMessages) return;

    if (!scrollContainerRef.current) {
      scrollToBottom('smooth');
      return;
    }
    
    const container = scrollContainerRef.current;
    // Check if user is already near bottom (within 100px)
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
    
    // Check if the last message is from the current user (user just sent a message)
    const lastMessage = messages[messages.length - 1];
    const isLastFromMe = lastMessage?.sender_id === currentUser;

    if (isAtBottom || isLastFromMe) {
      scrollToBottom('smooth');
    }
  }, [messages, currentUser]);

  const handleSendText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    onSendMessage(inputText, null, null);
    setInputText('');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      alert('الحد الأقصى لحجم الملف هو 3 ميجابايت لتوفير إرسال سريع وبدون بطء.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Data = reader.result as string;
      onSendMessage('', {
        base64: base64Data,
        name: file.name,
        type: file.type,
      }, null);
    };
    reader.readAsDataURL(file);

    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSendVoice = (audioBase64: string) => {
    onSendMessage('', null, audioBase64);
    setShowVoiceRecorder(false);
  };

  // Helper to check if file is an image
  const isImageFile = (type: string | null, name: string | null) => {
    if (!type && !name) return false;
    if (type && type.startsWith('image/')) return true;
    if (name) {
      const ext = name.toLowerCase().split('.').pop();
      return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext || '');
    }
    return false;
  };

  // Format timestamp (e.g. 10:45 AM)
  const formatMsgTime = (timestamp: string) => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch (e) {
      return '';
    }
  };

  const handleGroupActionSubmit = () => {
    if (activeChatId.startsWith('group_')) {
      if (onAddMembersToGroup && selectedMembers.length > 0) {
        onAddMembersToGroup(activeChatId, selectedMembers);
      }
    } else {
      if (onCreateGroup && groupInputName.trim() && selectedMembers.length > 0) {
        const allGroupMembers = Array.from(new Set([
          currentUser,
          activeChatId, // This is the contact we are currently chatting with
          ...selectedMembers
        ]));
        onCreateGroup(groupInputName.trim(), allGroupMembers);
      }
    }
    setShowAddGroupModal(false);
    setGroupInputName('');
    setSelectedMembers([]);
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-white overflow-hidden relative">
      
      {/* Chat Header */}
      <div className="bg-white/5 backdrop-blur-md border-b border-white/10 px-6 py-4 flex items-center justify-between shadow-sm" dir="rtl">
        <div className="flex items-center gap-3 overflow-hidden">
          {onBack && (
            <button 
              onClick={onBack} 
              className="p-2 text-white/70 hover:text-white md:hidden bg-white/10 hover:bg-white/20 rounded-xl transition cursor-pointer"
              title="رجوع للقائمة"
            >
              <ChevronLeft className="w-5 h-5 transform rotate-180" />
            </button>
          )}

          {activeChatId === 'global' ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/10 flex items-center justify-center text-white shadow-md">
                <span className="text-sm font-bold">FS</span>
              </div>
              <div className="text-right">
                <h3 className="font-bold text-white text-sm md:text-base">الدردشة العامة الجماعية</h3>
                <p className="text-green-400 text-[10px] font-semibold flex items-center gap-1 uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  <span>Active Stream</span>
                </p>
              </div>
            </div>
          ) : activeChatId.startsWith('group_') ? (
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-300 shadow-md shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="text-right min-w-0">
                <h3 className="font-bold text-white text-sm md:text-base truncate">{activeGroup?.name || 'مجموعة محادثة'}</h3>
                <p className="text-[10px] text-white/50 truncate max-w-[150px] sm:max-w-xs md:max-w-md">
                  الأعضاء: {activeGroup?.members}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="relative">
                {activeContact?.avatar_url ? (
                  <img
                    src={activeContact.avatar_url}
                    alt={activeContact.username}
                    className="w-10 h-10 rounded-2xl object-cover border border-white/10 shadow-md"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-white/5 flex items-center justify-center text-white/80 border border-white/10">
                    <User className="w-5 h-5" />
                  </div>
                )}
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-indigo-950 ${
                  activeContact?.status === 'online' ? 'bg-green-400 animate-pulse' : 'bg-red-500'
                }`} />
              </div>
              <div className="text-right">
                <h3 className="font-bold text-white text-sm md:text-base">{activeContact?.username}</h3>
                <p className="text-[10px] font-semibold uppercase tracking-wider">
                  {activeContact?.status === 'online' ? (
                    <span className="text-green-400">Active Stream</span>
                  ) : (
                    <span className="text-white/40">Offline</span>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Header Action Controls */}
        <div className="flex items-center gap-3 shrink-0">
          {activeChatId !== 'global' && (
            <button
              onClick={() => {
                // Pre-fill default name when creating new group from 1-to-1
                if (!activeChatId.startsWith('group_')) {
                  setGroupInputName(`مجموعة ${currentUser} و ${activeContact?.username || activeChatId}`);
                }
                setShowAddGroupModal(true);
              }}
              className="flex items-center gap-1.5 text-[11px] font-bold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl border border-white/10 transition text-white cursor-pointer shadow"
              title={activeChatId.startsWith('group_') ? "إضافة أعضاء للمجموعة" : "تحويل لمحادثة جماعية"}
            >
              <UserPlus className="w-3.5 h-3.5 text-teal-400" />
              <span>{activeChatId.startsWith('group_') ? "إضافة أعضاء" : "تحويل لمجموعة"}</span>
            </button>
          )}

          <div className="text-[10px] text-white/30 tracking-widest font-mono uppercase hidden lg:block">
            Fast Send • v1.1.0
          </div>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div 
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto p-6 space-y-6 bg-transparent selection:bg-white/20 selection:text-white"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3" dir="rtl">
            <div className="w-16 h-16 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center text-white animate-bounce">
              <Send className="w-7 h-7 transform rotate-180 text-white" />
            </div>
            <h4 className="font-bold text-white text-sm md:text-base">لا توجد رسائل هنا بعد</h4>
            <p className="text-xs text-white/50 max-w-xs leading-relaxed">
              ابدأ المحادثة بإرسال رسالة نصية، صورة، ملف مخصص أو تسجيل رسالة صوتية مميزة للأطراف الأخرى!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === currentUser;
            return (
              <div 
                key={msg.id}
                className={`flex gap-2.5 max-w-[85%] md:max-w-[70%] group ${
                  isMe ? 'mr-auto flex-row-reverse' : 'ml-auto'
                }`}
                dir={isMe ? 'ltr' : 'rtl'}
              >
                {/* Avatar for global chat */}
                {activeChatId === 'global' && !isMe && (
                  <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/10 flex-shrink-0 flex items-center justify-center text-[10px] font-bold text-white overflow-hidden shadow">
                    {msg.sender_id.slice(0, 2).toUpperCase()}
                  </div>
                )}

                {/* Message Bubble container */}
                <div className="space-y-1">
                  {/* Sender name for global/group chat */}
                  {!isMe && (activeChatId === 'global' || activeChatId.startsWith('group_')) && (
                    <span className="text-[10px] font-semibold text-white/70 block px-1 text-right">
                      {msg.sender_id}
                    </span>
                  )}

                  <div className={`rounded-2xl p-4 shadow-lg relative text-right transition-all duration-200 backdrop-blur-md ${
                    isMe 
                      ? 'bg-indigo-600/40 border border-white/20 text-white rounded-tl-none' 
                      : 'bg-white/10 border border-white/10 text-white rounded-tr-none'
                  }`} dir="rtl">
                    
                    {/* 1. TEXT CONTENT */}
                    {msg.text && (
                      <p className="text-sm leading-relaxed break-words">{msg.text}</p>
                    )}

                    {/* 2. VOICE MSG */}
                    {msg.voice_url && (
                      <CustomVoicePlayer voiceUrl={msg.voice_url} isMe={isMe} />
                    )}

                    {/* 3. IMAGES */}
                    {msg.file_url && isImageFile(msg.file_type, msg.file_name) && (
                      <div className="mt-1 group relative overflow-hidden rounded-xl border border-white/10 bg-black/10 cursor-pointer">
                        <img 
                          src={msg.file_url} 
                          alt={msg.file_name || 'صورة مشتركة'} 
                          className="max-h-60 object-contain rounded-xl hover:scale-[1.02] transition duration-300"
                          onClick={() => setImagePreview(msg.file_url)}
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition duration-200 flex items-center justify-center">
                          <a 
                            href={msg.file_url} 
                            download={msg.file_name || 'download.png'}
                            className="p-2.5 bg-white/10 backdrop-blur-md rounded-full text-white hover:bg-white/20 transition"
                            title="تحميل الصورة"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Download className="w-5 h-5" />
                          </a>
                        </div>
                      </div>
                    )}

                    {/* 4. GENERIC FILES */}
                    {msg.file_url && !isImageFile(msg.file_type, msg.file_name) && (
                      <div className={`mt-1 p-2 rounded-xl flex items-center gap-3 border ${
                        isMe 
                          ? 'bg-indigo-700/30 border-white/10 text-white' 
                          : 'bg-white/5 border-white/10 text-white'
                      }`}>
                        <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-white shrink-0">
                          <File className="w-5 h-5" />
                        </div>
                        <div className="grow overflow-hidden text-right leading-tight min-w-0">
                          <p className="text-xs font-semibold truncate" title={msg.file_name || 'ملف'}>
                            {msg.file_name || 'ملف مجهول'}
                          </p>
                          <span className="text-[9px] opacity-60">
                            {msg.file_type ? msg.file_type.split('/')[1]?.toUpperCase() : 'FILE'}
                          </span>
                        </div>
                        <a 
                          href={msg.file_url} 
                          download={msg.file_name || 'file'}
                          className="p-1.5 hover:bg-white/10 rounded-lg transition text-white shrink-0"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </div>
                    )}

                    {/* Info bar: time & read checks */}
                    <div className="flex items-center gap-1 justify-end mt-1.5 opacity-60 text-[9px] select-none font-mono">
                      <span>{formatMsgTime(msg.created_at)}</span>
                      {isMe && <CheckCheck className="w-3.5 h-3.5 text-white/80" />}
                    </div>

                  </div>
                </div>

                {/* Delete button (visible on hover) */}
                <div className="flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 shrink-0 self-center">
                  <button
                    onClick={() => {
                      if (window.confirm('هل أنت متأكد من رغبتك في مسح هذه الرسالة؟')) {
                        onDeleteMessage(msg.id);
                      }
                    }}
                    className="p-1.5 hover:bg-white/10 text-white/30 hover:text-rose-400 rounded-xl transition cursor-pointer"
                    title="مسح الرسالة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer Area */}
      <div className="bg-slate-900 border-t border-slate-850 p-3 shadow-lg">
        {showVoiceRecorder ? (
          <AudioRecorder 
            onSendVoice={handleSendVoice} 
            onCancel={() => setShowVoiceRecorder(false)} 
          />
        ) : (
          <form onSubmit={handleSendText} className="flex items-center gap-2" dir="rtl">
            {/* Attachment Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2.5 text-slate-400 hover:text-teal-400 hover:bg-slate-800 rounded-xl transition flex-shrink-0"
              title="إرفاق صورة أو ملف"
            >
              <Paperclip className="w-5.5 h-5.5" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
            />

            {/* Microphone Button */}
            <button
              type="button"
              onClick={() => setShowVoiceRecorder(true)}
              className="p-2.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition flex-shrink-0"
              title="تسجيل رسالة صوتية"
            >
              <Mic className="w-5.5 h-5.5" />
            </button>

            {/* Text Input Field */}
            <div className="relative grow">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="اكتب رسالة سريعة هنا..."
                className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 rounded-xl py-2.5 px-4 focus:outline-none focus:border-teal-500/60 focus:ring-1 focus:ring-teal-500/30 text-sm font-sans"
              />
              <button
                type="button"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-teal-400 transition"
              >
                <Smile className="w-5 h-5" />
              </button>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={!inputText.trim()}
              className="p-2.5 bg-teal-500 hover:bg-teal-600 disabled:opacity-30 disabled:hover:bg-teal-500 text-white rounded-xl transition shadow-md flex-shrink-0 flex items-center justify-center"
              title="إرسال"
            >
              <Send className="w-5 h-5 transform rotate-180" />
            </button>
          </form>
        )}
      </div>

      {/* Image Preview Overlay Modal */}
      {imagePreview && (
        <div className="fixed inset-0 bg-black/95 flex flex-col items-center justify-center z-50 p-4 animate-fade-in">
          <button 
            onClick={() => setImagePreview(null)}
            className="absolute top-4 right-4 p-2 bg-slate-900 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white transition"
          >
            <X className="w-6 h-6" />
          </button>
          <img 
            src={imagePreview} 
            alt="Expanded Attachment" 
            className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
            referrerPolicy="no-referrer"
          />
          <div className="mt-4 flex gap-3">
            <a 
              href={imagePreview} 
              download="image-attachment.png"
              className="px-6 py-2 bg-teal-500 hover:bg-teal-600 text-white rounded-xl transition text-sm font-semibold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>تحميل الصورة كاملة</span>
            </a>
          </div>
        </div>
      )}

      {/* Modal to add members / create group */}
      {showAddGroupModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-50 p-4" dir="rtl">
          <div className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-white/10">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-400" />
                <span>{activeChatId.startsWith('group_') ? 'إضافة أعضاء للمجموعة' : 'إنشاء مجموعة جديدة'}</span>
              </h3>
              <button 
                onClick={() => {
                  setShowAddGroupModal(false);
                  setGroupInputName('');
                  setSelectedMembers([]);
                }}
                className="text-white/50 hover:text-white p-1 hover:bg-white/10 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!activeChatId.startsWith('group_') && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/70 block text-right">اسم المجموعة</label>
                <input
                  type="text"
                  value={groupInputName}
                  onChange={(e) => setGroupInputName(e.target.value)}
                  placeholder={`مثال: مجموعة الأصدقاء`}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 rounded-xl py-2.5 px-3 text-xs focus:outline-none focus:border-teal-500 text-right"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-white/70 block text-right">
                {activeChatId.startsWith('group_') ? 'اختر الأعضاء الجدد للإضافة:' : 'اختر الأعضاء للإضافة للمجموعة:'}
              </label>
              
              <div className="bg-slate-950 border border-slate-800 rounded-xl max-h-48 overflow-y-auto p-2 space-y-1">
                {usersList && usersList
                  .filter(u => {
                    if (u.username === currentUser) return false;
                    if (!activeChatId.startsWith('group_') && u.username === activeChatId) return false;
                    if (activeChatId.startsWith('group_') && activeGroup) {
                      const currentMembers = activeGroup.members.split(',').map(m => m.trim().toLowerCase());
                      return !currentMembers.includes(u.username.toLowerCase());
                    }
                    return true;
                  })
                  .map(u => (
                    <label 
                      key={u.username}
                      className="flex items-center gap-3 p-2 hover:bg-white/5 rounded-lg cursor-pointer transition select-none"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMembers.includes(u.username)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedMembers(prev => [...prev, u.username]);
                          } else {
                            setSelectedMembers(prev => prev.filter(m => m !== u.username));
                          }
                        }}
                        className="rounded bg-slate-900 border-slate-700 text-teal-500 focus:ring-teal-500 focus:ring-offset-slate-950"
                      />
                      <img 
                        src={u.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'} 
                        alt={u.username}
                        className="w-7 h-7 rounded-lg object-cover"
                      />
                      <span className="text-xs text-white/90">{u.username}</span>
                      {u.status === 'online' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse mr-auto" />
                      )}
                    </label>
                  ))}
                  
                {/* Fallback if no more members */}
                {(!usersList || usersList.filter(u => {
                    if (u.username === currentUser) return false;
                    if (!activeChatId.startsWith('group_') && u.username === activeChatId) return false;
                    if (activeChatId.startsWith('group_') && activeGroup) {
                      const currentMembers = activeGroup.members.split(',').map(m => m.trim().toLowerCase());
                      return !currentMembers.includes(u.username.toLowerCase());
                    }
                    return true;
                  }).length === 0) && (
                    <p className="text-center text-[11px] text-white/40 py-4">لا يوجد أعضاء آخرون متاحون للإضافة حالياً.</p>
                )}
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={handleGroupActionSubmit}
                disabled={!activeChatId.startsWith('group_') ? (!groupInputName.trim() || selectedMembers.length === 0) : selectedMembers.length === 0}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-teal-500 hover:bg-teal-600 text-white transition shadow disabled:opacity-40 cursor-pointer"
              >
                {activeChatId.startsWith('group_') ? 'إضافة الأعضاء الآن' : 'إنشاء المجموعة والبدء'}
              </button>
              <button
                onClick={() => {
                  setShowAddGroupModal(false);
                  setGroupInputName('');
                  setSelectedMembers([]);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-white/80 transition cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Sub-Component: Elegant Custom Voice Note Player
function CustomVoicePlayer({ voiceUrl, isMe }: { voiceUrl: string; isMe: boolean }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(voiceUrl);
    audioRef.current = audio;

    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0);
    };

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };

    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    // Some browsers block loading audio metadata if not interacted. We can estimate duration if not loaded
    if (audio.readyState >= 1) {
      setDuration(audio.duration);
    }

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
    };
  }, [voiceUrl]);

  const togglePlay = () => {
    if (!audioRef.current) return;

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(e => console.log('Playback blocked', e));
      setIsPlaying(true);
    }
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const value = parseFloat(e.target.value);
    audioRef.current.currentTime = value;
    setCurrentTime(value);
  };

  // Format audio seconds to e.g. 0:12
  const formatSecs = (secs: number) => {
    if (isNaN(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="flex items-center gap-3 w-56 p-1 bg-black/10 rounded-xl" dir="rtl">
      {/* Play/Pause icon button */}
      <button
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center transition shrink-0 ${
          isMe 
            ? 'bg-white/15 text-white hover:bg-white/25' 
            : 'bg-teal-500 hover:bg-teal-600 text-white shadow-sm'
        }`}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current transform rotate-180 mr-0.5" />
        )}
      </button>

      {/* Slider / Progress Bar & Duration details */}
      <div className="grow space-y-0.5 min-w-0">
        <input
          type="range"
          min="0"
          max={duration || 100}
          value={currentTime}
          onChange={handleSliderChange}
          className={`w-full accent-teal-400 h-1 rounded-lg cursor-pointer bg-black/35`}
        />
        <div className="flex justify-between items-center text-[9px] opacity-80 leading-none">
          <span className="font-mono">{formatSecs(currentTime)}</span>
          <span className="font-mono">{duration ? formatSecs(duration) : '0:05'}</span>
        </div>
      </div>
    </div>
  );
}
