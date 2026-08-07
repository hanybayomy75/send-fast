import React, { useState, useEffect, useRef } from 'react';
import { db } from './lib/firebase';
import { collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { Message, Profile, UserAccount, Group } from './types';
import ChatRoom from './components/ChatRoom';
import UserProfileModal from './components/UserProfileModal';
import NotificationBanner from './components/NotificationBanner';
import KnockKnockLogo from './components/KnockKnockLogo';
import ThemeCustomizerModal from './components/ThemeCustomizerModal';
import VoiceCallOverlay from './components/VoiceCallOverlay';
import { playMessageTone, MessageToneType } from './lib/audio_synth';
import AdminPanelModal from './components/AdminPanelModal';
import ForgotPasswordModal from './components/ForgotPasswordModal';
import GoogleLoginModal from './components/GoogleLoginModal';
import AdminVerificationModal from './components/AdminVerificationModal';
import { 
  Users, 
  MessageSquare, 
  LogOut, 
  Settings, 
  Search, 
  UserPlus, 
  LogIn, 
  Lock, 
  User, 
  Smartphone,
  Shield,
  ShieldAlert,
  Send,
  Zap,
  Volume2,
  Palette,
  Mail,
  Chrome
} from 'lucide-react';

export default function App() {
  // Session State
  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    return localStorage.getItem('fastsend_username');
  });
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string | null>(() => {
    return localStorage.getItem('fastsend_avatar');
  });
  const [currentUserApproved, setCurrentUserApproved] = useState<boolean | null>(() => {
    const user = localStorage.getItem('fastsend_username');
    if (!user) return null;
    return user.toLowerCase() === 'hany' ? true : null;
  });
  const [showAdminPanelModal, setShowAdminPanelModal] = useState(false);
  const [showAdminVerifyModal, setShowAdminVerifyModal] = useState(false);
  const [isAdminVerified, setIsAdminVerified] = useState(false);

  // New states for email-based forgotten password and Google signup
  const [emailInput, setEmailInput] = useState('');
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [showGoogleLoginModal, setShowGoogleLoginModal] = useState(false);

  // Database Connection / Schema Status
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [dbErrorDetails, setDbErrorDetails] = useState<string>('');

  // UI Navigation States
  const [activeChatId, setActiveChatId] = useState<string>(''); // '' or 'group_xxxx' or username
  const [activeContact, setActiveContact] = useState<Profile | null>(null);
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [groupsList, setGroupsList] = useState<Group[]>([]);
  const [usersList, setUsersList] = useState<Profile[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Active Voice Call State
  const [activeCall, setActiveCall] = useState<{ id: string; partner: string; role: 'caller' | 'receiver' } | null>(null);
  const endedCallsRef = useRef<Set<string>>(new Set());

  // Theme Customization States
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('knockknock_theme_mode') as 'light' | 'dark') || 'dark';
  });
  const [themeColor, setThemeColor] = useState<string>(() => {
    return localStorage.getItem('knockknock_theme_color') || 'teal';
  });
  const [chatWallpaper, setChatWallpaper] = useState<string>(() => {
    return localStorage.getItem('knockknock_chat_wallpaper') || '';
  });
  const [msgTone, setMsgTone] = useState<string>(() => {
    return localStorage.getItem('knockknock_msg_tone') || 'chime';
  });
  const [callTone, setCallTone] = useState<string>(() => {
    return localStorage.getItem('knockknock_call_tone') || 'classic_ring';
  });
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
  });

  // Modals / Panels
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [notification, setNotification] = useState<{
    senderName: string;
    senderAvatar: string | null;
    messageText: string;
    isVoice: boolean;
    isFile: boolean;
    chatId: string;
  } | null>(null);
  const [unreadChats, setUnreadChats] = useState<Record<string, number>>({});

  const playChimeSound = () => {
    try {
      playMessageTone(msgTone as MessageToneType);
    } catch (e) {
      console.log('Audio chime ignored due to browser constraints:', e);
    }
  };

  // Form States (Auth Page)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // App loading state
  const [appLoading, setAppLoading] = useState(false);

  // Ref to track last message timestamp for fallback polling
  const lastMessageTimeRef = useRef<string>('1970-01-01T00:00:00.000Z');

  // Refs to keep the WebSocket subscription hook stable and prevent frequent teardown loops
  const usersListRef = useRef<Profile[]>([]);
  const groupsListRef = useRef<Group[]>([]);
  const activeChatIdRef = useRef<string>('');
  const messagesChannelRef = useRef<any>(null);

  // Ref to track active background live-location watches
  const bgWatchesRef = useRef<Record<string, number>>({});

  // Background Live-Location Tracking Engine
  const startBackgroundLiveLocation = (watchId: string, receiverId: string, initialMsgId?: string | null) => {
    if (!navigator.geolocation || !currentUser) return;

    // Persist to localStorage
    const savedWatchesStr = localStorage.getItem('fastsend_bg_watches') || '[]';
    let savedWatches: any[] = [];
    try {
      savedWatches = JSON.parse(savedWatchesStr);
    } catch (e) {
      savedWatches = [];
    }

    if (!savedWatches.some((w: any) => w.watchId === watchId)) {
      savedWatches.push({
        watchId,
        senderId: currentUser,
        receiverId,
        messageId: initialMsgId || null
      });
      localStorage.setItem('fastsend_bg_watches', JSON.stringify(savedWatches));
    }

    // Clear previous native watch for this watchId if exists
    if (bgWatchesRef.current[watchId]) {
      navigator.geolocation.clearWatch(bgWatchesRef.current[watchId]);
    }

    // Start watchPosition with maximum performance & accuracy (keep active on lock screens)
    const nativeWatchId = navigator.geolocation.watchPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        try {
          let msgId = initialMsgId;

          if (!msgId) {
            const q = query(
              collection(db, 'fastsend_messages'),
              where('sender_id', '==', currentUser),
              where('receiver_id', '==', receiverId),
              orderBy('created_at', 'desc'),
              limit(1)
            );
            const snap = await getDocs(q);

            if (!snap.empty) {
              msgId = snap.docs[0].id;
              
              // Cache message ID in localStorage for faster subsequent updates
              const currentWatches = JSON.parse(localStorage.getItem('fastsend_bg_watches') || '[]');
              const index = currentWatches.findIndex((w: any) => w.watchId === watchId);
              if (index !== -1) {
                currentWatches[index].messageId = msgId;
                localStorage.setItem('fastsend_bg_watches', JSON.stringify(currentWatches));
              }
            }
          }

          if (msgId) {
            await setDoc(doc(db, 'fastsend_messages', msgId), {
              text: `LIVE_LOCATION:${watchId}:${lat}:${lng}:active`
            }, { merge: true });
          }
        } catch (err) {
          console.warn('Background live location update error:', err);
        }
      },
      (err) => {
        console.warn('Background live location watchPosition error:', err);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    bgWatchesRef.current[watchId] = nativeWatchId;
  };

  const stopBackgroundLiveLocation = async (watchId: string, receiverId: string, lat: string, lng: string, messageId?: string) => {
    // Clear browser-side watcher
    if (bgWatchesRef.current[watchId]) {
      navigator.geolocation.clearWatch(bgWatchesRef.current[watchId]);
      delete bgWatchesRef.current[watchId];
    }

    // Remove from local persistence
    const savedWatchesStr = localStorage.getItem('fastsend_bg_watches') || '[]';
    try {
      let savedWatches = JSON.parse(savedWatchesStr);
      savedWatches = savedWatches.filter((w: any) => w.watchId !== watchId);
      localStorage.setItem('fastsend_bg_watches', JSON.stringify(savedWatches));
    } catch (e) {
      console.error('Error removing watch from localStorage:', e);
    }

    // Update state to stopped in Firestore
    try {
      let msgId = messageId;
      if (!msgId) {
        const q = query(
          collection(db, 'fastsend_messages'),
          where('sender_id', '==', currentUser || ''),
          where('receiver_id', '==', receiverId),
          orderBy('created_at', 'desc'),
          limit(1)
        );
        const snap = await getDocs(q);

        if (!snap.empty) {
          msgId = snap.docs[0].id;
        }
      }

      if (msgId) {
        await setDoc(doc(db, 'fastsend_messages', msgId), {
          text: `LIVE_LOCATION:${watchId}:${lat}:${lng}:stopped`
        }, { merge: true });
      }
    } catch (err) {
      console.error('Error finalising live location message:', err);
    }
  };

  // Autoresume background location sharing on app startup / current user set
  useEffect(() => {
    if (!currentUser) {
      // Clean up all running background watches on logout
      Object.values(bgWatchesRef.current).forEach((id: any) => {
        navigator.geolocation.clearWatch(id);
      });
      bgWatchesRef.current = {};
      return;
    }

    const savedWatchesStr = localStorage.getItem('fastsend_bg_watches') || '[]';
    try {
      const savedWatches = JSON.parse(savedWatchesStr);
      savedWatches.forEach((w: any) => {
        if (w.senderId === currentUser) {
          startBackgroundLiveLocation(w.watchId, w.receiverId, w.messageId);
        }
      });
    } catch (e) {
      console.error('Error parsing/resuming background watches:', e);
    }

    return () => {
      // Do not clear the watches here because App.tsx is a root component,
      // keeping them alive is desirable until the tab is actually closed or user signs out.
    };
  }, [currentUser]);

  useEffect(() => {
    usersListRef.current = usersList;
  }, [usersList]);

  useEffect(() => {
    groupsListRef.current = groupsList;
  }, [groupsList]);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  // Load current user profile if logged in
  useEffect(() => {
    if (currentUser) {
      fetchMyProfile();
    }
  }, [currentUser]);

  const fetchMyProfile = async () => {
    if (!currentUser) return;
    if (currentUser.toLowerCase() === 'hany') {
      setCurrentUserApproved(true);
    }
    try {
      const snap = await getDoc(doc(db, 'fastsend_profiles', currentUser));
      if (snap.exists()) {
        const data = snap.data();
        if (data.avatar_url) {
          setCurrentUserAvatar(data.avatar_url);
          localStorage.setItem('fastsend_avatar', data.avatar_url || '');
        }
        if (currentUser.toLowerCase() === 'hany') {
          setCurrentUserApproved(true);
        } else {
          setCurrentUserApproved(data.is_approved !== false);
        }
      }
    } catch (e) {
      console.warn('Error fetching personal profile:', e);
    }
  };

  // Theme Customization Handlers
  const handleThemeModeChange = (mode: 'light' | 'dark') => {
    setThemeMode(mode);
    localStorage.setItem('knockknock_theme_mode', mode);
  };

  const handleThemeColorChange = (color: string) => {
    setThemeColor(color);
    localStorage.setItem('knockknock_theme_color', color);
  };

  const handleChatWallpaperChange = (url: string) => {
    setChatWallpaper(url);
    localStorage.setItem('knockknock_chat_wallpaper', url);
  };

  const handleMsgToneChange = (tone: string) => {
    setMsgTone(tone);
    localStorage.setItem('knockknock_msg_tone', tone);
  };

  const handleCallToneChange = (tone: string) => {
    setCallTone(tone);
    localStorage.setItem('knockknock_call_tone', tone);
  };

  const requestNotifPermission = () => {
    if ('Notification' in window) {
      Notification.requestPermission().then((permission) => {
        setNotifPermission(permission);
      });
    }
  };

  // Dedicated Voice Call Polling Fallback to intercept incoming calls instantly in sandbox
  useEffect(() => {
    if (!currentUser) return;

    const triggerIncomingCallNotification = (caller: string, callId: string) => {
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const sysNotification = new Notification(`Knock Knock • مكالمة واردة من ${caller}`, {
            body: `لديك مكالمة صوتية حية جديدة من ${caller}. اضغط هنا لفتح التطبيق والرد!`,
            icon: '/src/assets/images/knock_knock_logo_1784081776552.jpg',
            tag: `call_${callId}`,
            requireInteraction: true
          });

          sysNotification.onclick = () => {
            window.focus();
            sysNotification.close();
          };
        } catch (e) {
          console.error('Failed to trigger native Notification for call:', e);
        }
      }
    };

    const checkIncomingCalls = async () => {
      try {
        const q = query(
          collection(db, 'fastsend_messages'),
          where('receiver_id', '==', currentUser),
          orderBy('created_at', 'desc'),
          limit(6)
        );
        const snap = await getDocs(q);

        if (!snap.empty) {
          const now = new Date().getTime();
          snap.forEach((docSnap) => {
            const msg = docSnap.data();
            const msgTime = new Date(msg.created_at).getTime();
            if (now - msgTime < 20000 && msg.text && msg.text.startsWith('CALL_INITIATED:')) {
              const parts = msg.text.split(':');
              const callId = parts[1];
              const caller = parts[2];
              const receiver = parts[3];

              if (receiver === currentUser && !endedCallsRef.current.has(callId) && (!activeCall || activeCall.id !== callId)) {
                setActiveCall({
                  id: callId,
                  partner: caller,
                  role: 'receiver',
                  status: 'ringing'
                });
                playChimeSound();
                triggerIncomingCallNotification(caller, callId);
              }
            }
          });
        }
      } catch (err) {
        console.warn('Error checking incoming calls:', err);
      }
    };

    // Check incoming calls every 2.5 seconds
    const interval = setInterval(checkIncomingCalls, 2500);
    return () => clearInterval(interval);
  }, [currentUser, activeCall]);

  // 1. HEARTBEAT & STATUS UPDATE
  useEffect(() => {
    if (!currentUser) return;

    // Update status to online immediately on startup
    const sendHeartbeat = async () => {
      try {
        await setDoc(doc(db, 'fastsend_profiles', currentUser), {
          status: 'online',
          last_seen: new Date().toISOString()
        }, { merge: true });
      } catch (err: any) {
        console.warn('Heartbeat update note:', err);
      }
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 10000); // Heartbeat every 10 seconds

    const setOffline = () => {
      setDoc(doc(db, 'fastsend_profiles', currentUser), {
        status: 'offline',
        last_seen: new Date().toISOString(),
        is_typing: false
      }, { merge: true }).catch(() => {});
    };

    window.addEventListener('beforeunload', setOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', setOffline);
    };
  }, [currentUser]);

  // Helper to ensure main admin 'hany' account exists and is configured in Firestore with password 552211
  const ensureHanyAccount = async () => {
    try {
      const docRef = doc(db, 'fastsend_profiles', 'hany');
      const docSnap = await getDoc(docRef);
      const defaultAvatar = 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80';
      
      if (!docSnap.exists()) {
        await setDoc(docRef, {
          username: 'hany',
          password: '552211',
          avatar_url: defaultAvatar,
          status: 'online',
          last_seen: new Date().toISOString(),
          is_approved: true,
          email: 'hany.bayomy75@gmail.com',
          custom_status: 'المدير الرئيسي للنظام 👑',
          created_at: new Date().toISOString()
        });
      } else {
        const data = docSnap.data();
        if (data.password !== '552211' || data.is_approved !== true) {
          await setDoc(docRef, {
            password: '552211',
            is_approved: true,
            email: data.email || 'hany.bayomy75@gmail.com',
            username: 'hany'
          }, { merge: true });
        }
      }
    } catch (err) {
      console.warn('Error ensuring hany account:', err);
    }
  };

  // 2. FETCH CONTACTS & USERS
  const fetchProfiles = async () => {
    try {
      await ensureHanyAccount();
      const q = query(collection(db, 'fastsend_profiles'), orderBy('username', 'asc'));
      const snap = await getDocs(q);
      const list: Profile[] = [];
      snap.forEach((docSnap) => {
        list.push(docSnap.data() as Profile);
      });
      setUsersList(list);
    } catch (err: any) {
      console.warn('Error fetching profiles:', err);
    }
  };

  const fetchGroups = async () => {
    if (!currentUser) return;
    try {
      const q = query(collection(db, 'fastsend_groups'), orderBy('created_at', 'desc'));
      const snap = await getDocs(q);
      const list: Group[] = [];
      const formattedUser = (currentUser || '').toLowerCase();

      snap.forEach((docSnap) => {
        const g = docSnap.data() as Group;
        if (g && g.members && g.members.split(',').map(m => (m || '').trim().toLowerCase()).includes(formattedUser)) {
          list.push(g);
        }
      });

      setGroupsList(list);
    } catch (err) {
      console.warn('Error fetching groups:', err);
    }
  };

  // VOICE CALL INITIATION ACTION
  const handleInitiateVoiceCall = async (partnerName: string) => {
    if (!currentUser || !partnerName) return;
    const callId = `call_${Date.now()}`;
    try {
      await addDoc(collection(db, 'fastsend_messages'), {
        sender_id: currentUser,
        receiver_id: partnerName,
        text: `CALL_INITIATED:${callId}:${currentUser}:${partnerName}`,
        created_at: new Date().toISOString()
      });

      setActiveCall({
        id: callId,
        partner: partnerName,
        role: 'caller',
        status: 'ringing'
      });
    } catch (e) {
      console.error('Failed to initiate voice call:', e);
    }
  };

  // 3. FETCH MESSAGES FOR ACTIVE CHAT
  const fetchMessages = async (chatId: string) => {
    if (!currentUser || !chatId) {
      setMessages([]);
      return;
    }
    try {
      let fetchedData: Message[] = [];

      if (chatId === 'global') {
        const q = query(collection(db, 'fastsend_messages'), where('receiver_id', '==', 'global'), orderBy('created_at', 'asc'));
        const snap = await getDocs(q);
        snap.forEach((d) => fetchedData.push({ id: d.id, ...d.data() } as Message));
      } else if (chatId.startsWith('group_')) {
        const q = query(collection(db, 'fastsend_messages'), where('receiver_id', '==', chatId), orderBy('created_at', 'asc'));
        const snap = await getDocs(q);
        snap.forEach((d) => fetchedData.push({ id: d.id, ...d.data() } as Message));
      } else {
        const q = query(collection(db, 'fastsend_messages'), orderBy('created_at', 'asc'));
        const snap = await getDocs(q);
        snap.forEach((d) => {
          const m = { id: d.id, ...d.data() } as Message;
          if (
            (m.sender_id === currentUser && m.receiver_id === chatId) ||
            (m.sender_id === chatId && m.receiver_id === currentUser)
          ) {
            fetchedData.push(m);
          }
        });
      }

      if (chatId !== activeChatIdRef.current) return;

      setMessages(fetchedData);
      if (fetchedData.length > 0) {
        lastMessageTimeRef.current = fetchedData[fetchedData.length - 1].created_at;
      }
    } catch (err: any) {
      console.warn('Error fetching messages:', err?.message || err);
    }
  };

  // 3.4 MARK MESSAGES AS DELIVERED
  const markMessagesAsDelivered = async (chatId: string) => {
    if (!currentUser || !chatId || chatId === 'global') return;
    try {
      const q = query(collection(db, 'fastsend_messages'), where('receiver_id', '==', currentUser));
      const snap = await getDocs(q);
      snap.forEach(async (d) => {
        const m = d.data();
        if (m.sender_id === chatId && !m.is_delivered) {
          await setDoc(doc(db, 'fastsend_messages', d.id), { is_delivered: true }, { merge: true });
        }
      });
    } catch (e) {
      // Ignore
    }
  };

  // 3.5 MARK MESSAGES AS READ
  const markMessagesAsRead = async (chatId: string) => {
    if (!currentUser || !chatId || chatId === 'global') return;
    try {
      const q = query(collection(db, 'fastsend_messages'), where('receiver_id', '==', currentUser));
      const snap = await getDocs(q);
      snap.forEach(async (d) => {
        const m = d.data();
        if (m.sender_id === chatId && !m.is_read) {
          await setDoc(doc(db, 'fastsend_messages', d.id), { is_read: true, is_delivered: true }, { merge: true });
        }
      });
    } catch (e) {
      console.warn('Failed to mark messages as read:', e);
    }
  };

  const handleSelectChat = (chatId: string) => {
    setActiveChatId(chatId);
    if (chatId) {
      setUnreadChats((prev) => {
        if (prev[chatId]) {
          const next = { ...prev };
          delete next[chatId];
          return next;
        }
        return prev;
      });
      setNotification((prevNotif) => {
        if (prevNotif && (prevNotif.chatId === chatId || !prevNotif.chatId)) {
          return null;
        }
        return prevNotif;
      });
      if (currentUser && chatId === activeChatId) {
        markMessagesAsDelivered(chatId);
        markMessagesAsRead(chatId);
      }
    }
  };

  // Update browser document title with unread notifications count
  useEffect(() => {
    const counts = Object.values(unreadChats) as number[];
    const totalUnread = counts.reduce((acc, count) => acc + count, 0);
    if (totalUnread > 0) {
      document.title = `(${totalUnread}) Fast Send • إشعارات جديدة`;
    } else {
      document.title = 'Fast Send • التراسل السريع';
    }
  }, [unreadChats]);

  // Trigger loading when active conversation changes (Independent of users/groups lists updates)
  useEffect(() => {
    if (currentUser) {
      lastMessageTimeRef.current = '1970-01-01T00:00:00.000Z'; // Reset tracking on chat change
      fetchMessages(activeChatId);
      markMessagesAsDelivered(activeChatId);
      markMessagesAsRead(activeChatId);

      // Clear unread count for the newly activated conversation
      if (activeChatId) {
        setUnreadChats((prev) => {
          if (prev[activeChatId]) {
            const next = { ...prev };
            delete next[activeChatId];
            return next;
          }
          return prev;
        });

        // Automatically dismiss in-app notification banner when opening its conversation
        setNotification((prevNotif) => {
          if (prevNotif && prevNotif.chatId === activeChatId) {
            return null;
          }
          return prevNotif;
        });
      }
    }
  }, [activeChatId, currentUser]);

  // Keep active contact / group details updated when user or group lists refresh
  useEffect(() => {
    if (currentUser) {
      if (!activeChatId) {
        setActiveContact(null);
        setActiveGroup(null);
      } else if (activeChatId === 'global') {
        setActiveContact(null);
        setActiveGroup(null);
      } else if (activeChatId.startsWith('group_')) {
        setActiveContact(null);
        const groupObj = groupsList.find((g) => g.id === activeChatId);
        if (groupObj) setActiveGroup(groupObj);
      } else {
        setActiveGroup(null);
        const contact = usersList.find((u) => u.username === activeChatId);
        if (contact) setActiveContact(contact);
      }
    }
  }, [activeChatId, currentUser, usersList, groupsList]);

  // 3.6 REAL-TIME FIRESTORE SUBSCRIPTIONS & POLLING
  useEffect(() => {
    if (!currentUser) return;

    fetchProfiles();
    fetchGroups();

    const handleIncomingMessage = (newMsg: Message) => {
      if (!newMsg || !newMsg.id) return;
      const currentActiveChatId = activeChatIdRef.current;

      // Real-time call signaling interceptor
      if (newMsg.text && newMsg.text.startsWith('CALL_INITIATED:')) {
        const parts = newMsg.text.split(':');
        const callId = parts[1];
        const caller = parts[2];
        const receiver = parts[3];

        if (receiver === currentUser && !endedCallsRef.current.has(callId)) {
          setActiveCall({
            id: callId,
            partner: caller,
            role: 'receiver',
            status: 'ringing'
          });
          playChimeSound();

          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              const sysNotification = new Notification(`Knock Knock • مكالمة واردة من ${caller}`, {
                body: `لديك مكالمة صوتية حية جديدة من ${caller}. اضغط هنا لفتح التطبيق والرد!`,
                icon: '/src/assets/images/knock_knock_logo_1784081776552.jpg',
                tag: `call_${callId}`,
                requireInteraction: true
              });

              sysNotification.onclick = () => {
                window.focus();
                sysNotification.close();
              };
            } catch (e) {
              console.error('Failed to trigger native Notification for call:', e);
            }
          }

          return;
        }
      }

      // Verify if this message is relevant to the active chat
      const isGlobalMsg = newMsg.receiver_id === 'global' && currentActiveChatId === 'global';
      const isGroupMsg = newMsg.receiver_id.startsWith('group_') && currentActiveChatId === newMsg.receiver_id;
      const isDirectMsg =
        (newMsg.sender_id === currentUser && newMsg.receiver_id === currentActiveChatId) ||
        (newMsg.sender_id === currentActiveChatId && newMsg.receiver_id === currentUser);

      if (isGlobalMsg || isGroupMsg || isDirectMsg) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });

        if (newMsg.created_at > lastMessageTimeRef.current) {
          lastMessageTimeRef.current = newMsg.created_at;
        }

        if (newMsg.sender_id !== currentUser) {
          markMessagesAsDelivered(currentActiveChatId);
          markMessagesAsRead(currentActiveChatId);
        }
      } else if (newMsg.receiver_id === currentUser || newMsg.receiver_id.startsWith('group_')) {
        markMessagesAsDelivered(newMsg.sender_id);
      }

      // Trigger mobile/in-app notification banner
      if (newMsg.sender_id !== currentUser) {
        playChimeSound();

        const inActiveView =
          (newMsg.receiver_id === 'global' && currentActiveChatId === 'global') ||
          (newMsg.receiver_id.startsWith('group_') && currentActiveChatId === newMsg.receiver_id) ||
          (newMsg.receiver_id === currentUser && currentActiveChatId === newMsg.sender_id);

        if (!inActiveView) {
          const sender = usersListRef.current.find((u) => u.username === newMsg.sender_id);

          let senderLabel = newMsg.sender_id;
          let targetChatId = newMsg.sender_id;

          if (newMsg.receiver_id.startsWith('group_')) {
            const groupObj = groupsListRef.current.find((g) => g.id === newMsg.receiver_id);
            senderLabel = `${newMsg.sender_id} @ ${groupObj?.name || 'مجموعة'}`;
            targetChatId = newMsg.receiver_id;
          } else if (newMsg.receiver_id === 'global') {
            senderLabel = `${newMsg.sender_id} @ الدردشة العامة`;
            targetChatId = 'global';
          }

          setNotification({
            senderName: senderLabel,
            senderAvatar: sender?.avatar_url || null,
            messageText: newMsg.text || 'أرسل لك مرفقاً',
            isVoice: !!newMsg.voice_url,
            isFile: !!newMsg.file_url,
            chatId: targetChatId,
          });

          setUnreadChats((prev) => ({
            ...prev,
            [targetChatId]: (prev[targetChatId] || 0) + 1,
          }));
        }
      }
    };

    // Firestore real-time listener for fastsend_messages
    const messagesQuery = query(
      collection(db, 'fastsend_messages'),
      orderBy('created_at', 'asc')
    );

    const unsubMessages = onSnapshot(messagesQuery, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        const msg = { id: change.doc.id, ...change.doc.data() } as Message;
        if (change.type === 'added') {
          handleIncomingMessage(msg);
        } else if (change.type === 'modified') {
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)));
        } else if (change.type === 'removed') {
          setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        }
      });
    }, (err) => console.warn('Firestore messages subscription error:', err));

    // Firestore real-time listener for fastsend_profiles
    const unsubProfiles = onSnapshot(collection(db, 'fastsend_profiles'), (snapshot) => {
      const profiles: Profile[] = [];
      snapshot.forEach((docSnap) => {
        profiles.push(docSnap.data() as Profile);
      });
      setUsersList(profiles);
      fetchMyProfile();
    }, (err) => console.warn('Firestore profiles subscription error:', err));

    // Firestore real-time listener for fastsend_groups
    const unsubGroups = onSnapshot(collection(db, 'fastsend_groups'), () => {
      fetchGroups();
    }, (err) => console.warn('Firestore groups subscription error:', err));

    return () => {
      unsubMessages();
      unsubProfiles();
      unsubGroups();
    };
  }, [currentUser]);

  // Request browser notification permissions on first user gesture for absolute reliability
  useEffect(() => {
    if ('Notification' in window) {
      if (Notification.permission === 'default') {
        // Try requesting on load
        Notification.requestPermission().then((perm) => {
          setNotifPermission(perm);
        }).catch(() => {});

        // Fallback: Request on first user gesture (click/touchstart)
        const handleGesture = () => {
          if (Notification.permission === 'default') {
            Notification.requestPermission().then((perm) => {
              setNotifPermission(perm);
            }).catch(() => {});
          }
          window.removeEventListener('click', handleGesture);
          window.removeEventListener('touchstart', handleGesture);
        };
        window.addEventListener('click', handleGesture);
        window.addEventListener('touchstart', handleGesture);
        return () => {
          window.removeEventListener('click', handleGesture);
          window.removeEventListener('touchstart', handleGesture);
        };
      }
    }
  }, []);

  // Show push notification on mobile if banner pops up
  useEffect(() => {
    if (notification && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const bodyText = notification.isVoice 
          ? '🎙️ رسالة صوتية جديدة' 
          : notification.isFile 
          ? '📁 ملف أو صورة جديدة' 
          : notification.messageText;

        const sysNotif = new Notification(`Fast Send • ${notification.senderName}`, {
          body: bodyText,
          icon: notification.senderAvatar || '/public/favicon.ico',
        });

        sysNotif.onclick = () => {
          window.focus();
          if (notification.chatId) {
            handleSelectChat(notification.chatId);
          } else {
            setNotification(null);
          }
          sysNotif.close();
        };
      } catch (e) {
        console.error('Failed to trigger native Notification API:', e);
      }
    }
  }, [notification]);

  // 4. AUTH ACTIONS (LOGIN & REGISTER)
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    const formattedUsername = usernameInput.trim().toLowerCase();
    const password = passwordInput;

    if (!formattedUsername || !password) {
      setAuthError('يرجى ملء جميع الحقول المطلوبة.');
      setAuthLoading(false);
      return;
    }

    if (formattedUsername.length < 3) {
      setAuthError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل.');
      setAuthLoading(false);
      return;
    }

    try {
      if (authMode === 'login') {
        const isHany = formattedUsername === 'hany';
        const docRef = doc(db, 'fastsend_profiles', formattedUsername);
        let docSnap = await getDoc(docRef);

        if (isHany && password === '552211') {
          const defaultAvatar = 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80';
          await setDoc(docRef, {
            username: 'hany',
            password: '552211',
            is_approved: true,
            status: 'online',
            last_seen: new Date().toISOString(),
            avatar_url: defaultAvatar,
            email: 'hany.bayomy75@gmail.com'
          }, { merge: true });
          docSnap = await getDoc(docRef);
        } else if (!docSnap.exists()) {
          setAuthError('اسم المستخدم غير مسجل، يرجى التبديل لإنشاء حساب جديد.');
          setAuthLoading(false);
          return;
        }

        const data = docSnap.data()!;
        if (data.password !== password) {
          setAuthError('كلمة المرور المدخلة غير صحيحة، يرجى المحاولة مرة أخرى.');
          setAuthLoading(false);
          return;
        }

        const isApproved = isHany || (data.is_approved !== false);

        localStorage.setItem('fastsend_username', data.username);
        localStorage.setItem('fastsend_avatar', data.avatar_url || '');
        setCurrentUser(data.username);
        setCurrentUserAvatar(data.avatar_url);
        setCurrentUserApproved(isApproved);

        await setDoc(docRef, { status: 'online', last_seen: new Date().toISOString() }, { merge: true });

      } else {
        // Registration Mode
        const docRef = doc(db, 'fastsend_profiles', formattedUsername);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          setAuthError('اسم المستخدم هذا محجوز مسبقاً، يرجى اختيار اسم مستخدم آخر.');
          setAuthLoading(false);
          return;
        }

        const isHany = formattedUsername === 'hany';
        const defaultAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';

        const payload = {
          username: formattedUsername,
          password: password,
          avatar_url: defaultAvatar,
          status: 'online',
          last_seen: new Date().toISOString(),
          is_approved: isHany,
          email: emailInput.trim() || null,
          created_at: new Date().toISOString()
        };

        await setDoc(docRef, payload);

        localStorage.setItem('fastsend_username', formattedUsername);
        localStorage.setItem('fastsend_avatar', defaultAvatar);
        setCurrentUser(formattedUsername);
        setCurrentUserAvatar(defaultAvatar);
        setCurrentUserApproved(isHany);
      }
    } catch (err: any) {
      console.error('Authentication error:', err);
      setAuthError(err.message || 'حدث خطأ أثناء الاتصال بقاعدة البيانات.');
    } finally {
      setAuthLoading(false);
    }
  };

  // LOGOUT ACTION
  const handleLogout = async () => {
    if (currentUser) {
      try {
        await setDoc(doc(db, 'fastsend_profiles', currentUser), {
          status: 'offline',
          last_seen: new Date().toISOString(),
          is_typing: false
        }, { merge: true });
      } catch (e) {
        console.error('Failed to update status to offline on logout:', e);
      }
    }

    localStorage.removeItem('fastsend_username');
    localStorage.removeItem('fastsend_avatar');
    setCurrentUser(null);
    setCurrentUserAvatar(null);
    setCurrentUserApproved(null);
    setActiveChatId('');
    setMessages([]);
  };

  // SEND MESSAGE HANDLER
  const handleSendMessage = async (
    text: string,
    fileData?: { base64: string; name: string; type: string } | null,
    voiceBase64?: string | null
  ) => {
    if (!currentUser) return;

    const tempId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const timestamp = new Date().toISOString();

    const isRecipientOnline = activeContact?.status === 'online';

    const newMessagePayload = {
      id: tempId,
      sender_id: currentUser,
      receiver_id: activeChatId,
      text: text || null,
      file_url: fileData ? fileData.base64 : null,
      file_name: fileData ? fileData.name : null,
      file_type: fileData ? fileData.type : null,
      voice_url: voiceBase64 || null,
      is_read: false,
      is_delivered: isRecipientOnline,
      created_at: timestamp
    };

    // Optimistically update message screen
    setMessages((prev) => [...prev, newMessagePayload as Message]);
    lastMessageTimeRef.current = timestamp;

    try {
      await setDoc(doc(db, 'fastsend_messages', tempId), newMessagePayload);
    } catch (err) {
      console.error('Error inserting message into Firestore:', err);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      alert('فشل إرسال الرسالة، يرجى التحقق من اتصالك بالإنترنت.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await deleteDoc(doc(db, 'fastsend_messages', messageId));
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      console.error('Error deleting message:', err);
    }
  };

  const handleCreateGroup = async (groupName: string, members: string[]) => {
    if (!currentUser) return;
    const groupId = `group_${Date.now()}`;
    const membersStr = members.join(',');
    try {
      await setDoc(doc(db, 'fastsend_groups', groupId), {
        id: groupId,
        name: groupName,
        creator_id: currentUser,
        members: membersStr,
        created_at: new Date().toISOString()
      });

      await fetchGroups();
      setActiveChatId(groupId);
    } catch (err) {
      console.error('Error creating group:', err);
      alert('حدث خطأ أثناء إنشاء المجموعة.');
    }
  };

  const handleAddMembersToGroup = async (groupId: string, newMembers: string[]) => {
    if (!currentUser) return;
    try {
      const groupDoc = await getDoc(doc(db, 'fastsend_groups', groupId));
      if (groupDoc.exists()) {
        const group = groupDoc.data();
        const currentMembers = (group.members || '').split(',').map((m: string) => m.trim());
        const updatedMembers = Array.from(new Set([...currentMembers, ...newMembers]));
        const membersStr = updatedMembers.join(',');

        await setDoc(doc(db, 'fastsend_groups', groupId), { members: membersStr }, { merge: true });

        await fetchGroups();

        // Send automated system notification message in the chat
        await addDoc(collection(db, 'fastsend_messages'), {
          sender_id: currentUser,
          receiver_id: groupId,
          text: `⚙️ قام ${currentUser} بإضافة أعضاء جدد إلى المجموعة: ${newMembers.join('، ')}`,
          created_at: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error('Error adding members to group:', err);
      alert('حدث خطأ أثناء إضافة الأعضاء.');
    }
  };

  // Profile Update handler (avatar and custom status)
  const handleProfileUpdated = (newAvatar: string, newCustomStatus: string | null) => {
    setCurrentUserAvatar(newAvatar);
    localStorage.setItem('fastsend_avatar', newAvatar);
    fetchProfiles(); // Refresh contact list with new avatar and custom status
  };

  // Helper to determine online state based on last_seen threshold
  const isUserOnline = (user: Profile) => {
    if (!user || !user.last_seen || user.status === 'offline') return false;
    const lastSeenDate = new Date(user.last_seen);
    if (isNaN(lastSeenDate.getTime())) return false;
    const diffInSeconds = (new Date().getTime() - lastSeenDate.getTime()) / 1000;
    return diffInSeconds < 25; // Mark offline if no heartbeat for 25 seconds
  };

  // Filter contacts based on search query, excluding yourself
  const filteredUsers = usersList.filter((user) => {
    if (!user || !user.username) return false;
    const matchesQuery = user.username.toLowerCase().includes((searchQuery || '').toLowerCase());
    const isNotMe = user.username !== currentUser;
    const isApprovedOrAdmin = currentUser?.toLowerCase() === 'hany' || user.username === 'hany' || user.is_approved !== false;
    return matchesQuery && isNotMe && isApprovedOrAdmin;
  });

  // COUNT ONLINE USERS
  const onlineCount = usersList.filter((u) => u && u.username && u.username !== currentUser && isUserOnline(u) && (currentUser?.toLowerCase() === 'hany' || u.username === 'hany' || u.is_approved !== false)).length;

  return (
    <div className={`${currentUser ? 'h-screen h-[100dvh]' : 'min-h-screen'} font-sans flex flex-col justify-between overflow-hidden relative transition-all duration-300 ${
      themeMode === 'light'
        ? 'light-mode-eye-safe text-slate-800'
        : 'bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 text-white'
    }`}>
      
      {/* 1. AUTH SCREEN */}
      {!currentUser ? (
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 relative">
          
          {/* Subtle elegant background ambient lights */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-teal-500/10 blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-indigo-500/10 blur-3xl" />

          {/* Top Corner Theme Switcher Button */}
          <div className="absolute top-4 right-4 z-20">
            <button
              type="button"
              onClick={() => setShowThemeModal(true)}
              className={`p-2.5 rounded-2xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
                themeMode === 'light'
                  ? 'bg-white/90 border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-slate-900/80 border-white/20 text-white hover:bg-slate-800'
              }`}
              title="تخصيص المظهر"
            >
              <Palette className="w-4 h-4 text-teal-500 animate-pulse" />
              <span className="hidden sm:inline">المظهر</span>
            </button>
          </div>

          <div className={`w-full max-w-md backdrop-blur-xl border rounded-3xl overflow-hidden shadow-2xl relative transition-all duration-300 ${
            themeMode === 'light'
              ? 'bg-white/95 border-slate-300/80 shadow-slate-300/60 text-slate-800'
              : 'bg-slate-900/90 border-white/20 shadow-black/60 text-white'
          }`} dir="rtl">
            <div className={`h-1.5 w-full ${
              themeMode === 'light'
                ? 'bg-gradient-to-r from-teal-500 via-emerald-400 to-indigo-500'
                : 'bg-gradient-to-r from-white/25 via-white/5 to-transparent'
            }`} />
            
            <div className="p-8 space-y-6">
              {/* App Identity Banner */}
              <div className="text-center space-y-2">
                <div className="inline-flex items-center justify-center w-16 h-16">
                  <KnockKnockLogo className="w-full h-full animate-bounce" />
                </div>
                <h1 className={`text-2xl font-black tracking-tight flex items-center justify-center gap-2 ${
                  themeMode === 'light' ? 'text-slate-900' : 'text-white'
                }`}>
                  تطبيق <span className={themeMode === 'light' ? 'text-teal-600' : 'text-teal-300'}>knock knock</span>
                </h1>
                <p className={`text-xs ${
                  themeMode === 'light' ? 'text-slate-600 font-medium' : 'text-white/80'
                }`}>تواصل فوري ذكي وصوتي • مشاركة ملفات ومواقع حية فائقة السرعة</p>
              </div>

              {/* Toggle tabs */}
              <div className={`grid grid-cols-2 p-1 rounded-xl border ${
                themeMode === 'light'
                  ? 'bg-slate-100 border-slate-300'
                  : 'bg-white/5 border-white/10'
              }`}>
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setAuthError(null); }}
                  className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                    authMode === 'login'
                      ? themeMode === 'light'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'bg-white/20 text-white shadow'
                      : themeMode === 'light'
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-white/60 hover:text-white'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setAuthError(null); }}
                  className={`py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                    authMode === 'register'
                      ? themeMode === 'light'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'bg-white/20 text-white shadow'
                      : themeMode === 'light'
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-white/60 hover:text-white'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>

              {authError && (
                <div className={`p-3 rounded-xl text-xs text-center leading-relaxed animate-fadeIn border ${
                  themeMode === 'light'
                    ? 'bg-red-50 border-red-200 text-red-700 font-medium'
                    : 'bg-red-950/40 border-red-900/50 text-red-300'
                }`}>
                  {authError}
                </div>
              )}

              {/* Login/Signup Form */}
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className={`text-xs font-semibold block ${
                    themeMode === 'light' ? 'text-slate-700' : 'text-white/70'
                  }`}>اسم المستخدم</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="أدخل اسم المستخدم بالإنجليزية (مثل: hany)"
                      className={`w-full border rounded-xl py-2.5 pl-4 pr-10 focus:outline-none text-xs font-mono text-left transition-colors ${
                        themeMode === 'light'
                          ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30'
                          : 'bg-white/5 border-white/10 text-white placeholder-white/45 focus:border-white/35 focus:ring-1 focus:ring-white/20'
                      }`}
                      dir="ltr"
                    />
                    <User className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 ${
                      themeMode === 'light' ? 'text-slate-500' : 'text-white/50'
                    }`} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className={`text-xs font-semibold block ${
                    themeMode === 'light' ? 'text-slate-700' : 'text-white/70'
                  }`}>كلمة المرور</label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full border rounded-xl py-2.5 pl-4 pr-10 focus:outline-none text-xs text-left font-mono transition-colors ${
                        themeMode === 'light'
                          ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30'
                          : 'bg-white/5 border-white/10 text-white placeholder-white/45 focus:border-white/35 focus:ring-1 focus:ring-white/20'
                      }`}
                      dir="ltr"
                    />
                    <Lock className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 ${
                      themeMode === 'light' ? 'text-slate-500' : 'text-white/50'
                    }`} />
                  </div>
                </div>

                {authMode === 'register' && (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className={`text-xs font-semibold block ${
                      themeMode === 'light' ? 'text-slate-700' : 'text-white/70'
                    }`}>البريد الإلكتروني (لاسترجاع كلمة المرور)</label>
                    <div className="relative">
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="hany@example.com"
                        className={`w-full border rounded-xl py-2.5 pl-4 pr-10 focus:outline-none text-xs text-left font-mono transition-colors ${
                          themeMode === 'light'
                            ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30'
                            : 'bg-white/5 border-white/10 text-white placeholder-white/45 focus:border-white/35 focus:ring-1 focus:ring-white/20'
                        }`}
                        dir="ltr"
                      />
                      <Mail className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 ${
                        themeMode === 'light' ? 'text-slate-500' : 'text-white/50'
                      }`} />
                    </div>
                  </div>
                )}

                {authMode === 'login' && (
                  <div className="text-left pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowForgotPasswordModal(true)}
                      className={`text-[10px] underline cursor-pointer transition font-medium ${
                        themeMode === 'light' ? 'text-teal-700 hover:text-teal-900' : 'text-teal-300 hover:text-teal-200'
                      }`}
                    >
                      نسيت كلمة المرور؟ اضغط هنا للاسترجاع بواسطة اسم المستخدم 🔑
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-lg disabled:opacity-50 mt-2 cursor-pointer ${
                    themeMode === 'light'
                      ? 'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-teal-600/20'
                      : 'bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/20 text-white'
                  }`}
                >
                  {authMode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>{authLoading ? 'جاري التحقق والاتصال...' : authMode === 'login' ? 'دخول آمن للتطبيق' : 'إنشاء الحساب والتشغيل'}</span>
                </button>
              </form>

              <div className="relative flex items-center justify-center py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className={`w-full border-t ${themeMode === 'light' ? 'border-slate-300' : 'border-white/10'}`}></div>
                </div>
                <span className={`relative px-3 text-[9px] font-bold uppercase ${
                  themeMode === 'light' ? 'bg-white text-slate-500' : 'bg-[#110f27] text-white/45'
                }`}>أو طريقة سريعة أخرى</span>
              </div>

              <button
                type="button"
                onClick={() => setShowGoogleLoginModal(true)}
                className={`w-full py-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition shadow-md cursor-pointer ${
                  themeMode === 'light'
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800 hover:border-teal-600'
                    : 'bg-white/5 hover:bg-white/15 backdrop-blur-md border-white/15 text-white hover:border-teal-400'
                }`}
              >
                <Chrome className={`w-4.5 h-4.5 ${themeMode === 'light' ? 'text-teal-600' : 'text-teal-300'}`} />
                <span>التسجيل والدخول المباشر بـ Google Mail</span>
              </button>

              <div className={`border-t pt-4 flex justify-between items-center text-[10px] ${
                themeMode === 'light' ? 'border-slate-200 text-slate-500' : 'border-white/10 text-white/50'
              }`}>
                <span className="flex items-center gap-1">
                  <Shield className={`w-3.5 h-3.5 ${themeMode === 'light' ? 'text-slate-600' : 'text-white/80'}`} />
                  <span>ربط آمن بـ Firebase Cloud</span>
                </span>
                <span className="font-mono">Fast Send • 2026</span>
              </div>

            </div>
          </div>
        </div>
      ) : currentUserApproved === false ? (
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 relative" dir="rtl">
          {/* Subtle elegant background ambient lights */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-teal-500/10 blur-3xl" />

          <div className={`w-full max-w-md border rounded-3xl overflow-hidden shadow-2xl relative transition-all duration-300 ${
            themeMode === 'light'
              ? 'bg-white/95 border-slate-300 shadow-slate-300/60 text-slate-800'
              : 'bg-slate-900/90 border-white/20 shadow-black/60 text-white'
          }`}>
            <div className="bg-gradient-to-r from-amber-500/60 via-yellow-500/60 to-amber-600/60 h-1.5 w-full" />
            
            <div className="p-8 space-y-6 text-center">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto animate-bounce border ${
                themeMode === 'light'
                  ? 'bg-amber-100 border-amber-300'
                  : 'bg-amber-500/20 border-amber-500/40'
              }`}>
                <ShieldAlert className={`w-8 h-8 ${themeMode === 'light' ? 'text-amber-700' : 'text-amber-300'}`} />
              </div>
              
              <div className="space-y-2">
                <h2 className={`text-xl font-bold tracking-tight ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>
                  الحساب بانتظار تفعيل المسؤول هاني
                </h2>
                <p className={`text-xs ${themeMode === 'light' ? 'text-slate-600' : 'text-white/70'}`}>
                  أهلاً بك <span className={`font-bold font-mono ${themeMode === 'light' ? 'text-teal-700' : 'text-teal-300'}`}>@{currentUser}</span> في تطبيق knock knock
                </p>
              </div>

              <p className={`text-xs leading-relaxed p-4 rounded-2xl border ${
                themeMode === 'light'
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-white/5 border-white/10 text-white/80'
              }`}>
                لقد تم إنشاء حسابك بنجاح، وهو الآن بانتظار مراجعة وتفعيل المهندس هاني بيومي لحمايتك وضمان الخصوصية.
              </p>

              <button
                onClick={handleLogout}
                className={`w-full py-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  themeMode === 'light'
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                }`}
              >
                تسجيل الخروج والعودة لاحقاً
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden max-w-7xl mx-auto w-full my-0 md:my-4 rounded-none md:rounded-3xl border border-white/10 backdrop-blur-md shadow-2xl bg-black/20">
          {/* Sidebar List panel */}
            <div className={`w-full md:w-80 lg:w-96 border-l flex flex-col h-full shrink-0 transition-all duration-300 ${
              activeChatId ? 'hidden md:flex' : 'flex'
            } ${
              themeMode === 'light'
                ? 'bg-white/95 border-slate-200 text-slate-900 shadow-lg'
                : 'bg-slate-950/40 border-white/10 text-white backdrop-blur-md'
            }`}>
              
              {/* Sidebar Header */}
              <div className={`p-4 border-b flex flex-col gap-3 transition-colors duration-300 ${
                themeMode === 'light' ? 'border-slate-200' : 'border-white/10'
              }`} dir="rtl">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8">
                      <KnockKnockLogo className="w-full h-full" />
                    </div>
                    <h2 className={`text-base font-black font-sans flex items-center gap-1.5 tracking-tight transition-colors ${
                      themeMode === 'light' ? 'text-slate-900' : 'text-white'
                    }`}>
                      <span>knock knock</span>
                    </h2>
                  </div>
                  
                  {/* Edit Profile, Theme Customizer & Logout Action */}
                  <div className="flex items-center gap-1">
                    {currentUser?.toLowerCase() === 'hany' && (
                      <button
                        onClick={() => setShowAdminVerifyModal(true)}
                        className={`p-2 rounded-xl transition cursor-pointer relative ${
                          themeMode === 'light'
                            ? 'text-slate-700 hover:text-teal-700 hover:bg-slate-100'
                            : 'text-white/60 hover:text-teal-300 hover:bg-white/10'
                        }`}
                        title="إدارة الأعضاء والطلبات (لوحة هاني)"
                      >
                        <Shield className="w-4.5 h-4.5 text-teal-500" />
                        {usersList.filter((u) => u.username !== 'hany' && u.is_approved === false).length > 0 && (
                          <span className="absolute top-1 right-1 flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                          </span>
                        )}
                      </button>
                    )}
                    <button
                      onClick={() => setShowThemeModal(true)}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        themeMode === 'light'
                          ? 'text-slate-700 hover:text-teal-700 hover:bg-slate-100'
                          : 'text-white/60 hover:text-teal-300 hover:bg-white/10'
                      }`}
                      title="تخصيص مظهر التطبيق والوانه"
                    >
                      <Palette className="w-4.5 h-4.5 animate-pulse" />
                    </button>
                    <button
                      onClick={() => setShowProfileModal(true)}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        themeMode === 'light'
                          ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                          : 'text-white/60 hover:text-white hover:bg-white/10'
                      }`}
                      title="تعديل الحساب والصورة"
                    >
                      <Settings className="w-4.5 h-4.5" />
                    </button>
                    <button
                      onClick={handleLogout}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        themeMode === 'light'
                          ? 'text-slate-700 hover:text-red-700 hover:bg-slate-100'
                          : 'text-white/60 hover:text-red-300 hover:bg-white/10'
                      }`}
                      title="تسجيل الخروج"
                    >
                      <LogOut className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </div>

                {/* Personal Card Profile */}
                <div className={`p-3 rounded-2xl border flex items-center gap-3 justify-between ${
                  themeMode === 'light'
                    ? 'bg-slate-100/80 border-slate-200 text-slate-900'
                    : 'bg-white/5 border-white/10 text-white'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <img
                      src={currentUserAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'}
                      alt="My Profile"
                      className={`w-10 h-10 rounded-xl object-cover border shadow-sm ${
                        themeMode === 'light' ? 'border-slate-300' : 'border-white/15'
                      }`}
                      referrerPolicy="no-referrer"
                    />
                    <div className="text-right leading-tight font-sans">
                      <h4 className={`text-xs font-bold flex items-center gap-1.5 justify-end ${
                        themeMode === 'light' ? 'text-slate-900' : 'text-white'
                      }`}>
                        {(usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : null)) && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-normal max-w-[100px] truncate ${
                            themeMode === 'light' ? 'bg-teal-100 text-teal-800 border border-teal-200' : 'bg-white/10 text-teal-300'
                          }`} title={usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : '') || ''}>
                            {usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : null)}
                          </span>
                        )}
                        <span>{currentUser}</span>
                      </h4>
                      <span className={`text-[10px] font-semibold ${
                        themeMode === 'light' ? 'text-slate-700' : 'text-white/70'
                      }`}>حسابك نشط الآن</span>
                    </div>
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse shadow-glow shadow-green-400/50" />
                </div>

                {/* Search field */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="ابحث عن أصدقاء..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`w-full rounded-xl py-2 px-3 pl-8 text-xs focus:outline-none text-right font-sans transition-colors ${
                      themeMode === 'light'
                        ? 'bg-slate-100 border border-slate-200 text-slate-900 placeholder-slate-500 focus:border-teal-500'
                        : 'bg-white/5 border border-white/10 text-white placeholder-white/40 focus:border-white/25'
                    }`}
                  />
                  <Search className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 ${
                    themeMode === 'light' ? 'text-slate-600' : 'text-white/40'
                  }`} />
                </div>
              </div>

              {/* Sidebar Tabs / List body */}
              <div className="flex-1 overflow-y-auto space-y-4 p-3" dir="rtl">
                
                {/* 1. JOINT/GROUP CHATS LIST */}
                <div className="space-y-1.5 pt-2">
                  <span className={`text-[10px] font-extrabold px-2 tracking-wider block uppercase ${
                    themeMode === 'light' ? 'text-slate-800' : 'text-white/50'
                  }`}>المحادثات المشتركة ({groupsList.length})</span>
                  <div className="space-y-1">
                    {groupsList.length === 0 ? (
                      <div className={`text-center py-4 rounded-2xl border text-[10px] px-4 leading-relaxed ${
                        themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700 font-medium' : 'bg-white/5 border-white/5 text-white/40'
                      }`}>
                        لا توجد محادثات مشتركة حالياً. اضغط على أي صديق بالأسفل للدردشة معه ثم استخدم ميزة "إضافة أشخاص للمحادثة" لإضافة طرف ثالث أو رابع فوراً!
                      </div>
                    ) : (
                      groupsList.map((grp) => {
                        const isActive = activeChatId === grp.id;
                        return (
                          <button
                            key={grp.id}
                            onClick={() => handleSelectChat(grp.id)}
                            className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer ${
                              isActive
                                ? themeMode === 'light' ? 'bg-slate-100 border-slate-200 text-slate-900 shadow-sm font-bold' : 'bg-white/15 border-white/20 text-white shadow'
                                : themeMode === 'light' ? 'bg-transparent border-transparent hover:bg-slate-100/70 text-slate-800' : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                            }`}
                          >
                            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                              themeMode === 'light' ? 'bg-teal-500/10 border border-teal-500/35 text-teal-700' : 'bg-teal-500/10 border border-teal-500/25 text-teal-300'
                            }`}>
                              <Users className="w-5 h-5" />
                            </div>
                            <div className="grow overflow-hidden leading-tight text-right min-w-0">
                              <h4 className={`text-xs font-bold truncate ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>{grp.name}</h4>
                              <p className={`text-[9px] truncate mt-1 ${themeMode === 'light' ? 'text-slate-700 font-medium' : 'text-white/50'}`}>الأعضاء: {grp.members}</p>
                            </div>
                            {unreadChats[grp.id] > 0 && (
                              <div className="flex-shrink-0">
                                <span className="text-[10px] font-bold bg-rose-500 text-white min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-bounce shadow">
                                  {unreadChats[grp.id]}
                                </span>
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. CONTACTS/SUBSCRIBERS LIST with 3D Effects */}
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between items-center px-2">
                    <span className={`text-[10px] font-extrabold tracking-wider uppercase ${
                      themeMode === 'light' ? 'text-slate-800' : 'text-white/50'
                    }`}>الأعضاء والمتصلون ({filteredUsers.length})</span>
                    {onlineCount > 0 && (
                      <span className={`text-[9px] px-2 py-0.5 rounded-full border ${
                        themeMode === 'light' ? 'bg-green-100 text-green-800 border-green-300 font-bold' : 'bg-white/10 text-green-400 border-white/10'
                      }`}>
                        {onlineCount} متصل
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 perspective-container">
                    {filteredUsers.length === 0 ? (
                      <div className={`text-center p-6 text-xs leading-normal ${
                        themeMode === 'light' ? 'text-slate-700 font-medium' : 'text-white/40'
                      }`}>
                        لا يوجد أعضاء آخرون مسجلون يطابقون بحثك.
                      </div>
                    ) : (
                      filteredUsers.map((user) => {
                         const isOnline = isUserOnline(user);
                         const isActive = activeChatId === user.username;
                         const hasUnread = unreadChats[user.username] > 0;
                         return (
                           <button
                             key={user.username}
                             onClick={() => handleSelectChat(user.username)}
                             className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer subscriber-card-3d ${
                               isActive
                                 ? themeMode === 'light' ? 'bg-slate-100 border-slate-200 text-slate-900 shadow-md' : 'bg-white/15 border-white/20 text-white shadow-lg'
                                 : themeMode === 'light' ? 'bg-transparent border-transparent hover:bg-slate-100/70 text-slate-800' : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                             } ${hasUnread ? `subscriber-glow-${themeColor}` : ''}`}
                           >
                            {/* Avatar with 3D Effect */}
                            <div className="relative shrink-0">
                              {user.avatar_url ? (
                                <img
                                  src={user.avatar_url}
                                  alt={user.username}
                                  className={`w-11 h-11 rounded-xl object-cover border avatar-3d ${
                                    themeMode === 'light' ? 'border-slate-300' : 'border-white/10'
                                  }`}
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center border avatar-3d ${
                                  themeMode === 'light' ? 'bg-slate-100 text-slate-800 border-slate-200' : 'bg-white/5 text-white/80 border-white/10'
                                }`}>
                                  <User className="w-5.5 h-5.5" />
                                </div>
                              )}
                              
                              {/* Online status indicator dot */}
                              <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 shadow-md z-10 ${
                                isOnline ? 'bg-green-400 animate-pulse' : 'bg-red-500'
                              } ${
                                themeMode === 'light' ? 'border-white' : 'border-indigo-950'
                              }`} />
                            </div>

                            {/* Info */}
                            <div className="grow overflow-hidden leading-tight text-right font-sans">
                              <h4 className={`text-xs font-bold flex items-center gap-1.5 ${
                                themeMode === 'light' ? 'text-slate-900 text-3d-light' : 'text-white text-3d-dark'
                              }`}>
                                {/* Dynamic Status Indicator Green Dot next to Username */}
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 transition-all duration-300 ${
                                    isOnline
                                      ? 'bg-emerald-500 ring-2 ring-emerald-400/40 animate-pulse shadow-sm shadow-emerald-500/50'
                                      : 'bg-slate-400/50'
                                  }`}
                                  title={isOnline ? 'متصل الآن' : 'غير متصل'}
                                />
                                <span className={isOnline ? 'glowing-ring-3d px-1.5 py-0.5 rounded-lg' : ''}>{user.username}</span>
                                {(user.custom_status || localStorage.getItem(`fastsend_custom_status_${user.username}`)) && (
                                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-normal max-w-[120px] truncate shadow-sm border ${
                                    themeMode === 'light' ? 'bg-teal-100 text-teal-800 border-teal-200' : 'bg-white/10 text-teal-300 border-white/5'
                                  }`} title={user.custom_status || localStorage.getItem(`fastsend_custom_status_${user.username}`) || ''}>
                                    {user.custom_status || localStorage.getItem(`fastsend_custom_status_${user.username}`)}
                                  </span>
                                )}
                              </h4>
                              <p className={`text-[10px] truncate mt-0.5 flex items-center gap-1 ${
                                themeMode === 'light' ? 'text-slate-700 font-medium' : 'text-white/60'
                              }`}>
                                {isOnline ? (
                                  <span className="text-emerald-500 font-bold flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping inline-block" />
                                    <span>متصل الآن</span>
                                  </span>
                                ) : (
                                  <span>آخر ظهور: {new Date(user.last_seen).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                                )}
                              </p>
                            </div>
                            {unreadChats[user.username] > 0 && (
                              <div className="flex-shrink-0">
                                <span className="text-[10px] font-bold bg-rose-500 text-white min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-bounce shadow-md">
                                  {unreadChats[user.username]}
                                </span>
                              </div>
                            )}

                           </button>
                         );
                       })
                    )}
                  </div>
                </div>

              </div>
            </div>

            {/* Chat Workspace (Renders ChatRoom or a pristine Greeting Screen if none selected) */}
            <div className={`flex-1 h-full relative ${
              !activeChatId ? 'hidden md:flex' : 'flex'
            }`}>
              {activeChatId ? (
                <ChatRoom
                  currentUser={currentUser}
                  activeChatId={activeChatId}
                  activeContact={activeContact}
                  activeGroup={activeGroup}
                  messages={messages}
                  onSendMessage={handleSendMessage}
                  onDeleteMessage={handleDeleteMessage}
                  onCreateGroup={handleCreateGroup}
                  onAddMembersToGroup={handleAddMembersToGroup}
                  usersList={usersList}
                  groupsList={groupsList}
                  onBack={() => setActiveChatId('')}
                  onInitiateCall={() => handleInitiateVoiceCall(activeChatId)}
                  themeMode={themeMode}
                  themeColor={themeColor}
                  chatWallpaper={chatWallpaper}
                  onStartLiveLocation={startBackgroundLiveLocation}
                  onStopLiveLocation={stopBackgroundLiveLocation}
                />
              ) : (
                <div className={`hidden md:flex flex-col items-center justify-center text-center p-12 grow space-y-4 rounded-3xl m-6 border transition-all duration-300 ${
                  themeMode === 'light'
                    ? 'bg-slate-100/60 backdrop-blur-md border-slate-300/60 text-slate-800 shadow-sm'
                    : 'bg-white/5 border-white/10 text-white backdrop-blur-md'
                }`} dir="rtl">
                  <div className="w-20 h-20 rounded-3xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center shadow-xl">
                    <KnockKnockLogo className="w-12 h-12" />
                  </div>
                  <div className="space-y-1.5 max-w-sm">
                    <h2 className={`text-xl font-black ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>مرحباً بك في knock knock!</h2>
                    <p className={`text-xs leading-relaxed ${themeMode === 'light' ? 'text-slate-600' : 'text-white/70'}`}>
                      اختر جهة اتصال متصلة بنقطة خضراء لبدء محادثة خاصة فورية ومشفرة، أو ابدأ اتصالاً صوتياً حياً بضغطة زر، أو شارك الملفات والمواقع بكل سهولة!
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 max-w-md pt-4">
                    <div className={`p-4 border rounded-2xl text-right space-y-1 ${
                      themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                    }`}>
                      <Volume2 className={`w-5 h-5 ${themeMode === 'light' ? 'text-teal-600' : 'text-teal-400'}`} />
                      <h4 className={`text-xs font-bold ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>اتصال صوتي بجودة HD</h4>
                      <p className={`text-[10px] leading-normal ${themeMode === 'light' ? 'text-slate-500' : 'text-white/60'}`}>اتصل بجهات اتصالك فورياً مع واجهة اتصال جذابة ورنين وتفاعل حي للترددات.</p>
                    </div>
                    <div className={`p-4 border rounded-2xl text-right space-y-1 ${
                      themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                    }`}>
                      <Settings className={`w-5 h-5 ${themeMode === 'light' ? 'text-indigo-600' : 'text-indigo-400'}`} />
                      <h4 className={`text-xs font-bold ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>مظهر وتخصيص كامل</h4>
                      <p className={`text-[10px] leading-normal ${themeMode === 'light' ? 'text-slate-500' : 'text-white/60'}`}>خصص مظهر تطبيقك والوانه، واختر من بين 6 ألوان رائعة مع إضافة خلفيات مخصصة للدردشة.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

          {/* 3. FLOATING MODALS */}
          {showProfileModal && (
            <UserProfileModal
              currentUsername={currentUser || ''}
              currentAvatarUrl={currentUserAvatar}
              currentCustomStatus={usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : null)}
              themeMode={themeMode}
              onClose={() => setShowProfileModal(false)}
              onUpdate={handleProfileUpdated}
            />
          )}

          {/* Admin Member Control Panel Modal for Hany */}
          {showAdminPanelModal && currentUser?.toLowerCase() === 'hany' && (
            <AdminPanelModal
              onClose={() => setShowAdminPanelModal(false)}
              usersList={usersList}
              onRefresh={fetchProfiles}
              themeMode={themeMode}
              onOpenSetupModal={() => setShowSetupModal(true)}
            />
          )}

          {/* Theme Customizer Modal */}
          {showThemeModal && (
            <ThemeCustomizerModal
              themeMode={themeMode}
              themeColor={themeColor}
              chatWallpaper={chatWallpaper}
              onClose={() => setShowThemeModal(false)}
              onThemeModeChange={handleThemeModeChange}
              onThemeColorChange={handleThemeColorChange}
              onChatWallpaperChange={handleChatWallpaperChange}
              msgTone={msgTone}
              onMsgToneChange={handleMsgToneChange}
              callTone={callTone}
              onCallToneChange={handleCallToneChange}
              notifPermission={notifPermission}
              onRequestNotifPermission={requestNotifPermission}
            />
          )}

          {/* Voice Call Overlay */}
          {activeCall && (
            <VoiceCallOverlay
              currentUser={currentUser!}
              partnerName={activeCall.partner}
              role={activeCall.role}
              callId={activeCall.id}
              onClose={() => {
                endedCallsRef.current.add(activeCall.id);
                setActiveCall(null);
              }}
              themeMode={themeMode}
              themeColor={themeColor}
              callTone={callTone}
            />
          )}

          {/* 4. NOTIFICATION TOAST/BANNER */}
          {notification && (
            <NotificationBanner
              senderName={notification.senderName}
              senderAvatar={notification.senderAvatar}
              messageText={notification.messageText}
              isVoice={notification.isVoice}
              isFile={notification.isFile}
              onClose={() => setNotification(null)}
              onClick={() => {
                if (notification.chatId) {
                  handleSelectChat(notification.chatId);
                } else {
                  setNotification(null);
                }
              }}
            />
          )}

        </div>
      )}

      {/* Admin Security verification Modal */}
      {showAdminVerifyModal && (
        <AdminVerificationModal
          onClose={() => setShowAdminVerifyModal(false)}
          onVerifySuccess={() => {
            setShowAdminVerifyModal(false);
            setShowAdminPanelModal(true);
          }}
          themeMode={themeMode}
        />
      )}

      {/* Forgot Password Modal */}
      {showForgotPasswordModal && (
        <ForgotPasswordModal
          onClose={() => setShowForgotPasswordModal(false)}
          themeMode={themeMode}
        />
      )}

      {/* Google Sign-In Simulation Modal */}
      {showGoogleLoginModal && (
        <GoogleLoginModal
          onClose={() => setShowGoogleLoginModal(false)}
          themeMode={themeMode}
          onSuccess={(username, avatarUrl, isApproved) => {
            setCurrentUser(username);
            setCurrentUserAvatar(avatarUrl);
            setCurrentUserApproved(isApproved);
            setShowGoogleLoginModal(false);
            fetchProfiles();
          }}
        />
      )}

    </div>
  );
}
