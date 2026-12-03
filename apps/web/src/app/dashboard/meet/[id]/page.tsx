'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { io, Socket } from 'socket.io-client'
import { meetingsApi } from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Mic, MicOff, Video, VideoOff, MonitorUp, MonitorOff,
  PhoneOff, MessageSquare, Users, Copy, Check, Send, ArrowLeft, Repeat,
  AlertTriangle, RefreshCw, ShieldCheck
} from 'lucide-react'
import { toast } from 'sonner'

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

interface RemotePeer {
  socketId: string
  userId: string
  name: string
  role?: string
  audio: boolean
  video: boolean
  screen: boolean
  stream?: MediaStream
}

function RemoteVideoTile({ peer }: { peer: RemotePeer }) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const el = videoRef.current
    if (el && peer.stream) {
      el.srcObject = peer.stream
      el.play().catch(() => {})
    }
  }, [peer.stream])

  const hasVideoTrack = Boolean(peer.stream && peer.stream.getVideoTracks().length > 0)
  const showVideo = hasVideoTrack && (peer.video || peer.screen)

  return (
    <div className="relative rounded-2xl bg-slate-900 border border-border overflow-hidden aspect-video flex items-center justify-center">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`w-full h-full object-cover ${showVideo ? 'block' : 'hidden'}`}
      />
      {!showVideo && (
        <div className="flex flex-col items-center gap-2">
          <div className="w-16 h-16 rounded-full bg-indigo-600 flex items-center justify-center text-white text-2xl font-bold">
            {peer.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <span className="text-sm font-semibold text-white">{peer.name}</span>
        </div>
      )}

      {/* Bottom overlay bar */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 bg-black/70 text-white px-3 py-1 rounded-lg text-xs font-semibold">
          <span>{peer.name}</span>
          {peer.role && (
            <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-indigo-600 text-white">
              {peer.role}
            </span>
          )}
          {peer.screen && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white">
              Sharing Screen
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${peer.audio ? 'bg-black/70 text-white' : 'bg-rose-600 text-white'}`}>
            {peer.audio ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>
    </div>
  )
}

export default function MeetingRoomPage() {
  const { id } = useParams() as { id: string }
  const router = useRouter()
  const qc = useQueryClient()
  const { user, token } = useAuthStore()

  const { data: meeting, isLoading } = useQuery({
    queryKey: ['meeting', id],
    queryFn: () => meetingsApi.get(id) as any,
  })

  const statusMutation = useMutation({
    mutationFn: (status: string) => meetingsApi.update(id, { status }) as any,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meeting', id] })
      qc.invalidateQueries({ queryKey: ['meetings'] })
      if (meeting?.project_id) {
        qc.invalidateQueries({ queryKey: ['project-meetings', meeting.project_id] })
      }
    },
  })

  const [joined, setJoined] = useState(false)
  const [audioOn, setAudioOn] = useState(true)
  const [videoOn, setVideoOn] = useState(true)
  const [screenOn, setScreenOn] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatMessages, setChatMessages] = useState<any[]>([])
  const [copied, setCopied] = useState(false)
  const [peers, setPeers] = useState<RemotePeer[]>([])
  const [mediaStatus, setMediaStatus] = useState<'checking' | 'ready' | 'partial' | 'blocked' | 'unavailable'>('checking')
  const [mediaMessage, setMediaMessage] = useState<string | null>(null)
  const [askJoinConfirm, setAskJoinConfirm] = useState(false)

  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const lobbyVideoRef = useRef<HTMLVideoElement | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map())
  const iceQueueRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())
  const audioOnRef = useRef(audioOn)
  const videoOnRef = useRef(videoOn)
  const screenOnRef = useRef(screenOn)

  useEffect(() => { audioOnRef.current = audioOn }, [audioOn])
  useEffect(() => { videoOnRef.current = videoOn }, [videoOn])
  useEffect(() => { screenOnRef.current = screenOn }, [screenOn])

  // Attach local stream to preview video element whenever joined/video changes
  useEffect(() => {
    if (localVideoRef.current) {
      if (screenOn && screenStreamRef.current) {
        localVideoRef.current.srcObject = screenStreamRef.current
      } else if (localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current
      }
    }
    if (!joined && lobbyVideoRef.current && localStreamRef.current) {
      lobbyVideoRef.current.srcObject = localStreamRef.current
      lobbyVideoRef.current.play().catch(() => {})
    }
  }, [joined, screenOn, videoOn, mediaStatus])

  // Self-healing camera & mic probe + devicechange listener
  const probeAndHealMedia = useCallback(async (): Promise<'ready' | 'partial' | 'blocked' | 'unavailable'> => {
    setMediaStatus('checking')
    setMediaMessage(null)

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAudioOn(false)
      setVideoOn(false)
      setMediaStatus('unavailable')
      setMediaMessage('Camera & microphone API is blocked on this non-HTTPS address. Enable it in browser flags or confirm to join in listen-only mode.')
      return 'unavailable'
    }

    // Stop previous tracks cleanly before re-probing
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop())
      localStreamRef.current = null
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      localStreamRef.current = stream
      setAudioOn(true)
      setVideoOn(true)
      setMediaStatus('ready')
      setAskJoinConfirm(false)
      if (lobbyVideoRef.current) {
        lobbyVideoRef.current.srcObject = stream
        lobbyVideoRef.current.play().catch(() => {})
      }
      return 'ready'
    } catch (err: any) {
      // Try audio-only fallback
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true })
        localStreamRef.current = audioStream
        setAudioOn(true)
        setVideoOn(false)
        setMediaStatus('partial')
        setMediaMessage('Camera not recognized or blocked — microphone is ready.')
        return 'partial'
      } catch {
        // Try video-only fallback
        try {
          const videoStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          localStreamRef.current = videoStream
          setAudioOn(false)
          setVideoOn(true)
          setMediaStatus('partial')
          setMediaMessage('Microphone not recognized or blocked — camera is ready.')
          if (lobbyVideoRef.current) {
            lobbyVideoRef.current.srcObject = videoStream
            lobbyVideoRef.current.play().catch(() => {})
          }
          return 'partial'
        } catch (finalErr: any) {
          setAudioOn(false)
          setVideoOn(false)
          const isDenied = finalErr?.name === 'NotAllowedError' || finalErr?.name === 'PermissionDeniedError' || err?.name === 'NotAllowedError'
          const status = isDenied ? 'blocked' : 'unavailable'
          setMediaStatus(status)
          setMediaMessage(
            isDenied
              ? 'Camera & microphone permission was denied. Please allow access in your browser address bar and click Retry.'
              : 'No camera or microphone was recognized on this device.'
          )
          return status
        }
      }
    }
  }, [])

  useEffect(() => {
    const isClosed = meeting?.status === 'ended' || meeting?.status === 'cancelled'
    if (!joined && meeting && !isClosed) {
      probeAndHealMedia()
    }
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      const onDeviceChange = () => {
        if (!joined && meeting && !isClosed) {
          probeAndHealMedia()
        }
      }
      navigator.mediaDevices.addEventListener('devicechange', onDeviceChange)
      return () => navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange)
    }
  }, [joined, meeting, probeAndHealMedia])

  const cleanupCall = useCallback(() => {
    pcsRef.current.forEach(pc => pc.close())
    pcsRef.current.clear()
    remoteStreamsRef.current.clear()
    iceQueueRef.current.clear()

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop())
      localStreamRef.current = null
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop())
      screenStreamRef.current = null
    }
    if (socketRef.current) {
      socketRef.current.emit('meet:leave', { meetingId: id })
      socketRef.current.disconnect()
      socketRef.current = null
    }
    setPeers([])
  }, [id])

  useEffect(() => {
    return () => {
      cleanupCall()
    }
  }, [cleanupCall])

  const createPeerConnection = useCallback((remoteSocketId: string, peerMeta: Partial<RemotePeer>, socket: Socket) => {
    if (pcsRef.current.has(remoteSocketId)) {
      return pcsRef.current.get(remoteSocketId)!
    }

    const pc = new RTCPeerConnection(ICE_SERVERS)
    pcsRef.current.set(remoteSocketId, pc)

    // Add local audio/video tracks or recvonly transceivers if device has no local media
    const activeStream = localStreamRef.current
    const hasAudioTrack = Boolean(activeStream && activeStream.getAudioTracks().length > 0)
    const hasCamTrack = Boolean(activeStream && activeStream.getVideoTracks().length > 0)
    const hasScreenTrack = Boolean(screenOnRef.current && screenStreamRef.current && screenStreamRef.current.getVideoTracks().length > 0)

    if (activeStream && hasAudioTrack) {
      activeStream.getAudioTracks().forEach(track => pc.addTrack(track, activeStream))
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' })
    }

    if (hasScreenTrack && screenStreamRef.current) {
      const screenTrack = screenStreamRef.current.getVideoTracks()[0]
      pc.addTrack(screenTrack, screenStreamRef.current)
    } else if (activeStream && hasCamTrack) {
      activeStream.getVideoTracks().forEach(track => pc.addTrack(track, activeStream))
    } else {
      pc.addTransceiver('video', { direction: 'recvonly' })
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        socket.emit('meet:ice-candidate', {
          targetSocketId: remoteSocketId,
          candidate: e.candidate,
        })
      }
    }

    pc.ontrack = (e) => {
      let combined = remoteStreamsRef.current.get(remoteSocketId)
      if (!combined) {
        combined = new MediaStream()
        remoteStreamsRef.current.set(remoteSocketId, combined)
      }
      if (e.track && !combined.getTracks().some(t => t.id === e.track.id)) {
        combined.addTrack(e.track)
      }
      // Clone MediaStream reference so React useEffect always updates with new tracks
      const freshStream = new MediaStream(combined.getTracks())

      setPeers(prev => {
        const exists = prev.some(p => p.socketId === remoteSocketId)
        if (exists) {
          return prev.map(p => p.socketId === remoteSocketId ? { ...p, stream: freshStream } : p)
        }
        return [
          ...prev,
          {
            socketId: remoteSocketId,
            userId: peerMeta.userId || '',
            name: peerMeta.name || 'Participant',
            role: peerMeta.role,
            audio: peerMeta.audio ?? true,
            video: peerMeta.video ?? true,
            screen: peerMeta.screen ?? false,
            stream: freshStream,
          },
        ]
      })
    }

    return pc
  }, [])

  const startCall = async (forceWithoutMedia = false) => {
    if (!token || !user) return

    // If cam & mic are not ready and user hasn't confirmed yet, self-heal once and ask permission
    if (!forceWithoutMedia && mediaStatus !== 'ready') {
      const rechecked = await probeAndHealMedia()
      if (rechecked !== 'ready') {
        setAskJoinConfirm(true)
        return
      }
    }

    const stream = localStreamRef.current
    if (stream) {
      stream.getAudioTracks().forEach(t => { t.enabled = audioOnRef.current })
      stream.getVideoTracks().forEach(t => { t.enabled = videoOnRef.current })
    }

    const rawSocketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000'
    const socketUrl = typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
      ? rawSocketUrl.replace('localhost', window.location.hostname).replace('127.0.0.1', window.location.hostname)
      : rawSocketUrl

    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    socket.on('connect', () => {
      socket.emit('meet:join', {
        meetingId: id,
        name: user.full_name,
        role: user.role,
        audio: audioOnRef.current,
        video: videoOnRef.current,
        screen: screenOnRef.current,
      })
    })

    socket.on('meet:existing-peers', async ({ peers: existing }: { peers: RemotePeer[] }) => {
      setPeers(existing.map(p => ({ ...p })))
      for (const peer of existing) {
        const pc = createPeerConnection(peer.socketId, peer, socket)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socket.emit('meet:offer', {
          targetSocketId: peer.socketId,
          offer,
          name: user.full_name,
          role: user.role,
        })
      }
    })

    socket.on('meet:peer-joined', (peer: RemotePeer) => {
      setPeers(prev => prev.some(p => p.socketId === peer.socketId) ? prev : [...prev, peer])
      toast.info(`${peer.name} joined the meeting`)
    })

    const flushIceQueue = async (socketId: string, pc: RTCPeerConnection) => {
      const queued = iceQueueRef.current.get(socketId)
      if (!queued?.length) return
      iceQueueRef.current.delete(socketId)
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand))
        } catch (err) {
          console.error('Queued ICE error:', err)
        }
      }
    }

    socket.on('meet:offer', async ({ fromSocketId, fromUserId, name, role, offer }) => {
      const pc = createPeerConnection(fromSocketId, { userId: fromUserId, name, role }, socket)
      await pc.setRemoteDescription(new RTCSessionDescription(offer))
      await flushIceQueue(fromSocketId, pc)
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      socket.emit('meet:answer', { targetSocketId: fromSocketId, answer })
    })

    socket.on('meet:answer', async ({ fromSocketId, answer }) => {
      const pc = pcsRef.current.get(fromSocketId)
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(answer))
        await flushIceQueue(fromSocketId, pc)
      }
    })

    socket.on('meet:ice-candidate', async ({ fromSocketId, candidate }) => {
      if (!candidate) return
      const pc = pcsRef.current.get(fromSocketId)
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate))
        } catch (err) {
          console.error('ICE candidate error:', err)
        }
      } else {
        const list = iceQueueRef.current.get(fromSocketId) || []
        list.push(candidate)
        iceQueueRef.current.set(fromSocketId, list)
      }
    })

    socket.on('meet:media-state', ({ socketId, audio, video, screen }) => {
      setPeers(prev => prev.map(p => p.socketId === socketId ? { ...p, audio, video, screen } : p))
    })

    socket.on('meet:peer-left', ({ socketId }) => {
      const pc = pcsRef.current.get(socketId)
      if (pc) {
        pc.close()
        pcsRef.current.delete(socketId)
      }
      remoteStreamsRef.current.delete(socketId)
      iceQueueRef.current.delete(socketId)
      setPeers(prev => prev.filter(p => p.socketId !== socketId))
    })

    socket.on('meet:chat', (msg) => {
      setChatMessages(prev => [...prev, msg])
    })

    socket.on('meet:ended', () => {
      toast.info('Host ended and archived this meeting')
      cleanupCall()
      setJoined(false)
      qc.invalidateQueries({ queryKey: ['meeting', id] })
      qc.invalidateQueries({ queryKey: ['meetings'] })
      if (meeting?.project_id) {
        qc.invalidateQueries({ queryKey: ['project-meetings', meeting.project_id] })
      }
    })

    setJoined(true)
    if (user.role !== 'client' && meeting?.status === 'scheduled') {
      statusMutation.mutate('live')
    }
  }

  const renegotiatePeersWithNewTrack = async (kind: 'audio' | 'video', newTrack: MediaStreamTrack, stream: MediaStream) => {
    const socket = socketRef.current
    for (const [remoteSocketId, pc] of pcsRef.current.entries()) {
      const sender = pc.getSenders().find(s => s.track?.kind === kind)
      if (sender) {
        await sender.replaceTrack(newTrack)
      } else {
        pc.addTrack(newTrack, stream)
        if (socket) {
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          socket.emit('meet:offer', {
            targetSocketId: remoteSocketId,
            offer,
            name: user?.full_name,
            role: user?.role,
          })
        }
      }
    }
  }

  const toggleAudio = async () => {
    const next = !audioOn
    if (next && (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0)) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true })
        const track = s.getAudioTracks()[0]
        if (!localStreamRef.current) localStreamRef.current = new MediaStream()
        localStreamRef.current.addTrack(track)
        await renegotiatePeersWithNewTrack('audio', track, localStreamRef.current)
        toast.success('Microphone connected!')
      } catch {
        toast.error('Microphone not recognized or permission denied')
        return
      }
    }
    setAudioOn(next)
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = next })
    socketRef.current?.emit('meet:media-state', {
      meetingId: id,
      audio: next,
      video: videoOn,
      screen: screenOn,
    })
  }

  const toggleVideo = async () => {
    const next = !videoOn
    if (next && (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0)) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true })
        const track = s.getVideoTracks()[0]
        if (!localStreamRef.current) localStreamRef.current = new MediaStream()
        localStreamRef.current.addTrack(track)
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current
          localVideoRef.current.play().catch(() => {})
        }
        await renegotiatePeersWithNewTrack('video', track, localStreamRef.current)
        toast.success('Camera connected!')
      } catch {
        toast.error('Camera not recognized or permission denied')
        return
      }
    }
    setVideoOn(next)
    localStreamRef.current?.getVideoTracks().forEach(t => { t.enabled = next })
    socketRef.current?.emit('meet:media-state', {
      meetingId: id,
      audio: audioOn,
      video: next,
      screen: screenOn,
    })
  }

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop())
      screenStreamRef.current = null
    }
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null
    pcsRef.current.forEach(pc => {
      const videoSender = pc.getSenders().find(s => s.track?.kind === 'video')
      if (videoSender && camTrack) {
        videoSender.replaceTrack(camTrack)
      }
    })
    setScreenOn(false)
    socketRef.current?.emit('meet:media-state', {
      meetingId: id,
      audio: audioOnRef.current,
      video: videoOnRef.current,
      screen: false,
    })
  }, [id])

  const toggleScreenShare = async () => {
    if (screenOn) {
      await stopScreenShare()
      return
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      screenStreamRef.current = screenStream
      const screenTrack = screenStream.getVideoTracks()[0]

      pcsRef.current.forEach(pc => {
        const videoSender = pc.getSenders().find(s => s.track?.kind === 'video')
        if (videoSender) {
          videoSender.replaceTrack(screenTrack)
        } else {
          pc.addTrack(screenTrack, screenStream)
        }
      })

      screenTrack.onended = () => {
        stopScreenShare()
      }

      setScreenOn(true)
      socketRef.current?.emit('meet:media-state', {
        meetingId: id,
        audio: audioOn,
        video: videoOn,
        screen: true,
      })
    } catch {
      toast.error('Screen sharing was cancelled or blocked')
    }
  }

  const handleLeave = async (endForAll = false) => {
    cleanupCall()
    if (endForAll && user?.role !== 'client') {
      try {
        await statusMutation.mutateAsync('ended')
        toast.success('Meeting ended and archived')
      } catch {
        toast.error('Failed to end meeting')
      }
    }
    setJoined(false)
    if (meeting?.project_id) {
      router.push(`/dashboard/projects/${meeting.project_id}`)
    } else {
      router.push('/dashboard')
    }
  }

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatInput.trim() || !socketRef.current) return
    socketRef.current.emit('meet:chat', {
      meetingId: id,
      message: chatInput.trim(),
      senderName: user?.full_name || 'Participant',
    })
    setChatInput('')
  }

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    toast.success('Meeting link copied!')
    setTimeout(() => setCopied(false), 2000)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[70vh] text-muted-foreground text-sm font-medium">
        Loading meeting room...
      </div>
    )
  }

  if (!meeting) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4">
        <p className="text-lg font-bold text-foreground">Meeting not found</p>
        <Button variant="outline" onClick={() => router.back()}>Go Back</Button>
      </div>
    )
  }

  if (meeting.status === 'ended' || meeting.status === 'cancelled') {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4 bg-card border border-border rounded-2xl p-8 my-8">
        <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mx-auto text-muted-foreground">
          <PhoneOff className="w-7 h-7" />
        </div>
        <Badge variant="secondary" className="font-semibold">{meeting.meet_label}</Badge>
        <h2 className="text-xl font-bold text-foreground">Meeting Ended & Archived</h2>
        <p className="text-sm text-muted-foreground">
          "{meeting.title}" has been ended by the host and archived. It cannot be opened again.
        </p>
        <Button
          variant="outline"
          onClick={() => router.push(meeting.project_id ? `/dashboard/projects/${meeting.project_id}` : '/dashboard')}
        >
          Back to Workspace
        </Button>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* Top Bar */}
      <div className="bg-card border border-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="outline" size="icon-sm" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-indigo-600/12 text-indigo-700 dark:text-indigo-300 border-indigo-600/25 font-bold">
                {meeting.meet_label}
              </Badge>
              {meeting.recurrence && meeting.recurrence !== 'none' && (
                <Badge variant="outline" className="text-[11px] capitalize flex items-center gap-1">
                  <Repeat className="w-3 h-3" /> {meeting.recurrence}
                </Badge>
              )}
              <Badge variant={meeting.status === 'live' ? 'success' : 'secondary'} className="capitalize">
                {meeting.status}
              </Badge>
            </div>
            <h1 className="text-lg font-bold text-foreground truncate mt-1">{meeting.title}</h1>
            {meeting.project?.name && (
              <p className="text-xs text-muted-foreground">Project: {meeting.project.name}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={copyLink} className="gap-1.5">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </Button>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted text-xs font-semibold text-foreground">
            <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            {joined ? peers.length + 1 : peers.length}
          </div>
        </div>
      </div>

      {!joined ? (
        /* Pre-join Lobby */
        <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 max-w-xl mx-auto text-center space-y-5 my-6">
          <div className="space-y-2">
            <Badge className="bg-indigo-600/12 text-indigo-700 dark:text-indigo-300 border-indigo-600/25 font-bold">
              {meeting.meet_label}
            </Badge>
            <h2 className="text-2xl font-bold text-foreground">{meeting.title}</h2>
            <p className="text-sm text-muted-foreground">
              Scheduled for {new Date(meeting.scheduled_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ({meeting.duration_minutes || 30} mins)
            </p>
            {meeting.description && (
              <p className="text-sm text-foreground/80 bg-muted/50 rounded-xl p-3 mt-2">{meeting.description}</p>
            )}
          </div>

          {/* Live Camera Preview */}
          <div className="relative rounded-2xl bg-slate-900 border border-border overflow-hidden aspect-video flex items-center justify-center">
            <video
              ref={lobbyVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${videoOn && (mediaStatus === 'ready' || mediaStatus === 'partial') ? 'block' : 'hidden'}`}
            />
            {(!videoOn || mediaStatus === 'blocked' || mediaStatus === 'unavailable' || mediaStatus === 'checking') && (
              <div className="flex flex-col items-center gap-2 p-4">
                <div className="w-14 h-14 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xl font-bold">
                  {user?.full_name?.charAt(0)?.toUpperCase() || 'Y'}
                </div>
                <span className="text-xs font-semibold text-white/80">
                  {mediaStatus === 'checking' ? 'Checking camera & microphone...' : 'Camera preview off'}
                </span>
              </div>
            )}
          </div>

          {/* Self-Healing Device & Permission Status */}
          {mediaStatus === 'ready' ? (
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Camera & microphone recognized and ready</span>
            </div>
          ) : mediaStatus !== 'checking' && (
            <div className="text-left rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{mediaMessage || 'Camera or microphone not recognized.'}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => probeAndHealMedia()}
                className="w-full gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Allow & Retry Camera / Mic
              </Button>
            </div>
          )}

          <div className="flex items-center justify-center gap-3">
            <Button
              type="button"
              variant={audioOn ? 'outline' : 'destructive'}
              onClick={() => setAudioOn(v => !v)}
              className="gap-2"
            >
              {audioOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              {audioOn ? 'Mic On' : 'Mic Off'}
            </Button>
            <Button
              type="button"
              variant={videoOn ? 'outline' : 'destructive'}
              onClick={() => setVideoOn(v => !v)}
              className="gap-2"
            >
              {videoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {videoOn ? 'Camera On' : 'Camera Off'}
            </Button>
          </div>

          {askJoinConfirm ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-3 text-left">
              <p className="text-xs font-semibold text-foreground">
                Camera or microphone is not recognized or permission was not granted. Do you want to start the meet without them, or retry permission?
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => probeAndHealMedia()}
                  className="flex-1 gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Request Permission
                </Button>
                <Button
                  type="button"
                  onClick={() => startCall(true)}
                  className="flex-1 font-semibold"
                >
                  Start Meet Anyway
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => startCall(false)} size="lg" className="w-full font-semibold gap-2">
              <Video className="w-5 h-5" /> Join Meeting Now
            </Button>
          )}
        </div>
      ) : (
        /* Active Call Grid + Controls */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <div className={`${chatOpen ? 'lg:col-span-3' : 'lg:col-span-4'} space-y-4`}>
            <div className={`grid gap-4 ${peers.length === 0 ? 'grid-cols-1 max-w-3xl mx-auto' : 'grid-cols-1 md:grid-cols-2'}`}>
              {/* Local Video Tile */}
              <div className="relative rounded-2xl bg-slate-900 border border-border overflow-hidden aspect-video flex items-center justify-center">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${(videoOn || screenOn) ? 'block' : 'hidden'}`}
                />
                {!videoOn && !screenOn && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-16 h-16 rounded-full bg-indigo-600 flex items-center justify-center text-white text-2xl font-bold">
                      {user?.full_name?.charAt(0)?.toUpperCase() || 'Y'}
                    </div>
                    <span className="text-sm font-semibold text-white">You ({user?.full_name})</span>
                  </div>
                )}

                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-2 bg-black/70 text-white px-3 py-1 rounded-lg text-xs font-semibold">
                    <span>You ({user?.full_name})</span>
                    {screenOn && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                        Sharing Screen
                      </span>
                    )}
                  </div>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${audioOn ? 'bg-black/70 text-white' : 'bg-rose-600 text-white'}`}>
                    {audioOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  </span>
                </div>
              </div>

              {/* Remote Peer Tiles */}
              {peers.map(peer => (
                <RemoteVideoTile key={peer.socketId} peer={peer} />
              ))}
            </div>

            {/* Control Dock */}
            <div className="bg-card border border-border rounded-2xl p-3 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant={audioOn ? 'outline' : 'destructive'}
                onClick={toggleAudio}
                className="gap-2"
              >
                {audioOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                {audioOn ? 'Mute' : 'Unmute'}
              </Button>

              <Button
                variant={videoOn ? 'outline' : 'destructive'}
                onClick={toggleVideo}
                className="gap-2"
              >
                {videoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                {videoOn ? 'Stop Video' : 'Start Video'}
              </Button>

              <Button
                variant={screenOn ? 'default' : 'outline'}
                onClick={toggleScreenShare}
                className="gap-2"
              >
                {screenOn ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
                {screenOn ? 'Stop Share' : 'Share Screen'}
              </Button>

              <Button
                variant={chatOpen ? 'default' : 'outline'}
                onClick={() => setChatOpen(v => !v)}
                className="gap-2"
              >
                <MessageSquare className="w-4 h-4" /> Chat
              </Button>

              <Button variant="destructive" onClick={() => handleLeave(false)} className="gap-2">
                <PhoneOff className="w-4 h-4" /> Leave
              </Button>

              {user?.role !== 'client' && (
                <Button variant="destructive" onClick={() => handleLeave(true)} className="gap-2">
                  End Meet
                </Button>
              )}
            </div>
          </div>

          {/* In-Meeting Chat Panel */}
          {chatOpen && (
            <div className="bg-card border border-border rounded-2xl flex flex-col h-[460px] overflow-hidden">
              <div className="px-4 py-3 border-b border-border font-bold text-sm text-foreground flex items-center justify-between">
                <span>Meeting Chat</span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">No messages yet</p>
                ) : chatMessages.map(m => (
                  <div key={m.id} className="bg-muted/50 border border-border rounded-xl p-2.5 text-xs">
                    <div className="font-bold text-foreground">{m.senderName}</div>
                    <div className="text-foreground/90 mt-0.5">{m.message}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={sendChat} className="p-2.5 border-t border-border flex gap-2">
                <Input
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 h-9 text-xs"
                />
                <Button type="submit" size="icon-sm">
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
