import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './ui.css'

export type FoundationButtonVariant = 'primary' | 'secondary' | 'outline' | 'quiet' | 'ghost' | 'danger'

export type FoundationButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: FoundationButtonVariant
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  children: ReactNode
}

export const LoadingButton = forwardRef<HTMLButtonElement, FoundationButtonProps>(function LoadingButton({ variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...props }, ref) {
  return (
    <button ref={ref} className={`button button--${variant} button--${size} ${className}`} aria-busy={loading || undefined} disabled={disabled || loading} {...props}>
      {loading && <span className="button__spinner" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  )
})

export function IconButton({ label, icon, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: IconName }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} {...props}><Icon name={icon} /></button>
}

export function SearchInput({ label = 'Search', className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className={`search-input ${className}`}>
      <span className="sr-only">{label}</span>
      <Icon name="search" />
      <input type="search" aria-label={label} {...props} />
    </label>
  )
}

export function StatusBadge({ tone = 'neutral', children }: { tone?: 'neutral' | 'success' | 'warning' | 'error' | 'info'; children: ReactNode }) {
  return <span className={`status-badge status-badge--${tone}`}><span className="status-badge__dot" aria-hidden="true" />{children}</span>
}

export function SectionHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="section-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action && <div className="section-header__action">{action}</div>}</div>
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <header className="page-header">{eyebrow && <p className="page-header__eyebrow">{eyebrow}</p>}<div className="page-header__row"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-header__actions">{actions}</div>}</div></header>
}
