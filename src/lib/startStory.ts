import { openCourse, takeSeat } from '../chain/act'
import { readClock } from '../chain/read'
import { addPerson } from './people'
import { DEMO, HEAD_START, saveStory } from './story'

/** What the reader sees while the course is being set up. */
export const SETTING_UP = [
  'Opening test accounts for a school and three families',
  'The school opens its course on Stellar',
  'Two other families pay for their seats',
] as const

/** Makes five test accounts, opens a course on the network and enrols two families. Returns the course number. */
export async function startStory(tell: (step: number) => void): Promise<number> {
  tell(0)
  const schoolReady = addPerson('Middle C Piano School', 'school')
  const others = Promise.all([
    addPerson('Your child', 'family'),
    addPerson('Ben', 'family'),
    addPerson('Cleo', 'family'),
    addPerson('A stranger', 'visitor'),
  ])
  const [school, now] = await Promise.all([schoolReady, readClock()])
  tell(1)
  const [{ value: course }, [you, ben, cleo, stranger]] = await Promise.all([
    openCourse(school, { ...DEMO, name: 'Piano for beginners', starts: now + HEAD_START }),
    others,
  ])
  tell(2)
  // The first seat is left for the reader's child.
  await Promise.all([takeSeat(ben, course, 1), takeSeat(cleo, course, 2)])
  saveStory({ course, school: school.address, you: you.address, ben: ben.address, stranger: stranger.address })
  return course
}
