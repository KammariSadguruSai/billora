'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/lib/api'
import { 
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend 
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { 
  TrendingUp, TrendingDown, BarChart3, PieChart as PieIcon, 
  Calendar, Users, DollarSign, Activity, CheckCircle2, Clock, Sparkles 
} from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { motion } from 'framer-motion'

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899']

function MetricCard({ label, value, sub, trend, icon: Icon, color }: any) {
  return (
    <motion.div whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 350, damping: 25 }}>
      <Card className="relative overflow-hidden bg-card border border-border/80 shadow-2xs hover:shadow-xl hover:border-indigo-500/30 transition-all duration-300 rounded-2xl">
        <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${color}`} />
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider">{label}</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Icon className="w-4 h-4" />
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-foreground font-mono tracking-tight">{value}</span>
            {trend !== undefined && (
              <Badge variant="outline" className={`px-2 py-0.5 text-[11px] font-mono font-extrabold rounded-full flex items-center gap-1 ${
                trend >= 0 
                  ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' 
                  : 'border-rose-500/30 text-rose-600 dark:text-rose-400 bg-rose-500/10'
              }`}>
                {trend >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {trend >= 0 ? `+${trend}%` : `${trend}%`}
              </Badge>
            )}
          </div>

          {sub && <p className="text-xs text-muted-foreground font-semibold mt-1.5">{sub}</p>}
        </CardContent>
      </Card>
    </motion.div>
  )
}

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState('year')
  const { data: revenue, isLoading: revLoading } = useQuery({ queryKey: ['analytics-revenue'], queryFn: () => analyticsApi.revenue() as any })
  const { data: projects, isLoading: projLoading } = useQuery({ queryKey: ['analytics-projects'], queryFn: () => analyticsApi.projects() as any })
  const { data: team, isLoading: teamLoading } = useQuery({ queryKey: ['analytics-team'], queryFn: () => analyticsApi.team() as any })

  const isLoading = revLoading || projLoading || teamLoading
  const monthly = revenue?.monthly || []
  const totalRevenue = revenue?.total || 0
  const statusData = projects?.statusGroups ? Object.entries(projects.statusGroups).map(([k, v]) => ({ 
    name: k.charAt(0).toUpperCase() + k.slice(1).replace('_', ' '), 
    value: v as number 
  })) : []

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border/80 p-6 rounded-2xl shadow-2xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Analytics & Insights</h1>
            <p className="text-xs text-muted-foreground font-semibold mt-0.5">Real-time revenue metrics, project velocity, and team performance</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-muted/60 border border-border/80 p-1 rounded-xl shrink-0">
          {['month', 'quarter', 'year'].map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-3 py-1.5 text-xs font-bold capitalize rounded-lg transition-all cursor-pointer ${
                timeRange === range
                  ? 'bg-card text-foreground shadow-2xs font-extrabold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {range === 'year' ? `Year ${revenue?.year || '2026'}` : range}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPI Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard 
            label="Total Billing Revenue" 
            value={`₹${(totalRevenue >= 100000 ? (totalRevenue / 100000).toFixed(1) + 'L' : (totalRevenue / 1000).toFixed(0) + 'K')}`} 
            sub="Collected from verified invoices"
            trend={12.4} 
            icon={DollarSign}
            color="from-indigo-500 to-purple-500"
          />
          <MetricCard 
            label="Avg Project Completion" 
            value={`${Math.round(projects?.avgProgress || 0)}%`} 
            sub="Work progress across active projects"
            trend={4.8} 
            icon={CheckCircle2}
            color="from-emerald-500 to-teal-400"
          />
          <MetricCard 
            label="Task Resolution Rate" 
            value={`${Math.round(projects?.taskCompletion || 0)}%`} 
            sub="Completed vs total workspace tasks"
            trend={8.2} 
            icon={Activity}
            color="from-amber-500 to-orange-400"
          />
          <MetricCard 
            label="Team Hours Logged" 
            value={`${team?.teamData?.reduce((s: number, t: any) => s + t.totalHours, 0)?.toFixed(0) || 0}h`} 
            sub="Tracked across workspace tasks"
            trend={3.1} 
            icon={Clock}
            color="from-purple-500 to-pink-500"
          />
        </div>
      )}

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Performance Chart */}
        <Card className="bg-card border border-border/80 shadow-2xs rounded-2xl lg:col-span-2 overflow-hidden">
          <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-500" /> Financial Revenue Growth
            </CardTitle>
            <Badge variant="outline" className="text-xs font-mono font-bold border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              {revenue?.year || '2026'}
            </Badge>
          </CardHeader>
          <CardContent className="pt-6">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={monthly} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={1} />
                    <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.8} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
                <XAxis dataKey="month" stroke="#94a3b8" tick={{ fontSize: 11, fontWeight: 700 }} axisLine={false} tickLine={false} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11, fontWeight: 700 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${v >= 1000 ? v/1000 + 'K' : v}`} />
                <Tooltip 
                  formatter={(v: any) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Revenue']} 
                  contentStyle={{ 
                    background: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))', 
                    borderRadius: '16px', 
                    boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
                    padding: '12px 16px'
                  }} 
                  labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 800, marginBottom: '4px' }} 
                />
                <Bar dataKey="revenue" fill="url(#revenueBarGrad)" radius={[8, 8, 0, 0]} maxBarSize={45} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Project Status Donut Chart */}
        <Card className="bg-card border border-border/80 shadow-2xs rounded-2xl overflow-hidden flex flex-col justify-between">
          <CardHeader className="pb-4 border-b border-border/60">
            <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-purple-500" /> Project Status Distribution
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6 flex flex-col items-center justify-center">
            {statusData.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground text-xs font-semibold">No status data available</div>
            ) : (
              <>
                <div className="relative w-full h-[220px] flex items-center justify-center">
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie 
                        data={statusData} 
                        cx="50%" 
                        cy="50%" 
                        innerRadius={60} 
                        outerRadius={85} 
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} cornerRadius={6} />)}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ 
                          background: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))', 
                          borderRadius: '14px', 
                          boxShadow: '0 10px 25px rgba(0,0,0,0.1)' 
                        }} 
                        labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 700 }} 
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-extrabold text-foreground font-mono">
                      {statusData.reduce((a, b) => a + b.value, 0)}
                    </span>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Projects</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 w-full pt-4 border-t border-border/50 mt-2">
                  {statusData.map((item, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="truncate">{item.name}: <strong className="text-foreground">{item.value}</strong></span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Team Productivity Leaderboard */}
      <Card className="bg-card border border-border/80 shadow-2xs rounded-2xl overflow-hidden">
        <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between">
          <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" /> Team Member Productivity & Hours Logged
          </CardTitle>
          <Badge variant="outline" className="text-xs font-mono font-bold border-border/80">
            {(team?.teamData || []).length} Members
          </Badge>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoading ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (team?.teamData || []).length === 0 ? (
            <p className="text-center py-8 text-muted-foreground/60 text-xs font-semibold">No team productivity data logged yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(team?.teamData || []).map((member: any, i: number) => {
                const name = member.user?.full_name || 'Team Member'
                const hours = Number(member.totalHours || 0)
                const maxHours = Math.max(...(team?.teamData || []).map((t: any) => Number(t.totalHours || 1)))
                const progressPct = Math.min(100, Math.round((hours / (maxHours || 1)) * 100))

                return (
                  <motion.div key={i} whileHover={{ scale: 1.01 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
                    <div className="p-4 rounded-xl border border-border/60 bg-muted/20 hover:border-indigo-500/30 hover:shadow-md transition-all duration-300 space-y-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="w-10 h-10 border border-indigo-500/20 shrink-0">
                          <AvatarImage src={member.user?.avatar_url} />
                          <AvatarFallback className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs">
                            {name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-foreground truncate">{name}</h4>
                          <p className="text-[11px] text-muted-foreground font-medium truncate">{member.user?.role?.toUpperCase() || 'MEMBER'}</p>
                        </div>
                        <Badge variant="outline" className="font-mono text-xs font-extrabold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 shrink-0">
                          {hours.toFixed(1)}h
                        </Badge>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold text-muted-foreground">
                          <span>Output Ratio</span>
                          <span className="font-mono">{progressPct}%</span>
                        </div>
                        <Progress value={progressPct} className="h-1.5 bg-muted/80" />
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
