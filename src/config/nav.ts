import {
  Activity,
  FlaskConical,
  BarChart3,
  LayoutDashboard,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  shortLabel: string
  title: string
  description: string
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Monitor',
    items: [
      {
        to: '/',
        label: 'Overview',
        shortLabel: 'Overview',
        title: 'Executive overview',
        description: 'Portfolio-level risk, model performance and pipeline readiness.',
        icon: LayoutDashboard,
      },
      { to: '/monitoring', label: 'Monitoring & Alerts', shortLabel: 'Monitoring', title: 'Prediction monitoring', description: 'Prediction monitoring, drift and alerts.', icon: Activity },
    ],
  },
  {
    label: 'Assess',
    items: [
      {
        to: '/predict',
        label: 'Loan Risk Prediction',
        shortLabel: 'Prediction',
        title: 'Loan risk prediction',
        description: 'Score an application against the governed model input schema.',
        icon: SlidersHorizontal,
      },
      {
        to: '/models',
        label: 'Model Comparison',
        shortLabel: 'Comparison',
        title: 'Model comparison',
        description: 'Compare candidate models across discrimination and calibration metrics.',
        icon: BarChart3,
      },
    ],
  },
  {
    label: 'Explain',
    items: [
      {
        to: '/explainability',
        label: 'Explainability — SHAP',
        shortLabel: 'Explainability',
        title: 'Explainability · SHAP',
        description: 'Global feature importance, population distribution and local attribution.',
        icon: Sparkles,
      },
      {
        to: '/fairness',
        label: 'Fairness Analysis',
        shortLabel: 'Fairness',
        title: 'Fairness analysis',
        description: 'Group-wise selection and error rates across protected attributes.',
        icon: Scale,
      },
    ],
  },
  {
    label: 'Govern',
    items: [
      {
        to: '/pipeline',
        label: 'MLOps Pipeline',
        shortLabel: 'Pipeline',
        title: 'MLOps pipeline',
        description: 'Stage-by-stage status of the training, evaluation and release workflow.',
        icon: Workflow,
      },
      { to: '/experiments', label: 'Experiment Tracking', shortLabel: 'Experiments', title: 'Experiment tracking', description: 'MLflow runs and Optuna trials.', icon: FlaskConical },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === '/') return NAV_ITEMS[0]
  return NAV_ITEMS.find((item) => item.to !== '/' && pathname.startsWith(item.to))
}
