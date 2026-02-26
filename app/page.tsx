'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, cronToHuman, triggerScheduleNow } from '@/lib/scheduler'
import type { Schedule } from '@/lib/scheduler'
import { FiGrid, FiUsers, FiInbox, FiSettings, FiPlus, FiSend, FiRefreshCw, FiTrash2, FiX, FiCheck, FiClock, FiMail, FiChevronRight, FiEdit2, FiPlay, FiPause, FiAlertCircle, FiActivity, FiTarget, FiSearch, FiLoader, FiChevronDown, FiZap } from 'react-icons/fi'

// ============================================================
// CONSTANTS
// ============================================================

const OUTREACH_AGENT_ID = '69a019789f922f4da1a06b83'
const EMAIL_SENDER_AGENT_ID = '69a019a68b888baee3576cb3'
const FOLLOW_UP_AGENT_ID = '69a019a79f922f4da1a06b89'
const SCHEDULE_ID_INITIAL = '69a019ad25d4d77f732e4c0f'

// ============================================================
// TYPES
// ============================================================

interface Lead {
  id: string
  name: string
  email: string
  company: string
  industry: string
  notes: string
  status: 'new' | 'contacted' | 'followed_up' | 'responded'
  createdAt: string
  lastActionAt: string
  followUpCount: number
  maxFollowUps: number
}

interface Draft {
  id: string
  leadId: string
  type: 'outreach' | 'follow_up'
  subjectLine: string
  emailBody: string
  researchSummary: string
  personalizationNotes: string
  keyTalkingPoints: string
  status: 'pending' | 'approved' | 'sent' | 'discarded'
  createdAt: string
}

interface Settings {
  followUpDays: number
  maxFollowUps: number
  emailSignature: string
}

interface ActivityEntry {
  id: string
  leadId: string
  type: 'outreach_generated' | 'outreach_sent' | 'follow_up_generated' | 'follow_up_sent' | 'response_received'
  details: string
  timestamp: string
}

type Screen = 'dashboard' | 'review' | 'lead_detail' | 'settings'

// ============================================================
// HELPERS
// ============================================================

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}

function getField(result: any, field: string): string {
  if (!result) return ''
  if (typeof result[field] === 'string') return result[field]
  if (result?.result && typeof result.result[field] === 'string') return result.result[field]
  if (field === 'email_body' && typeof result?.text === 'string') return result.text
  return ''
}

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string }> = {
  new: { label: 'New', bg: 'bg-amber-100', text: 'text-amber-800' },
  contacted: { label: 'Contacted', bg: 'bg-blue-100', text: 'text-blue-800' },
  followed_up: { label: 'Followed Up', bg: 'bg-purple-100', text: 'text-purple-800' },
  responded: { label: 'Responded', bg: 'bg-emerald-100', text: 'text-emerald-800' },
}

const SAMPLE_LEADS: Lead[] = [
  { id: 'sample-1', name: 'Sarah Chen', email: 'sarah.chen@innovatech.com', company: 'InnovaTech Solutions', industry: 'SaaS', notes: 'Met at TechCrunch Disrupt. Interested in AI automation.', status: 'new', createdAt: new Date(Date.now() - 86400000 * 2).toISOString(), lastActionAt: new Date(Date.now() - 86400000 * 2).toISOString(), followUpCount: 0, maxFollowUps: 3 },
  { id: 'sample-2', name: 'Marcus Rivera', email: 'marcus.r@finedge.io', company: 'FinEdge Capital', industry: 'FinTech', notes: 'LinkedIn connection. Looking for workflow automation.', status: 'contacted', createdAt: new Date(Date.now() - 86400000 * 5).toISOString(), lastActionAt: new Date(Date.now() - 86400000 * 3).toISOString(), followUpCount: 0, maxFollowUps: 3 },
  { id: 'sample-3', name: 'Emily Watkins', email: 'ewatkins@greenleaf.co', company: 'GreenLeaf Organics', industry: 'E-Commerce', notes: 'Referral from David. Needs outreach automation.', status: 'followed_up', createdAt: new Date(Date.now() - 86400000 * 10).toISOString(), lastActionAt: new Date(Date.now() - 86400000 * 1).toISOString(), followUpCount: 2, maxFollowUps: 3 },
  { id: 'sample-4', name: 'James Okafor', email: 'james@nebulahealth.com', company: 'Nebula Health', industry: 'Healthcare', notes: 'Conference lead. Very engaged in demo.', status: 'responded', createdAt: new Date(Date.now() - 86400000 * 14).toISOString(), lastActionAt: new Date(Date.now() - 86400000 * 0.5).toISOString(), followUpCount: 1, maxFollowUps: 3 },
  { id: 'sample-5', name: 'Priya Sharma', email: 'priya@quantumai.dev', company: 'Quantum AI Labs', industry: 'AI/ML', notes: 'Warm intro from VC. Evaluating multiple vendors.', status: 'new', createdAt: new Date(Date.now() - 86400000 * 1).toISOString(), lastActionAt: new Date(Date.now() - 86400000 * 1).toISOString(), followUpCount: 0, maxFollowUps: 3 },
]

const SAMPLE_DRAFTS: Draft[] = [
  { id: 'sample-draft-1', leadId: 'sample-1', type: 'outreach', subjectLine: 'Transforming InnovaTech with AI-Powered Automation', emailBody: 'Hi Sarah,\n\nIt was great meeting you at TechCrunch Disrupt. Your vision for InnovaTech Solutions really resonated with me, especially your insights on leveraging AI to streamline SaaS operations.\n\nI wanted to follow up on our conversation about automation. We have been helping companies like yours reduce manual workflows by up to 60% while improving accuracy.\n\nWould you be open to a 15-minute call next week to explore how we could help InnovaTech achieve similar results?\n\nBest regards', researchSummary: 'InnovaTech Solutions is a Series B SaaS company focused on enterprise workflow management. Recently raised $25M and expanding into AI-driven features.', personalizationNotes: 'Met at TechCrunch Disrupt. Sarah is the VP of Engineering. Company is actively investing in AI capabilities.', keyTalkingPoints: '- AI automation for SaaS operations\n- 60% reduction in manual workflows\n- Enterprise-grade security and compliance', status: 'pending', createdAt: new Date(Date.now() - 3600000).toISOString() },
  { id: 'sample-draft-2', leadId: 'sample-2', type: 'follow_up', subjectLine: 'Re: Workflow Automation for FinEdge Capital', emailBody: 'Hi Marcus,\n\nI wanted to circle back on my previous email about workflow automation solutions for FinEdge Capital.\n\nI noticed your team recently published a case study on operational efficiency - impressive results! I believe we could help amplify those gains with our automated pipeline management.\n\nWould a quick demo be helpful? I can show you exactly how other FinTech companies are using our platform.\n\nBest,', researchSummary: 'FinEdge Capital is a growing FinTech firm specializing in algorithmic trading and portfolio management. Strong focus on operational efficiency.', personalizationNotes: 'Marcus connected on LinkedIn. Previous outreach sent 3 days ago with no response yet.', keyTalkingPoints: '- FinTech-specific workflow automation\n- Compliance-ready solutions\n- Referenced their recent case study', status: 'pending', createdAt: new Date(Date.now() - 1800000).toISOString() },
]

const SAMPLE_ACTIVITIES: ActivityEntry[] = [
  { id: 'sa-1', leadId: 'sample-4', type: 'response_received', details: 'James replied expressing interest in a product demo next Thursday.', timestamp: new Date(Date.now() - 86400000 * 0.5).toISOString() },
  { id: 'sa-2', leadId: 'sample-3', type: 'follow_up_sent', details: 'Second follow-up email sent to Emily at GreenLeaf Organics.', timestamp: new Date(Date.now() - 86400000 * 1).toISOString() },
  { id: 'sa-3', leadId: 'sample-2', type: 'outreach_sent', details: 'Initial outreach email sent to Marcus at FinEdge Capital.', timestamp: new Date(Date.now() - 86400000 * 3).toISOString() },
  { id: 'sa-4', leadId: 'sample-1', type: 'outreach_generated', details: 'AI-generated outreach draft created for Sarah Chen at InnovaTech.', timestamp: new Date(Date.now() - 3600000).toISOString() },
  { id: 'sa-5', leadId: 'sample-3', type: 'follow_up_generated', details: 'Follow-up draft generated for Emily Watkins.', timestamp: new Date(Date.now() - 86400000 * 2).toISOString() },
]

// ============================================================
// MARKDOWN RENDERER
// ============================================================

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ============================================================
// LOCAL STORAGE
// ============================================================

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const stored = localStorage.getItem(key)
    if (stored) return JSON.parse(stored)
  } catch { /* ignore */ }
  return fallback
}

function saveToStorage<T>(key: string, data: T) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch { /* ignore */ }
}

// ============================================================
// ERROR BOUNDARY
// ============================================================

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ============================================================
// SUB-COMPONENTS
// ============================================================

function StatusBadge({ status }: { status: string }) {
  const config = STATUS_CONFIG[status] || { label: status, bg: 'bg-gray-100', text: 'text-gray-800' }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
      {config.label}
    </span>
  )
}

function ActivityIcon({ type }: { type: string }) {
  switch (type) {
    case 'outreach_generated': return <FiEdit2 className="w-3.5 h-3.5 text-amber-600" />
    case 'outreach_sent': return <FiSend className="w-3.5 h-3.5 text-blue-600" />
    case 'follow_up_generated': return <FiRefreshCw className="w-3.5 h-3.5 text-purple-600" />
    case 'follow_up_sent': return <FiMail className="w-3.5 h-3.5 text-indigo-600" />
    case 'response_received': return <FiCheck className="w-3.5 h-3.5 text-emerald-600" />
    default: return <FiActivity className="w-3.5 h-3.5 text-muted-foreground" />
  }
}

function InlineBanner({ type, message, onDismiss }: { type: 'success' | 'error' | 'info'; message: string; onDismiss?: () => void }) {
  const colors = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    error: 'bg-red-50 border-red-200 text-red-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
  }
  return (
    <div className={`flex items-center justify-between px-4 py-2.5 rounded-lg border ${colors[type]} text-sm`}>
      <div className="flex items-center gap-2">
        {type === 'success' && <FiCheck className="w-4 h-4 flex-shrink-0" />}
        {type === 'error' && <FiAlertCircle className="w-4 h-4 flex-shrink-0" />}
        {type === 'info' && <FiActivity className="w-4 h-4 flex-shrink-0" />}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button onClick={onDismiss} className="ml-2 flex-shrink-0 hover:opacity-70">
          <FiX className="w-4 h-4" />
        </button>
      )}
    </div>
  )
}

function Spinner({ size = 'w-4 h-4' }: { size?: string }) {
  return <FiLoader className={`${size} animate-spin`} />
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function Page() {
  // ---- Screen ----
  const [screen, setScreen] = useState<Screen>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // ---- Data ----
  const [leads, setLeads] = useState<Lead[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [settings, setSettings] = useState<Settings>({ followUpDays: 3, maxFollowUps: 3, emailSignature: '' })

  // ---- Sample Data Toggle ----
  const [showSample, setShowSample] = useState(false)

  // ---- UI State ----
  const [showAddLeadModal, setShowAddLeadModal] = useState(false)
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [industryFilter, setIndustryFilter] = useState<string>('all')

  // ---- Loading / Messages ----
  const [loadingAction, setLoadingAction] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)

  // ---- Schedule ----
  const [scheduleId, setScheduleId] = useState(SCHEDULE_ID_INITIAL)
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)

  // ---- Add Lead Form ----
  const [newLead, setNewLead] = useState({ name: '', email: '', company: '', industry: '', notes: '' })

  // ---- Draft Edit ----
  const [editSubject, setEditSubject] = useState('')
  const [editBody, setEditBody] = useState('')

  // ---- Hydration ----
  const [mounted, setMounted] = useState(false)

  // Load from localStorage on mount
  useEffect(() => {
    setMounted(true)
    setLeads(loadFromStorage<Lead[]>('leadflow_leads', []))
    setDrafts(loadFromStorage<Draft[]>('leadflow_drafts', []))
    setActivities(loadFromStorage<ActivityEntry[]>('leadflow_activities', []))
    setSettings(loadFromStorage<Settings>('leadflow_settings', { followUpDays: 3, maxFollowUps: 3, emailSignature: '' }))
    const storedScheduleId = loadFromStorage<string>('leadflow_schedule_id', SCHEDULE_ID_INITIAL)
    setScheduleId(storedScheduleId)
  }, [])

  // Persist to localStorage on changes
  useEffect(() => { if (mounted) saveToStorage('leadflow_leads', leads) }, [leads, mounted])
  useEffect(() => { if (mounted) saveToStorage('leadflow_drafts', drafts) }, [drafts, mounted])
  useEffect(() => { if (mounted) saveToStorage('leadflow_activities', activities) }, [activities, mounted])
  useEffect(() => { if (mounted) saveToStorage('leadflow_settings', settings) }, [settings, mounted])
  useEffect(() => { if (mounted) saveToStorage('leadflow_schedule_id', scheduleId) }, [scheduleId, mounted])

  // Load schedule data
  const loadSchedule = useCallback(async () => {
    setScheduleLoading(true)
    try {
      const result = await listSchedules()
      if (result.success && Array.isArray(result.schedules)) {
        const found = result.schedules.find(s => s.id === scheduleId)
        if (found) {
          setScheduleData(found)
        } else if (result.schedules.length > 0) {
          // Schedule ID might have changed after updateScheduleMessage
          const followUpSchedule = result.schedules.find(s => s.agent_id === FOLLOW_UP_AGENT_ID)
          if (followUpSchedule) {
            setScheduleData(followUpSchedule)
            setScheduleId(followUpSchedule.id)
          }
        }
      }
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }, [scheduleId])

  useEffect(() => {
    if (mounted) loadSchedule()
  }, [mounted, loadSchedule])

  // ---- Effective Data (with sample toggle) ----
  const effectiveLeads = showSample ? [...SAMPLE_LEADS, ...leads] : leads
  const effectiveDrafts = showSample ? [...SAMPLE_DRAFTS, ...drafts] : drafts
  const effectiveActivities = showSample ? [...SAMPLE_ACTIVITIES, ...activities] : activities

  // ---- Computed ----
  const pendingDrafts = effectiveDrafts.filter(d => d.status === 'pending')
  const selectedLead = selectedLeadId ? effectiveLeads.find(l => l.id === selectedLeadId) : null
  const selectedDraft = selectedDraftId ? effectiveDrafts.find(d => d.id === selectedDraftId) : null

  const filteredLeads = effectiveLeads.filter(l => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false
    if (industryFilter !== 'all' && l.industry !== industryFilter) return false
    return true
  })

  const industries = Array.from(new Set(effectiveLeads.map(l => l.industry).filter(Boolean)))

  const stats = {
    total: effectiveLeads.length,
    new: effectiveLeads.filter(l => l.status === 'new').length,
    contacted: effectiveLeads.filter(l => l.status === 'contacted').length,
    followedUp: effectiveLeads.filter(l => l.status === 'followed_up').length,
    responded: effectiveLeads.filter(l => l.status === 'responded').length,
  }

  // When selecting a draft, populate edit fields
  useEffect(() => {
    if (selectedDraft) {
      setEditSubject(selectedDraft.subjectLine)
      setEditBody(selectedDraft.emailBody)
    }
  }, [selectedDraftId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- ACTIONS ----

  const addLead = () => {
    if (!newLead.name || !newLead.email) {
      setBanner({ type: 'error', message: 'Name and email are required.' })
      return
    }
    const lead: Lead = {
      id: generateId(),
      name: newLead.name,
      email: newLead.email,
      company: newLead.company,
      industry: newLead.industry,
      notes: newLead.notes,
      status: 'new',
      createdAt: new Date().toISOString(),
      lastActionAt: new Date().toISOString(),
      followUpCount: 0,
      maxFollowUps: settings.maxFollowUps,
    }
    setLeads(prev => [lead, ...prev])
    setNewLead({ name: '', email: '', company: '', industry: '', notes: '' })
    setShowAddLeadModal(false)
    setBanner({ type: 'success', message: `Lead "${lead.name}" added successfully.` })
  }

  const generateOutreach = async (lead: Lead) => {
    setLoadingAction(`outreach-${lead.id}`)
    setActiveAgentId(OUTREACH_AGENT_ID)
    setBanner({ type: 'info', message: `Researching and drafting outreach for ${lead.name}...` })

    const message = `Research and draft a personalized outreach email for the following lead:
Name: ${lead.name}
Email: ${lead.email}
Company: ${lead.company}
Industry: ${lead.industry}
Notes: ${lead.notes || 'None'}

Please research the company and industry, then draft a compelling outreach email.`

    try {
      const result = await callAIAgent(message, OUTREACH_AGENT_ID)
      if (result.success) {
        const data = result?.response?.result
        const draft: Draft = {
          id: generateId(),
          leadId: lead.id,
          type: 'outreach',
          subjectLine: getField(data, 'subject_line') || `Outreach to ${lead.name}`,
          emailBody: getField(data, 'email_body') || '',
          researchSummary: getField(data, 'research_summary') || '',
          personalizationNotes: getField(data, 'personalization_notes') || '',
          keyTalkingPoints: getField(data, 'key_talking_points') || '',
          status: 'pending',
          createdAt: new Date().toISOString(),
        }
        setDrafts(prev => [draft, ...prev])
        const activity: ActivityEntry = {
          id: generateId(),
          leadId: lead.id,
          type: 'outreach_generated',
          details: `AI-generated outreach draft created for ${lead.name} at ${lead.company}.`,
          timestamp: new Date().toISOString(),
        }
        setActivities(prev => [activity, ...prev])
        setBanner({ type: 'success', message: `Outreach draft created for ${lead.name}. Review it in the Review Queue.` })
      } else {
        setBanner({ type: 'error', message: result?.error || 'Failed to generate outreach. Please try again.' })
      }
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Network error generating outreach.' })
    }
    setLoadingAction(null)
    setActiveAgentId(null)
  }

  const sendEmail = async (draft: Draft) => {
    const lead = effectiveLeads.find(l => l.id === draft.leadId)
    if (!lead) {
      setBanner({ type: 'error', message: 'Lead not found for this draft.' })
      return
    }

    setLoadingAction(`send-${draft.id}`)
    setActiveAgentId(EMAIL_SENDER_AGENT_ID)
    setBanner({ type: 'info', message: `Sending email to ${lead.email}...` })

    const message = `Send an email with the following details:
To: ${lead.email}
Subject: ${editSubject || draft.subjectLine}
Body: ${editBody || draft.emailBody}

${settings.emailSignature ? `Signature: ${settings.emailSignature}` : ''}`

    try {
      const result = await callAIAgent(message, EMAIL_SENDER_AGENT_ID)
      if (result.success) {
        const data = result?.response?.result
        // Update draft status
        setDrafts(prev => prev.map(d => d.id === draft.id ? { ...d, status: 'sent' as const, subjectLine: editSubject || d.subjectLine, emailBody: editBody || d.emailBody } : d))
        // Update lead status
        const newStatus = draft.type === 'outreach' ? 'contacted' : 'followed_up'
        setLeads(prev => prev.map(l => l.id === lead.id ? {
          ...l,
          status: newStatus as Lead['status'],
          lastActionAt: new Date().toISOString(),
          followUpCount: draft.type === 'follow_up' ? l.followUpCount + 1 : l.followUpCount,
        } : l))
        const activity: ActivityEntry = {
          id: generateId(),
          leadId: lead.id,
          type: draft.type === 'outreach' ? 'outreach_sent' : 'follow_up_sent',
          details: `Email sent to ${lead.email}. Subject: ${editSubject || draft.subjectLine}. Status: ${getField(data, 'status') || 'sent'}. ${getField(data, 'message') || ''}`,
          timestamp: new Date().toISOString(),
        }
        setActivities(prev => [activity, ...prev])
        setSelectedDraftId(null)
        setBanner({ type: 'success', message: `Email sent successfully to ${lead.email}.` })
      } else {
        setBanner({ type: 'error', message: result?.error || 'Failed to send email. Please try again.' })
      }
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Network error sending email.' })
    }
    setLoadingAction(null)
    setActiveAgentId(null)
  }

  const regenerateDraft = async (draft: Draft) => {
    const lead = effectiveLeads.find(l => l.id === draft.leadId)
    if (!lead) {
      setBanner({ type: 'error', message: 'Lead not found for this draft.' })
      return
    }
    // Discard old, generate new
    setDrafts(prev => prev.map(d => d.id === draft.id ? { ...d, status: 'discarded' as const } : d))
    setSelectedDraftId(null)
    await generateOutreach(lead)
  }

  const discardDraft = (draftId: string) => {
    setDrafts(prev => prev.map(d => d.id === draftId ? { ...d, status: 'discarded' as const } : d))
    if (selectedDraftId === draftId) setSelectedDraftId(null)
    setBanner({ type: 'info', message: 'Draft discarded.' })
  }

  const triggerFollowUpCheck = async () => {
    const leadsToCheck = effectiveLeads.filter(l => l.status === 'contacted' && l.followUpCount < settings.maxFollowUps)
    if (leadsToCheck.length === 0) {
      setBanner({ type: 'info', message: 'No leads currently require follow-up.' })
      return
    }

    setLoadingAction('follow-up-check')
    setActiveAgentId(FOLLOW_UP_AGENT_ID)
    setBanner({ type: 'info', message: 'Checking for leads needing follow-up...' })

    const leadsInfo = leadsToCheck.map(l => `${l.name} (${l.email}) - Last contacted: ${l.lastActionAt}, Follow-ups sent: ${l.followUpCount}`).join('\n')

    const message = `Check for leads that haven't responded within ${settings.followUpDays} days and draft follow-up emails.

Leads to check:
${leadsInfo}

Follow-up rules:
- Wait ${settings.followUpDays} days before first follow-up
- Maximum ${settings.maxFollowUps} follow-ups per lead
- Each follow-up should add new value and reference previous outreach`

    try {
      const result = await callAIAgent(message, FOLLOW_UP_AGENT_ID)
      if (result.success) {
        const data = result?.response?.result
        const summary = getField(data, 'summary') || ''
        const followUpDraftsText = getField(data, 'follow_up_drafts') || ''
        const leadsChecked = getField(data, 'leads_checked') || ''
        const followUpsNeeded = getField(data, 'follow_ups_needed') || ''

        // Create an activity for follow-up check
        const activity: ActivityEntry = {
          id: generateId(),
          leadId: '',
          type: 'follow_up_generated',
          details: `Follow-up check completed. Leads checked: ${leadsChecked}. Follow-ups needed: ${followUpsNeeded}. ${summary}`,
          timestamp: new Date().toISOString(),
        }
        setActivities(prev => [activity, ...prev])

        // If there are draft texts, create draft entries
        if (followUpDraftsText) {
          leadsToCheck.forEach(lead => {
            const draft: Draft = {
              id: generateId(),
              leadId: lead.id,
              type: 'follow_up',
              subjectLine: `Follow-up: Re: ${lead.company}`,
              emailBody: followUpDraftsText,
              researchSummary: '',
              personalizationNotes: '',
              keyTalkingPoints: '',
              status: 'pending',
              createdAt: new Date().toISOString(),
            }
            setDrafts(prev => [draft, ...prev])
          })
        }

        setBanner({ type: 'success', message: `Follow-up check complete. ${followUpsNeeded || '0'} follow-ups needed.` })
      } else {
        setBanner({ type: 'error', message: result?.error || 'Follow-up check failed.' })
      }
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Network error during follow-up check.' })
    }
    setLoadingAction(null)
    setActiveAgentId(null)
  }

  const handleToggleSchedule = async () => {
    if (!scheduleData) return
    setScheduleLoading(true)
    try {
      if (scheduleData.is_active) {
        await pauseSchedule(scheduleId)
      } else {
        await resumeSchedule(scheduleId)
      }
      await loadSchedule()
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }

  const handleTriggerNow = async () => {
    setScheduleLoading(true)
    setBanner({ type: 'info', message: 'Triggering follow-up check manually...' })
    try {
      const result = await triggerScheduleNow(scheduleId)
      if (result.success) {
        setBanner({ type: 'success', message: 'Follow-up reminder triggered successfully.' })
      } else {
        setBanner({ type: 'error', message: result?.error || 'Failed to trigger schedule.' })
      }
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }

  // ---- Time formatting ----
  const formatDate = (iso: string) => {
    if (!iso) return ''
    try {
      const d = new Date(iso)
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    } catch { return iso }
  }

  const formatDateTime = (iso: string) => {
    if (!iso) return ''
    try {
      const d = new Date(iso)
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    } catch { return iso }
  }

  const timeAgo = (iso: string) => {
    if (!iso) return ''
    try {
      const diff = Date.now() - new Date(iso).getTime()
      const mins = Math.floor(diff / 60000)
      if (mins < 60) return `${mins}m ago`
      const hrs = Math.floor(mins / 60)
      if (hrs < 24) return `${hrs}h ago`
      const days = Math.floor(hrs / 24)
      return `${days}d ago`
    } catch { return '' }
  }

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Spinner size="w-8 h-8" />
      </div>
    )
  }

  // ============================================================
  // RENDER: SIDEBAR
  // ============================================================

  const navItems: { id: Screen; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <FiGrid className="w-5 h-5" /> },
    { id: 'review', label: 'Review Queue', icon: <FiInbox className="w-5 h-5" />, badge: pendingDrafts.length > 0 ? pendingDrafts.length : undefined },
    { id: 'settings', label: 'Settings', icon: <FiSettings className="w-5 h-5" /> },
  ]

  // ============================================================
  // RENDER: ADD LEAD MODAL
  // ============================================================

  function renderAddLeadModal() {
    if (!showAddLeadModal) return null
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowAddLeadModal(false)}>
        <div className="bg-card rounded-xl shadow-2xl max-w-md w-full p-6 border border-border/30" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-foreground">Add New Lead</h2>
            <button onClick={() => setShowAddLeadModal(false)} className="p-1 rounded-md hover:bg-secondary transition-colors"><FiX className="w-5 h-5" /></button>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Name *</label>
              <input type="text" value={newLead.name} onChange={e => setNewLead(prev => ({ ...prev, name: e.target.value }))} placeholder="e.g. Sarah Chen" className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Email *</label>
              <input type="email" value={newLead.email} onChange={e => setNewLead(prev => ({ ...prev, email: e.target.value }))} placeholder="e.g. sarah@company.com" className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Company</label>
              <input type="text" value={newLead.company} onChange={e => setNewLead(prev => ({ ...prev, company: e.target.value }))} placeholder="e.g. InnovaTech Solutions" className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Industry</label>
              <input type="text" value={newLead.industry} onChange={e => setNewLead(prev => ({ ...prev, industry: e.target.value }))} placeholder="e.g. SaaS, FinTech, Healthcare" className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Notes</label>
              <textarea value={newLead.notes} onChange={e => setNewLead(prev => ({ ...prev, notes: e.target.value }))} placeholder="Context about this lead..." rows={3} className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
            </div>
          </div>
          <div className="flex gap-3 mt-6">
            <button onClick={() => setShowAddLeadModal(false)} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:bg-secondary transition-colors">Cancel</button>
            <button onClick={addLead} className="flex-1 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">Add Lead</button>
          </div>
        </div>
      </div>
    )
  }

  // ============================================================
  // RENDER: DASHBOARD
  // ============================================================

  function renderDashboard() {
    const kanbanColumns: { status: Lead['status']; label: string; color: string }[] = [
      { status: 'new', label: 'New', color: 'border-t-amber-500' },
      { status: 'contacted', label: 'Contacted', color: 'border-t-blue-500' },
      { status: 'followed_up', label: 'Followed Up', color: 'border-t-purple-500' },
      { status: 'responded', label: 'Responded', color: 'border-t-emerald-500' },
    ]

    return (
      <div className="space-y-6">
        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Leads', value: stats.total, icon: <FiUsers className="w-5 h-5" />, color: 'text-foreground' },
            { label: 'Pending Outreach', value: stats.new, icon: <FiTarget className="w-5 h-5" />, color: 'text-amber-600' },
            { label: 'Awaiting Response', value: stats.contacted, icon: <FiClock className="w-5 h-5" />, color: 'text-blue-600' },
            { label: 'Responded', value: stats.responded, icon: <FiCheck className="w-5 h-5" />, color: 'text-emerald-600' },
          ].map(stat => (
            <div key={stat.label} className="bg-card rounded-xl p-5 border border-border/30 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className={`${stat.color}`}>{stat.icon}</span>
                <span className="text-2xl font-bold text-foreground font-serif">{stat.value}</span>
              </div>
              <p className="text-xs text-muted-foreground font-sans">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => setShowAddLeadModal(true)} className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity shadow-sm">
            <FiPlus className="w-4 h-4" /> Add Lead
          </button>
          <button onClick={triggerFollowUpCheck} disabled={loadingAction === 'follow-up-check'} className="inline-flex items-center gap-2 px-4 py-2.5 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50">
            {loadingAction === 'follow-up-check' ? <Spinner /> : <FiRefreshCw className="w-4 h-4" />} Check Follow-Ups
          </button>
          <div className="flex-1" />
          {/* Filters */}
          <div className="flex items-center gap-2">
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 border border-input rounded-lg bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-ring">
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="followed_up">Followed Up</option>
              <option value="responded">Responded</option>
            </select>
            {industries.length > 0 && (
              <select value={industryFilter} onChange={e => setIndustryFilter(e.target.value)} className="px-3 py-2 border border-input rounded-lg bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="all">All Industries</option>
                {industries.map(ind => <option key={ind} value={ind}>{ind}</option>)}
              </select>
            )}
          </div>
        </div>

        {/* Kanban Pipeline */}
        {effectiveLeads.length === 0 ? (
          <div className="bg-card rounded-xl p-12 border border-border/30 text-center shadow-sm">
            <FiUsers className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2 font-serif">Add your first lead to get started</h3>
            <p className="text-sm text-muted-foreground mb-6 font-sans">Click the button below to add a lead and generate AI-powered outreach.</p>
            <button onClick={() => setShowAddLeadModal(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity">
              <FiPlus className="w-4 h-4" /> Add Lead
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {kanbanColumns.map(col => {
              const columnLeads = filteredLeads.filter(l => l.status === col.status)
              return (
                <div key={col.status} className={`bg-card/50 rounded-xl border border-border/20 overflow-hidden ${col.color} border-t-2`}>
                  <div className="px-4 py-3 flex items-center justify-between border-b border-border/10">
                    <h3 className="text-sm font-semibold text-foreground font-sans">{col.label}</h3>
                    <span className="text-xs text-muted-foreground bg-secondary rounded-full px-2 py-0.5">{columnLeads.length}</span>
                  </div>
                  <div className="p-3 space-y-2.5 min-h-[120px] max-h-[480px] overflow-y-auto">
                    {columnLeads.length === 0 && (
                      <p className="text-xs text-muted-foreground text-center py-6 font-sans">No leads</p>
                    )}
                    {columnLeads.map(lead => (
                      <div key={lead.id} className="bg-card rounded-lg p-3.5 border border-border/20 shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => { setSelectedLeadId(lead.id); setScreen('lead_detail') }}>
                        <div className="flex items-start justify-between mb-1.5">
                          <p className="text-sm font-semibold text-foreground truncate flex-1">{lead.name}</p>
                          <StatusBadge status={lead.status} />
                        </div>
                        <p className="text-xs text-muted-foreground truncate font-sans">{lead.company}</p>
                        {lead.industry && <p className="text-xs text-muted-foreground/70 font-sans mt-0.5">{lead.industry}</p>}
                        <div className="flex items-center justify-between mt-2.5">
                          <span className="text-xs text-muted-foreground font-sans">{timeAgo(lead.lastActionAt)}</span>
                          {lead.status === 'new' && (
                            <button onClick={e => { e.stopPropagation(); generateOutreach(lead) }} disabled={loadingAction === `outreach-${lead.id}`} className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary rounded text-xs font-medium hover:bg-primary/20 transition-colors disabled:opacity-50">
                              {loadingAction === `outreach-${lead.id}` ? <Spinner /> : <FiZap className="w-3 h-3" />}
                              <span className="font-sans">Outreach</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Recent Activity */}
        {effectiveActivities.length > 0 && (
          <div className="bg-card rounded-xl border border-border/30 shadow-sm">
            <div className="px-5 py-4 border-b border-border/10">
              <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiActivity className="w-4 h-4" /> Recent Activity</h3>
            </div>
            <div className="divide-y divide-border/10 max-h-[300px] overflow-y-auto">
              {effectiveActivities.slice(0, 10).map(act => {
                const actLead = effectiveLeads.find(l => l.id === act.leadId)
                return (
                  <div key={act.id} className="px-5 py-3 flex items-start gap-3">
                    <div className="mt-0.5"><ActivityIcon type={act.type} /></div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground font-sans">{act.details}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 font-sans">{formatDateTime(act.timestamp)}{actLead ? ` - ${actLead.name}` : ''}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    )
  }

  // ============================================================
  // RENDER: REVIEW QUEUE
  // ============================================================

  function renderReviewQueue() {
    return (
      <div className="flex gap-5 h-[calc(100vh-120px)]">
        {/* Left: Draft list */}
        <div className="w-72 lg:w-80 flex-shrink-0 bg-card rounded-xl border border-border/30 shadow-sm flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border/10">
            <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2">
              <FiInbox className="w-4 h-4" /> Pending Drafts
              {pendingDrafts.length > 0 && <span className="bg-primary text-primary-foreground text-xs rounded-full px-2 py-0.5">{pendingDrafts.length}</span>}
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-border/10">
            {pendingDrafts.length === 0 ? (
              <div className="p-6 text-center">
                <FiInbox className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground font-sans">No pending drafts.</p>
                <p className="text-xs text-muted-foreground mt-1 font-sans">Generate outreach from the Dashboard to see drafts here.</p>
              </div>
            ) : (
              pendingDrafts.map(draft => {
                const draftLead = effectiveLeads.find(l => l.id === draft.leadId)
                const isSelected = selectedDraftId === draft.id
                return (
                  <button key={draft.id} onClick={() => setSelectedDraftId(draft.id)} className={`w-full text-left px-4 py-3.5 hover:bg-secondary/50 transition-colors ${isSelected ? 'bg-secondary' : ''}`}>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-semibold text-foreground truncate">{draftLead?.name || 'Unknown Lead'}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-sans ${draft.type === 'outreach' ? 'bg-amber-100 text-amber-700' : 'bg-purple-100 text-purple-700'}`}>
                        {draft.type === 'outreach' ? 'Outreach' : 'Follow-Up'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate font-sans">{draft.subjectLine}</p>
                    <p className="text-xs text-muted-foreground/60 mt-1 font-sans">{timeAgo(draft.createdAt)}</p>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right: Draft details */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selectedDraft || selectedDraft.status !== 'pending' ? (
            <div className="flex-1 flex items-center justify-center bg-card rounded-xl border border-border/30 shadow-sm">
              <div className="text-center p-8">
                <FiMail className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground font-sans">Select a draft from the list to review and send.</p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex gap-4 overflow-hidden">
              {/* Email Editor */}
              <div className="flex-1 bg-card rounded-xl border border-border/30 shadow-sm flex flex-col overflow-hidden">
                <div className="px-5 py-4 border-b border-border/10">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground font-sans">Email Draft</h3>
                    <div className="flex items-center gap-2">
                      <button onClick={() => discardDraft(selectedDraft.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors font-sans">
                        <FiTrash2 className="w-3.5 h-3.5" /> Discard
                      </button>
                      <button onClick={() => regenerateDraft(selectedDraft)} disabled={loadingAction === `outreach-${selectedDraft.leadId}`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-xs font-medium hover:bg-secondary transition-colors font-sans disabled:opacity-50">
                        {loadingAction === `outreach-${selectedDraft.leadId}` ? <Spinner /> : <FiRefreshCw className="w-3.5 h-3.5" />} Regenerate
                      </button>
                      <button onClick={() => sendEmail(selectedDraft)} disabled={loadingAction === `send-${selectedDraft.id}`} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity font-sans disabled:opacity-50">
                        {loadingAction === `send-${selectedDraft.id}` ? <Spinner /> : <FiSend className="w-3.5 h-3.5" />} Approve & Send
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1 font-sans">To</label>
                    <p className="text-sm text-foreground font-sans">{effectiveLeads.find(l => l.id === selectedDraft.leadId)?.email || 'Unknown'}</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1 font-sans">Subject Line</label>
                    <input type="text" value={editSubject} onChange={e => setEditSubject(e.target.value)} className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring font-sans" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1 font-sans">Email Body</label>
                    <textarea value={editBody} onChange={e => setEditBody(e.target.value)} rows={14} className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none font-sans leading-relaxed" />
                  </div>
                </div>
              </div>

              {/* Context Sidebar */}
              <div className="w-72 lg:w-80 bg-card rounded-xl border border-border/30 shadow-sm flex flex-col overflow-hidden flex-shrink-0">
                <div className="px-4 py-3.5 border-b border-border/10">
                  <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiSearch className="w-4 h-4" /> Lead Context</h3>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {selectedDraft.researchSummary && (
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 font-sans">Research Summary</h4>
                      <div className="text-sm text-foreground bg-secondary/50 rounded-lg p-3">{renderMarkdown(selectedDraft.researchSummary)}</div>
                    </div>
                  )}
                  {selectedDraft.personalizationNotes && (
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 font-sans">Personalization Notes</h4>
                      <div className="text-sm text-foreground bg-secondary/50 rounded-lg p-3">{renderMarkdown(selectedDraft.personalizationNotes)}</div>
                    </div>
                  )}
                  {selectedDraft.keyTalkingPoints && (
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 font-sans">Key Talking Points</h4>
                      <div className="text-sm text-foreground bg-secondary/50 rounded-lg p-3">{renderMarkdown(selectedDraft.keyTalkingPoints)}</div>
                    </div>
                  )}
                  {!selectedDraft.researchSummary && !selectedDraft.personalizationNotes && !selectedDraft.keyTalkingPoints && (
                    <p className="text-xs text-muted-foreground text-center py-4 font-sans">No research context available for this draft.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ============================================================
  // RENDER: LEAD DETAIL
  // ============================================================

  function renderLeadDetail() {
    if (!selectedLead) {
      return (
        <div className="flex-1 flex items-center justify-center bg-card rounded-xl border border-border/30">
          <p className="text-sm text-muted-foreground font-sans">Lead not found. Return to Dashboard.</p>
        </div>
      )
    }

    const leadActivities = effectiveActivities.filter(a => a.leadId === selectedLead.id).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    const leadDrafts = effectiveDrafts.filter(d => d.leadId === selectedLead.id)

    return (
      <div className="space-y-5">
        {/* Header */}
        <div className="bg-card rounded-xl p-6 border border-border/30 shadow-sm">
          <button onClick={() => setScreen('dashboard')} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-3 font-sans">
            <FiChevronRight className="w-3 h-3 rotate-180" /> Back to Dashboard
          </button>
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-2xl font-bold text-foreground font-serif">{selectedLead.name}</h2>
              <p className="text-sm text-muted-foreground mt-1 font-sans">{selectedLead.company}{selectedLead.industry ? ` - ${selectedLead.industry}` : ''}</p>
              <p className="text-sm text-muted-foreground font-sans flex items-center gap-1 mt-0.5"><FiMail className="w-3.5 h-3.5" /> {selectedLead.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={selectedLead.status} />
              {selectedLead.followUpCount > 0 && (
                <span className="text-xs text-muted-foreground font-sans">Follow-ups: {selectedLead.followUpCount}/{selectedLead.maxFollowUps}</span>
              )}
            </div>
          </div>
          {selectedLead.notes && (
            <div className="mt-4 p-3 bg-secondary/50 rounded-lg">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1 font-sans">Notes</p>
              <p className="text-sm text-foreground font-sans">{selectedLead.notes}</p>
            </div>
          )}
          <div className="flex gap-3 mt-5">
            {selectedLead.status === 'new' && (
              <button onClick={() => generateOutreach(selectedLead)} disabled={loadingAction === `outreach-${selectedLead.id}`} className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 font-sans">
                {loadingAction === `outreach-${selectedLead.id}` ? <Spinner /> : <FiZap className="w-4 h-4" />} Generate Outreach
              </button>
            )}
            {(selectedLead.status === 'contacted' || selectedLead.status === 'followed_up') && selectedLead.followUpCount < selectedLead.maxFollowUps && (
              <button onClick={() => generateOutreach(selectedLead)} disabled={loadingAction === `outreach-${selectedLead.id}`} className="inline-flex items-center gap-2 px-4 py-2.5 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 font-sans">
                {loadingAction === `outreach-${selectedLead.id}` ? <Spinner /> : <FiRefreshCw className="w-4 h-4" />} Draft Follow-Up
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Activity Timeline */}
          <div className="bg-card rounded-xl border border-border/30 shadow-sm">
            <div className="px-5 py-4 border-b border-border/10">
              <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiActivity className="w-4 h-4" /> Activity Timeline</h3>
            </div>
            <div className="divide-y divide-border/10 max-h-[400px] overflow-y-auto">
              {leadActivities.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-sm text-muted-foreground font-sans">No activity yet for this lead.</p>
                </div>
              ) : (
                leadActivities.map(act => (
                  <div key={act.id} className="px-5 py-3 flex items-start gap-3">
                    <div className="mt-1"><ActivityIcon type={act.type} /></div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground font-sans">{act.details}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 font-sans">{formatDateTime(act.timestamp)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Drafts for this lead */}
          <div className="bg-card rounded-xl border border-border/30 shadow-sm">
            <div className="px-5 py-4 border-b border-border/10">
              <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiMail className="w-4 h-4" /> Email Drafts</h3>
            </div>
            <div className="divide-y divide-border/10 max-h-[400px] overflow-y-auto">
              {leadDrafts.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-sm text-muted-foreground font-sans">No drafts yet. Generate outreach to create one.</p>
                </div>
              ) : (
                leadDrafts.map(draft => (
                  <div key={draft.id} className="px-5 py-3">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-semibold text-foreground truncate font-sans">{draft.subjectLine}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-sans ${draft.status === 'pending' ? 'bg-amber-100 text-amber-700' : draft.status === 'sent' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                        {draft.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate font-sans">{draft.emailBody?.substring(0, 100)}...</p>
                    <div className="flex items-center justify-between mt-2">
                      <p className="text-xs text-muted-foreground/60 font-sans">{formatDateTime(draft.createdAt)}</p>
                      {draft.status === 'pending' && (
                        <button onClick={() => { setSelectedDraftId(draft.id); setScreen('review') }} className="text-xs text-primary hover:underline font-sans">Review</button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ============================================================
  // RENDER: SETTINGS
  // ============================================================

  function renderSettings() {
    return (
      <div className="space-y-6 max-w-2xl">
        <h2 className="text-xl font-bold text-foreground font-serif">Settings</h2>

        {/* Follow-Up Settings */}
        <div className="bg-card rounded-xl p-6 border border-border/30 shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiClock className="w-4 h-4" /> Follow-Up Configuration</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1 font-sans">Follow-Up Delay (days)</label>
              <input type="number" min={1} max={30} value={settings.followUpDays} onChange={e => setSettings(prev => ({ ...prev, followUpDays: parseInt(e.target.value) || 3 }))} className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring font-sans" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1 font-sans">Max Follow-Ups per Lead</label>
              <input type="number" min={1} max={10} value={settings.maxFollowUps} onChange={e => setSettings(prev => ({ ...prev, maxFollowUps: parseInt(e.target.value) || 3 }))} className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring font-sans" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1 font-sans">Default Email Signature</label>
            <textarea value={settings.emailSignature} onChange={e => setSettings(prev => ({ ...prev, emailSignature: e.target.value }))} rows={4} placeholder="Best regards,&#10;Your Name&#10;Company" className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none font-sans" />
          </div>
        </div>

        {/* Schedule Management */}
        <div className="bg-card rounded-xl p-6 border border-border/30 shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiClock className="w-4 h-4" /> Follow-Up Reminder Schedule</h3>
          {scheduleLoading && !scheduleData ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground font-sans"><Spinner /> Loading schedule...</div>
          ) : scheduleData ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-foreground font-sans font-medium">Status</p>
                  <p className="text-xs text-muted-foreground font-sans mt-0.5">{scheduleData.is_active ? 'Active - Running on schedule' : 'Paused - Not currently running'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium font-sans ${scheduleData.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                    {scheduleData.is_active ? <><FiPlay className="w-3 h-3" /> Active</> : <><FiPause className="w-3 h-3" /> Paused</>}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-secondary/50 rounded-lg p-3">
                  <p className="text-xs font-medium text-muted-foreground font-sans">Schedule</p>
                  <p className="text-sm text-foreground font-sans mt-0.5">{scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'N/A'}</p>
                </div>
                <div className="bg-secondary/50 rounded-lg p-3">
                  <p className="text-xs font-medium text-muted-foreground font-sans">Timezone</p>
                  <p className="text-sm text-foreground font-sans mt-0.5">{scheduleData.timezone || 'UTC'}</p>
                </div>
                {scheduleData.next_run_time && (
                  <div className="bg-secondary/50 rounded-lg p-3">
                    <p className="text-xs font-medium text-muted-foreground font-sans">Next Run</p>
                    <p className="text-sm text-foreground font-sans mt-0.5">{formatDateTime(scheduleData.next_run_time)}</p>
                  </div>
                )}
                {scheduleData.last_run_at && (
                  <div className="bg-secondary/50 rounded-lg p-3">
                    <p className="text-xs font-medium text-muted-foreground font-sans">Last Run</p>
                    <p className="text-sm text-foreground font-sans mt-0.5">{formatDateTime(scheduleData.last_run_at)}</p>
                  </div>
                )}
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={handleToggleSchedule} disabled={scheduleLoading} className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-opacity font-sans disabled:opacity-50 ${scheduleData.is_active ? 'bg-secondary text-secondary-foreground hover:opacity-90' : 'bg-primary text-primary-foreground hover:opacity-90'}`}>
                  {scheduleLoading ? <Spinner /> : scheduleData.is_active ? <FiPause className="w-4 h-4" /> : <FiPlay className="w-4 h-4" />}
                  {scheduleData.is_active ? 'Pause Schedule' : 'Activate Schedule'}
                </button>
                <button onClick={handleTriggerNow} disabled={scheduleLoading} className="inline-flex items-center gap-2 px-4 py-2.5 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity font-sans disabled:opacity-50">
                  {scheduleLoading ? <Spinner /> : <FiZap className="w-4 h-4" />} Trigger Now
                </button>
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground font-sans">
              <p>Schedule not found. It may not be configured yet.</p>
              <button onClick={loadSchedule} className="text-primary hover:underline text-sm mt-2 font-sans">Retry</button>
            </div>
          )}
        </div>

        {/* Agent Info */}
        <div className="bg-card rounded-xl p-6 border border-border/30 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-foreground font-sans flex items-center gap-2"><FiActivity className="w-4 h-4" /> Connected Agents</h3>
          {[
            { name: 'Outreach Coordinator', desc: 'Researches leads and drafts personalized outreach emails', id: OUTREACH_AGENT_ID },
            { name: 'Email Sender', desc: 'Sends approved emails via Gmail', id: EMAIL_SENDER_AGENT_ID },
            { name: 'Follow-Up Reminder', desc: 'Checks for leads needing follow-up and drafts messages', id: FOLLOW_UP_AGENT_ID },
          ].map(agent => (
            <div key={agent.id} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground font-sans">{agent.name}</p>
                <p className="text-xs text-muted-foreground font-sans">{agent.desc}</p>
              </div>
              {activeAgentId === agent.id && <span className="text-xs text-amber-600 font-sans flex items-center gap-1"><Spinner /> Working</span>}
            </div>
          ))}
        </div>
      </div>
    )
  }

  // ============================================================
  // MAIN RENDER
  // ============================================================

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Sidebar */}
        <aside className={`${sidebarCollapsed ? 'w-16' : 'w-60'} flex-shrink-0 bg-card border-r border-border/30 flex flex-col transition-all duration-200`}>
          {/* Logo */}
          <div className={`px-4 py-5 border-b border-border/10 flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-3'}`}>
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
              <FiTarget className="w-4 h-4 text-primary-foreground" />
            </div>
            {!sidebarCollapsed && <span className="text-lg font-bold text-foreground font-serif tracking-wide">LeadFlow</span>}
          </div>

          {/* Nav */}
          <nav className="flex-1 py-3 px-2 space-y-1">
            {navItems.map(item => {
              const isActive = screen === item.id || (item.id === 'dashboard' && screen === 'lead_detail')
              return (
                <button key={item.id} onClick={() => setScreen(item.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors font-sans ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'} ${sidebarCollapsed ? 'justify-center' : ''}`} title={sidebarCollapsed ? item.label : undefined}>
                  {item.icon}
                  {!sidebarCollapsed && <span>{item.label}</span>}
                  {!sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                    <span className="ml-auto bg-destructive text-destructive-foreground text-xs rounded-full w-5 h-5 flex items-center justify-center">{item.badge}</span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Collapse toggle */}
          <div className="p-3 border-t border-border/10">
            <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="w-full flex items-center justify-center p-2 rounded-lg text-muted-foreground hover:bg-secondary transition-colors">
              {sidebarCollapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronDown className="w-4 h-4 -rotate-90" />}
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col min-w-0">
          {/* Top Bar */}
          <header className="px-6 py-4 border-b border-border/10 bg-card/50 flex items-center justify-between flex-shrink-0">
            <div>
              <h1 className="text-lg font-bold text-foreground font-serif">
                {screen === 'dashboard' && 'Dashboard'}
                {screen === 'review' && 'Review Queue'}
                {screen === 'lead_detail' && 'Lead Detail'}
                {screen === 'settings' && 'Settings'}
              </h1>
            </div>
            <div className="flex items-center gap-4">
              {/* Active Agent Indicator */}
              {activeAgentId && (
                <span className="inline-flex items-center gap-2 text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-full font-sans">
                  <Spinner /> AI Agent Working...
                </span>
              )}
              {/* Sample Data Toggle */}
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <span className="text-xs text-muted-foreground font-sans">Sample Data</span>
                <button onClick={() => setShowSample(!showSample)} className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${showSample ? 'bg-primary' : 'bg-input'}`}>
                  <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${showSample ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
                </button>
              </label>
            </div>
          </header>

          {/* Banner */}
          <div className="flex-shrink-0">
            {banner && (
              <div className="px-6 pt-4">
                <InlineBanner type={banner.type} message={banner.message} onDismiss={() => setBanner(null)} />
              </div>
            )}
          </div>

          {/* Screen Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {screen === 'dashboard' && renderDashboard()}
            {screen === 'review' && renderReviewQueue()}
            {screen === 'lead_detail' && renderLeadDetail()}
            {screen === 'settings' && renderSettings()}
          </div>
        </main>

        {/* Add Lead Modal */}
        {renderAddLeadModal()}
      </div>
    </ErrorBoundary>
  )
}
