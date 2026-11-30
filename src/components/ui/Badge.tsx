import type { ReactNode } from 'react'
import { FlaskConical } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DEPLOYMENT_STATUS_META,
  MODEL_STATUS_META,
  PIPELINE_STATUS_META,
  RISK_META,
  type BadgeTone,
} from '@/lib/domain'
import type {
  DeploymentStatus,
  ModelLifecycleStatus,
  PipelineStageStatus,
  RiskCategory,
} from '@/types'

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-line-strong bg-ink-50 text-ink-600',
  success: 'border-brand-100 bg-brand-50 text-brand-700',
  warning: 'border-[#f6e0b8] bg-amber-soft text-[#8a5206]',
  danger: 'border-[#f7d4dc] bg-danger-soft text-[#a4123a]',
  info: 'border-[#dbe6ff] bg-[#eff4ff] text-[#1d4ed8]',
  brand: 'border-ink-900 bg-ink-900 text-white',
}

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-ink-300',
  success: 'bg-brand-500',
  warning: 'bg-[#d68a12]',
  danger: 'bg-[#d92d5c]',
  info: 'bg-[#2563eb]',
  brand: 'bg-brand-300',
}

interface BadgeProps {
  tone?: BadgeTone
  dot?: boolean
  children: ReactNode
  className?: string
  title?: string
}

export function Badge({ tone = 'neutral', dot = false, children, className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5 tracking-[0.01em]',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot ? <span className={cn('size-1.5 rounded-full', DOT_CLASSES[tone])} /> : null}
      {children}
    </span>
  )
}

export function DemoDataBadge({
  label = 'Demo data',
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <Badge tone="warning" className={cn('gap-1', className)}>
      <FlaskConical size={11} aria-hidden="true" />
      {label}
    </Badge>
  )
}

export function ModelStatusBadge({ status }: { status: ModelLifecycleStatus }) {
  const meta = MODEL_STATUS_META[status]
  return (
    <Badge tone={meta.tone} dot title={meta.description}>
      {meta.label}
    </Badge>
  )
}

export function DeploymentStatusBadge({ status }: { status: DeploymentStatus }) {
  const meta = DEPLOYMENT_STATUS_META[status]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

export function PipelineStatusBadge({ status }: { status: PipelineStageStatus }) {
  const meta = PIPELINE_STATUS_META[status]
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}

export function RiskBadge({ category }: { category: RiskCategory }) {
  const meta = RISK_META[category]
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}
