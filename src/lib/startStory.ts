import { openCourse, takeSeat } from '../chain/act'
import { addPerson } from './people'
import { BEN, CLEO, saveStory } from './story'
import { parseDollars } from './words'

/** Real courses would use days. These are seconds, so the whole story fits in a few minutes. */
export const DEMO = { fee: parseDollars('20')!, classes: 8, seats: 4, gap: 5, objection: 45, silence: 120 }

/** Makes five test accounts, opens a course on the network and enrols two families. Returns the course number. */
export async function startStory(tell: (what: string) => void): Promise<number> {
  tell('Opening test accounts for a school and three families')
  const schoolReady = addPerson('Middle C Piano School', 'centre')
  const others = Promise.all([
    addPerson('Your child', 'family'),
    addPerson('Ben', 'family'),
    addPerson('Cleo', 'family'),
    addPerson('A stranger', 'visitor'),
  ])
  const school = await schoolReady
  tell('The school is opening its course on the network')
  const [{ value: course }, [you, ben, cleo, stranger]] = await Promise.all([
    openCourse(school, { ...DEMO, name: 'Piano for beginners', starts: Math.floor(Date.now() / 1000) }),
    others,
  ])
  tell('Two other families are paying for their seats')
  await Promise.all([takeSeat(ben, course, BEN), takeSeat(cleo, course, CLEO)])
  saveStory({ course, school: school.address, you: you.address, ben: ben.address, stranger: stranger.address })
  return course
}
