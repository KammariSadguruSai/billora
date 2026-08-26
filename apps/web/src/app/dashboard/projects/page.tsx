'use client'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { motion } from 'framer-motion'
import { projectsApi } from '@/lib/api'
import { Plus, Search, Filter, Grid3X3, List, MoreVertical, Calendar, Users, BarChart3, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { useAuthStore } from '@/lib/store'
import Link from 'next/link'
import { useForm } from 'react-hook-form'

const STATUS_COLORS: Record<string, string> = {
  planning: 'border-yellow-500/20 text-yellow-600 dark:text-yellow-400 bg-yellow-500/10',
  active: 'border-emerald-500/20 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
  on_hold: 'border-orange-500/20 text-orange-600 dark:text-orange-400 bg-orange-500/10',
  completed: 'border-indigo-500/20 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
  cancelled: 'border-rose-500/20 text-rose-600 dark:text-rose-400 bg-rose-500/10',
}

function DeleteProjectDialog({ project, onDelete }: { project: any, onDelete?: () => void }) {
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()

  const { mutate, isPending } = useMutation({
    mutationFn: () => projectsApi.delete(project.id) as any,
    onSuccess: () => {
      toast.success('Project deleted successfully!')
      qc.invalidateQueries({ queryKey: ['projects'] })
      setOpen(false)
      if (onDelete) onDelete()
    },
    onError: (err: any) => toast.error(err?.error || 'Failed to delete project'),
  })

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={
        <button 
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} 
          className="p-1.5 rounded-lg text-muted-foreground/60 hover:text-rose-600 hover:bg-rose-500/10 dark:hover:bg-rose-500/20 transition-colors cursor-pointer" 
          title="Delete Project"
        />
      }>
        <Trash2 className="w-4 h-4 text-rose-500" />
      </AlertDialogTrigger>
      <AlertDialogContent onClick={(e) => e.stopPropagation()} className="glass bg-card border border-border/80 max-w-md rounded-2xl p-6 shadow-2xl text-foreground">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-foreground font-extrabold text-lg">Delete Project</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground text-sm font-medium">
            Are you sure you want to delete <span className="font-bold text-foreground">"{project.name}"</span>? This will archive the project and hide it from all views.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-4 flex gap-2 justify-end">
          <AlertDialogCancel className="rounded-xl border border-border/80 text-foreground font-semibold px-4">Cancel</AlertDialogCancel>
          <AlertDialogAction 
            onClick={(e) => { e.preventDefault(); mutate(); }} 
            disabled={isPending}
            className="bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl px-4 border-0 shadow-md"
          >
            {isPending ? 'Deleting...' : 'Delete Project'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ProjectCard({ project }: { project: any }) {
  const { user } = useAuthStore()
  const is100Percent = Number(project.progress || 0) >= 100
  const statusKey = (is100Percent && project.status !== 'cancelled') ? 'completed' : project.status

  return (
    <motion.div whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 350, damping: 25 }}>
      <Link href={`/dashboard/projects/${project.id}`}>
        <div className="group relative p-6 rounded-2xl border border-border/80 bg-card hover:border-indigo-500/40 hover:shadow-xl hover:shadow-indigo-500/5 transition-all duration-300 shadow-2xs cursor-pointer overflow-hidden">
          {/* Subtle top indicator line */}
          <div className={`absolute top-0 left-0 right-0 h-1 ${
            statusKey === 'active' ? 'bg-gradient-to-r from-emerald-500 to-teal-400' :
            statusKey === 'completed' ? 'bg-gradient-to-r from-indigo-500 to-purple-500' :
            statusKey === 'on_hold' ? 'bg-gradient-to-r from-amber-500 to-orange-400' :
            'bg-gradient-to-r from-yellow-400 to-amber-500'
          }`} />

          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-base text-foreground group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">{project.name}</h3>
                {project.client && (
                  <p className="text-xs text-muted-foreground font-semibold line-clamp-1">Client: <span className="text-foreground font-bold">{project.client.name}</span></p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant="outline" className={`text-[10px] font-extrabold px-2.5 py-0.5 border uppercase rounded-full ${STATUS_COLORS[statusKey] || ''}`}>
                {statusKey?.replace('_', ' ')}
              </Badge>
              {['admin', 'manager'].includes(user?.role || '') && (
                <DeleteProjectDialog project={project} />
              )}
            </div>
          </div>

          <p className="text-xs text-muted-foreground font-medium mb-5 line-clamp-2 leading-relaxed">{project.description || 'No project description provided.'}</p>
          
          <div className="space-y-2 mb-4 bg-muted/30 p-3 rounded-xl border border-border/50">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-bold">
              <span>Overall Progress</span>
              <span className="font-mono font-extrabold text-foreground">{project.progress || 0}%</span>
            </div>
            <Progress value={project.progress || 0} className="h-2 bg-muted/80" />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border/60 text-xs font-semibold text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-indigo-500" />
              <span>{project.project_members?.length || 0} members</span>
            </div>
            {project.end_date && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                <span>{new Date(project.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
              </div>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

function CreateProjectDialog({ onSuccess, isClient = false }: { onSuccess: () => void, isClient?: boolean }) {
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()
  const { register, handleSubmit, reset } = useForm()

  const { mutate, isPending } = useMutation({
    mutationFn: (data: any) => projectsApi.create({ ...data, status: isClient ? 'planning' : data.status }) as any,
    onSuccess: () => {
      toast.success(isClient ? 'Project request submitted!' : 'Project created!')
      qc.invalidateQueries({ queryKey: ['projects'] })
      setOpen(false)
      reset()
      onSuccess()
    },
    onError: (err: any) => toast.error(err?.error || 'Failed to create project'),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="gradient-brand border-0 text-white font-bold gap-2 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 transition-all duration-300 px-4 h-10" />}>
        <Plus className="w-4 h-4 text-white" /> {isClient ? 'Request Project' : 'New Project'}
      </DialogTrigger>
      <DialogContent className="glass border-slate-950/[0.06] dark:border-white/10 bg-white dark:bg-card max-w-lg shadow-2xl rounded-2xl p-6">
        <DialogHeader><DialogTitle className="text-foreground font-extrabold tracking-tight text-xl">{isClient ? 'Request New Project' : 'Create New Project'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit((d) => mutate(d))} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Project Name *</label>
            <Input {...register('name', { required: true })} placeholder={isClient ? "E-commerce Website" : "My Awesome Project"} className="bg-card text-foreground" />
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Requirements & Description</label>
            <textarea {...register('description')} placeholder="Please describe your requirements..." rows={3}
              className="w-full rounded-xl bg-card border border-border/80 text-sm px-3.5 py-2.5 text-foreground placeholder-muted-foreground/50 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/25 font-medium" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Priority</label>
              <select {...register('priority')} className="w-full rounded-xl bg-card border border-border/80 text-sm px-3.5 py-2.5 text-foreground font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            {!isClient && (
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Status</label>
                <select {...register('status')} className="w-full rounded-xl bg-card border border-border/80 text-sm px-3.5 py-2.5 text-foreground font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer">
                  <option value="planning">Planning</option>
                  <option value="active">Active</option>
                </select>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Expected Start</label>
              <Input {...register('start_date')} type="date" className="bg-card text-foreground" />
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Expected Delivery</label>
              <Input {...register('end_date')} type="date" className="bg-card text-foreground" />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Expected Budget (₹)</label>
            <Input {...register('budget')} type="number" placeholder="50000" className="bg-card text-foreground font-mono" />
          </div>
          <Button type="submit" disabled={isPending} className="w-full h-11 gradient-brand border-0 text-white font-bold rounded-xl shadow-md text-sm mt-2">
            {isPending ? 'Submitting...' : (isClient ? 'Submit Request' : 'Create Project')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function ProjectsPage() {
  const { user } = useAuthStore()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [view, setView] = useState<'grid' | 'list'>('grid')

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list({ limit: 200 }) as any,
  })

  const rawProjects = data?.data || []

  const getEffectiveStatus = (p: any) => (Number(p.progress || 0) >= 100 && p.status !== 'cancelled') ? 'completed' : p.status

  const filteredProjects = rawProjects.filter((p: any) => {
    const effStatus = getEffectiveStatus(p)
    if (status && effStatus !== status) return false
    if (search) {
      const q = search.toLowerCase()
      const matchName = p.name?.toLowerCase().includes(q)
      const matchDesc = p.description?.toLowerCase().includes(q)
      const matchClient = p.client?.name?.toLowerCase().includes(q)
      if (!matchName && !matchDesc && !matchClient) return false
    }
    return true
  }).sort((a: any, b: any) => {
    const statusOrder: Record<string, number> = {
      active: 1,
      on_hold: 2,
      completed: 3,
      planning: 4,
      cancelled: 5,
    }
    const orderA = statusOrder[getEffectiveStatus(a)] || 99
    const orderB = statusOrder[getEffectiveStatus(b)] || 99
    if (orderA !== orderB) return orderA - orderB
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  })

  const approvedProjects = filteredProjects.filter((p: any) => getEffectiveStatus(p) !== 'planning')
  const requestProjects = filteredProjects.filter((p: any) => getEffectiveStatus(p) === 'planning')

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <Tabs defaultValue="approved" className="w-full space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border/80 p-5 rounded-2xl shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-foreground tracking-tight">Workspaces & Projects</h1>
              <p className="text-xs text-muted-foreground font-semibold mt-0.5">{filteredProjects.length} visible of {rawProjects.length} total projects</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Top Tabs */}
            <TabsList className="bg-muted/60 border border-border/80 p-1 rounded-xl">
              <TabsTrigger value="approved" className="gap-2 px-3 py-1.5 text-xs font-bold">
                <span>Approved</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20 font-mono">
                  {approvedProjects.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="requests" className="gap-2 px-3 py-1.5 text-xs font-bold">
                <span>Requests</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                  requestProjects.length > 0
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 animate-pulse font-extrabold'
                    : 'bg-muted text-muted-foreground border border-border/40'
                }`}>
                  {requestProjects.length}
                </span>
              </TabsTrigger>
            </TabsList>

            {/* Action Button */}
            {user?.role === 'client' ? (
              <CreateProjectDialog onSuccess={refetch} isClient={true} />
            ) : (
              ['admin', 'manager'].includes(user?.role || '') && <CreateProjectDialog onSuccess={refetch} isClient={false} />
            )}
          </div>
        </div>

        {/* Search & Filtering Bar */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Search projects by name, description, or client..." 
              value={search} 
              onChange={e => setSearch(e.target.value)} 
              className="pl-10 h-10 bg-card border-border/80 text-foreground rounded-xl shadow-2xs focus:ring-indigo-500/25 font-medium" 
            />
          </div>
          <div className="flex gap-2">
            <select 
              value={status} 
              onChange={e => setStatus(e.target.value)} 
              className="h-10 rounded-xl bg-card border border-border/80 text-xs px-3.5 py-2 text-foreground font-bold shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer min-w-[140px]"
            >
              <option value="">All Statuses</option>
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
            <div className="flex border border-border/80 rounded-xl overflow-hidden bg-card shadow-2xs h-10">
              <button onClick={() => setView('grid')} className={`px-3 transition-colors cursor-pointer ${view === 'grid' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold' : 'text-muted-foreground hover:text-foreground'}`}><Grid3X3 className="w-4 h-4" /></button>
              <button onClick={() => setView('list')} className={`px-3 transition-colors cursor-pointer ${view === 'list' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold' : 'text-muted-foreground hover:text-foreground'}`}><List className="w-4 h-4" /></button>
            </div>
          </div>
        </div>

        {/* Projects Content Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
          </div>
        ) : (
          <>
            <TabsContent value="approved" className="mt-0">
              {approvedProjects.length === 0 ? (
                <div className="text-center py-20 bg-card border border-border/80 rounded-2xl p-8 shadow-2xs">
                  <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30 text-indigo-500" />
                  <h3 className="text-lg font-bold text-foreground">No approved projects found</h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">Try clearing your search query or status filter to see all projects.</p>
                </div>
              ) : (
                <div className={view === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5' : 'space-y-3'}>
                  {approvedProjects.map((p: any, i: number) => (
                    <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                      <ProjectCard project={p} />
                    </motion.div>
                  ))}
                </div>
              )}
            </TabsContent>
            
            <TabsContent value="requests" className="mt-0">
              {requestProjects.length === 0 ? (
                <div className="text-center py-20 bg-card border border-border/80 rounded-2xl p-8 shadow-2xs">
                  <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30 text-amber-500" />
                  <h3 className="text-lg font-bold text-foreground">No pending project requests</h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">Newly submitted client project requests awaiting manager review will show up here.</p>
                </div>
              ) : (
                <div className={view === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5' : 'space-y-3'}>
                  {requestProjects.map((p: any, i: number) => (
                    <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                      <ProjectCard project={p} />
                    </motion.div>
                  ))}
                </div>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
