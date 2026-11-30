import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { Overview } from '@/pages/Overview'
import { Predict } from '@/pages/Predict'
import { ModelComparison } from '@/pages/ModelComparison'
import { Explainability } from '@/pages/Explainability'
import { Fairness } from '@/pages/Fairness'
import { Pipeline } from '@/pages/Pipeline'
import { Monitoring } from '@/pages/Monitoring'
import { Experiments } from '@/pages/Experiments'
import { NotFound } from '@/pages/NotFound'

function ScrollToTopOnNavigate() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTopOnNavigate />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Overview />} />
          <Route path="predict" element={<Predict />} />
          <Route path="models" element={<ModelComparison />} />
          <Route path="explainability" element={<Explainability />} />
          <Route path="fairness" element={<Fairness />} />
          <Route path="pipeline" element={<Pipeline />} />
          <Route path="monitoring" element={<Monitoring />} />
          <Route path="experiments" element={<Experiments />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}
