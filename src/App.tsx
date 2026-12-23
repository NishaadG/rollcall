import { useEffect, useRef } from 'react'
import { useRoute } from './lib/route'
import { CoursePage } from './pages/CoursePage'
import { Courses } from './pages/Courses'
import { Home } from './pages/Home'
import { How } from './pages/How'
import { OpenCourse } from './pages/OpenCourse'

const LINKS = [
  { page: 'courses', href: '#/courses', text: 'Courses' },
  { page: 'open', href: '#/open', text: 'Open a course' },
  { page: 'how', href: '#/how', text: 'How it works' },
] as const

export function App() {
  const route = useRoute()
  const main = useRef<HTMLElement>(null)
  const place = route.page === 'course' ? `course/${route.id}` : route.page
  const first = useRef(place)

  useEffect(() => {
    // The first page loads normally. After that, start each page at the top and tell screen readers it changed.
    if (first.current === place) return
    first.current = ''
    scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [place])

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>
        Skip to the page
      </a>
      <header className="cover">
        <div className="wrap cover-row">
          <a className="label" href="#/" aria-label="Rollcall, home">
            Rollcall
          </a>
          <nav aria-label="Main">
            {LINKS.map((link) => (
              <a key={link.page} href={link.href} aria-current={route.page === link.page ? 'page' : undefined}>
                {link.text}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className="wrap">
        {route.page === 'home' && <Home />}
        {route.page === 'courses' && <Courses />}
        {route.page === 'open' && <OpenCourse />}
        {route.page === 'how' && <How />}
        {route.page === 'course' && <CoursePage key={route.id} id={route.id} />}
        {route.page === 'lost' && (
          <section className="plain">
            <h1>That page is not in the book</h1>
            <p>The address may be mistyped. <a href="#/courses">See every course</a> or <a href="#/">start from the beginning</a>.</p>
          </section>
        )}
      </main>
      <footer className="wrap foot">
        <p>Runs on Stellar’s public test network. The money here is play money, worth nothing.</p>
        <p>No sign-up and no wallet. Test accounts are made in your browser and stay in it.</p>
      </footer>
    </>
  )
}
