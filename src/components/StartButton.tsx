import { useState } from 'react'
import { type ActionError, explain } from '../chain/errors'
import { courseHref, go } from '../lib/route'
import { SETTING_UP, startStory } from '../lib/startStory'
import { useHere } from '../lib/useHere'
import { Trouble } from './Trouble'

/** Starts a new story and goes to it. */
export function StartButton({ again }: { again?: boolean }) {
  const [step, setStep] = useState<number>()
  const [trouble, setTrouble] = useState<ActionError>()
  const here = useHere()

  const start = async () => {
    setTrouble(undefined)
    try {
      const course = await startStory((n) => here.current && setStep(n))
      if (here.current) go(courseHref(course))
    } catch (e) {
      if (here.current) setTrouble(explain(e))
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
          <p><strong>Setting up a real course. This takes about 20 seconds.</strong></p>
          <ol className="steps">
            {SETTING_UP.map((name, i) => (
              <li key={name} className={i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
                {name}{i === step && <span className="pen" aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </div>
      )}
      <Trouble trouble={trouble} />
      {trouble?.kind === 'unknown' && <p>You can start again safely. It makes a new course.</p>}
    </div>
  )
}
