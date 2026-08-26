'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, useEffect, useRef } from 'react'
import { chatApi } from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { Send, MessageSquare, Plus, Hash, Users, Paperclip, CheckCheck, Smile } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { io, Socket } from 'socket.io-client'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

function CreateChatDialog({ onCreated }: { onCreated: (roomId: string) => void }) {
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()
  const { data: usersData } = useQuery({ 
    queryKey: ['chat-users'], 
    queryFn: () => chatApi.getUsers() as any 
  })
  
  const users = Array.isArray(usersData) ? usersData : (usersData?.data || [])

  const createMutation = useMutation({
    mutationFn: (userId: string) => chatApi.createRoom({ name: '', type: 'direct', participants: [userId] }) as any,
    onSuccess: (room: any) => { 
      qc.invalidateQueries({ queryKey: ['chat-rooms'] })
      setOpen(false)
      if (room?.id) onCreated(room.id) 
    },
    onError: () => toast.error('Failed to create chat room'),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={
        <button 
          className="w-8 h-8 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 dark:hover:bg-indigo-500/30 transition-colors cursor-pointer"
          title="New Message"
        />
      }>
        <Plus className="w-4 h-4" />
      </DialogTrigger>
      <DialogContent className="glass border border-border/80 bg-card max-w-md rounded-2xl p-6 shadow-2xl text-foreground">
        <DialogHeader><DialogTitle className="text-foreground font-bold text-lg">Start New Conversation</DialogTitle></DialogHeader>
        <div className="space-y-2 mt-3 max-h-80 overflow-y-auto custom-scrollbar pr-1">
          {users.map((u: any) => (
            <button 
              key={u.id} 
              onClick={() => createMutation.mutate(u.id)} 
              disabled={createMutation.isPending}
              className="w-full text-left p-3 rounded-xl flex items-center gap-3 hover:bg-muted/50 border border-transparent hover:border-border/60 transition-all cursor-pointer"
            >
              <Avatar className="w-10 h-10 border border-indigo-500/20">
                <AvatarImage src={u.avatar_url} />
                <AvatarFallback className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold text-xs">
                  {u.full_name?.slice(0, 2).toUpperCase() || 'U'}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground truncate">{u.full_name}</p>
                <p className="text-xs text-muted-foreground capitalize font-medium">{u.role}</p>
              </div>
            </button>
          ))}
          {users.length === 0 && (
            <p className="text-center text-muted-foreground text-xs py-6 font-semibold">No other active users found.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function ChatPage() {
  const { user, token } = useAuthStore()
  const [activeRoom, setActiveRoom] = useState<string | null>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState<string | null>(null)
  const [socket, setSocket] = useState<Socket | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Fetch Rooms
  const { data: roomsData, isLoading: roomsLoading } = useQuery({
    queryKey: ['chat-rooms'],
    queryFn: () => chatApi.getRooms() as any,
  })

  const rooms = Array.isArray(roomsData) ? roomsData : (roomsData?.data || [])

  // Auto-select first room when rooms load
  useEffect(() => {
    if (rooms.length > 0 && !activeRoom) {
      setActiveRoom(rooms[0].id)
    }
  }, [rooms, activeRoom])

  // Fetch Messages for Active Room
  const { data: msgData, isLoading: msgLoading } = useQuery({
    queryKey: ['chat-messages', activeRoom],
    queryFn: () => activeRoom ? chatApi.getMessages(activeRoom) as any : null,
    enabled: !!activeRoom,
  })

  // Sync loaded messages to local state
  useEffect(() => {
    if (msgData) {
      const list = Array.isArray(msgData) ? msgData : (msgData?.data || [])
      setMessages(list)
    }
  }, [msgData])

  // Auto-scroll to bottom when messages update
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Socket.IO Connection & Listeners
  useEffect(() => {
    if (!token) return

    const rawSocketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000'
    const socketUrl = typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
      ? rawSocketUrl.replace('localhost', window.location.hostname).replace('127.0.0.1', window.location.hostname)
      : rawSocketUrl

    const s = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    })

    s.on('connect', () => {
      console.log('Socket connected successfully')
      if (activeRoom) {
        s.emit('join:room', activeRoom)
      }
    })

    s.on('chat:message', (data: any) => {
      const msg = data.message || data
      const targetRoom = data.roomId || msg.room_id
      if (targetRoom === activeRoom) {
        setMessages(prev => {
          if (prev.some(m => m.id === msg.id)) return prev
          return [...prev, msg]
        })
      }
    })

    s.on('chat:typing', (data: any) => {
      if (data.roomId === activeRoom && data.userId !== user?.id) {
        setIsTyping(data.isTyping ? 'Someone is typing...' : null)
      }
    })

    setSocket(s)

    return () => {
      s.disconnect()
    }
  }, [token, activeRoom, user?.id])

  // Join active room via socket when activeRoom changes
  useEffect(() => {
    if (socket && activeRoom) {
      socket.emit('join:room', activeRoom)
    }
  }, [socket, activeRoom])

  // Mutation to Send Message
  const sendMutation = useMutation({
    mutationFn: (content: string) => chatApi.sendMessage(activeRoom!, { content }) as any,
    onSuccess: (newMsg: any) => {
      if (newMsg) {
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev
          return [...prev, newMsg]
        })
        socket?.emit('chat:message', { roomId: activeRoom, message: newMsg })
      }
    },
    onError: () => toast.error('Failed to send message'),
  })

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || !activeRoom) return

    const messageContent = input.trim()
    setInput('') // Clear immediately for snappy UX

    // Trigger API mutation
    sendMutation.mutate(messageContent)

    // Clear typing status
    if (socket && activeRoom) {
      socket.emit('chat:typing', { roomId: activeRoom, isTyping: false })
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value)

    if (socket && activeRoom) {
      socket.emit('chat:typing', { roomId: activeRoom, isTyping: true })

      if (typingTimeout.current) clearTimeout(typingTimeout.current)
      typingTimeout.current = setTimeout(() => {
        socket.emit('chat:typing', { roomId: activeRoom, isTyping: false })
      }, 2000)
    }
  }

  const activeRoomData = rooms.find((r: any) => r.id === activeRoom)

  const getRoomName = (room: any) => {
    if (room?.name) return room.name
    if (room?.type === 'direct') {
      const other = room.participants?.find((p: any) => p.user_id !== user?.id)
      return other?.user?.full_name || 'Direct Conversation'
    }
    return 'General Chat'
  }

  return (
    <div className="h-[calc(100vh-6.5rem)] flex gap-4 max-w-7xl mx-auto">
      {/* Sidebar - Rooms List */}
      <div className="w-80 rounded-2xl border border-border/80 bg-card shadow-2xs flex flex-col overflow-hidden shrink-0">
        <div className="p-4 border-b border-border/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-indigo-500" />
            <h2 className="font-extrabold text-base text-foreground">Team Chat</h2>
          </div>
          <CreateChatDialog onCreated={(id) => setActiveRoom(id)} />
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
          {roomsLoading ? (
            [...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)
          ) : rooms.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground text-xs font-semibold">No channels yet</div>
          ) : (
            rooms.map((room: any) => {
              const isActive = room.id === activeRoom
              const roomName = getRoomName(room)
              const otherUser = room.type === 'direct' ? room.participants?.find((p: any) => p.user_id !== user?.id)?.user : null

              return (
                <button
                  key={room.id}
                  onClick={() => setActiveRoom(room.id)}
                  className={`w-full p-3 rounded-xl flex items-center gap-3 transition-all cursor-pointer text-left ${
                    isActive 
                      ? 'bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-500/20' 
                      : 'hover:bg-muted/60 text-muted-foreground hover:text-foreground border border-transparent'
                  }`}
                >
                  {otherUser ? (
                    <Avatar className="w-9 h-9 border border-indigo-500/20">
                      <AvatarImage src={otherUser.avatar_url} />
                      <AvatarFallback className="bg-indigo-500/10 text-indigo-600 font-bold text-xs">
                        {otherUser.full_name?.slice(0, 2).toUpperCase() || 'U'}
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                      <Hash className="w-4 h-4 text-indigo-500" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate text-foreground">{roomName}</p>
                    <p className="text-[11px] text-muted-foreground truncate font-medium">
                      {room.last_message?.content || 'No messages yet'}
                    </p>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 rounded-2xl border border-border/80 bg-card shadow-2xs flex flex-col overflow-hidden">
        {activeRoom ? (
          <>
            {/* Header */}
            <div className="p-4 border-b border-border/60 flex items-center justify-between bg-muted/20">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                  <Hash className="w-5 h-5 text-indigo-500" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-foreground">{getRoomName(activeRoomData)}</h3>
                  <p className="text-[11px] text-muted-foreground font-semibold">
                    {activeRoomData?.participants?.length || 1} participants
                  </p>
                </div>
              </div>
            </div>

            {/* Messages Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {msgLoading ? (
                <div className="space-y-4">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-12 w-64 rounded-2xl" />)}</div>
              ) : messages.length === 0 ? (
                <div className="text-center py-20 text-muted-foreground text-xs font-semibold">
                  No messages yet. Send a message to start the conversation!
                </div>
              ) : (
                messages.map((m: any) => {
                  const isMe = m.user_id === user?.id
                  const senderName = m.user?.full_name || 'Team Member'

                  return (
                    <motion.div 
                      key={m.id} 
                      initial={{ opacity: 0, y: 6 }} 
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 ${isMe ? 'flex-row-reverse' : ''}`}
                    >
                      {!isMe && (
                        <Avatar className="w-8 h-8 shrink-0 mt-0.5 border border-border/80">
                          <AvatarImage src={m.user?.avatar_url} />
                          <AvatarFallback className="bg-indigo-500/10 text-indigo-600 font-bold text-[10px]">
                            {senderName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      <div className={`max-w-[75%] space-y-1 ${isMe ? 'items-end' : ''}`}>
                        {!isMe && <p className="text-[11px] font-bold text-muted-foreground px-1">{senderName}</p>}
                        <div className={`p-3.5 rounded-2xl text-sm font-medium leading-relaxed ${
                          isMe 
                            ? 'gradient-brand text-white rounded-tr-none shadow-md' 
                            : 'bg-muted/60 text-foreground border border-border/60 rounded-tl-none'
                        }`}>
                          {m.content}
                        </div>
                        <p className={`text-[10px] text-muted-foreground font-mono px-1 flex items-center gap-1 ${isMe ? 'justify-end' : ''}`}>
                          {new Date(m.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {isMe && <CheckCheck className="w-3 h-3 text-indigo-500" />}
                        </p>
                      </div>
                    </motion.div>
                  )
                })
              )}
              {isTyping && <p className="text-xs text-indigo-500 font-semibold italic animate-pulse">{isTyping}</p>}
              <div ref={bottomRef} />
            </div>

            {/* Input Footer */}
            <form onSubmit={handleSend} className="p-3 border-t border-border/60 flex items-center gap-2 bg-muted/20">
              <Input
                placeholder={`Message #${getRoomName(activeRoomData)}...`}
                value={input}
                onChange={handleInputChange}
                className="flex-1 bg-card border-border/80 rounded-xl h-11 text-foreground shadow-2xs font-medium focus:ring-indigo-500/25"
              />
              <Button 
                type="submit" 
                disabled={!input.trim() || sendMutation.isPending} 
                className="h-11 px-5 gradient-brand text-white border-0 font-bold rounded-xl shadow-md gap-2 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" /> Send
              </Button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground text-xs font-semibold p-6 text-center">
            <MessageSquare className="w-12 h-12 mb-3 opacity-30 text-indigo-500" />
            <p>Select a conversation or start a new message to begin chatting.</p>
          </div>
        )}
      </div>
    </div>
  )
}
