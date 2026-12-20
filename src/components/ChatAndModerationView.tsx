import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Plus,
  Lock,
  Unlock,
  ShieldAlert,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  Image as ImageIcon,
  SlidersHorizontal,
  Users,
  X,
  CornerUpLeft,
  Smile,
  Copy,
  Pencil,
  Paperclip,
  FileText,
  Download,
  ExternalLink,
  BarChart3,
  EyeOff,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatPoll,
  ChatRoom,
  DirectoryMember,
  ModerationConfig,
  Subject,
  UserProfile,
  UserRole,
} from '../types/lms';
import { authFetch } from '../lib/apiSession';
import { resolveMediaAssetUrl } from '../lib/apiClient';
import { lmsApiService } from '../services/lmsApiService';

interface ChatAndModerationProps {
  profile: UserProfile;
  activeRole: UserRole;
  isActualAdmin: boolean;
  subjects: Subject[];
  directory: DirectoryMember[];
  chatRooms: ChatRoom[];
  moderationConfig: ModerationConfig | null;
  onCreateRoom: (payload: Omit<ChatRoom, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToggleRoomLock: (room: ChatRoom) => Promise<void>;
  onUpdateRoomMembers: (roomId: string, participantUids: string[]) => Promise<void>;
  onDeleteRoom?: (roomId: string) => Promise<void>;
  onUpdateModerationConfig: (partial: Partial<ModerationConfig>) => Promise<void>;
  onLogAudit: (action: string, target: string, details?: string) => Promise<void>;
  onNotifyRoomMessage?: (room: ChatRoom, text: string) => Promise<void>;
}

export function ChatAndModerationView(props: ChatAndModerationProps) {
  const {
    profile,
    activeRole,
    isActualAdmin,
    subjects,
    directory,
    chatRooms,
    moderationConfig,
    onCreateRoom,
    onToggleRoomLock,
    onUpdateRoomMembers,
    onDeleteRoom,
    onUpdateModerationConfig,
    onLogAudit,
    onNotifyRoomMessage,
  } = props;

  const canCreateRoom = activeRole === 'admin' || activeRole === 'teacher';
  const canModerate = isActualAdmin || activeRole === 'admin';
  const allowImages =
    activeRole === 'admin' ||
    activeRole === 'teacher' ||
    Boolean(moderationConfig?.allowLearnerChatImages);

  const [selectedRoomId, setSelectedRoomId] = useState<string>(chatRooms[0]?.id ?? '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [polls, setPolls] = useState<ChatPoll[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  // Composer & context menu state
  const [messageText, setMessageText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentKind, setAttachmentKind] = useState<'image' | 'pdf' | ''>('');
  const [attachmentMime, setAttachmentMime] = useState('');
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [showAttachmentInput, setShowAttachmentInput] = useState(false);
  const [sending, setSending] = useState(false);
  const [warningNotice, setWarningNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    msg: ChatMessage;
    x: number;
    y: number;
    showReactions: boolean;
  } | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const aiAvailableRef = useRef<boolean | null>(null);

  // Delete channel confirmation state
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<ChatRoom | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);

  // Anonymous polls UI state
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [multiVoteSelection, setMultiVoteSelection] = useState<Record<string, string[]>>({});
  const [votingPollId, setVotingPollId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authFetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { aiConfigured?: boolean } | null) => {
        if (active && d && typeof d.aiConfigured === 'boolean') {
          aiAvailableRef.current = d.aiConfigured;
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Create room modal
  const [showNewRoom, setShowNewRoom] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState<ChatRoom['type']>('subject');
  const [roomSubjectId, setRoomSubjectId] = useState(subjects[0]?.id ?? '');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);

  // Admin moderation & member management drawers
  const [showModerationPanel, setShowModerationPanel] = useState(false);
  const [newBlockedWord, setNewBlockedWord] = useState('');
  const [managingMembers, setManagingMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [savingMembers, setSavingMembers] = useState(false);
  const [pendingRoomName, setPendingRoomName] = useState<string | null>(null);

  useEffect(() => {
    if (pendingRoomName) {
      const created = chatRooms.find((r) => r.name === pendingRoomName);
      if (created) {
        setSelectedRoomId(created.id);
        setPendingRoomName(null);
        return;
      }
    }
    if (!selectedRoomId && chatRooms.length > 0) {
      setSelectedRoomId(chatRooms[0].id);
    } else if (selectedRoomId && chatRooms.length > 0 && !chatRooms.some((r) => r.id === selectedRoomId)) {
      setSelectedRoomId(chatRooms[0].id);
    }
  }, [chatRooms, selectedRoomId, pendingRoomName]);

  useEffect(() => {
    setSendError(null);
    setWarningNotice(null);
    setPollError(null);
    setShowPollCreator(false);
    setManagingMembers(false);
    setReplyingTo(null);
    setEditingMsg(null);
    setContextMenu(null);
    setAttachmentUrl('');
    setAttachmentName('');
    setAttachmentKind('');
    setAttachmentMime('');
    setShowAttachmentInput(false);
  }, [selectedRoomId]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', closeMenu);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', closeMenu);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  const selectedRoom = useMemo(
    () => chatRooms.find((r) => r.id === selectedRoomId) ?? null,
    [chatRooms, selectedRoomId]
  );

  const canManageRoomMembers = Boolean(
    selectedRoom &&
      (canModerate || (canCreateRoom && selectedRoom.createdByUid === profile.uid))
  );

  const filteredDirectoryMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        (m.grade ?? '').toLowerCase().includes(q)
    );
  }, [directory, memberSearch]);

  useEffect(() => {
    if (!selectedRoomId) {
      setMessages([]);
      setPolls([]);
      return;
    }

    let cancelled = false;
    const loadFeed = async (showSpinner: boolean) => {
      if (showSpinner) setLoadingMsgs(true);
      try {
        const [msgList, pollList] = await Promise.all([
          lmsApiService.fetchChatMessages(selectedRoomId),
          lmsApiService.fetchRoomPolls(selectedRoomId).catch(() => [] as ChatPoll[]),
        ]);
        if (!cancelled) {
          setMessages(Array.isArray(msgList) ? msgList : []);
          setPolls(Array.isArray(pollList) ? pollList : []);
        }
      } catch {
        // Keep existing messages visible if background poll fails transiently
      } finally {
        if (!cancelled && showSpinner) setLoadingMsgs(false);
      }
    };

    void loadFeed(true);
    const intervalId = window.setInterval(() => {
      void loadFeed(false);
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [selectedRoomId]);

  const flaggedMessages = useMemo(
    () => messages.filter((m) => m.flagged || m.moderationStatus === 'flagged'),
    [messages]
  );

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSendError(null);
    setUploadingAttachment(true);
    try {
      const uploaded = await lmsApiService.uploadChatAttachment(file);
      setAttachmentUrl(uploaded.url);
      setAttachmentName(uploaded.fileName);
      setAttachmentKind(uploaded.kind);
      setAttachmentMime(uploaded.mime);
      setShowAttachmentInput(false);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to upload PDF or image.');
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    const cleanQuestion = pollQuestion.trim();
    const cleanOptions = Array.from(
      new Set(pollOptions.map((o) => o.trim()).filter(Boolean))
    );
    if (!cleanQuestion) {
      setPollError('Enter a question for your anonymous poll.');
      return;
    }
    if (cleanOptions.length < 2) {
      setPollError('Provide at least 2 distinct poll options.');
      return;
    }
    setCreatingPoll(true);
    setPollError(null);
    try {
      const created = await lmsApiService.createRoomPoll(selectedRoom.id, {
        question: cleanQuestion,
        options: cleanOptions,
        allowMultiple: pollAllowMultiple,
      });
      setPolls((prev) => [created, ...prev]);
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollAllowMultiple(false);
      setShowPollCreator(false);
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Failed to create anonymous poll.');
    } finally {
      setCreatingPoll(false);
    }
  };

  const handleVotePoll = async (poll: ChatPoll, optionIds: string[]) => {
    if (!selectedRoom || poll.isClosed || optionIds.length === 0) return;
    setVotingPollId(poll.id);
    setPollError(null);
    try {
      const updated = await lmsApiService.voteRoomPoll(selectedRoom.id, poll.id, optionIds);
      setPolls((prev) => prev.map((p) => (p.id === poll.id ? updated : p)));
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Could not record vote.');
    } finally {
      setVotingPollId(null);
    }
  };

  const handleToggleClosePoll = async (poll: ChatPoll) => {
    if (!selectedRoom) return;
    try {
      const updated = await lmsApiService.toggleCloseRoomPoll(selectedRoom.id, poll.id);
      setPolls((prev) => prev.map((p) => (p.id === poll.id ? updated : p)));
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Unable to update poll.');
    }
  };

  const handleDeletePoll = async (pollId: string) => {
    if (!selectedRoom) return;
    try {
      await lmsApiService.deleteRoomPoll(selectedRoom.id, pollId);
      setPolls((prev) => prev.filter((p) => p.id !== pollId));
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Unable to delete poll.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasAttachment = allowImages && Boolean(attachmentUrl.trim());
    if (!selectedRoom || (!messageText.trim() && !hasAttachment)) return;
    if (selectedRoom.isLocked && !canModerate) {
      setWarningNotice(null);
      setSendError('The group was locked by the admin.');
      return;
    }

    setSending(true);
    setSendError(null);
    setWarningNotice(null);

    const cleanText = messageText.trim();
    const blockedWords = moderationConfig?.blockedWords ?? [];
    const lowerText = cleanText.toLowerCase();
    const matchedBlocked = blockedWords.find((w) => w.trim() && lowerText.includes(w.toLowerCase()));

    let flagged = Boolean(matchedBlocked);
    let flagReason = matchedBlocked ? `Contains restricted keyword (${matchedBlocked})` : '';
    let moderationStatus: ChatMessage['moderationStatus'] = flagged ? 'flagged' : 'clean';
    let respectfulReminder = matchedBlocked
      ? 'Please keep this conversation respectful and focused on learning.'
      : '';

    if (
      !flagged &&
      moderationConfig?.enableAiChatModeration !== false &&
      aiAvailableRef.current !== false
    ) {
      try {
        const resp = await authFetch('/api/gemini/moderate-chat', {
          method: 'POST',
          body: JSON.stringify({
            text: cleanText,
            roomContext: selectedRoom.name,
          }),
        });
        if (resp.ok) {
          const modResult = (await resp.json()) as {
            flagged?: boolean;
            reason?: string;
            suggestedWarning?: string;
          };
          if (modResult.flagged) {
            flagged = true;
            flagReason = modResult.reason || 'Flagged for respectful learning review';
            moderationStatus = 'flagged';
            respectfulReminder =
              modResult.suggestedWarning ||
              'Please keep this conversation respectful and focused on learning.';
          }
        }
      } catch {
        // If AI moderation call is unavailable, continue sending without silently crashing chat
      }
    }

    try {
      if (editingMsg) {
        const updated = await lmsApiService.updateChatMessage(selectedRoom.id, editingMsg.id, {
          text: cleanText,
          edited: true,
          editedAt: new Date().toISOString(),
          flagged,
          flagReason,
          moderationStatus,
        });
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? { ...m, ...updated } : m)));
        setMessageText('');
        setEditingMsg(null);
      } else {
        const cleanAttachUrl = allowImages ? attachmentUrl.trim() : '';
        const inferredPdf =
          attachmentKind === 'pdf' ||
          attachmentMime === 'application/pdf' ||
          /\.pdf(\?|$)/i.test(`${cleanAttachUrl} ${attachmentName}`);
        const created = await lmsApiService.sendChatMessage(selectedRoom.id, {
          senderUid: profile.uid,
          senderName: profile.fullName,
          senderRole: activeRole,
          text: cleanText,
          attachmentUrl: cleanAttachUrl,
          attachmentName: cleanAttachUrl ? attachmentName : '',
          attachmentKind: cleanAttachUrl ? (inferredPdf ? 'pdf' : 'image') : 'text',
          attachmentMime: cleanAttachUrl ? attachmentMime : '',
          ...(replyingTo
            ? {
                replyToId: replyingTo.id,
                replyToSender: replyingTo.senderName,
                replyToText: replyingTo.text.slice(0, 240),
              }
            : {}),
          reactions: {},
          deleted: false,
          flagged,
          flagReason,
          moderationStatus,
        });
        setMessages((prev) => [...prev, created]);

        setMessageText('');
        setAttachmentUrl('');
        setAttachmentName('');
        setAttachmentKind('');
        setAttachmentMime('');
        setShowAttachmentInput(false);
        setReplyingTo(null);
        if (onNotifyRoomMessage) {
          void onNotifyRoomMessage(selectedRoom, cleanText || attachmentName || 'Shared an attachment');
        }
      }

      if (flagged) {
        setWarningNotice(respectfulReminder);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (selectedRoom.isLocked && !canModerate) {
        setSendError('The group was locked by the admin or you do not have permission to post.');
      } else {
        setSendError(rawMsg || 'Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleModerationAction = async (
    msg: ChatMessage,
    action: 'warn' | 'remove' | 'restore'
  ) => {
    if (!selectedRoom) return;
    if (action === 'warn') {
      const updates: Partial<ChatMessage> = {
        flagged: true,
        flagReason: msg.flagReason || 'Reminder issued by administrator',
        moderationStatus: 'warned',
      };
      await lmsApiService.updateChatMessage(selectedRoom.id, msg.id, updates);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...updates } : m)));
      await onLogAudit('Issued Chat Warning', selectedRoom.name, `Message from ${msg.senderName}`);
    } else if (action === 'remove') {
      const updates: Partial<ChatMessage> = {
        flagged: true,
        flagReason: msg.flagReason || 'Removed by administrator',
        moderationStatus: 'removed',
        deleted: true,
        deletedByUid: profile.uid,
        attachmentUrl: '',
        text: 'This message was deleted',
      };
      await lmsApiService.updateChatMessage(selectedRoom.id, msg.id, updates);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...updates } : m)));
      await onLogAudit('Removed Chat Message', selectedRoom.name, `Message from ${msg.senderName}`);
    } else {
      const updates: Partial<ChatMessage> = {
        flagged: false,
        flagReason: '',
        moderationStatus: 'clean',
      };
      await lmsApiService.updateChatMessage(selectedRoom.id, msg.id, updates);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...updates } : m)));
      await onLogAudit('Restored Chat Message', selectedRoom.name, `Message from ${msg.senderName}`);
    }
  };

  const QUICK_REACTIONS = ['👍', '❤️', '😂', '👏', '💡'] as const;

  const openContextMenu = (msg: ChatMessage, clientX: number, clientY: number) => {
    if (msg.deleted || msg.moderationStatus === 'removed') return;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const x = Math.min(Math.max(12, clientX), Math.max(12, vw - 228));
    const y = Math.min(Math.max(12, clientY), Math.max(12, vh - 310));
    setContextMenu({ msg, x, y, showReactions: true });
  };

  const handleToggleReaction = async (msg: ChatMessage, emoji: string) => {
    if (!selectedRoom || msg.deleted || msg.moderationStatus === 'removed') return;
    const currentMap = msg.reactions ?? {};
    const existingList = Array.isArray(currentMap[emoji]) ? currentMap[emoji] : [];
    const hasReacted = existingList.includes(profile.uid);
    const updatedList = hasReacted
      ? existingList.filter((u) => u !== profile.uid)
      : [...existingList, profile.uid];
    const nextReactions: Record<string, string[]> = { ...currentMap };
    if (updatedList.length > 0) {
      nextReactions[emoji] = updatedList;
    } else {
      delete nextReactions[emoji];
    }
    setContextMenu(null);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, reactions: nextReactions } : m))
    );
    await lmsApiService.updateChatMessage(selectedRoom.id, msg.id, {
      reactions: nextReactions,
    });
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!selectedRoom) return;
    if (msg.senderUid !== profile.uid && !canModerate) return;
    if (replyingTo?.id === msg.id) setReplyingTo(null);
    if (editingMsg?.id === msg.id) {
      setEditingMsg(null);
      setMessageText('');
    }
    setContextMenu(null);
    const updates: Partial<ChatMessage> = {
      deleted: true,
      deletedByUid: profile.uid,
      text: 'This message was deleted',
      attachmentUrl: '',
      moderationStatus: 'removed',
    };
    await lmsApiService.updateChatMessage(selectedRoom.id, msg.id, updates);
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...updates } : m)));
    if (canModerate) {
      await onLogAudit('Deleted Chat Message', selectedRoom.name, `Message from ${msg.senderName}`);
    }
  };

  const toggleParticipant = (uid: string) => {
    setSelectedParticipants((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleToggleRoomMember = async (uid: string) => {
    if (!selectedRoom || !uid) return;
    setSavingMembers(true);
    try {
      const exists = selectedRoom.participantUids.includes(uid);
      const nextUids = exists
        ? selectedRoom.participantUids.filter((id) => id !== uid)
        : [...selectedRoom.participantUids, uid];
      await onUpdateRoomMembers(selectedRoom.id, nextUids);
    } finally {
      setSavingMembers(false);
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    const cleanName = roomName.trim();
    const uniqueParticipants = Array.from(new Set([profile.uid, ...selectedParticipants]));
    setPendingRoomName(cleanName);
    await onCreateRoom({
      name: cleanName,
      type: roomType,
      subjectId: roomType === 'subject' ? roomSubjectId : '',
      participantUids: uniqueParticipants,
      isLocked: false,
      createdByUid: profile.uid,
    });
    setRoomName('');
    setSelectedParticipants([]);
    setShowNewRoom(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26334A]">
            Messages & Safe Learning Channels
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Teacher-learner study rooms, parent-teacher channels, and respectful AI-assisted moderation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canModerate && (
            <button
              type="button"
              onClick={() => setShowModerationPanel((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-[#26334A] hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#2457A6]" />
              <span>
                Moderation Controls
                {flaggedMessages.length > 0 ? ` (${flaggedMessages.length} flagged)` : ''}
              </span>
            </button>
          )}
          {canCreateRoom && (
            <button
              type="button"
              onClick={() => setShowNewRoom((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Channel</span>
            </button>
          )}
        </div>
      </div>

      {/* New Channel Form */}
      {showNewRoom && canCreateRoom && (
        <form
          onSubmit={handleCreateRoomSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display font-semibold text-base text-[#26334A]">
            Create Discussion Channel
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Channel title (e.g. Grade 11 Maths Q&A)"
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <select
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as ChatRoom['type'])}
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="subject">Subject Discussion</option>
              <option value="group">Study Group Chat</option>
              <option value="parent_teacher">Parent-Teacher Channel</option>
              <option value="direct">Direct Message</option>
            </select>
            {roomType === 'subject' && (
              <select
                value={roomSubjectId}
                onChange={(e) => setRoomSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">Select Participants</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto border border-slate-100 rounded-xl p-3">
              {directory.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-xs text-[#26334A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedParticipants.includes(m.authUid || m.id)}
                    onChange={() => toggleParticipant(m.authUid || m.id)}
                    className="rounded border-slate-300"
                  />
                  <span className="truncate">
                    {m.fullName} ({m.role})
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewRoom(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#25A89A] text-white text-sm font-medium hover:bg-[#1E8E82] cursor-pointer"
            >
              Create Channel
            </button>
          </div>
        </form>
      )}

      {/* Admin Moderation Controls */}
      {showModerationPanel && canModerate && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Administrator Chat Safety & Moderation
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure respectful communication filters, learner image permissions, and review flagged messages.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-100 pt-4">
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 text-sm text-[#26334A] cursor-pointer">
                <span>AI-Assisted Respectfulness Flagging</span>
                <input
                  type="checkbox"
                  checked={moderationConfig?.enableAiChatModeration ?? true}
                  onChange={(e) =>
                    void onUpdateModerationConfig({ enableAiChatModeration: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#2457A6]"
                />
              </label>
              <label className="flex items-center justify-between gap-4 text-sm text-[#26334A] cursor-pointer">
                <span>Allow Learners to Share Image Links in Chat</span>
                <input
                  type="checkbox"
                  checked={moderationConfig?.allowLearnerChatImages ?? false}
                  onChange={(e) =>
                    void onUpdateModerationConfig({ allowLearnerChatImages: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#2457A6]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600">Blocked Keywords</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newBlockedWord}
                  onChange={(e) => setNewBlockedWord(e.target.value)}
                  placeholder="Add restricted word or phrase..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const w = newBlockedWord.trim().toLowerCase();
                    if (!w) return;
                    const existing = moderationConfig?.blockedWords ?? [];
                    if (!existing.includes(w)) {
                      void onUpdateModerationConfig({ blockedWords: [...existing, w] });
                    }
                    setNewBlockedWord('');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1 text-xs text-slate-600">
                {(moderationConfig?.blockedWords ?? []).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      const next = (moderationConfig?.blockedWords ?? []).filter((x) => x !== w);
                      void onUpdateModerationConfig({ blockedWords: next });
                    }}
                    className="inline-flex items-center gap-1 border border-slate-200 rounded-lg px-2 py-1 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <span>{w}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {flaggedMessages.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <h3 className="text-xs font-semibold text-amber-700">
                Flagged Messages in Current Channel ({flaggedMessages.length})
              </h3>
              <div className="divide-y divide-slate-100">
                {flaggedMessages.map((m) => (
                  <div key={m.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#26334A]">
                        {m.senderName} ({m.senderRole}) · Status: {m.moderationStatus}
                      </p>
                      <p className="text-sm text-slate-700 mt-0.5">{m.text}</p>
                      {m.flagReason && (
                        <p className="text-[11px] text-amber-700 mt-0.5">Reason: {m.flagReason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleModerationAction(m, 'warn')}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-200 text-amber-800 text-xs font-medium hover:bg-amber-50 cursor-pointer"
                      >
                        Warn
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerationAction(m, 'restore')}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 text-xs font-medium hover:bg-emerald-50 cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerationAction(m, 'remove')}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Split Chat Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Room List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-2 h-fit">
          <p className="px-2 text-xs font-semibold text-slate-500">
            Channels ({chatRooms.length})
          </p>
          {chatRooms.length === 0 ? (
            <p className="px-2 py-6 text-sm text-slate-500">
              No channels available yet. Teachers or administrators can start a channel.
            </p>
          ) : (
            <div className="space-y-1">
              {chatRooms.map((room) => {
                const active = room.id === selectedRoomId;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2457A6] text-white'
                        : 'hover:bg-slate-50 text-[#26334A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{room.name}</span>
                      {room.isLocked && <Lock className="w-3.5 h-3.5 shrink-0 opacity-80" />}
                    </div>
                    <p className={`text-xs mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                      {room.type.replace('_', '-')} · {room.participantUids.length} members
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Conversation */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[500px] max-h-[680px]">
          {selectedRoom ? (
            <>
              {/* Room Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#2457A6] shrink-0" />
                    <h2 className="font-display font-semibold text-base text-[#26334A] truncate">
                      {selectedRoom.name}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedRoom.isLocked
                      ? 'Channel locked · Read-only mode'
                      : `${selectedRoom.participantUids.length} participants · Guided learning conversation`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(!selectedRoom.isLocked || canModerate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPollError(null);
                        setShowPollCreator((v) => !v);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-[#2457A6] hover:bg-[#EBF2FC] cursor-pointer shrink-0"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>New Poll</span>
                    </button>
                  )}
                  {canManageRoomMembers && (
                    <button
                      type="button"
                      onClick={() => setManagingMembers((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <Users className="w-3.5 h-3.5 text-[#2457A6]" />
                      <span>Members ({selectedRoom.participantUids.length})</span>
                    </button>
                  )}
                  {canModerate && (
                    <button
                      type="button"
                      onClick={() => void onToggleRoomLock(selectedRoom)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      {selectedRoom.isLocked ? (
                        <>
                          <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Unlock</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Lock</span>
                        </>
                      )}
                    </button>
                  )}
                  {canManageRoomMembers && onDeleteRoom && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRoom(selectedRoom)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Channel</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Strictly Anonymous Poll Creator */}
              {showPollCreator && (
                <form
                  onSubmit={(e) => void handleCreatePoll(e)}
                  className="px-5 py-4 bg-[#F6F8FC] border-b border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#2457A6]" />
                      <p className="text-xs font-semibold text-[#26334A]">
                        Create Strictly Anonymous Poll
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <EyeOff className="w-3 h-3" />
                        Voter identities are never stored or shown
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPollCreator(false)}
                      aria-label="Close poll creator"
                      className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {pollError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                      {pollError}
                    </p>
                  )}
                  <input
                    type="text"
                    required
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask a question (e.g. Which revision topic should we cover first?)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:border-[#2457A6]"
                  />
                  <div className="space-y-2">
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) =>
                            setPollOptions((prev) =>
                              prev.map((item, i) => (i === idx ? e.target.value : item))
                            )
                          }
                          placeholder={`Option ${idx + 1}`}
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#2457A6]"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove option"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      {pollOptions.length < 8 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions((prev) => [...prev, ''])}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add option</span>
                        </button>
                      )}
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pollAllowMultiple}
                          onChange={(e) => setPollAllowMultiple(e.target.checked)}
                          className="rounded border-slate-300 accent-[#2457A6]"
                        />
                        <span>Allow multiple answers</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingPoll}
                      className="px-4 py-1.5 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] disabled:opacity-50 cursor-pointer"
                    >
                      {creatingPoll ? 'Publishing...' : 'Launch Anonymous Poll'}
                    </button>
                  </div>
                </form>
              )}

              {/* Admin / Creator Member Management Drawer */}
              {managingMembers && canManageRoomMembers && (
                <div className="px-5 py-4 bg-[#F6F8FC] border-b border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#26334A]">
                        Manage Channel Members ({selectedRoom.participantUids.length})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Add or remove learners, teachers, and parents in this discussion channel.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setManagingMembers(false)}
                      aria-label="Close member manager"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search people by name, role, or grade (e.g. Grade 10)..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#2457A6]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                    {filteredDirectoryMembers.map((member) => {
                      const uid = member.authUid || member.id;
                      const isInRoom = selectedRoom.participantUids.includes(uid);
                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#26334A] truncate">{member.fullName}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {member.role}
                              {member.grade ? ` · ${member.grade}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={savingMembers}
                            onClick={() => void handleToggleRoomMember(uid)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer shrink-0 disabled:opacity-50 ${
                              isInRoom
                                ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                                : 'bg-[#EBF2FC] text-[#2457A6] border border-[#2457A6]/20 hover:bg-[#dce8fa]'
                            }`}
                          >
                            {isInRoom ? 'Remove' : 'Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Messages & Anonymous Polls Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {polls.length > 0 && (
                  <div className="space-y-3">
                    {polls.map((poll) => {
                      const draftSelection = multiVoteSelection[poll.id] ?? poll.myOptionIds;
                      return (
                        <div
                          key={poll.id}
                          className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                  <EyeOff className="w-3 h-3" />
                                  Strictly Anonymous Poll
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500 tabular-nums">
                                  {poll.totalVoters}{' '}
                                  {poll.totalVoters === 1 ? 'participant' : 'participants'} voted
                                </span>
                                {poll.isClosed && (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-medium">
                                    Closed
                                  </span>
                                )}
                              </div>
                              <h3 className="font-display font-semibold text-sm text-[#26334A] mt-1">
                                {poll.question}
                              </h3>
                            </div>
                            {poll.canManage && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleClosePoll(poll)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  {poll.isClosed ? 'Reopen' : 'Close Poll'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePoll(poll.id)}
                                  className="px-2.5 py-1 rounded-lg border border-red-200 bg-white text-[11px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            {poll.options.map((opt) => {
                              const isMyVote = poll.myOptionIds.includes(opt.id);
                              const isDraftChecked = draftSelection.includes(opt.id);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={poll.isClosed || votingPollId === poll.id}
                                  onClick={() => {
                                    if (poll.allowMultiple) {
                                      setMultiVoteSelection((prev) => {
                                        const cur = prev[poll.id] ?? poll.myOptionIds;
                                        const next = cur.includes(opt.id)
                                          ? cur.filter((id) => id !== opt.id)
                                          : [...cur, opt.id];
                                        return { ...prev, [poll.id]: next };
                                      });
                                    } else {
                                      void handleVotePoll(poll, [opt.id]);
                                    }
                                  }}
                                  className={`relative w-full text-left rounded-xl border px-3.5 py-2 overflow-hidden transition-colors cursor-pointer disabled:cursor-default ${
                                    isMyVote || (poll.allowMultiple && isDraftChecked)
                                      ? 'border-[#2457A6] bg-white'
                                      : 'border-slate-200 bg-white hover:border-slate-300'
                                  }`}
                                >
                                  <div
                                    style={{ width: `${opt.percentage}%` }}
                                    className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                      isMyVote ? 'bg-[#2457A6]/12' : 'bg-slate-100'
                                    }`}
                                  />
                                  <div className="relative flex items-center justify-between gap-3 text-xs">
                                    <span className="flex items-center gap-2 font-medium text-[#26334A]">
                                      {poll.allowMultiple && !poll.isClosed && (
                                        <span
                                          className={`w-3.5 h-3.5 rounded border inline-flex items-center justify-center text-[10px] ${
                                            isDraftChecked
                                              ? 'bg-[#2457A6] border-[#2457A6] text-white'
                                              : 'border-slate-300 bg-white'
                                          }`}
                                        >
                                          {isDraftChecked ? '✓' : ''}
                                        </span>
                                      )}
                                      <span>{opt.text}</span>
                                      {isMyVote && (
                                        <span className="text-[10px] font-semibold text-[#2457A6]">
                                          (Your vote)
                                        </span>
                                      )}
                                    </span>
                                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums shrink-0">
                                      {opt.voteCount} ({opt.percentage}%)
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {poll.allowMultiple && !poll.isClosed && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={votingPollId === poll.id || draftSelection.length === 0}
                                onClick={() => void handleVotePoll(poll, draftSelection)}
                                className="px-3.5 py-1.5 rounded-xl bg-[#25A89A] text-white text-xs font-medium hover:bg-[#1E8E82] disabled:opacity-50 cursor-pointer"
                              >
                                {votingPollId === poll.id ? 'Saving...' : 'Submit Anonymous Vote'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {loadingMsgs ? (
                  <p className="text-sm text-slate-500 text-center py-10">Loading messages...</p>
                ) : messages.length === 0 && polls.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-10">
                    No messages in this channel yet. Start a helpful learning discussion below.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine =
                      msg.senderUid === profile.uid && msg.senderName === profile.fullName;
                    const isDeleted = Boolean(msg.deleted || msg.moderationStatus === 'removed');
                    const canDeleteThis = !isDeleted && (msg.senderUid === profile.uid || canModerate);
                    const reactionEntries = Object.entries(msg.reactions ?? {}).filter(
                      ([, uids]) => Array.isArray(uids) && uids.length > 0
                    );

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-2 mb-1 px-1">
                          <span className="text-xs font-semibold text-[#26334A]">
                            {msg.senderName}
                          </span>
                          <span className="text-[11px] text-slate-500">{msg.senderRole}</span>
                          {!isDeleted && msg.flagged && msg.moderationStatus !== 'clean' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                              <AlertTriangle className="w-3 h-3" />
                              {msg.moderationStatus === 'warned' ? 'Warned' : 'Flagged for review'}
                            </span>
                          )}
                        </div>
                        <div
                          onContextMenu={(e) => {
                            if (isDeleted) return;
                            e.preventDefault();
                            e.stopPropagation();
                            openContextMenu(msg, e.clientX, e.clientY);
                          }}
                          onTouchStart={(e) => {
                            if (isDeleted) return;
                            const touch = e.touches[0];
                            if (!touch) return;
                            touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
                            if (longPressTimerRef.current) {
                              window.clearTimeout(longPressTimerRef.current);
                            }
                            longPressTimerRef.current = window.setTimeout(() => {
                              openContextMenu(msg, touch.clientX, touch.clientY);
                              longPressTimerRef.current = null;
                            }, 450);
                          }}
                          onTouchMove={(e) => {
                            if (!longPressTimerRef.current || !touchStartPosRef.current) return;
                            const touch = e.touches[0];
                            if (!touch) return;
                            if (
                              Math.abs(touch.clientX - touchStartPosRef.current.x) > 10 ||
                              Math.abs(touch.clientY - touchStartPosRef.current.y) > 10
                            ) {
                              window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                          }}
                          onTouchEnd={() => {
                            if (longPressTimerRef.current) {
                              window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                          }}
                          onTouchCancel={() => {
                            if (longPressTimerRef.current) {
                              window.clearTimeout(longPressTimerRef.current);
                              longPressTimerRef.current = null;
                            }
                          }}
                          title={!isDeleted ? 'Right-click or long-press for message options' : undefined}
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed select-none sm:select-text transition-shadow ${
                            contextMenu?.msg.id === msg.id ? 'ring-2 ring-[#25A89A]' : ''
                          } ${
                            isDeleted
                              ? 'bg-slate-100 text-slate-500 italic border border-slate-200'
                              : isMine
                              ? 'bg-[#2457A6] text-white cursor-context-menu'
                              : 'bg-[#F6F8FC] text-[#26334A] border border-slate-200 cursor-context-menu'
                          }`}
                        >
                          {!isDeleted && msg.replyToText && (
                            <div
                              className={`mb-2 rounded-xl px-3 py-2 text-xs border-l-2 ${
                                isMine
                                  ? 'bg-white/15 border-white/60 text-blue-50'
                                  : 'bg-white border-[#2457A6] text-slate-600'
                              }`}
                            >
                              <p className="font-semibold text-[11px]">
                                Replying to {msg.replyToSender || 'message'}
                              </p>
                              <p className="truncate opacity-90">{msg.replyToText}</p>
                            </div>
                          )}

                          <p className="whitespace-pre-wrap">
                            {isDeleted ? 'This message was deleted' : msg.text}
                            {!isDeleted && msg.edited && (
                              <span
                                className={`ml-2 text-[10px] italic ${
                                  isMine ? 'text-blue-100/90' : 'text-slate-400'
                                }`}
                              >
                                Edited
                              </span>
                            )}
                          </p>

                          {msg.attachmentUrl && !isDeleted && (() => {
                            const resolvedAttach = resolveMediaAssetUrl(msg.attachmentUrl);
                            const isPdfAttachment =
                              msg.attachmentKind === 'pdf' ||
                              msg.attachmentMime === 'application/pdf' ||
                              /\.pdf(\?|$)/i.test(`${resolvedAttach} ${msg.attachmentName || ''}`);
                            if (isPdfAttachment) {
                              return (
                                <div className="mt-2 rounded-xl border border-slate-200 bg-white text-[#26334A] px-3.5 py-2.5 flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="p-2 rounded-lg bg-[#EBF2FC] text-[#2457A6] shrink-0">
                                      <FileText className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold truncate">
                                        {msg.attachmentName || 'PDF Attachment'}
                                      </p>
                                      <p className="text-[11px] text-slate-500">PDF Document</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <a
                                      href={resolvedAttach}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2457A6] text-white text-[11px] font-medium hover:bg-[#1D4687]"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Open</span>
                                    </a>
                                    <a
                                      href={resolvedAttach}
                                      download={msg.attachmentName || 'document.pdf'}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 text-[11px] font-medium hover:bg-slate-50"
                                    >
                                      <Download className="w-3 h-3" />
                                    </a>
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div className="mt-2">
                                <a href={resolvedAttach} target="_blank" rel="noreferrer" className="block">
                                  <img
                                    src={resolvedAttach}
                                    alt={msg.attachmentName || 'Shared attachment'}
                                    referrerPolicy="no-referrer"
                                    className="max-h-48 rounded-xl border border-slate-200 object-cover bg-white"
                                  />
                                </a>
                              </div>
                            );
                          })()}
                        </div>

                        {/* Existing Reaction Counts */}
                        {!isDeleted && reactionEntries.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 px-1">
                            {reactionEntries.map(([emoji, uids]) => {
                              const reacted = uids.includes(profile.uid);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void handleToggleReaction(msg, emoji)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border cursor-pointer transition-colors ${
                                    reacted
                                      ? 'bg-[#EBF2FC] border-[#2457A6]/40 text-[#2457A6] font-semibold'
                                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span className="tabular-nums text-[11px]">{uids.length}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {canModerate && msg.flagged && !isDeleted && (
                          <div className="flex items-center gap-2 mt-1 px-1">
                            <button
                              type="button"
                              onClick={() => void handleModerationAction(msg, 'warn')}
                              className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                            >
                              Warn
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleModerationAction(msg, 'restore')}
                              className="inline-flex items-center gap-0.5 text-[11px] text-emerald-700 hover:underline cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleModerationAction(msg, 'remove')}
                              className="inline-flex items-center gap-0.5 text-[11px] text-red-700 hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Respectful Warning Banner */}
              {warningNotice && (
                <div className="mx-5 mb-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>{warningNotice}</span>
                </div>
              )}

              {selectedRoom.isLocked && !canModerate && !sendError && (
                <div className="mx-5 mb-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                  <span>This group was locked by the admin.</span>
                </div>
              )}

              {sendError && (
                <div className="mx-5 mb-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 font-medium flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                  <span>{sendError}</span>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-4 border-t border-slate-100 space-y-2.5"
              >
                {editingMsg && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-950">
                    <div className="min-w-0">
                      <p className="font-semibold text-amber-900">Editing message</p>
                      <p className="truncate text-amber-800">{editingMsg.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsg(null);
                        setMessageText('');
                      }}
                      aria-label="Cancel edit"
                      className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {replyingTo && !editingMsg && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[#EBF2FC] border border-[#2457A6]/25 px-3.5 py-2 text-xs text-[#26334A]">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#2457A6]">
                        Replying to {replyingTo.senderName}
                      </p>
                      <p className="truncate text-slate-600">{replyingTo.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      aria-label="Cancel reply"
                      className="p-1 rounded-lg text-slate-500 hover:bg-white/70 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {allowImages && !editingMsg && attachmentUrl && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F6F8FC] border border-slate-200 px-3.5 py-2 text-xs text-[#26334A]">
                    <div className="flex items-center gap-2 min-w-0">
                      {attachmentKind === 'pdf' || /\.pdf(\?|$)/i.test(`${attachmentUrl} ${attachmentName}`) ? (
                        <FileText className="w-4 h-4 text-[#2457A6] shrink-0" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#25A89A] shrink-0" />
                      )}
                      <span className="font-medium truncate">
                        {attachmentName || attachmentUrl}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentUrl('');
                        setAttachmentName('');
                        setAttachmentKind('');
                        setAttachmentMime('');
                      }}
                      aria-label="Remove attachment"
                      className="p-1 rounded-lg text-slate-500 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {showAttachmentInput && allowImages && !editingMsg && (
                  <input
                    type="url"
                    value={attachmentUrl}
                    onChange={(e) => {
                      setAttachmentUrl(e.target.value);
                      setAttachmentName('');
                      setAttachmentKind(/\.pdf(\?|$)/i.test(e.target.value) ? 'pdf' : 'image');
                    }}
                    placeholder="Or paste an external image/PDF URL (https://...)..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                  />
                )}
                <div className="flex items-center gap-2">
                  {allowImages && !editingMsg && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                        disabled={uploadingAttachment}
                        className="hidden"
                        onChange={(e) => void handleUploadAttachment(e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingAttachment}
                        onClick={() => fileInputRef.current?.click()}
                        title="Upload PDF or image"
                        className="inline-flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <Paperclip className="w-4 h-4 text-[#2457A6]" />
                        <span className="hidden sm:inline">
                          {uploadingAttachment ? 'Uploading...' : 'PDF / Image'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAttachmentInput((v) => !v)}
                        title="Paste external image or PDF URL"
                        className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                      >
                        <ImageIcon className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <input
                    ref={composerInputRef}
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={
                      editingMsg
                        ? 'Edit your message...'
                        : selectedRoom.isLocked && !canModerate
                        ? 'Type a message (channel is locked by admin)...'
                        : 'Write a respectful message or question...'
                    }
                    className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:border-[#2457A6]"
                  />
                  <button
                    type="submit"
                    disabled={
                      sending ||
                      uploadingAttachment ||
                      (!messageText.trim() && !(allowImages && attachmentUrl.trim()))
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {sending ? 'Saving...' : editingMsg ? 'Save Edit' : 'Send'}
                    </span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-slate-500">
              Select a channel on the left to start chatting.
            </div>
          )}
        </div>
      </div>

      {/* WhatsApp-style Floating Context Menu (Right-click on desktop / Long-press on mobile) */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-52 rounded-2xl bg-[#26334A] text-white shadow-2xl border border-white/10 overflow-hidden py-1.5"
        >
          {contextMenu.showReactions && (
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/10">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void handleToggleReaction(contextMenu.msg, emoji)}
                  className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-base cursor-pointer transition-transform active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingMsg(null);
              setReplyingTo(contextMenu.msg);
              setContextMenu(null);
              composerInputRef.current?.focus();
            }}
            className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <CornerUpLeft className="w-4 h-4 text-slate-300" />
            <span>Reply</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(contextMenu.msg.text);
              setContextMenu(null);
            }}
            className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4 text-slate-300" />
            <span>Copy</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setContextMenu((prev) =>
                prev ? { ...prev, showReactions: !prev.showReactions } : null
              )
            }
            className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Smile className="w-4 h-4 text-slate-300" />
            <span>React</span>
          </button>

          {contextMenu.msg.senderUid === profile.uid && (
            <button
              type="button"
              onClick={() => {
                setReplyingTo(null);
                setEditingMsg(contextMenu.msg);
                setMessageText(contextMenu.msg.text);
                setContextMenu(null);
                composerInputRef.current?.focus();
              }}
              className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-slate-300" />
              <span>Edit</span>
            </button>
          )}

          {(contextMenu.msg.senderUid === profile.uid || canModerate) && (
            <>
              <div className="my-1 border-t border-white/10" />
              <button
                type="button"
                onClick={() => void handleDeleteMessage(contextMenu.msg)}
                className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Delete Channel Confirmation Modal */}
      {confirmDeleteRoom && onDeleteRoom && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 text-red-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-[#26334A]">
                  Delete chat channel?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  You are about to permanently delete{' '}
                  <span className="font-semibold text-[#26334A]">
                    &ldquo;{confirmDeleteRoom.name}&rdquo;
                  </span>
                  , including all messages, shared attachments, and anonymous polls inside it.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingRoom}
                onClick={() => setConfirmDeleteRoom(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingRoom}
                onClick={async () => {
                  setDeletingRoom(true);
                  try {
                    await onDeleteRoom(confirmDeleteRoom.id);
                    if (selectedRoomId === confirmDeleteRoom.id) {
                      setSelectedRoomId('');
                    }
                    setConfirmDeleteRoom(null);
                  } catch (err) {
                    setSendError(err instanceof Error ? err.message : 'Unable to delete channel.');
                    setConfirmDeleteRoom(null);
                  } finally {
                    setDeletingRoom(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingRoom ? 'Deleting...' : 'Yes, Delete Channel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
