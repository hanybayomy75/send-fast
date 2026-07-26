import React, { useState, useRef, useEffect } from 'react';
import { Message, Profile, Group } from '../types';
import { db } from '../lib/firebase';
import { collection, addDoc, doc, setDoc, updateDoc, getDocs, query, where, orderBy, limit } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, 
  SendHorizontal,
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
  Check,
  CheckCheck,
  User,
  X,
  Trash2,
  Users,
  UserPlus,
  MapPin,
  Navigation,
  Contact,
  Phone,
  Copy,
  Scissors,
  ZoomIn,
  ZoomOut,
  Plus,
  Volume2,
  VolumeX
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
  onInitiateCall?: () => void;
  themeMode?: 'light' | 'dark';
  themeColor?: string;
  chatWallpaper?: string;
  groupsList?: Group[];
  onStartLiveLocation?: (watchId: string, receiverId: string) => void;
  onStopLiveLocation?: (watchId: string, receiverId: string, lat: string, lng: string, msgId?: string) => void;
}

const EMOJI_CATEGORIES = [
  {
    name: 'وجوه وحركات',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🫣', '🤭', '🫢', '🫡', '🤫', '🫠']
  },
  {
    name: 'أيدي وتفاعل',
    emojis: ['👍', '👎', '👊', '✊', '🤛', '🤜', '🤞', '✌️', '🤟', '🤘', '👌', '🤌', '🤏', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋', '🤙', '💪', '🦾', '🙏', '🫵', '👏', '🙌', '👐', '🤝']
  },
  {
    name: 'قلوب ورموز',
    emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '💖', '🌟', '✨', '🔥', '💥', '🎉', '🎊', '🎈', '🎁', '🎂', '👑', '🕶️', '💻', '📱', '📺', '⏰', '🔋', '💯', '✔️', '❌', '⚠️', '🚨']
  },
  {
    name: 'طعام وحيوانات',
    emojis: ['☕', '🍕', '🍔', '🍟', '🍓', '🍒', '🥑', '🥦', '🍺', '🍻', '🥂', '🐱', '🐶', '🦊', '🦁', '🐯', '🐼', '🐨', '🐰', '🐻', '🐒', '🐔', '🐧', '🦆', '🦅', '🦉', '🐝', '🐛', '🦋', '🚗', '🛵', '🚲', '✈️', '🚀']
  }
];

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
  onInitiateCall,
  themeMode = 'dark',
  themeColor = 'teal',
  chatWallpaper = '',
  groupsList = [],
  onStartLiveLocation,
  onStopLiveLocation,
}: ChatRoomProps) {
  const [inputText, setInputText] = useState('');
  
  const isUserOnline = (user: Profile | null) => {
    if (!user) return false;
    if (user.status === 'offline') return false;
    if (!user.last_seen) return false;
    const lastSeenDate = new Date(user.last_seen);
    const diffInSeconds = (new Date().getTime() - lastSeenDate.getTime()) / 1000;
    return diffInSeconds < 25; // Mark offline if no heartbeat for 25 seconds
  };
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [modalZoom, setModalZoom] = useState<number>(1);
  
  // Group creation modal states
  const [showAddGroupModal, setShowAddGroupModal] = useState(false);
  const [groupInputName, setGroupInputName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  // Contact sharing states
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [selectedContactUser, setSelectedContactUser] = useState('');

  // Location and Attachment states
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [liveLocationSharingActive, setLiveLocationSharingActive] = useState(false);
  const activeWatchesRef = useRef<Record<string, number>>({});
  
  // Real-time status states (typing / voice recording)
  const [activeStatuses, setActiveStatuses] = useState<Record<string, 'typing' | 'recording' | 'idle'>>({});
  const [isRecordingState, setIsRecordingState] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Dynamic toast states for premium in-app notifications
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'warning'>('success');

  const showToast = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToastMessage(message);
    setToastType(type);
  };

  // Text-to-Speech (TTS) states
  const [currentlyReadingMessageId, setCurrentlyReadingMessageId] = useState<string | null>(null);
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;

    const loadVoices = () => {
      try {
        const v = window.speechSynthesis.getVoices();
        if (v && v.length > 0) {
          setSpeechVoices(v);
        }
      } catch (e) {
        console.warn('Error fetching voices:', e);
      }
    };

    loadVoices();
    if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    return () => {
      if (utteranceRef.current) {
        utteranceRef.current.onstart = null;
        utteranceRef.current.onend = null;
        utteranceRef.current.onerror = null;
        utteranceRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.onvoiceschanged = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const getBestVoice = (langCode: string, voicesList: SpeechSynthesisVoice[]) => {
    const list = voicesList.length > 0 
      ? voicesList 
      : ('speechSynthesis' in window ? window.speechSynthesis.getVoices() : []);

    if (!list || list.length === 0 || !langCode) return null;

    const target = (langCode || 'ar').toLowerCase().split('-')[0]; // 'ar' or 'en'
    const matchingVoices = list.filter(v => 
      v && v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(target)
    );

    if (matchingVoices.length === 0) return null;

    const maleKeywords = [
      'male', 'maged', 'david', 'daniel', 'guy', 'tarif', 'google us english male', 
      'microsoft david', 'hamdan', 'shakir', 'naeem', 'nizar', 'zayd', 'khalid', 'tarik', 'naayf'
    ];

    const maleVoice = matchingVoices.find(v => 
      v && v.name && maleKeywords.some(keyword => v.name.toLowerCase().includes(keyword))
    );

    return maleVoice || matchingVoices[0];
  };

  const cleanTextForTTS = (rawText: string) => {
    if (!rawText) return '';
    return rawText
      .replace(/https?:\/\/\S+/g, '') // remove URLs
      .replace(/[*_#`~>\[\]()]/g, '') // strip markdown
      .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // strip emojis
      .replace(/\s+/g, ' ')
      .trim();
  };

  const playOnlineTTS = (text: string, langCode: string, msgId: string) => {
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      const clean = cleanTextForTTS(text).substring(0, 300);
      if (!clean) {
        setCurrentlyReadingMessageId(null);
        showToast('الرسالة لا تحتوي على نص قابل للقراءة.', 'warning');
        return;
      }

      const targetLang = (langCode || 'ar').split('-')[0].toLowerCase(); // 'ar' or 'en'
      const encodedText = encodeURIComponent(clean);
      const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodedText}&tl=${targetLang}&client=tw-ob`;

      const audio = new Audio(url);
      audioRef.current = audio;
      setCurrentlyReadingMessageId(msgId);

      audio.onended = () => {
        setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
      };

      audio.onerror = (e) => {
        console.warn('Online TTS (tw-ob) error, attempting gtx backup:', e);
        // Fallback to gtx client endpoint if tw-ob fails
        const backupUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodedText}&tl=${targetLang}&client=gtx`;
        const backupAudio = new Audio(backupUrl);
        audioRef.current = backupAudio;

        backupAudio.onended = () => {
          setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
        };

        backupAudio.onerror = () => {
          setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
          showToast('تعذر تشغيل القارئ الصوتي للرسالة حالياً.', 'warning');
        };

        backupAudio.play().catch(err => {
          console.warn('Backup TTS play error:', err);
          setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
          showToast('اضغط مجدداً لتشغيل الصوت.', 'warning');
        });
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(err => {
          console.warn('Audio autoplay blocked, prompting user:', err);
          setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
          showToast('اضغط مجدداً لتشغيل الصوت.', 'warning');
        });
      }
    } catch (err) {
      console.error('Error in playOnlineTTS:', err);
      setCurrentlyReadingMessageId(null);
    }
  };

  const handleToggleReadMessage = (msgId: string, text: string) => {
    // If already playing this message, stop it
    if (currentlyReadingMessageId === msgId) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (utteranceRef.current) {
        utteranceRef.current.onstart = null;
        utteranceRef.current.onend = null;
        utteranceRef.current.onerror = null;
        utteranceRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setCurrentlyReadingMessageId(null);
      return;
    }

    // Stop all other playbacks
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (utteranceRef.current) {
      utteranceRef.current.onstart = null;
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      utteranceRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const clean = cleanTextForTTS(text);
    if (!clean) {
      showToast('الرسالة لا تحتوي على نص قابل للقراءة.', 'warning');
      return;
    }

    const hasArabic = /[\u0600-\u06FF]/.test(clean);
    const langCode = hasArabic ? 'ar' : 'en';

    // Check if browser native SpeechSynthesis supports a voice for this language
    const bestVoice = getBestVoice(langCode, speechVoices);
    const isNativeSpeechSupported = 'speechSynthesis' in window && 
                                    typeof window.speechSynthesis.speak === 'function';

    // If native speech synthesis is unsupported OR if no Arabic voice is installed locally in the browser,
    // trigger online TTS fallback immediately and synchronously inside this user-click event.
    if (!isNativeSpeechSupported || (hasArabic && !bestVoice)) {
      playOnlineTTS(clean, langCode, msgId);
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(clean);
      utteranceRef.current = utterance; // Essential fix for Android Chromium garbage collection
      
      if (bestVoice) {
        utterance.voice = bestVoice;
        utterance.lang = bestVoice.lang;
      } else {
        utterance.lang = hasArabic ? 'ar-SA' : 'en-US';
      }

      let nativeSpoke = false;
      let startTimeout: any = null;

      utterance.onstart = () => {
        nativeSpoke = true;
        if (startTimeout) {
          clearTimeout(startTimeout);
          startTimeout = null;
        }
      };

      utterance.onend = () => {
        if (startTimeout) {
          clearTimeout(startTimeout);
          startTimeout = null;
        }
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
        }
        setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
      };

      utterance.onerror = (event) => {
        if (startTimeout) {
          clearTimeout(startTimeout);
          startTimeout = null;
        }
        console.warn('Native speech error, switching to online TTS fallback:', event);
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
        }
        if (!nativeSpoke) {
          playOnlineTTS(clean, langCode, msgId);
        } else {
          setCurrentlyReadingMessageId(prev => prev === msgId ? null : prev);
        }
      };

      // Set safety timeout: if native speech synthesis doesn't trigger "onstart" within 400ms, fallback to online TTS
      startTimeout = setTimeout(() => {
        if (!nativeSpoke) {
          console.warn('Native speech onstart timed out. Falling back to online TTS.');
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
          }
          if (utteranceRef.current === utterance) {
            utteranceRef.current = null;
          }
          playOnlineTTS(clean, langCode, msgId);
        }
      }, 400);

      setCurrentlyReadingMessageId(msgId);
      window.speechSynthesis.speak(utterance);

      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch (err) {
      console.warn('Error initiating native speech, falling back to online TTS:', err);
      playOnlineTTS(clean, langCode, msgId);
    }
  };

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Optimistic reactions state
  const [optimisticReactions, setOptimisticReactions] = useState<Record<string, Record<string, string[]>>>({});

  const getMessageReactions = (msg: Message): Record<string, string[]> => {
    if (optimisticReactions[msg.id] !== undefined) {
      return optimisticReactions[msg.id];
    }
    
    if (msg.reactions) {
      if (typeof msg.reactions === 'string') {
        try {
          return JSON.parse(msg.reactions);
        } catch (e) {
          return {};
        }
      }
      return msg.reactions as Record<string, string[]>;
    }
    
    return {};
  };

  const lastStatusSentRef = useRef<'typing' | 'recording' | 'idle'>('idle');
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const statusChannelRef = useRef<any>(null);
  
  // Message long-press / context menu states
  const [activeMenuMessage, setActiveMenuMessage] = useState<Message | null>(null);
  const [showCopySuccess, setShowCopySuccess] = useState<boolean>(false);
  const touchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef<boolean>(false);

  // Multi-select and forwarding states
  const [isSelectMode, setIsSelectMode] = useState<boolean>(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [isForwardModalOpen, setIsForwardModalOpen] = useState<boolean>(false);
  const [forwardMessages, setForwardMessages] = useState<Message[]>([]);
  const [forwardSearchQuery, setForwardSearchQuery] = useState<string>('');
  const [forwardedRecipientsStatus, setForwardedRecipientsStatus] = useState<Record<string, 'loading' | 'success' | 'error'>>({});
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);

  const toggleMessageSelection = (id: string) => {
    setSelectedMessageIds((prev) =>
      prev.includes(id) ? prev.filter((mid) => mid !== id) : [...prev, id]
    );
  };

  const handleExecuteForward = async (recipientId: string) => {
    if (forwardMessages.length === 0) return;
    
    setForwardedRecipientsStatus((prev) => ({ ...prev, [recipientId]: 'loading' }));

    try {
      for (const msg of forwardMessages) {
        await addDoc(collection(db, 'fastsend_messages'), {
          sender_id: currentUser,
          receiver_id: recipientId,
          text: msg.text || null,
          file_url: msg.file_url || null,
          file_name: msg.file_name || null,
          file_type: msg.file_type || null,
          voice_url: msg.voice_url || null,
          created_at: new Date().toISOString()
        });
      }

      setForwardedRecipientsStatus((prev) => ({ ...prev, [recipientId]: 'success' }));
    } catch (err) {
      console.error('Error forwarding messages:', err);
      setForwardedRecipientsStatus((prev) => ({ ...prev, [recipientId]: 'error' }));
      setToastMessage('فشل إعادة توجيه بعض الرسائل. الرجاء المحاولة مجدداً.');
      setToastType('error');
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  // Clipboard copy and cut functions
  const handleCopyMessage = async (msg: Message) => {
    let textToCopy = '';
    if (msg.text) {
      if (msg.text.startsWith('CONTACT:')) {
        const parts = msg.text.split(':');
        textToCopy = `جهة اتصال: ${parts[1] || ''} - ${parts[2] || ''}`;
      } else if (msg.text.startsWith('LOCATION:') || msg.text.startsWith('LIVE_LOCATION:')) {
        const parts = msg.text.split(':');
        textToCopy = `الموقع: https://maps.google.com/?q=${parts[1] || ''},${parts[2] || ''}`;
      } else if (msg.text.startsWith('CALL_')) {
        textToCopy = 'مكالمة صوتية';
      } else {
        textToCopy = msg.text;
      }
    } else if (msg.file_url) {
      textToCopy = msg.file_url;
    } else if (msg.voice_url) {
      textToCopy = msg.voice_url;
    }

    if (textToCopy) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        setShowCopySuccess(true);
        setTimeout(() => setShowCopySuccess(false), 2000);
      } catch (err) {
        console.error('Failed to copy to clipboard:', err);
      }
    }
    setActiveMenuMessage(null);
  };

  const handleCutMessage = async (msg: Message) => {
    let textToCopy = '';
    if (msg.text) {
      if (msg.text.startsWith('CONTACT:')) {
        const parts = msg.text.split(':');
        textToCopy = `جهة اتصال: ${parts[1] || ''} - ${parts[2] || ''}`;
      } else if (msg.text.startsWith('LOCATION:') || msg.text.startsWith('LIVE_LOCATION:')) {
        const parts = msg.text.split(':');
        textToCopy = `الموقع: https://maps.google.com/?q=${parts[1] || ''},${parts[2] || ''}`;
      } else if (msg.text.startsWith('CALL_')) {
        textToCopy = 'مكالمة صوتية';
      } else {
        textToCopy = msg.text;
      }
    } else if (msg.file_url) {
      textToCopy = msg.file_url;
    } else if (msg.voice_url) {
      textToCopy = msg.voice_url;
    }

    if (textToCopy) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        setShowCopySuccess(true);
        setTimeout(() => setShowCopySuccess(false), 2000);
      } catch (err) {
        console.error('Failed to copy to clipboard for cut:', err);
      }
    }
    onDeleteMessage(msg.id);
    setActiveMenuMessage(null);
  };

  const handleDeleteMessageAction = (msg: Message) => {
    onDeleteMessage(msg.id);
    setActiveMenuMessage(null);
  };

  const handleToggleReaction = async (msg: Message, emoji: string) => {
    if (!currentUser) return;

    // Clone or initialize the reactions object using helper
    const currentReactions = { ...getMessageReactions(msg) };

    // Find if current user already reacted with this emoji
    const usersWhoReacted = currentReactions[emoji] || [];
    let newUsers: string[];

    if (usersWhoReacted.includes(currentUser)) {
      // Remove user
      newUsers = usersWhoReacted.filter(u => u !== currentUser);
    } else {
      // Add user
      newUsers = [...usersWhoReacted, currentUser];
    }

    if (newUsers.length === 0) {
      delete currentReactions[emoji];
    } else {
      currentReactions[emoji] = newUsers;
    }

    // Immediately update local optimistic state
    setOptimisticReactions(prev => ({
      ...prev,
      [msg.id]: currentReactions
    }));

    try {
      if (msg.id) {
        await setDoc(doc(db, 'fastsend_messages', msg.id), { reactions: currentReactions }, { merge: true });
      }
    } catch (err: any) {
      console.warn('Error handling reaction toggle:', err?.message || err);
    }
  };

  const handleOpenMessageOptions = (msg: Message) => {
    // Avoid opening context menu for RTC signals/metadata
    const txt = msg.text || '';
    if (
      txt.startsWith('SDP_OFFER:') ||
      txt.startsWith('SDP_ANSWER:') ||
      txt.startsWith('ICE_CANDIDATE:')
    ) {
      return;
    }
    setActiveMenuMessage(msg);
  };

  const handleTouchStart = (msg: Message) => {
    isLongPressRef.current = false;
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    
    touchTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      handleOpenMessageOptions(msg);
    }, 600);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
    }
    if (isLongPressRef.current) {
      e.preventDefault();
    }
  };

  const handleTouchMove = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, msg: Message) => {
    e.preventDefault();
    handleOpenMessageOptions(msg);
  };

  // Cleanup active geolocation watches on unmount
  useEffect(() => {
    return () => {
      Object.values(activeWatchesRef.current).forEach((id: any) => {
        navigator.geolocation.clearWatch(id);
      });
    };
  }, []);

  // Real-time broadcast helper
  const broadcastStatus = async (status: 'typing' | 'recording' | 'idle') => {
    if (lastStatusSentRef.current === status) return;
    lastStatusSentRef.current = status;

    // Use the persistent, subscribed channel if available to ensure reliable WebSocket broadcasts
    if (statusChannelRef.current) {
      statusChannelRef.current.send({
        type: 'broadcast',
        event: 'status_update',
        payload: {
          sender: currentUser,
          roomId: activeChatId,
          status: status
        }
      });
    }

    try {
      await setDoc(doc(db, 'fastsend_profiles', currentUser), { is_typing: status === 'typing' }, { merge: true });
    } catch (err) {
      console.warn('Failed to update is_typing status:', err);
    }
  };

  // Listen to incoming real-time status updates (typing, recording, idle)
  useEffect(() => {
    if (!currentUser || !activeChatId) return;

    // Reset statuses when changing rooms
    setActiveStatuses({});
    lastStatusSentRef.current = 'idle';
  }, [currentUser, activeChatId]);

  // Handle typing status broadcast based on input changes
  useEffect(() => {
    if (!inputText) {
      broadcastStatus('idle');
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      return;
    }

    broadcastStatus('typing');

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      broadcastStatus('idle');
    }, 3000);

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [inputText]);

  // Handle voice recording status broadcast based on active recording state
  useEffect(() => {
    if (isRecordingState) {
      broadcastStatus('recording');
    } else {
      broadcastStatus('idle');
    }
  }, [isRecordingState]);

  // Helper to parse active statuses for header subtitle
  const getActiveStatusText = () => {
    // 1. Prioritize database-backed or broadcast-backed is_typing status if in private chat
    if (activeChatId && !activeChatId.startsWith('group_') && activeChatId !== 'global') {
      if (activeContact?.is_typing || activeStatuses[activeChatId] === 'typing') {
        return 'يكتب الآن...';
      }
      if (activeStatuses[activeChatId] === 'recording') {
        return 'يسجل رسالة صوتية...';
      }
    }

    const list = Object.entries(activeStatuses)
      .filter(([user, stat]) => stat !== 'idle')
      .map(([user, stat]) => {
        const arabicAction = stat === 'typing' ? 'يكتب الآن...' : 'يسجل رسالة صوتية...';
        if (activeChatId === 'global' || activeChatId.startsWith('group_')) {
          return `${user} ${arabicAction}`;
        }
        return arabicAction;
      });

    if (list.length === 0) return null;
    return list.join('، ');
  };

  // Append clicked emoji to the text input
  const handleAddEmoji = (emoji: string) => {
    setInputText((prev) => prev + emoji);
  };
  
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

  // 1. Send Current Location (Standard GPS)
  const handleSendLocation = () => {
    if (!navigator.geolocation) {
      alert('ميزة تحديد المواقع الجغرافية غير مدعومة في هذا المتصفح.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        onSendMessage(`LOCATION:${lat}:${lng}:موقعي المشترك`, null, null);
        setIsLocating(false);
        setShowAttachmentMenu(false);
      },
      (err) => {
        setIsLocating(false);
        alert('فشل تحديد موقعك الجغرافي. يرجى تفعيل الـ GPS والسماح بالإذن.');
      },
      { enableHighAccuracy: true }
    );
  };

  // 2. Send Live Location (Real-time updates)
  const handleSendLiveLocation = () => {
    if (!navigator.geolocation) {
      alert('ميزة تحديد المواقع الجغرافية غير مدعومة في هذا المتصفح.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const watchId = `live_${Date.now()}`;
        
        const initialText = `LIVE_LOCATION:${watchId}:${lat}:${lng}:active`;
        
        onSendMessage(initialText, null, null);
        setLiveLocationSharingActive(true);
        setIsLocating(false);
        setShowAttachmentMenu(false);

        // Track live location with persistent root tracker
        if (onStartLiveLocation) {
          onStartLiveLocation(watchId, activeChatId);
        } else {
          // Fallback tracking with local watchPosition
          const nativeWatchId = navigator.geolocation.watchPosition(
            async (newPosition) => {
              const newLat = newPosition.coords.latitude;
              const newLng = newPosition.coords.longitude;

              try {
                const q = query(
                  collection(db, 'fastsend_messages'),
                  where('sender_id', '==', currentUser),
                  where('receiver_id', '==', activeChatId),
                  orderBy('created_at', 'desc'),
                  limit(1)
                );
                const snap = await getDocs(q);

                if (!snap.empty) {
                  const docId = snap.docs[0].id;
                  await setDoc(doc(db, 'fastsend_messages', docId), {
                    text: `LIVE_LOCATION:${watchId}:${newLat}:${newLng}:active`
                  }, { merge: true });
                }
              } catch (err) {
                console.warn('Error updating live location coordinates:', err);
              }
            },
            (err) => {
              console.warn('watchPosition error:', err);
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
          );

          activeWatchesRef.current[watchId] = nativeWatchId;
        }
      },
      (err) => {
        setIsLocating(false);
        alert('فشل تحديد الموقع. يرجى التأكد من تشغيل الموقع والسماح بالإذن.');
      },
      { enableHighAccuracy: true }
    );
  };

  // 3. Stop sharing Live Location
  const handleStopLiveLocation = async (msgId: string, watchId: string, lat: string, lng: string) => {
    try {
      setLiveLocationSharingActive(false);

      if (onStopLiveLocation) {
        onStopLiveLocation(watchId, activeChatId, lat, lng, msgId);
      } else {
        if (activeWatchesRef.current[watchId]) {
          navigator.geolocation.clearWatch(activeWatchesRef.current[watchId]);
          delete activeWatchesRef.current[watchId];
        }

        if (msgId) {
          await setDoc(doc(db, 'fastsend_messages', msgId), {
            text: `LIVE_LOCATION:${watchId}:${lat}:${lng}:stopped`
          }, { merge: true });
        }
      }
    } catch (e) {
      console.error('Error stopping live location watch:', e);
    }
  };

  // 4. Contact Picker - Attempt Native first, fall back to modal
  const handleContactSharingTrigger = async () => {
    setShowAttachmentMenu(false);
    
    // Check if Contact Picker API is available
    if ('contacts' in navigator && 'ContactsManager' in window) {
      try {
        const props = ['name', 'tel'];
        const opts = { multiple: false };
        const contacts = await (navigator as any).contacts.select(props, opts);
        if (contacts && contacts.length > 0) {
          const picked = contacts[0];
          const name = picked.name?.[0] || 'جهة اتصال جديدة';
          const tel = picked.tel?.[0] || '';
          onSendMessage(`CONTACT:${name}:${tel}`, null, null);
          return;
        }
      } catch (e) {
        console.warn('Native contact selection failed/ignored:', e);
      }
    }

    // Open Fallback Custom Modal
    setShowContactModal(true);
  };

  // 5. Send Custom Contact Form Info
  const handleSendCustomContact = () => {
    if (!contactName.trim() && !selectedContactUser) {
      alert('يرجى اختيار مستخدم أو كتابة اسم جهة اتصال.');
      return;
    }

    const finalName = selectedContactUser || contactName.trim();
    const finalPhone = contactPhone.trim() || 'لا يوجد رقم هاتف';

    onSendMessage(`CONTACT:${finalName}:${finalPhone}`, null, null);
    
    // Reset state
    setContactName('');
    setContactPhone('');
    setSelectedContactUser('');
    setShowContactModal(false);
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
    setIsRecordingState(false);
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

  const colorMap: Record<string, { bg: string; text: string; border: string; accentBg: string; buttonBg: string; fromColor: string; toColor: string; inputBorder: string }> = {
    teal: { bg: 'bg-teal-600', text: 'text-teal-400', border: 'border-teal-500/20', accentBg: 'bg-teal-500/10', buttonBg: 'bg-teal-600 hover:bg-teal-500', fromColor: 'from-teal-600', toColor: 'to-cyan-500', inputBorder: 'focus:border-teal-500' },
    rose: { bg: 'bg-rose-600', text: 'text-rose-400', border: 'border-rose-500/20', accentBg: 'bg-rose-500/10', buttonBg: 'bg-rose-600 hover:bg-rose-500', fromColor: 'from-rose-600', toColor: 'to-pink-500', inputBorder: 'focus:border-rose-500' },
    indigo: { bg: 'bg-indigo-600', text: 'text-indigo-400', border: 'border-indigo-500/20', accentBg: 'bg-indigo-500/10', buttonBg: 'bg-indigo-600 hover:bg-indigo-500', fromColor: 'from-indigo-600', toColor: 'to-blue-500', inputBorder: 'focus:border-indigo-500' },
    amber: { bg: 'bg-amber-600', text: 'text-amber-400', border: 'border-amber-500/20', accentBg: 'bg-amber-500/10', buttonBg: 'bg-amber-600 hover:bg-amber-500', fromColor: 'from-amber-600', toColor: 'to-orange-500', inputBorder: 'focus:border-amber-500' },
    emerald: { bg: 'bg-emerald-600', text: 'text-emerald-400', border: 'border-emerald-500/20', accentBg: 'bg-emerald-500/10', buttonBg: 'bg-emerald-600 hover:bg-emerald-500', fromColor: 'from-emerald-600', toColor: 'to-teal-500', inputBorder: 'focus:border-emerald-500' },
    violet: { bg: 'bg-violet-600', text: 'text-violet-400', border: 'border-violet-500/20', accentBg: 'bg-violet-500/10', buttonBg: 'bg-violet-600 hover:bg-violet-500', fromColor: 'from-violet-600', toColor: 'to-fuchsia-500', inputBorder: 'focus:border-violet-500' },
  };

  const activeColor = colorMap[themeColor] || colorMap.teal;
  const wallpaperStyle = chatWallpaper 
    ? { backgroundImage: `url(${chatWallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' } 
    : {};

  return (
    <div 
      className={`flex flex-col h-full overflow-hidden relative transition-all duration-300 ${
        themeMode === 'light' ? 'light-mode-eye-safe text-slate-800' : 'bg-transparent text-white'
      }`}
      style={wallpaperStyle}
    >
      
      {/* Chat Header */}
      <div className={`px-6 py-4 flex items-center justify-between border-b transition-colors duration-300 shrink-0 sticky top-0 z-20 ${
        themeMode === 'light' 
          ? 'bg-white border-slate-200 shadow-sm' 
          : 'bg-slate-900 border-white/10 shadow-lg'
      }`} dir="rtl">
        <div className="flex items-center gap-3 overflow-hidden">
          {onBack && (
            <button 
              onClick={onBack} 
              className={`p-2 rounded-xl transition cursor-pointer md:hidden ${
                themeMode === 'light'
                  ? 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
                  : 'text-white/70 hover:text-white bg-white/10 hover:bg-white/20'
              }`}
              title="رجوع للقائمة"
            >
              <ChevronLeft className="w-5 h-5 transform rotate-180" />
            </button>
          )}

          {activeChatId === 'global' ? (
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold shadow-md ${
                themeMode === 'light' ? 'bg-slate-100 text-slate-900 border border-slate-200' : 'bg-white/20 border border-white/10 text-white'
              }`}>
                <span className="text-sm">FS</span>
              </div>
              <div className="text-right">
                <h3 className={`font-bold text-sm md:text-base ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>الدردشة العامة الجماعية</h3>
                {getActiveStatusText() ? (
                  <p className="text-teal-400 text-[10px] font-bold animate-pulse flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping shrink-0" />
                    <span>{getActiveStatusText()}</span>
                  </p>
                ) : (
                  <p className={`${themeMode === 'light' ? 'text-teal-700' : 'text-teal-400'} text-[10px] font-semibold flex items-center gap-1 tracking-wider`}>
                    <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${themeMode === 'light' ? 'bg-teal-700' : 'bg-teal-400'}`} />
                    <span>نشط الآن</span>
                  </p>
                )}
              </div>
            </div>
          ) : activeChatId.startsWith('group_') ? (
            <div className="flex items-center gap-3 overflow-hidden">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${
                themeMode === 'light' ? 'bg-slate-100 text-slate-800 border border-slate-200' : 'bg-teal-500/20 border border-teal-500/30 text-teal-300'
              }`}>
                <Users className="w-5 h-5" />
              </div>
              <div className="text-right min-w-0">
                <h3 className={`font-bold text-sm md:text-base truncate ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>{activeGroup?.name || 'مجموعة محادثة'}</h3>
                {getActiveStatusText() ? (
                  <p className="text-teal-400 text-[10px] font-bold animate-pulse truncate max-w-[150px] sm:max-w-xs md:max-w-md">
                    {getActiveStatusText()}
                  </p>
                ) : (
                  <p className={`text-[10px] truncate max-w-[150px] sm:max-w-xs md:max-w-md ${themeMode === 'light' ? 'text-slate-700 font-medium' : 'text-white/50'}`}>
                    الأعضاء: {activeGroup?.members}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="relative">
                {activeContact?.avatar_url ? (
                  <img
                    src={activeContact.avatar_url}
                    alt={activeContact.username}
                    className={`w-10 h-10 rounded-2xl object-cover border shadow-md ${
                      themeMode === 'light' ? 'border-slate-200' : 'border-white/10'
                    }`}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
                    themeMode === 'light' ? 'bg-slate-100 border-slate-200 text-slate-800' : 'bg-white/5 border-white/10 text-white/80'
                  }`}>
                    <User className="w-5 h-5" />
                  </div>
                )}
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 ${
                  themeMode === 'light' ? 'border-white' : 'border-indigo-950'
                } ${
                  isUserOnline(activeContact) ? 'bg-green-400 animate-pulse' : 'bg-red-500'
                }`} />
              </div>
              <div className="text-right font-sans">
                <h3 className={`font-bold text-sm md:text-base flex items-center gap-1.5 ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>
                  <span>{activeContact?.username}</span>
                  {activeContact?.custom_status && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-normal border ${
                      themeMode === 'light' ? 'bg-teal-100 text-teal-800 border-teal-200' : 'bg-white/10 text-teal-300 border-white/5'
                    }`}>
                      {activeContact.custom_status}
                    </span>
                  )}
                </h3>
                {getActiveStatusText() ? (
                  <p className="text-teal-400 text-[10px] font-bold animate-pulse flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping shrink-0" />
                    <span>{getActiveStatusText()}</span>
                  </p>
                ) : (
                  <p className="text-[10px] font-semibold tracking-wider">
                    {isUserOnline(activeContact) ? (
                      <span className={themeMode === 'light' ? 'text-teal-700' : 'text-teal-400'}>متصل الآن</span>
                    ) : (
                      <span className={themeMode === 'light' ? 'text-slate-600' : 'text-white/40'}>غير متصل</span>
                    )}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Header Action Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {activeChatId !== 'global' && !activeChatId.startsWith('group_') && onInitiateCall && (
            <button
              onClick={onInitiateCall}
              className={`flex flex-col items-center justify-center text-[10px] font-bold p-2.5 rounded-xl border transition text-white cursor-pointer shadow hover:scale-[1.02] active:scale-[0.98] w-20 h-14 shrink-0 ${
                themeMode === 'light'
                  ? `${activeColor.buttonBg} border-slate-200`
                  : `${activeColor.buttonBg} border-white/10`
              }`}
              title="اتصال صوتي"
            >
              <Phone className="w-5 h-5 mb-1 text-teal-300 animate-pulse" />
              <span className="text-[9px] leading-none text-center">اتصال صوتي</span>
            </button>
          )}

          {activeChatId !== 'global' && (
            <button
              onClick={() => {
                // Pre-fill default name when creating new group from 1-to-1
                if (!activeChatId.startsWith('group_')) {
                  setGroupInputName(`مجموعة ${currentUser} و ${activeContact?.username || activeChatId}`);
                }
                setShowAddGroupModal(true);
              }}
              className={`flex flex-col items-center justify-center text-[10px] font-bold p-2.5 rounded-xl border transition cursor-pointer shadow w-20 h-14 shrink-0 ${
                themeMode === 'light'
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  : 'bg-white/10 hover:bg-white/20 border-white/10 text-white'
              }`}
              title={activeChatId.startsWith('group_') ? "إضافة أعضاء للمحادثة المشتركة" : "إضافة أشخاص للمحادثة (طرف ثالث ورابع)"}
            >
              <UserPlus className={`w-5 h-5 mb-1 ${themeMode === 'light' ? 'text-teal-600' : 'text-teal-400'}`} />
              <span className="text-[9px] leading-none text-center">{activeChatId.startsWith('group_') ? "إضافة أعضاء" : "إضافة أشخاص"}</span>
            </button>
          )}

          <div className={`text-[10px] tracking-widest font-mono uppercase hidden lg:block ${
            themeMode === 'light' ? 'text-slate-400' : 'text-white/30'
          }`}>
            knock knock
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
          messages
            .filter((msg) => {
              const txt = msg.text || '';
              // Hide low-level WebRTC signals and initial call triggers completely from message lists
              return !(
                txt.startsWith('SDP_OFFER:') ||
                txt.startsWith('SDP_ANSWER:') ||
                txt.startsWith('ICE_CANDIDATE:')
              );
            })
            .map((msg) => {
              const isMe = msg.sender_id === currentUser;
            return (
              <div 
                key={msg.id}
                className={`flex items-center gap-3 max-w-[90%] md:max-w-[75%] group transition-all duration-200 ${
                  isMe ? 'mr-auto flex-row-reverse' : 'ml-auto'
                } ${isSelectMode ? 'w-full' : ''}`}
                dir={isMe ? 'ltr' : 'rtl'}
              >
                {/* Selection Checkbox for Select Mode */}
                {isSelectMode && (
                  <div 
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleMessageSelection(msg.id);
                    }}
                    className="flex-shrink-0 cursor-pointer flex items-center justify-center p-1.5 rounded-full hover:bg-white/5 transition"
                  >
                    <div className={`w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center transition-all duration-200 ${
                      selectedMessageIds.includes(msg.id)
                        ? 'bg-teal-500 border-teal-500 scale-110 shadow-md shadow-teal-500/30'
                        : 'border-white/30 hover:border-white/60 bg-white/5'
                    }`}>
                      {selectedMessageIds.includes(msg.id) && (
                        <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />
                      )}
                    </div>
                  </div>
                )}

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
                    <span className={`text-[10px] font-bold block px-1 text-right ${
                      themeMode === 'light' ? 'text-slate-800' : 'text-white/70'
                    }`}>
                      {msg.sender_id}
                    </span>
                  )}

                  <div 
                    className={`rounded-2xl p-4 shadow-lg relative text-right transition-all duration-200 backdrop-blur-md cursor-pointer hover:brightness-105 active:scale-[0.99] select-none ${
                      isSelectMode && selectedMessageIds.includes(msg.id)
                        ? 'bg-teal-500/20 border-2 border-teal-400 text-slate-900 rounded-tl-none ring-2 ring-teal-500/20 shadow-teal-500/10 shadow-xl'
                        : isMe 
                          ? themeMode === 'light'
                            ? 'bg-teal-700 text-white border border-teal-800/20 rounded-tl-none shadow'
                            : 'bg-indigo-600/40 border border-white/20 text-white rounded-tl-none' 
                          : themeMode === 'light'
                            ? 'bg-white border border-slate-200 text-slate-900 rounded-tr-none shadow-sm'
                            : 'bg-white/10 border border-white/10 text-white rounded-tr-none'
                    }`} 
                    dir="rtl"
                    onClick={(e) => {
                      if (isSelectMode) {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleMessageSelection(msg.id);
                      }
                    }}
                    onContextMenu={(e) => {
                      if (isSelectMode) {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleMessageSelection(msg.id);
                      } else {
                        handleContextMenu(e, msg);
                      }
                    }}
                    onTouchStart={() => {
                      if (!isSelectMode) {
                        handleTouchStart(msg);
                      }
                    }}
                    onTouchEnd={(e) => {
                      if (isSelectMode) {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleMessageSelection(msg.id);
                      } else {
                        handleTouchEnd(e);
                      }
                    }}
                    onTouchMove={handleTouchMove}
                  >
                    
                    {/* 1. TEXT CONTENT OR CUSTOM CARD */}
                    {msg.text && (
                      (() => {
                        if (msg.text.startsWith('CONTACT:')) {
                          const parts = msg.text.split(':');
                          const contactName = parts[1] || 'جهة اتصال';
                          const contactPhone = parts[2] || 'لا يوجد هاتف';
                          
                          // Generate VCF card download link
                          const vcardData = `BEGIN:VCARD\nVERSION:3.0\nFN:${contactName}\nTEL:${contactPhone}\nEND:VCARD`;
                          const vcardBlob = new Blob([vcardData], { type: 'text/vcard' });
                          const vcardUrl = URL.createObjectURL(vcardBlob);

                          return (
                            <div className="p-3 bg-slate-950/60 border border-white/10 rounded-xl space-y-3 max-w-xs" dir="rtl">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-300 shrink-0">
                                  <Contact className="w-5.5 h-5.5" />
                                </div>
                                <div className="text-right flex-1 min-w-0">
                                  <h4 className="text-xs font-bold text-white truncate">{contactName}</h4>
                                  <p className="text-[10px] text-slate-400 font-mono truncate">{contactPhone}</p>
                                </div>
                              </div>
                              <div className="flex gap-2 border-t border-white/10 pt-2 text-[10px] font-bold">
                                <a
                                  href={`tel:${contactPhone}`}
                                  className="flex-1 py-1.5 px-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg flex items-center justify-center gap-1 transition shadow-sm"
                                >
                                  <Phone className="w-3 h-3" />
                                  <span>اتصال</span>
                                </a>
                                <a
                                  href={vcardUrl}
                                  download={`${contactName}.vcf`}
                                  className="flex-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg flex items-center justify-center gap-1 transition"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>حفظ الرقم</span>
                                </a>
                              </div>
                            </div>
                          );
                        } else if (msg.text.startsWith('LOCATION:')) {
                          const parts = msg.text.split(':');
                          const lat = parts[1];
                          const lng = parts[2];
                          const label = parts[3] || 'موقع مشترك';
                          
                          return (
                            <div className="bg-slate-950/60 border border-white/10 rounded-xl overflow-hidden max-w-xs space-y-2" dir="rtl">
                              <div className="p-2 border-b border-white/10 flex items-center gap-2">
                                <MapPin className="w-4 h-4 text-rose-500 animate-pulse" />
                                <span className="text-xs font-bold text-white">{label}</span>
                              </div>
                              <iframe
                                src={`https://www.openstreetmap.org/export/embed.html?bbox=${parseFloat(lng)-0.015}%2C${parseFloat(lat)-0.01}%2C${parseFloat(lng)+0.015}%2C${parseFloat(lat)+0.01}&layer=mapnik&marker=${lat}%2C${lng}`}
                                className="w-full h-40 border-none bg-slate-900"
                                style={{ pointerEvents: 'none' }}
                                title="موقع مشترك"
                              />
                              <div className="p-2">
                                <a
                                  href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg font-semibold text-[10px] flex items-center justify-center gap-1 transition shadow-sm"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>فتح في خرائط Google</span>
                                </a>
                              </div>
                            </div>
                          );
                        } else if (msg.text.startsWith('LIVE_LOCATION:')) {
                          const parts = msg.text.split(':');
                          const watchId = parts[1];
                          const lat = parts[2];
                          const lng = parts[3];
                          const status = parts[4] || 'active'; // 'active' or 'stopped'
                          const isActive = status === 'active';

                          return (
                            <div className="bg-slate-950/60 border border-white/10 rounded-xl overflow-hidden max-w-xs space-y-2" dir="rtl">
                              <div className="p-2 border-b border-white/10 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <Navigation className={`w-4 h-4 ${isActive ? 'text-green-400 animate-spin' : 'text-slate-500'}`} />
                                  <span className="text-xs font-bold text-white">موقع مباشر</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-400 animate-pulse' : 'bg-rose-500'}`} />
                                  <span className={`text-[9px] font-bold ${isActive ? 'text-green-400' : 'text-rose-500'}`}>
                                    {isActive ? 'مباشر الآن' : 'انتهى البث'}
                                  </span>
                                </div>
                              </div>
                              <iframe
                                src={`https://www.openstreetmap.org/export/embed.html?bbox=${parseFloat(lng)-0.015}%2C${parseFloat(lat)-0.01}%2C${parseFloat(lng)+0.015}%2C${parseFloat(lat)+0.01}&layer=mapnik&marker=${lat}%2C${lng}`}
                                className="w-full h-40 border-none bg-slate-900"
                                style={{ pointerEvents: 'none' }}
                                title="موقع مباشر"
                              />
                              <div className="p-2 space-y-1.5">
                                <a
                                  href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-[10px] flex items-center justify-center gap-1 transition shadow-sm"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>تتبع في خرائط Google</span>
                                </a>
                                {isActive && isMe && (
                                  <button
                                    onClick={() => handleStopLiveLocation(msg.id, watchId, lat, lng)}
                                    className="w-full py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-lg font-semibold text-[10px] flex items-center justify-center gap-1 transition"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>إيقاف مشاركة الموقع</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        } else if (msg.text.startsWith('CALL_INITIATED:') || msg.text.startsWith('CALL_ACCEPTED:') || msg.text.startsWith('CALL_REJECTED:') || msg.text.startsWith('CALL_ENDED:')) {
                          // Clean call logs inside chat bubble
                          let textLabel = '⚙️ مكالمة صوتية';
                          if (msg.text.startsWith('CALL_INITIATED:')) textLabel = '📞 مكالمة صوتية فائتة أو لم يتم الرد عليها';
                          else if (msg.text.startsWith('CALL_ACCEPTED:')) textLabel = '🟢 مكالمة صوتية متصلة';
                          else if (msg.text.startsWith('CALL_REJECTED:')) textLabel = '🔴 تم رفض المكالمة الصوتية';
                          else if (msg.text.startsWith('CALL_ENDED:')) textLabel = '⏱️ انتهت المكالمة الصوتية';

                          return (
                            <p className="text-xs italic text-slate-400 font-medium flex items-center gap-1.5">
                              <span>{textLabel}</span>
                            </p>
                          );
                        } else {
                          const isReading = currentlyReadingMessageId === msg.id;
                          return (
                            <div className="flex items-start gap-2.5">
                              <p className="text-sm leading-relaxed break-words flex-grow">{msg.text}</p>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleReadMessage(msg.id, msg.text || '');
                                }}
                                className={`p-1.5 rounded-lg transition-all duration-200 cursor-pointer shrink-0 ${
                                  isReading 
                                    ? 'bg-teal-500/20 text-teal-500 scale-110 shadow' 
                                    : themeMode === 'light' && !isMe
                                      ? 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                                      : 'text-white/50 hover:text-white hover:bg-white/10'
                                }`}
                                title={isReading ? 'إيقاف الاستماع' : 'استمع للرسالة'}
                              >
                                {isReading ? (
                                  <VolumeX className="w-4 h-4 animate-pulse" />
                                ) : (
                                  <Volume2 className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          );
                        }
                      })()
                    )}

                    {/* 2. VOICE MSG */}
                    {msg.voice_url && (
                      <CustomVoicePlayer voiceUrl={msg.voice_url} isMe={isMe} />
                    )}

                    {/* 3. IMAGES */}
                    {msg.file_url && isImageFile(msg.file_type, msg.file_name) && (
                      <div className="mt-1.5 group relative overflow-hidden rounded-2xl border border-white/10 bg-black/30 cursor-pointer w-56 h-36 sm:w-64 sm:h-44 transition-all duration-300 shadow-lg hover:shadow-black/40">
                        <img 
                          src={msg.file_url} 
                          alt={msg.file_name || 'صورة مشتركة'} 
                          className="w-full h-full object-cover rounded-2xl group-hover:scale-105 transition-transform duration-500 ease-out"
                          onClick={() => setImagePreview(msg.file_url)}
                          referrerPolicy="no-referrer"
                        />
                        {/* Hover Overlay with Magnifying/Download action indicators */}
                        <div 
                          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-between p-3"
                          onClick={() => setImagePreview(msg.file_url)}
                        >
                          <div className="flex justify-end">
                            <a 
                              href={msg.file_url} 
                              download={msg.file_name || 'download.png'}
                              className="p-1.5 bg-white/10 hover:bg-teal-500/80 hover:text-white backdrop-blur-md rounded-lg text-white/80 transition duration-200"
                              title="تحميل الصورة"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          </div>
                          
                          <div className="flex items-center gap-2 text-white/90 drop-shadow-md">
                            <ZoomIn className="w-4 h-4 shrink-0" />
                            <span className="text-[11px] font-medium tracking-wide">اضغط للتكبير</span>
                          </div>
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

                    {/* Render message reactions below the content, if any exist */}
                    {Object.keys(getMessageReactions(msg)).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5 justify-start" dir="rtl">
                        {Object.entries(getMessageReactions(msg)).map(([emoji, users]) => {
                          if (!users || users.length === 0) return null;
                          const hasIReacted = users.includes(currentUser || '');
                          return (
                            <button
                              key={emoji}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleReaction(msg, emoji);
                              }}
                              title={users.map(u => `@${u}`).join('، ')}
                              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] transition duration-200 cursor-pointer ${
                                hasIReacted
                                  ? 'bg-teal-500/20 border border-teal-500/40 text-teal-300 font-bold scale-105'
                                  : 'bg-white/5 border border-white/10 text-white/80 hover:bg-white/10'
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="text-[9px] opacity-70">{users.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Info bar: time & status icons (تم الإرسال / تم الاستلام / تمت القراءة) */}
                    <div className={`flex items-center gap-1 justify-end mt-1.5 text-[9px] select-none font-mono ${
                      themeMode === 'light' && !isMe ? 'text-slate-600 font-medium' : 'text-white/80 opacity-90'
                    }`}>
                      <span>{formatMsgTime(msg.created_at)}</span>
                      {isMe && (() => {
                        const isRead = msg.is_read || msg.status === 'read';
                        const isDelivered = msg.is_delivered || msg.status === 'delivered' || (activeContact && activeContact.status === 'online');

                        if (isRead) {
                          return (
                            <span className="flex items-center gap-0.5 text-sky-400 font-bold transition-all duration-300 scale-105" title="تمت القراءة">
                              <CheckCheck className="w-3.5 h-3.5 stroke-[2.5]" />
                            </span>
                          );
                        }

                        if (isDelivered) {
                          return (
                            <span className="flex items-center gap-0.5 text-white/70 dark:text-zinc-300 transition-all duration-300" title="تم الاستلام">
                              <CheckCheck className="w-3.5 h-3.5" />
                            </span>
                          );
                        }

                        return (
                          <span className="flex items-center gap-0.5 text-white/50 dark:text-zinc-400 transition-all duration-300" title="تم الإرسال">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        );
                      })()}
                    </div>

                  </div>
                </div>

                {/* Delete button (visible on hover for desktop, always visible but low opacity on touch screens) */}
                <div className="flex items-center justify-center opacity-40 md:opacity-0 md:group-hover:opacity-100 hover:opacity-100 transition-opacity duration-150 shrink-0 self-center">
                  <button
                    onClick={() => {
                      if (window.confirm('هل أنت متأكد من رغبتك في حذف هذه الرسالة أو الملف نهائياً؟')) {
                        onDeleteMessage(msg.id);
                      }
                    }}
                    className="p-2 hover:bg-white/10 text-white/40 hover:text-rose-400 rounded-xl transition cursor-pointer"
                    title="حذف الرسالة أو الملف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

              </div>
            );
          })
        )}

        {/* Real-time Typing Indicator Bubble */}
        {(() => {
          const isPartnerTyping = activeChatId && !activeChatId.startsWith('group_') && activeChatId !== 'global' && 
            (activeContact?.is_typing || activeStatuses[activeChatId] === 'typing');
          const typingGroupMembers = Object.entries(activeStatuses)
            .filter(([user, stat]) => stat === 'typing' && user !== currentUser)
            .map(([user]) => user);

          const isGroupOrGlobal = activeChatId === 'global' || activeChatId.startsWith('group_');
          const isAnyTyping = isPartnerTyping || (isGroupOrGlobal && typingGroupMembers.length > 0);

          if (!isAnyTyping) return null;

          const typingNames = isPartnerTyping 
            ? `@${activeContact?.username || activeChatId}`
            : typingGroupMembers.map(username => `@${username}`).join('، ');

          return (
            <div className="flex gap-2.5 max-w-[85%] md:max-w-[70%] animate-pulse mr-auto" dir="rtl">
              <div className="flex flex-col gap-1 align-start text-right">
                <span className="text-[10px] text-teal-400 font-bold px-1">{typingNames}</span>
                <div className="bg-slate-900 border border-white/10 text-white rounded-2xl rounded-tr-sm p-3 shadow-md flex items-center gap-2">
                  <span className="text-xs">يكتب الآن</span>
                  <div className="flex gap-1 items-center">
                    <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce" />
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        <div ref={messagesEndRef} />
      </div>

      {/* Footer Area */}
      {isSelectMode ? (
        <div className={`p-4 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4 shrink-0 z-50 border-t transition-colors duration-300 ${
          themeMode === 'light'
            ? 'bg-slate-100 border-slate-300 text-slate-800'
            : 'bg-slate-900 border-slate-850 text-white'
        }`} dir="rtl">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-500 animate-pulse">
              <CheckCheck className="w-4 h-4" />
            </div>
            <div className="text-right leading-tight">
              <span className="text-xs font-bold block">وضع التحديد المتعدد للرسائل</span>
              <span className="text-[10px] text-teal-400 font-bold">تم تحديد {selectedMessageIds.length} من الرسائل</span>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            {/* Forward button */}
            <button
              onClick={() => {
                if (selectedMessageIds.length === 0) {
                  setToastMessage('يرجى تحديد رسالة واحدة على الأقل لإعادة توجيهها');
                  setToastType('warning');
                  setTimeout(() => setToastMessage(null), 3000);
                  return;
                }
                const msgs = messages.filter((m) => selectedMessageIds.includes(m.id));
                setForwardMessages(msgs);
                setIsForwardModalOpen(true);
              }}
              className="flex-1 md:flex-none py-2 px-4 bg-teal-500 hover:bg-teal-600 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <Send className="w-3.5 h-3.5 transform rotate-180" />
              <span>إعادة توجيه ({selectedMessageIds.length})</span>
            </button>

            {/* Delete button */}
            <button
              onClick={() => {
                if (selectedMessageIds.length === 0) {
                  setToastMessage('يرجى تحديد رسالة واحدة على الأقل لحذفها');
                  setToastType('warning');
                  setTimeout(() => setToastMessage(null), 3000);
                  return;
                }
                setShowDeleteConfirm(true);
              }}
              className="flex-1 md:flex-none py-2 px-4 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف المحدد</span>
            </button>

            {/* Cancel button */}
            <button
              onClick={() => {
                setIsSelectMode(false);
                setSelectedMessageIds([]);
              }}
              className={`flex-1 md:flex-none py-2 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border ${
                themeMode === 'light'
                  ? 'bg-white border-slate-300 hover:bg-slate-50 text-slate-700'
                  : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/90'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={`p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-xl flex items-center gap-2 shrink-0 z-20 sticky bottom-0 transition-colors duration-300 ${
          themeMode === 'light'
            ? 'bg-slate-100/95 backdrop-blur-md border-t border-slate-300 text-slate-800'
            : 'bg-slate-900/95 backdrop-blur-md border-t border-slate-850 text-white'
        }`} dir="rtl">
          {/* Emoji Picker Popover Panel */}
          {showEmojiPicker && (
            <div className={`absolute bottom-20 right-4 left-4 backdrop-blur-xl p-4 rounded-2xl shadow-2xl z-30 animate-fade-in flex flex-col gap-3 max-h-72 ${
              themeMode === 'light'
                ? 'bg-white/98 border border-slate-300 text-slate-800'
                : 'bg-slate-900/98 border border-white/10 text-white'
            }`} dir="rtl">
              <div className={`flex items-center justify-between border-b pb-2 ${
                themeMode === 'light' ? 'border-slate-200' : 'border-white/5'
              }`}>
                <span className="text-xs font-bold text-teal-500">اختر رمزًا تعبيريًا ✨</span>
                <button 
                  type="button" 
                  onClick={() => setShowEmojiPicker(false)}
                  className={`text-xs cursor-pointer ${
                    themeMode === 'light' ? 'text-slate-500 hover:text-slate-800' : 'text-white/40 hover:text-white'
                  }`}
                >
                  إغلاق
                </button>
              </div>
              
              {/* Scrollable Categories of Emojis */}
              <div className="overflow-y-auto pr-1 space-y-3 scrollbar-thin">
                {EMOJI_CATEGORIES.map((cat) => (
                  <div key={cat.name} className="space-y-1.5">
                    <h4 className={`text-[10px] font-bold ${
                      themeMode === 'light' ? 'text-slate-400' : 'text-white/40'
                    }`}>{cat.name}</h4>
                    <div className="grid grid-cols-8 gap-2">
                      {cat.emojis.map((emoji, idx) => (
                        <button
                          key={`${emoji}-${idx}`}
                          type="button"
                          onClick={() => handleAddEmoji(emoji)}
                          className={`text-2xl hover:scale-125 active:scale-95 transition-all p-1 rounded-lg cursor-pointer flex items-center justify-center select-none ${
                            themeMode === 'light' ? 'hover:bg-slate-200' : 'hover:bg-white/5'
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Attachment Menu Popover Panel */}
          {showAttachmentMenu && (
            <div className={`absolute bottom-20 right-4 left-4 backdrop-blur-xl p-3.5 rounded-2xl shadow-2xl flex gap-3 flex-wrap items-center justify-around z-30 animate-fade-in ${
              themeMode === 'light'
                ? 'bg-white/95 border border-slate-300 text-slate-800'
                : 'bg-slate-900/95 border border-white/10 text-white'
            }`} dir="rtl">
              <button
                type="button"
                onClick={() => {
                  setShowAttachmentMenu(false);
                  fileInputRef.current?.click();
                }}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl transition cursor-pointer shrink-0 min-w-[70px] ${
                  themeMode === 'light' ? 'hover:bg-slate-200' : 'hover:bg-white/5'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold">صورة أو ملف</span>
              </button>

              <button
                type="button"
                onClick={handleContactSharingTrigger}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl transition cursor-pointer shrink-0 min-w-[70px] ${
                  themeMode === 'light' ? 'hover:bg-slate-200' : 'hover:bg-white/5'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-400">
                  <Contact className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold">جهة اتصال</span>
              </button>

              <button
                type="button"
                onClick={handleSendLocation}
                disabled={isLocating}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl transition cursor-pointer shrink-0 min-w-[70px] disabled:opacity-40 ${
                  themeMode === 'light' ? 'hover:bg-slate-200' : 'hover:bg-white/5'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <MapPin className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold">{isLocating ? 'جاري التحديد...' : 'موقعك'}</span>
              </button>

              <button
                type="button"
                onClick={handleSendLiveLocation}
                disabled={isLocating}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl transition cursor-pointer shrink-0 min-w-[70px] disabled:opacity-40 ${
                  themeMode === 'light' ? 'hover:bg-slate-200' : 'hover:bg-white/5'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center text-green-400">
                  <Navigation className={`w-5 h-5 ${liveLocationSharingActive ? 'animate-spin' : ''}`} />
                </div>
                <span className="text-[10px] font-bold">موقع مباشر</span>
              </button>
            </div>
          )}

          {/* Attachment Toggle Button */}
          <button
            type="button"
            onClick={() => setShowAttachmentMenu(!showAttachmentMenu)}
            className={`p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer ${
              showAttachmentMenu 
                ? themeMode === 'light' ? 'text-teal-600 bg-slate-200' : 'text-teal-400 bg-slate-800'
                : themeMode === 'light' ? 'text-slate-500 hover:text-teal-600 hover:bg-slate-200' : 'text-slate-400 hover:text-teal-400 hover:bg-slate-800'
            }`}
            title="خيارات الإرفاق والمشاركة"
          >
            <Paperclip className={`w-5.5 h-5.5 transform transition-transform duration-200 ${showAttachmentMenu ? 'rotate-45' : ''}`} />
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            className="hidden"
          />

          {showVoiceRecorder ? (
            <div className="flex-1 min-w-0">
              <AudioRecorder 
                onSendVoice={handleSendVoice} 
                onCancel={() => {
                  setShowVoiceRecorder(false);
                  setIsRecordingState(false);
                }} 
                onRecordingStateChange={setIsRecordingState}
              />
            </div>
          ) : (
            <form onSubmit={handleSendText} className="flex-1 flex items-center gap-2 min-w-0">
              {/* Modern Redesigned Send Button */}
              <button
                type="submit"
                disabled={!inputText.trim()}
                className={`px-3.5 py-2.5 bg-gradient-to-tr from-teal-500 via-emerald-500 to-teal-400 hover:from-teal-600 hover:to-emerald-600 disabled:from-slate-400/30 disabled:to-slate-500/20 disabled:opacity-30 disabled:scale-100 disabled:cursor-not-allowed text-white rounded-2xl transition-all duration-300 transform hover:scale-105 active:scale-95 flex-shrink-0 flex items-center justify-center gap-1.5 cursor-pointer relative overflow-hidden group ${
                  inputText.trim() ? 'shadow-lg shadow-teal-500/35 ring-2 ring-teal-400/50' : 'shadow-md shadow-teal-500/10'
                }`}
                title="إرسال"
              >
                <div className="absolute inset-0 bg-white/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" />
                <SendHorizontal className="w-5 h-5 transform rotate-180 transition-transform duration-300 group-hover:-translate-x-1" />
                <span className="text-xs font-bold hidden sm:inline">إرسال</span>
              </button>

              {/* Microphone Button */}
              <button
                type="button"
                onClick={() => setShowVoiceRecorder(true)}
                className={`p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer ${
                  themeMode === 'light'
                    ? 'text-slate-500 hover:text-rose-600 hover:bg-slate-200'
                    : 'text-slate-400 hover:text-rose-400 hover:bg-slate-800'
                }`}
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
                  onFocus={(e) => {
                    setTimeout(() => {
                      e.target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }, 250);
                  }}
                  placeholder="اكتب رسالة سريعة هنا..."
                  className={`w-full rounded-xl py-2.5 px-4 focus:outline-none focus:ring-1 text-sm font-sans transition-colors duration-200 ${
                    themeMode === 'light'
                      ? 'bg-white border border-slate-300 text-slate-800 placeholder-slate-400 focus:border-teal-500 focus:ring-teal-200'
                      : 'bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:border-teal-500/60 focus:ring-teal-500/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className={`absolute left-2.5 top-1/2 -translate-y-1/2 transition cursor-pointer ${
                    showEmojiPicker ? 'text-teal-500 font-bold' : 'text-slate-400 hover:text-teal-500'
                  }`}
                  title="إضافة رمز تعبيري"
                >
                  <Smile className="w-5 h-5" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Image Preview Overlay Modal */}
      <AnimatePresence>
        {imagePreview && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => {
              setImagePreview(null);
              setModalZoom(1); // reset zoom
            }}
            className="fixed inset-0 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center z-50 p-4"
          >
            {/* Top Bar with actions */}
            <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-50" onClick={(e) => e.stopPropagation()}>
              {/* Left action items (zoom, download) */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setModalZoom(prev => Math.min(prev + 0.5, 3))}
                  className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-white/10 rounded-xl text-slate-300 hover:text-white transition flex items-center justify-center"
                  title="تكبير"
                >
                  <ZoomIn className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setModalZoom(prev => Math.max(prev - 0.5, 0.5))}
                  className="p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-white/10 rounded-xl text-slate-300 hover:text-white transition flex items-center justify-center"
                  title="تصغير"
                >
                  <ZoomOut className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setModalZoom(1)}
                  className="px-3.5 py-2.5 bg-slate-900/80 hover:bg-slate-800 border border-white/10 rounded-xl text-slate-300 hover:text-white transition text-xs font-bold"
                  title="إعادة التعيين"
                >
                  100%
                </button>
                <a 
                  href={imagePreview} 
                  download="image-attachment.png"
                  className="px-4 py-2.5 bg-teal-500 hover:bg-teal-600 rounded-xl text-white transition flex items-center gap-1.5 text-xs font-bold shadow-md"
                  title="تحميل الصورة"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">تحميل</span>
                </a>
              </div>

              {/* Right: Close button */}
              <button 
                onClick={() => {
                  setImagePreview(null);
                  setModalZoom(1);
                }}
                className="p-2.5 bg-slate-900/80 hover:bg-rose-600 border border-white/10 rounded-full text-slate-300 hover:text-white transition"
                title="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable container for zoomed image */}
            <div className="w-full max-w-5xl max-h-[80vh] flex items-center justify-center overflow-auto p-4 select-none">
              <motion.img 
                key={imagePreview}
                initial={{ scale: 0.95, y: 15, opacity: 0 }}
                animate={{ 
                  scale: modalZoom, 
                  y: 0, 
                  opacity: 1,
                  transition: { type: 'spring', stiffness: 300, damping: 25 }
                }}
                exit={{ scale: 0.9, opacity: 0 }}
                src={imagePreview} 
                alt="Expanded Attachment" 
                className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl transition-transform duration-200 cursor-zoom-in"
                style={{ transformOrigin: 'center center' }}
                onClick={(e) => {
                  e.stopPropagation();
                  // Double click to toggle zoom between 100% and 200%
                  if (modalZoom === 1) {
                    setModalZoom(2);
                  } else {
                    setModalZoom(1);
                  }
                }}
                referrerPolicy="no-referrer"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Message Options Modal (Copy / Cut / Delete) */}
      {activeMenuMessage && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setActiveMenuMessage(null)}
          dir="rtl"
        >
          <div 
            className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl p-6 space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex justify-between items-center pb-2 border-b border-white/10">
              <h3 className="font-bold text-white text-base">خيارات الرسالة</h3>
              <button 
                onClick={() => setActiveMenuMessage(null)}
                className="p-1.5 hover:bg-white/5 rounded-lg text-white/50 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Emoji Reactions Row */}
            <div className="space-y-2">
              <span className="text-[10px] font-semibold text-white/50 block px-1">تفاعل مع الرسالة:</span>
              <div className="flex justify-between items-center bg-white/5 border border-white/10 rounded-2xl p-2.5">
                {['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏'].map((emoji) => {
                  const reactionsObj = getMessageReactions(activeMenuMessage);
                  const users = reactionsObj[emoji];
                  const hasReacted = users && users.includes(currentUser || '');

                  return (
                    <button
                      key={emoji}
                      onClick={() => {
                        handleToggleReaction(activeMenuMessage, emoji);
                        setActiveMenuMessage(null);
                      }}
                      className={`text-2xl p-1 rounded-xl transition duration-200 hover:scale-125 active:scale-95 cursor-pointer flex items-center justify-center ${
                        hasReacted 
                          ? 'bg-teal-500/20 ring-1 ring-teal-500/50 scale-110' 
                          : 'hover:bg-white/10'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message Preview bubble */}
            <div className="p-3 bg-white/5 border border-white/5 rounded-2xl space-y-1">
              <span className="text-[10px] font-bold text-teal-400">
                {activeMenuMessage.sender_id === currentUser ? 'أنت' : activeMenuMessage.sender_id}
              </span>
              <p className="text-xs text-white/70 line-clamp-3 leading-relaxed break-words">
                {activeMenuMessage.text && !activeMenuMessage.text.startsWith('SDP_') && !activeMenuMessage.text.startsWith('ICE_') ? (
                  activeMenuMessage.text.startsWith('CONTACT:') ? '👤 جهة اتصال مشتركة' :
                  activeMenuMessage.text.startsWith('LOCATION:') || activeMenuMessage.text.startsWith('LIVE_LOCATION:') ? '📍 موقع جغرافي مشترك' :
                  activeMenuMessage.text.startsWith('CALL_') ? '📞 سجل مكالمة صوتية' :
                  activeMenuMessage.text
                ) : activeMenuMessage.voice_url ? (
                  '🎤 رسالة صوتية مسجلة'
                ) : activeMenuMessage.file_url ? (
                  `📁 ملف مشترك: ${activeMenuMessage.file_name || 'مستند'}`
                ) : (
                  'رسالة فارغة أو مشفرة'
                )}
              </p>
            </div>

            {/* Actions list */}
            <div className="space-y-2">
              {/* 1. Copy Button */}
              <button
                onClick={() => handleCopyMessage(activeMenuMessage)}
                className="w-full p-3 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl text-sm font-bold text-right text-teal-300 transition flex items-center justify-between group cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Copy className="w-4 h-4 text-teal-400 group-hover:scale-110 transition" />
                  <span>نسخ المحتوى</span>
                </span>
                <span className="text-[10px] font-medium text-white/30 group-hover:text-teal-400/50 transition">Copy</span>
              </button>

              {/* 2. Cut Button */}
              <button
                onClick={() => handleCutMessage(activeMenuMessage)}
                className="w-full p-3 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl text-sm font-bold text-right text-amber-300 transition flex items-center justify-between group cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Scissors className="w-4 h-4 text-amber-400 group-hover:scale-110 transition" />
                  <span>قص الرسالة</span>
                </span>
                <span className="text-[10px] font-medium text-white/30 group-hover:text-amber-400/50 transition">Cut & Delete</span>
              </button>

              {/* 3. Forward Button */}
              <button
                onClick={() => {
                  setForwardMessages([activeMenuMessage]);
                  setIsForwardModalOpen(true);
                  setActiveMenuMessage(null);
                }}
                className="w-full p-3 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl text-sm font-bold text-right text-emerald-300 transition flex items-center justify-between group cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Send className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition transform rotate-180" />
                  <span>إعادة توجيه الرسالة</span>
                </span>
                <span className="text-[10px] font-medium text-white/30 group-hover:text-emerald-400/50 transition">Forward</span>
              </button>

              {/* 4. Select Button */}
              <button
                onClick={() => {
                  setIsSelectMode(true);
                  setSelectedMessageIds([activeMenuMessage.id]);
                  setActiveMenuMessage(null);
                }}
                className="w-full p-3 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl text-sm font-bold text-right text-sky-300 transition flex items-center justify-between group cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <CheckCheck className="w-4 h-4 text-sky-400 group-hover:scale-110 transition" />
                  <span>تحديد متعدد للرسائل</span>
                </span>
                <span className="text-[10px] font-medium text-white/30 group-hover:text-sky-400/50 transition">Select Multiple</span>
              </button>

              {/* 5. Delete Button */}
              <button
                onClick={() => handleDeleteMessageAction(activeMenuMessage)}
                className="w-full p-3 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-xl text-sm font-bold text-right text-rose-300 transition flex items-center justify-between group cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Trash2 className="w-4 h-4 text-rose-400 group-hover:scale-110 transition" />
                  <span>مسح وحذف الرسالة</span>
                </span>
                <span className="text-[10px] font-medium text-white/30 group-hover:text-rose-400/50 transition">Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copy/Action success Toast */}
      {showCopySuccess && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-teal-500 text-white px-5 py-3 rounded-full shadow-2xl flex items-center gap-2.5 z-[10000] text-xs font-bold animate-bounce" dir="rtl">
          <CheckCheck className="w-4 h-4 text-white animate-pulse" />
          <span>تم النسخ إلى الحافظة بنجاح! 📋</span>
        </div>
      )}

      {/* Dynamic Toast Alerts */}
      {toastMessage && (
        <div className={`fixed bottom-24 left-1/2 -translate-x-1/2 px-5 py-3 rounded-full shadow-2xl flex items-center gap-2.5 z-[10000] text-xs font-bold animate-bounce text-white ${
          toastType === 'error' ? 'bg-rose-600' : toastType === 'warning' ? 'bg-amber-500' : 'bg-teal-500'
        }`} dir="rtl">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Modal to add members / create group */}
      {showAddGroupModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-50 p-4" dir="rtl">
          <div className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-white/10">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-400" />
                <span>{activeChatId.startsWith('group_') ? 'إضافة أعضاء للمحادثة المشتركة' : 'تحويل لمحادثة مشتركة (إضافة طرف ثالث)'}</span>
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
                <label className="text-xs font-semibold text-white/70 block text-right">اسم المحادثة المشتركة الجديدة</label>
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
                {activeChatId.startsWith('group_') ? 'اختر الأشخاص لضمهم للمحادثة:' : 'اختر جهات الاتصال المراد إضافتهم كأطراف في المحادثة:'}
              </label>
              
              <div className="bg-slate-950 border border-slate-800 rounded-xl max-h-48 overflow-y-auto p-2 space-y-1">
                {usersList && usersList
                  .filter(u => {
                    if (!u || !u.username) return false;
                    if (u.username === currentUser) return false;
                    if (!activeChatId.startsWith('group_') && u.username === activeChatId) return false;
                    if (activeChatId.startsWith('group_') && activeGroup && activeGroup.members) {
                      const currentMembers = activeGroup.members.split(',').map(m => (m || '').trim().toLowerCase());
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
                      {isUserOnline(u) && (
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse mr-auto" />
                      )}
                    </label>
                  ))}
                  
                {/* Fallback if no more members */}
                {(!usersList || usersList.filter(u => {
                    if (!u || !u.username) return false;
                    if (u.username === currentUser) return false;
                    if (!activeChatId.startsWith('group_') && u.username === activeChatId) return false;
                    if (activeChatId.startsWith('group_') && activeGroup && activeGroup.members) {
                      const currentMembers = activeGroup.members.split(',').map(m => (m || '').trim().toLowerCase());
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

      {/* Fallback Contact Picker Modal */}
      {showContactModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-50 p-4" dir="rtl">
          <div className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-white/10">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Contact className="w-5 h-5 text-teal-400" />
                <span>مشاركة جهة اتصال</span>
              </h3>
              <button 
                onClick={() => setShowContactModal(false)}
                className="text-white/50 hover:text-white p-1 hover:bg-white/10 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-right">
              {/* Option A: Select from active app users list */}
              {usersList && usersList.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-white/50 block">اختر مستخدم من التطبيق:</label>
                  <select
                    value={selectedContactUser}
                    onChange={(e) => {
                      setSelectedContactUser(e.target.value);
                      const matched = usersList.find(u => u.username === e.target.value);
                      if (matched) {
                        setContactName(matched.username);
                        setContactPhone((matched as any).phone || '');
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 rounded-xl py-2 px-3 focus:outline-none focus:border-teal-500 text-xs"
                  >
                    <option value="">-- اختر مستخدم --</option>
                    {usersList.map((u) => (
                      <option key={u.username} value={u.username}>
                        {u.username} ({isUserOnline(u) ? 'نشط' : 'غير متصل'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Option B: Custom form */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-teal-400 text-center py-1">أو كتابة بيانات مخصصة</div>
                
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/50 block">الاسم كامل:</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="اسم جهة الاتصال..."
                    className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 rounded-xl py-2.5 px-4 focus:outline-none focus:border-teal-500 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/50 block">رقم الهاتف:</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="مثال: +20123456789"
                    className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 rounded-xl py-2.5 px-4 focus:outline-none focus:border-teal-500 text-xs font-sans"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-4 border-t border-white/10">
              <button
                onClick={handleSendCustomContact}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-teal-500 hover:bg-teal-600 text-white transition cursor-pointer"
              >
                إرسال جهة الاتصال
              </button>
              <button
                onClick={() => setShowContactModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-white/80 transition cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Recipients Modal */}
      {isForwardModalOpen && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[10000] flex items-center justify-center p-4 animate-fade-in"
          onClick={() => {
            setIsForwardModalOpen(false);
            setForwardMessages([]);
            setForwardedRecipientsStatus({});
          }}
          dir="rtl"
        >
          <div 
            className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 flex flex-col max-h-[85vh] space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex justify-between items-center pb-2 border-b border-white/10 shrink-0">
              <div className="text-right">
                <h3 className="font-bold text-white text-base">إعادة توجيه الرسائل</h3>
                <p className="text-[10px] text-white/50">تحديد جهات الاتصال أو المجموعات لإرسال الرسائل إليها</p>
              </div>
              <button 
                onClick={() => {
                  setIsForwardModalOpen(false);
                  setForwardMessages([]);
                  setForwardedRecipientsStatus({});
                }}
                className="p-1.5 hover:bg-white/5 rounded-lg text-white/50 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Recipient Search Input */}
            <div className="relative shrink-0">
              <input
                type="text"
                placeholder="بحث عن شخص أو مجموعة..."
                value={forwardSearchQuery}
                onChange={(e) => setForwardSearchQuery(e.target.value)}
                className="w-full pl-3 pr-10 py-2.5 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/30 transition-all font-sans text-right"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 text-xs">🔍</span>
            </div>

            {/* Recipients List Container */}
            <div className="overflow-y-auto grow space-y-2 pr-1 scrollbar-thin max-h-[50vh]">
              {/* Groups Section */}
              {groupsList && groupsList.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-white/40 uppercase block px-2">المجموعات المشتركة</span>
                  {groupsList
                    .filter((grp) => grp && grp.name && grp.name.toLowerCase().includes((forwardSearchQuery || '').toLowerCase()))
                    .map((grp) => {
                      const isSent = forwardedRecipientsStatus[grp.id] === 'success';
                      const isLoading = forwardedRecipientsStatus[grp.id] === 'loading';

                      return (
                        <div 
                          key={grp.id}
                          className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/5 rounded-2xl flex items-center justify-between transition-all"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-center shrink-0">
                              <Users className="w-4 h-4 text-teal-300" />
                            </div>
                            <div className="text-right leading-tight min-w-0">
                              <h5 className="text-xs font-bold text-white truncate">{grp.name}</h5>
                              <p className="text-[9px] text-white/50 truncate mt-0.5">مجموعة</p>
                            </div>
                          </div>

                          <button
                            onClick={() => handleExecuteForward(grp.id)}
                            disabled={isSent || isLoading}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all duration-200 cursor-pointer ${
                              isSent
                                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                                : isLoading
                                ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30 animate-pulse'
                                : 'bg-teal-500 hover:bg-teal-600 text-white shadow'
                            }`}
                          >
                            {isSent ? 'تم التوجيه ✓' : isLoading ? 'جاري الإرسال...' : 'توجيه'}
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Contacts Section */}
              <div className="space-y-1 pt-1">
                <span className="text-[9px] font-bold text-white/40 uppercase block px-2">الأعضاء والجهات المسجلة</span>
                {usersList
                  ?.filter((user) => {
                    if (!user || !user.username) return false;
                    const isNotMe = user.username !== currentUser;
                    const matchesQuery = user.username.toLowerCase().includes((forwardSearchQuery || '').toLowerCase());
                    const isApproved = user.is_approved !== false || user.username === 'hany';
                    return isNotMe && matchesQuery && isApproved;
                  })
                  .map((user) => {
                    const isSent = forwardedRecipientsStatus[user.username] === 'success';
                    const isLoading = forwardedRecipientsStatus[user.username] === 'loading';

                    return (
                      <div 
                        key={user.username}
                        className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/5 rounded-2xl flex items-center justify-between transition-all"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {user.avatar_url ? (
                            <img
                              src={user.avatar_url}
                              alt={user.username}
                              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/10"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center shrink-0">
                              <User className="w-4 h-4 text-teal-300" />
                            </div>
                          )}
                          <div className="text-right leading-tight min-w-0">
                            <h5 className="text-xs font-bold text-white truncate">@{user.username}</h5>
                            <p className="text-[9px] text-white/50 truncate mt-0.5">
                              {isUserOnline(user) ? '🟢 متصل الآن' : 'غير متصل'}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => handleExecuteForward(user.username)}
                          disabled={isSent || isLoading}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all duration-200 cursor-pointer ${
                            isSent
                              ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                              : isLoading
                              ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30 animate-pulse'
                              : 'bg-teal-500 hover:bg-teal-600 text-white shadow'
                            }`}
                        >
                          {isSent ? 'تم التوجيه ✓' : isLoading ? 'جاري الإرسال...' : 'توجيه'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Footer */}
            <div className="pt-2 border-t border-white/10 shrink-0 text-center">
              <button
                onClick={() => {
                  setIsForwardModalOpen(false);
                  setForwardMessages([]);
                  setIsSelectMode(false);
                  setSelectedMessageIds([]);
                  setForwardedRecipientsStatus({});
                }}
                className="w-full py-2.5 bg-white/5 hover:bg-white/10 active:scale-95 text-white rounded-xl text-xs font-bold transition border border-white/10 cursor-pointer"
              >
                إغلاق والعودة للمحادثة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[10001] flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShowDeleteConfirm(false)}
          dir="rtl"
        >
          <div 
            className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl p-6 space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-white text-base">تأكيد حذف الرسائل</h3>
              <p className="text-xs text-white/60 leading-relaxed">
                هل أنت متأكد من رغبتك في حذف {selectedMessageIds.length} من الرسائل المحددة؟ لا يمكن التراجع عن هذا الإجراء بعد تنفيذه.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={async () => {
                  setShowDeleteConfirm(false);
                  setToastMessage('جاري حذف الرسائل...');
                  setToastType('info');
                  
                  try {
                    for (const id of selectedMessageIds) {
                      await onDeleteMessage(id);
                    }
                    
                    setToastMessage('تم حذف الرسائل المحددة بنجاح!');
                    setToastType('success');
                    setTimeout(() => setToastMessage(null), 3000);
                  } catch (err) {
                    console.error('Error deleting messages:', err);
                    setToastMessage('فشل حذف بعض الرسائل.');
                    setToastType('error');
                    setTimeout(() => setToastMessage(null), 3000);
                  } finally {
                    setIsSelectMode(false);
                    setSelectedMessageIds([]);
                  }
                }}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                تأكيد الحذف
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                  themeMode === 'light'
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-white/5 border-white/10 text-white/90 hover:bg-white/10'
                }`}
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
    if (!voiceUrl) return;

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

    const onError = (e: any) => {
      console.warn('Audio playback source failed to load gracefully:', voiceUrl, e);
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    // Some browsers block loading audio metadata if not interacted. We can estimate duration if not loaded
    if (audio.readyState >= 1) {
      setDuration(audio.duration);
    }

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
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
