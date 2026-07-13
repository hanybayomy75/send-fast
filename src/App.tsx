import React, { useState, useEffect, useRef } from 'react';
import { supabase, SUPABASE_URL } from './lib/supabase';
import { Message, Profile, UserAccount, Group } from './types';
import ChatRoom from './components/ChatRoom';
import UserProfileModal from './components/UserProfileModal';
import NotificationBanner from './components/NotificationBanner';
import SupabaseSetupModal from './components/SupabaseSetupModal';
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
  Send,
  Zap,
  Volume2
} from 'lucide-react';

export default function App() {
  // Session State
  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    return localStorage.getItem('fastsend_username');
  });
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string | null>(() => {
    return localStorage.getItem('fastsend_avatar');
  });

  // Database Connection / Schema Status
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [dbErrorDetails, setDbErrorDetails] = useState<string>('');

  // UI Navigation States
  const [activeChatId, setActiveChatId] = useState<string>('global'); // 'global' or 'group_xxxx' or username
  const [activeContact, setActiveContact] = useState<Profile | null>(null);
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [groupsList, setGroupsList] = useState<Group[]>([]);
  const [usersList, setUsersList] = useState<Profile[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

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
      const context = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = context.createOscillator();
      const gain = context.createGain();
      
      osc.connect(gain);
      gain.connect(context.destination);
      
      osc.type = 'sine';
      // Dual tone chime: F5 (698.46 Hz) to A5 (880.00 Hz)
      osc.frequency.setValueAtTime(698.46, context.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880.00, context.currentTime + 0.15);
      
      gain.gain.setValueAtTime(0.12, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, context.currentTime + 0.4);
      
      osc.start(context.currentTime);
      osc.stop(context.currentTime + 0.45);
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

  // Load current user profile if logged in
  useEffect(() => {
    if (currentUser) {
      fetchMyProfile();
    }
  }, [currentUser]);

  const fetchMyProfile = async () => {
    if (!currentUser) return;
    try {
      const { data, error } = await supabase
        .from('fastsend_profiles')
        .select('avatar_url')
        .eq('username', currentUser)
        .single();

      if (error) throw error;
      if (data) {
        setCurrentUserAvatar(data.avatar_url);
        localStorage.setItem('fastsend_avatar', data.avatar_url || '');
      }
    } catch (e) {
      console.error('Error fetching personal profile:', e);
    }
  };

  // 1. HEARTBEAT & STATUS UPDATE
  useEffect(() => {
    if (!currentUser) return;

    // Update status to online immediately on startup
    const sendHeartbeat = async () => {
      try {
        await supabase
          .from('fastsend_profiles')
          .update({
            status: 'online',
            last_seen: new Date().toISOString()
          })
          .eq('username', currentUser);
      } catch (err) {
        console.error('Heartbeat update failed:', err);
      }
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 10000); // Heartbeat every 10 seconds

    // Set offline on tab closure or unmount
    const setOffline = () => {
      // Using keep-alive or beacon is ideal, but standard update is best effort
      const data = JSON.stringify({ status: 'offline', last_seen: new Date().toISOString() });
      // Since supabase client might unmount, we trigger a direct fetch call if possible
      navigator.sendBeacon(
        `${SUPABASE_URL}/rest/v1/fastsend_profiles?username=eq.${currentUser}`,
        data
      );
    };

    window.addEventListener('beforeunload', setOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', setOffline);
    };
  }, [currentUser]);

  // 2. FETCH CONTACTS & USERS
  const fetchProfiles = async () => {
    try {
      const { data, error } = await supabase
        .from('fastsend_profiles')
        .select('*')
        .order('username', { ascending: true });

      if (error) {
        if (
          error.code === '42P01' || 
          error.code === '42501' || 
          error.message?.includes('does not exist') || 
          error.message?.includes('row-level security') ||
          error.message?.includes('policy')
        ) {
          setShowSetupModal(true);
          setDbErrorDetails(error.message);
        }
        throw error;
      }

      setUsersList(data || []);
    } catch (err: any) {
      console.error('Error fetching profiles:', err);
    }
  };

  const fetchGroups = async () => {
    if (!currentUser) return;
    try {
      const { data, error } = await supabase
        .from('fastsend_groups')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        if (
          error.code === '42P01' || 
          error.code === '42501' ||
          error.message?.includes('does not exist') || 
          error.message?.includes('row-level security') ||
          error.message?.includes('policy')
        ) {
          setShowSetupModal(true);
          setDbErrorDetails(error.message);
          return; // Suppress error if table doesn't exist or needs policy setup
        }
        throw error;
      }

      const formattedUser = currentUser.toLowerCase();
      const filtered = (data || []).filter((g: Group) => {
        return g.members.split(',').map(m => m.trim().toLowerCase()).includes(formattedUser);
      });
      setGroupsList(filtered);
    } catch (err) {
      console.warn('Error fetching groups (the database may need setup/update):', err);
    }
  };

  // 3. FETCH MESSAGES FOR ACTIVE CHAT
  const fetchMessages = async (chatId: string) => {
    if (!currentUser) return;
    try {
      let query = supabase
        .from('fastsend_messages')
        .select('*');

      if (chatId === 'global') {
        query = query.eq('receiver_id', 'global');
      } else if (chatId.startsWith('group_')) {
        query = query.eq('receiver_id', chatId);
      } else {
        query = query.or(
          `and(sender_id.eq.${currentUser},receiver_id.eq.${chatId}),and(sender_id.eq.${chatId},receiver_id.eq.${currentUser})`
        );
      }

      const { data, error } = await query.order('created_at', { ascending: true });

      if (error) throw error;

      if (data) {
        setMessages(data);
        if (data.length > 0) {
          lastMessageTimeRef.current = data[data.length - 1].created_at;
        }
      } else {
        setMessages([]);
      }
    } catch (err) {
      console.error('Error fetching messages:', err);
    }
  };

  // Trigger loading when active conversation changes (Independent of users/groups lists updates)
  useEffect(() => {
    if (currentUser) {
      fetchMessages(activeChatId);

      // Clear unread count for the newly activated conversation
      if (activeChatId) {
        setUnreadChats((prev) => {
          if (prev[activeChatId]) {
            return { ...prev, [activeChatId]: 0 };
          }
          return prev;
        });
      }
    }
  }, [activeChatId, currentUser]);

  // Keep active contact / group details updated when user or group lists refresh
  useEffect(() => {
    if (currentUser) {
      if (activeChatId === 'global') {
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

  // Periodic Polling + Real-time fallback (Ensures 100% sync reliability in all environments)
  useEffect(() => {
    if (!currentUser) return;

    fetchProfiles();
    fetchGroups();
    
    const intervalProfiles = setInterval(() => {
      fetchProfiles();
      fetchGroups();
    }, 5000); // Refresh users and groups every 5s

    // Message Polling Fallback (highly optimized to fetch only NEW deltas since last message)
    const pollNewMessages = async () => {
      try {
        let query = supabase
          .from('fastsend_messages')
          .select('*')
          .gt('created_at', lastMessageTimeRef.current);

        if (activeChatId === 'global') {
          query = query.eq('receiver_id', 'global');
        } else if (activeChatId.startsWith('group_')) {
          query = query.eq('receiver_id', activeChatId);
        } else {
          query = query.or(
            `and(sender_id.eq.${currentUser},receiver_id.eq.${activeChatId}),and(sender_id.eq.${activeChatId},receiver_id.eq.${currentUser})`
          );
        }

        const { data, error } = await query.order('created_at', { ascending: true });

        if (error) throw error;

        if (data && data.length > 0) {
          setMessages((prev) => {
            const combined = [...prev];
            data.forEach((newMsg) => {
              if (!combined.some((m) => m.id === newMsg.id)) {
                combined.push(newMsg);
              }
            });
            return combined;
          });
          lastMessageTimeRef.current = data[data.length - 1].created_at;
        }
      } catch (err) {
        console.error('Error polling new messages:', err);
      }
    };

    const intervalMessages = setInterval(pollNewMessages, 3000); // Check for new messages every 3s

    return () => {
      clearInterval(intervalProfiles);
      clearInterval(intervalMessages);
    };
  }, [currentUser, activeChatId]);

  // Real-time Supabase Event Listener (WebSockets)
  useEffect(() => {
    if (!currentUser) return;

    // Listen to ALL inserts & deletes on fastsend_messages
    const messagesChannel = supabase
      .channel('realtime_chats')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'fastsend_messages' },
        (payload) => {
          const newMsg = payload.new as Message;
          
          // Verify if this message is relevant to the active chat
          const isGlobalMsg = newMsg.receiver_id === 'global' && activeChatId === 'global';
          const isGroupMsg = newMsg.receiver_id.startsWith('group_') && activeChatId === newMsg.receiver_id;
          const isDirectMsg = 
            (newMsg.sender_id === currentUser && newMsg.receiver_id === activeChatId) ||
            (newMsg.sender_id === activeChatId && newMsg.receiver_id === currentUser);

          if (isGlobalMsg || isGroupMsg || isDirectMsg) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });
            // Update last timestamp
            if (newMsg.created_at > lastMessageTimeRef.current) {
              lastMessageTimeRef.current = newMsg.created_at;
            }
          }

          // Trigger mobile/in-app notification banner
          if (newMsg.sender_id !== currentUser) {
            // Always play chime sound for incoming messages from others
            playChimeSound();

            // Only notify if message is NOT in the currently active view
            const inActiveView = 
              (newMsg.receiver_id === 'global' && activeChatId === 'global') ||
              (newMsg.receiver_id.startsWith('group_') && activeChatId === newMsg.receiver_id) ||
              (newMsg.receiver_id === currentUser && activeChatId === newMsg.sender_id);

            if (!inActiveView) {
              const sender = usersList.find((u) => u.username === newMsg.sender_id);
              
              let senderLabel = newMsg.sender_id;
              let targetChatId = newMsg.sender_id;

              if (newMsg.receiver_id.startsWith('group_')) {
                const groupObj = groupsList.find(g => g.id === newMsg.receiver_id);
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

              // Increment unread count
              setUnreadChats((prev) => ({
                ...prev,
                [targetChatId]: (prev[targetChatId] || 0) + 1,
              }));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'fastsend_messages' },
        (payload) => {
          const deletedId = (payload.old as any).id;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .subscribe();

    // Listen to changes in fastsend_profiles (status or avatars)
    const profilesChannel = supabase
      .channel('realtime_profiles')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fastsend_profiles' },
        () => {
          fetchProfiles();
        }
      )
      .subscribe();

    // Listen to changes in fastsend_groups
    const groupsChannel = supabase
      .channel('realtime_groups')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fastsend_groups' },
        () => {
          fetchGroups();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(profilesChannel);
      supabase.removeChannel(groupsChannel);
    };
  }, [currentUser, activeChatId, usersList, groupsList]);

  // Request browser notification permissions for fully realistic mobile feeling
  useEffect(() => {
    if ('Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission();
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

        new Notification(`Fast Send • ${notification.senderName}`, {
          body: bodyText,
          icon: notification.senderAvatar || '/public/favicon.ico',
        });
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
        // Fetch user matching credentials
        const { data, error } = await supabase
          .from('fastsend_profiles')
          .select('*')
          .eq('username', formattedUsername)
          .single();

        if (error) {
          if (error.code === 'PGRST116') { // No rows returned
            setAuthError('اسم المستخدم غير مسجل، يرجى التبديل لإنشاء حساب جديد.');
          } else if (error.code === '42P01' || error.message?.includes('does not exist')) {
            setShowSetupModal(true);
            setDbErrorDetails(error.message);
            setAuthError('قاعدة البيانات غير مهيأة بعد. يرجى تهيئتها أولاً.');
          } else {
            setAuthError(`حدث خطأ أثناء البحث: ${error.message}`);
          }
          setAuthLoading(false);
          return;
        }

        if (data.password !== password) {
          setAuthError('كلمة المرور المدخلة غير صحيحة، يرجى المحاولة مرة أخرى.');
          setAuthLoading(false);
          return;
        }

        // Successfully authenticated
        localStorage.setItem('fastsend_username', data.username);
        localStorage.setItem('fastsend_avatar', data.avatar_url || '');
        setCurrentUser(data.username);
        setCurrentUserAvatar(data.avatar_url);

        // Update database to Online
        await supabase
          .from('fastsend_profiles')
          .update({ status: 'online', last_seen: new Date().toISOString() })
          .eq('username', data.username);

      } else {
        // Registration Mode
        // Check if username already exists
        const { data: existingUser, error: checkError } = await supabase
          .from('fastsend_profiles')
          .select('username')
          .eq('username', formattedUsername)
          .maybeSingle();

        if (checkError && checkError.code !== '42P01') {
          throw checkError;
        }

        if (existingUser) {
          setAuthError('اسم المستخدم هذا محجوز مسبقاً، يرجى اختيار اسم مستخدم آخر.');
          setAuthLoading(false);
          return;
        }

        // Create new user profile in database
        const defaultAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
        const { error: insertError } = await supabase
          .from('fastsend_profiles')
          .insert({
            username: formattedUsername,
            password: password,
            avatar_url: defaultAvatar,
            status: 'online',
            last_seen: new Date().toISOString()
          });

        if (insertError) {
          if (
            insertError.code === '42P01' || 
            insertError.code === '42501' ||
            insertError.message?.includes('does not exist') ||
            insertError.message?.includes('row-level security') ||
            insertError.message?.includes('policy')
          ) {
            setShowSetupModal(true);
            setDbErrorDetails(insertError.message);
          }
          throw insertError;
        }

        // Store session
        localStorage.setItem('fastsend_username', formattedUsername);
        localStorage.setItem('fastsend_avatar', defaultAvatar);
        setCurrentUser(formattedUsername);
        setCurrentUserAvatar(defaultAvatar);
      }
    } catch (err: any) {
      console.error('Authentication error:', err);
      
      let customMsg = err.message || 'فشل الاتصال بخوادم Supabase. يرجى مراجعة إعدادات الشبكة.';
      
      if (
        err.code === '42501' || 
        err.message?.includes('row-level security') || 
        err.message?.includes('policy')
      ) {
        customMsg = 'خطأ في صلاحيات قاعدة البيانات (RLS). يرجى الضغط على زر تهيئة قاعدة البيانات في الأعلى، ثم نسخ الكود ولصقه وتشغيله في Supabase SQL Editor لتفعيل التسجيل فورا!';
        setShowSetupModal(true);
        setDbErrorDetails(err.message);
      } else if (err.code === '42P01' || err.message?.includes('does not exist')) {
        customMsg = 'قاعدة البيانات غير مهيأة بعد. الرجاء تشغيل كود التهيئة في Supabase SQL Editor لإنشاء الجداول.';
        setShowSetupModal(true);
        setDbErrorDetails(err.message);
      }

      setAuthError(customMsg);
    } finally {
      setAuthLoading(false);
    }
  };

  // LOGOUT ACTION
  const handleLogout = async () => {
    if (currentUser) {
      try {
        await supabase
          .from('fastsend_profiles')
          .update({ status: 'offline', last_seen: new Date().toISOString() })
          .eq('username', currentUser);
      } catch (e) {
        console.error('Failed to update status to offline on logout:', e);
      }
    }

    localStorage.removeItem('fastsend_username');
    localStorage.removeItem('fastsend_avatar');
    setCurrentUser(null);
    setCurrentUserAvatar(null);
    setActiveChatId('global');
    setMessages([]);
  };

  // SEND MESSAGE HANDLER
  const handleSendMessage = async (
    text: string,
    fileData?: { base64: string; name: string; type: string } | null,
    voiceBase64?: string | null
  ) => {
    if (!currentUser) return;

    const tempId = crypto.randomUUID();
    const timestamp = new Date().toISOString();

    const newMessagePayload = {
      id: tempId,
      sender_id: currentUser,
      receiver_id: activeChatId,
      text: text || null,
      file_url: fileData ? fileData.base64 : null,
      file_name: fileData ? fileData.name : null,
      file_type: fileData ? fileData.type : null,
      voice_url: voiceBase64 || null,
      created_at: timestamp
    };

    // Optimistically update message screen
    setMessages((prev) => [...prev, newMessagePayload as Message]);
    lastMessageTimeRef.current = timestamp;

    try {
      const { error } = await supabase
        .from('fastsend_messages')
        .insert({
          sender_id: currentUser,
          receiver_id: activeChatId,
          text: text || null,
          file_url: fileData ? fileData.base64 : null,
          file_name: fileData ? fileData.name : null,
          file_type: fileData ? fileData.type : null,
          voice_url: voiceBase64 || null,
          created_at: timestamp
        });

      if (error) throw error;
    } catch (err) {
      console.error('Error inserting message into Supabase:', err);
      // Remove optimistic message on hard failure & alert
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      alert('فشل إرسال الرسالة، يرجى التحقق من اتصالك بالإنترنت ومن إنشاء جداول قاعدة البيانات.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      const { error } = await supabase
        .from('fastsend_messages')
        .delete()
        .eq('id', messageId);

      if (error) throw error;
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
      const { error } = await supabase
        .from('fastsend_groups')
        .insert({
          id: groupId,
          name: groupName,
          creator_id: currentUser,
          members: membersStr
        });

      if (error) throw error;
      await fetchGroups();
      setActiveChatId(groupId);
    } catch (err) {
      console.error('Error creating group:', err);
      alert('حدث خطأ أثناء إنشاء المجموعة. تأكد من تهيئة جداول قاعدة البيانات.');
    }
  };

  const handleAddMembersToGroup = async (groupId: string, newMembers: string[]) => {
    if (!currentUser) return;
    try {
      const { data: group, error: fetchError } = await supabase
        .from('fastsend_groups')
        .select('members, name')
        .eq('id', groupId)
        .single();

      if (fetchError) throw fetchError;

      const currentMembers = group.members.split(',').map((m: string) => m.trim());
      const updatedMembers = Array.from(new Set([...currentMembers, ...newMembers]));
      const membersStr = updatedMembers.join(',');

      const { error: updateError } = await supabase
        .from('fastsend_groups')
        .update({ members: membersStr })
        .eq('id', groupId);

      if (updateError) throw updateError;

      await fetchGroups();

      // Send automated system notification message in the chat
      await supabase
        .from('fastsend_messages')
        .insert({
          sender_id: currentUser,
          receiver_id: groupId,
          text: `⚙️ قام ${currentUser} بإضافة أعضاء جدد إلى المجموعة: ${newMembers.join('، ')}`,
          created_at: new Date().toISOString()
        });

    } catch (err) {
      console.error('Error adding members to group:', err);
      alert('حدث خطأ أثناء إضافة الأعضاء.');
    }
  };

  // Profile Avatar Update handler
  const handleAvatarUpdated = (newAvatar: string) => {
    setCurrentUserAvatar(newAvatar);
    localStorage.setItem('fastsend_avatar', newAvatar);
    fetchProfiles(); // Refresh contact list with new avatar
  };

  // Helper to determine online state based on last_seen threshold
  const isUserOnline = (user: Profile) => {
    if (user.status === 'offline') return false;
    const lastSeenDate = new Date(user.last_seen);
    const diffInSeconds = (new Date().getTime() - lastSeenDate.getTime()) / 1000;
    return diffInSeconds < 25; // Mark offline if no heartbeat for 25 seconds
  };

  // Filter contacts based on search query, excluding yourself
  const filteredUsers = usersList.filter((user) => {
    const matchesQuery = user.username.toLowerCase().includes(searchQuery.toLowerCase());
    const isNotMe = user.username !== currentUser;
    return matchesQuery && isNotMe;
  });

  // COUNT ONLINE USERS
  const onlineCount = usersList.filter((u) => u.username !== currentUser && isUserOnline(u)).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-800 to-pink-900 text-white font-sans flex flex-col justify-between overflow-hidden relative">
      
      {/* 1. AUTH SCREEN */}
      {!currentUser ? (
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 relative">
          
          {/* Subtle elegant background ambient lights */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-white/5 blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-pink-500/5 blur-3xl" />

          <div className="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl overflow-hidden shadow-2xl relative" dir="rtl">
            <div className="bg-gradient-to-r from-white/25 via-white/5 to-transparent h-1.5 w-full" />
            
            <div className="p-8 space-y-6">
              {/* App Identity Banner */}
              <div className="text-center space-y-2">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md border border-white/10 shadow-lg text-white font-black text-2xl tracking-tighter">
                  FS
                </div>
                <h1 className="text-2xl font-bold text-white tracking-tight flex items-center justify-center gap-1.5">
                  تطبيق <span className="text-white">Fast Send</span>
                </h1>
                <p className="text-xs text-white/70">تواصل سريع وبدون حدود • مشاركة فورية للملفات والصوتيات</p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSetupModal(true)}
                    className="inline-flex items-center gap-1 text-[10px] text-white/50 hover:text-white/90 underline cursor-pointer transition"
                  >
                    <span>إعداد وتهيئة قاعدة البيانات يدوياً 🛠️</span>
                  </button>
                </div>
              </div>

              {/* Toggle tabs */}
              <div className="grid grid-cols-2 p-1 bg-white/5 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setAuthError(null); }}
                  className={`py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    authMode === 'login' ? 'bg-white/20 text-white shadow' : 'text-white/60 hover:text-white'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setAuthError(null); }}
                  className={`py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    authMode === 'register' ? 'bg-white/20 text-white shadow' : 'text-white/60 hover:text-white'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>

              {authError && (
                <div className="bg-red-950/40 border border-red-900/50 text-red-300 p-3 rounded-xl text-xs text-center leading-relaxed">
                  {authError}
                </div>
              )}

              {/* Login/Signup Form */}
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/70 block">اسم المستخدم</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="أدخل اسم المستخدم بالإنجليزية (مثل: hany)"
                      className="w-full bg-white/5 border border-white/10 text-white placeholder-white/45 rounded-xl py-2.5 pl-4 pr-10 focus:outline-none focus:border-white/35 focus:ring-1 focus:ring-white/20 text-xs font-mono text-left"
                      dir="ltr"
                    />
                    <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/70 block">كلمة المرور</label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 text-white placeholder-white/45 rounded-xl py-2.5 pl-4 pr-10 focus:outline-none focus:border-white/35 focus:ring-1 focus:ring-white/20 text-xs text-left font-mono"
                      dir="ltr"
                    />
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 rounded-xl text-xs font-bold bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/20 text-white flex items-center justify-center gap-1.5 transition shadow-lg disabled:opacity-50 mt-2 cursor-pointer"
                >
                  {authMode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>{authLoading ? 'جاري التحقق والاتصال...' : authMode === 'login' ? 'دخول آمن للتطبيق' : 'إنشاء الحساب والتشغيل'}</span>
                </button>
              </form>

              <div className="border-t border-white/10 pt-4 flex justify-between items-center text-[10px] text-white/50">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-white/80" />
                  <span>ربط آمن بـ Supabase Cloud</span>
                </span>
                <span className="font-mono">Fast Send • 2026</span>
              </div>

            </div>
          </div>
        </div>
      ) : (
        
        // 2. MAIN COMMUNICATION INTERFACE
        <div className="flex-1 flex overflow-hidden h-screen bg-transparent relative">
          
          {/* Main workspace division: Sidebar (Left on desktop) and Chat Room (Right on desktop) */}
          <div className="flex w-full h-full">
            
            {/* Sidebar List panel */}
            <div className={`w-full md:w-80 lg:w-96 border-l border-white/10 flex flex-col bg-white/5 backdrop-blur-md h-full shrink-0 ${
              activeChatId !== null && window.innerWidth < 768 && activeChatId !== '' ? 'hidden md:flex' : 'flex'
            }`}>
              
              {/* Sidebar Header */}
              <div className="p-4 border-b border-white/10 bg-transparent flex flex-col gap-3" dir="rtl">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-white/20 border border-white/10 flex items-center justify-center text-white text-xs font-black shadow-md">
                      FS
                    </div>
                    <h2 className="text-base font-bold font-sans text-white flex items-center gap-1">
                      <span>Fast Send</span>
                      <Zap className="w-4 h-4 text-amber-300 fill-amber-300 animate-pulse" />
                    </h2>
                  </div>
                  
                  {/* Edit Profile & Logout Action */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setShowProfileModal(true)}
                      className="p-2 text-white/60 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
                      title="تعديل الحساب والصورة"
                    >
                      <Settings className="w-4.5 h-4.5" />
                    </button>
                    <button
                      onClick={handleLogout}
                      className="p-2 text-white/60 hover:text-red-300 hover:bg-white/10 rounded-xl transition cursor-pointer"
                      title="تسجيل الخروج"
                    >
                      <LogOut className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </div>

                {/* Personal Card Profile */}
                <div className="bg-white/5 p-3 rounded-2xl border border-white/10 flex items-center gap-3 justify-between">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={currentUserAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'}
                      alt="My Profile"
                      className="w-10 h-10 rounded-xl object-cover border border-white/15 shadow-sm"
                      referrerPolicy="no-referrer"
                    />
                    <div className="text-right leading-tight">
                      <h4 className="text-xs font-bold text-white">{currentUser}</h4>
                      <span className="text-[10px] text-white/70 font-medium">حسابك نشط الآن</span>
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
                    className="w-full bg-white/5 border border-white/10 text-white placeholder-white/40 rounded-xl py-2 px-3 pl-8 text-xs focus:outline-none focus:border-white/25 text-right font-sans"
                  />
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                </div>
              </div>

              {/* Sidebar Tabs / List body */}
              <div className="flex-1 overflow-y-auto space-y-4 p-3" dir="rtl">
                
                {/* 1. PUBLIC GROUP CHAT CARD */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-white/50 px-2 tracking-wider block uppercase">الغرف العامة</span>
                  <button
                    onClick={() => setActiveChatId('global')}
                    className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer ${
                      activeChatId === 'global'
                        ? 'bg-white/15 border-white/25 text-white shadow-md'
                        : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-white shrink-0 shadow-md">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="grow overflow-hidden leading-tight text-right">
                      <h4 className="text-xs font-bold text-white">الدردشة الجماعية المشتركة</h4>
                      <p className="text-[10px] text-white/60 truncate mt-0.5">دردش وتواصل مع جميع المتواجدين بالبرنامج</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                      <span className="text-[9px] text-green-400 font-bold bg-white/10 px-1.5 py-0.5 rounded-full border border-white/10 animate-pulse">
                        نشط الآن
                      </span>
                      {unreadChats['global'] > 0 && (
                        <span className="text-[10px] font-bold bg-rose-500 text-white min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-bounce shadow">
                          {unreadChats['global']}
                        </span>
                      )}
                    </div>
                  </button>
                </div>

                {/* 2. GROUP CHATS LIST */}
                <div className="space-y-1.5 pt-2">
                  <span className="text-[10px] font-bold text-white/50 px-2 tracking-wider block uppercase">المجموعات المشترك بها ({groupsList.length})</span>
                  <div className="space-y-1">
                    {groupsList.length === 0 ? (
                      <div className="text-center py-4 bg-white/5 rounded-2xl border border-white/5 text-white/40 text-[10px] px-4 leading-relaxed">
                        لا توجد مجموعات جماعية لك حالياً. اضغط على أي صديق بالأسفل ثم "تحويل لمجموعة" لإضافة أعضاء وبدء دردشة جماعية فورية!
                      </div>
                    ) : (
                      groupsList.map((grp) => {
                        const isActive = activeChatId === grp.id;
                        return (
                          <button
                            key={grp.id}
                            onClick={() => setActiveChatId(grp.id)}
                            className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer ${
                              isActive
                                ? 'bg-white/15 border-white/20 text-white shadow'
                                : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                            }`}
                          >
                            <div className="w-11 h-11 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-center text-teal-300 shrink-0 shadow-md">
                              <Users className="w-5 h-5" />
                            </div>
                            <div className="grow overflow-hidden leading-tight text-right min-w-0">
                              <h4 className="text-xs font-bold text-white truncate">{grp.name}</h4>
                              <p className="text-[9px] text-white/50 truncate mt-1">الأعضاء: {grp.members}</p>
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

                {/* 3. CONTACTS LIST */}
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between items-center px-2">
                    <span className="text-[10px] font-bold text-white/50 tracking-wider uppercase">الأعضاء والمتصلون ({filteredUsers.length})</span>
                    {onlineCount > 0 && (
                      <span className="text-[9px] text-green-400 bg-white/10 px-2 py-0.5 rounded-full border border-white/10">
                        {onlineCount} متصل
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    {filteredUsers.length === 0 ? (
                      <div className="text-center p-6 text-white/40 text-xs leading-normal">
                        لا يوجد أعضاء آخرون مسجلون يطابقون بحثك.
                      </div>
                    ) : (
                      filteredUsers.map((user) => {
                         const isOnline = isUserOnline(user);
                         const isActive = activeChatId === user.username;
                         return (
                           <button
                             key={user.username}
                             onClick={() => setActiveChatId(user.username)}
                             className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer ${
                               isActive
                                 ? 'bg-white/15 border-white/20 text-white shadow'
                                 : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                             }`}
                           >
                            {/* Avatar */}
                            <div className="relative shrink-0">
                              {user.avatar_url ? (
                                <img
                                  src={user.avatar_url}
                                  alt={user.username}
                                  className="w-11 h-11 rounded-xl object-cover border border-white/10"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-xl bg-white/5 flex items-center justify-center text-white/80 border border-white/10">
                                  <User className="w-5.5 h-5.5" />
                                </div>
                              )}
                              
                              {/* Online status indicator dot */}
                              <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-indigo-950 shadow-sm ${
                                isOnline ? 'bg-green-400 animate-pulse' : 'bg-red-500'
                              }`} />
                            </div>

                            {/* Info */}
                            <div className="grow overflow-hidden leading-tight text-right">
                              <h4 className="text-xs font-bold text-white">{user.username}</h4>
                              <p className="text-[10px] text-white/60 truncate mt-0.5">
                                {isOnline ? (
                                  <span className="text-green-400 font-medium">متصل الآن</span>
                                ) : (
                                  <span>آخر ظهور: {new Date(user.last_seen).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                                )}
                              </p>
                            </div>
                            {unreadChats[user.username] > 0 && (
                              <div className="flex-shrink-0">
                                <span className="text-[10px] font-bold bg-rose-500 text-white min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-bounce shadow">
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
              (activeChatId === null || activeChatId === '') && window.innerWidth < 768 ? 'hidden' : 'flex'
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
                  onBack={() => setActiveChatId('')}
                />
              ) : (
                <div className="hidden md:flex flex-col items-center justify-center text-center p-12 bg-white/5 backdrop-blur-md grow space-y-4 rounded-3xl m-6 border border-white/10" dir="rtl">
                  <div className="w-20 h-20 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center text-white shadow-xl">
                    <Zap className="w-9 h-9 fill-white text-white animate-pulse" />
                  </div>
                  <div className="space-y-1.5 max-w-sm">
                    <h2 className="text-xl font-bold text-white">مرحباً بك في Fast Send!</h2>
                    <p className="text-xs text-white/70 leading-relaxed">
                      اختر جهة اتصال متصلة بنقطة خضراء لبدء محادثة خاصة فورية ومجفرة، أو ادخل في الدردشة العامة لمشاركة الرسائل والصوتيات مع الجميع!
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 max-w-md pt-4">
                    <div className="bg-white/5 p-4 border border-white/10 rounded-2xl text-right space-y-1">
                      <Volume2 className="w-5 h-5 text-white/80" />
                      <h4 className="text-xs font-bold text-white">صوت فائق الوضوح</h4>
                      <p className="text-[10px] text-white/60 leading-normal">تسجيل رسائل صوتية سريعة وتشغيلها بمشغل صوت ذكي وتفاعلي.</p>
                    </div>
                    <div className="bg-white/5 p-4 border border-white/10 rounded-2xl text-right space-y-1">
                      <Settings className="w-5 h-5 text-white/80" />
                      <h4 className="text-xs font-bold text-white">مشاركة جميع الملفات</h4>
                      <p className="text-[10px] text-white/60 leading-normal">إرفاق فوري للصور والمستندات بحد أقصى 3 ميجابايت للرسالة.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* 3. FLOATING MODALS */}
          {showProfileModal && (
            <UserProfileModal
              currentUsername={currentUser}
              currentAvatarUrl={currentUserAvatar}
              onClose={() => setShowProfileModal(false)}
              onUpdate={handleAvatarUpdated}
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
                setActiveChatId(notification.chatId);
                setNotification(null);
              }}
            />
          )}

        </div>
      )}

      {/* 5. DATABASE ERROR SETUP MODAL (Only triggers if Postgres Tables are missing) */}
      {showSetupModal && (
        <SupabaseSetupModal 
          onClose={() => setShowSetupModal(false)} 
          errorDetails={dbErrorDetails}
        />
      )}

    </div>
  );
}
