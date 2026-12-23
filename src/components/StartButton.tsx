import { useState } from 'react'
import { courseHref, go } from '../lib/route'
import { SETTING_UP, startStory } from '../lib/startStory'
import { useHere } from '../lib/useHere'

/** Starts a new story and goes to it. */
export function StartButton({ again }: { again?: boolean }) {
  const [step, setStep] = useState<number>()
  const [error, setError] = useState<string>()
  const here = useHere()

  const start = async () => {
    setError(undefined)
    try {
      const course = await startStory((n) => here.current && setStep(n))
      if (here.current) go(courseHref(course))
    } catch (e) {
      if (here.current) setError((e as Error).message)
    }
    if (here.current) setStep(undefined)
  }
  const busy = step !== undefined
  return (
    <div className="start">
      <button type="button" className="main" aria-disabled={busy} onClick={() => !busy && void start()}>
        {again ? 'Run it again' : 'Try it with play money'}
      </button>
      <p className="sr" role="status">{busy && SETTING_UP[step]}</p>
      {busy && (
        <div className="setting-up">
          <p><strong>Setting up a real course. This takes about 15 seconds.</strong></p>
          <ol className="steps">
            {SETTING_UP.map((name, i) => (
              <li key={name} className={i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
                {name}{i === step && <span className="pen" aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
