import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { buttonStyles } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/States'

export function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="This route is not part of the FairLend console. Use the sidebar to return to the overview."
        action={
          <Link to="/" className={buttonStyles({ size: 'sm' })}>
            Back to overview
          </Link>
        }
      />
    </div>
  )
}
