import type { ReactNode } from 'react'
import { contractLink, MONEY_ID, ROLLCALL_ID } from '../chain/network'
import { useTitle } from '../lib/route'

const CASES: [string, string][] = [
  ['The school marks a class that did not happen', 'Every family that says so in time gets the fee back, and leaves with its unused money. A family that says nothing pays for it.'],
  ['The school shuts, or simply stops', 'After the silence it promised never to pass, anyone can send every unused fee home.'],
  ['The school ends the course properly', 'Families can object to the last classes first. Then anyone can send the unused money home.'],
  ['A family changes its mind', 'It leaves at any time, without asking, and every unused class is refunded at once.'],
  ['A family attends, then says it was not taught', 'It gets back only classes still in pencil and loses its seat. Each account gets one seat in a course, once. The school can end a seat too, but has to return everything that is not final.'],
  ['The school asks for the money early', 'Refused. No call pays a school for a class that is unmarked or still in pencil.'],
  ['A family loses its account key', 'The money can still only go to that account, so it is out of reach. A real service would need a way to recover an account, and this one has none.'],
]

export function How() {
  useTitle('How it works')
  return (
    <article className="how">
      <header>
        <h1>How it works, and what it cannot do</h1>
      </header>
      <Part title="One course, start to finish">
        <p>
          A school publishes a course: the fee for a class, how many classes, the first day, how long families have to object, and how long it may go
          quiet. Families pay for the whole course into a contract on Stellar, a public network. The contract is a small program that holds
          the money and follows those terms. Nobody can edit it, including the people who wrote it.
        </p>
        <p>
          Each time the school marks a class, one fee per family is set aside for it in pencil. If a family does not object in time, its
          mark turns to ink and the school can collect that fee. Everything else stays with the families.
        </p>
      </Part>
      <Part title="What happens if">
        <div className="scroll" tabIndex={0} role="region" aria-label="What happens if">
          <table>
            <thead><tr><th scope="col">This happens</th><th scope="col">The contract does this</th></tr></thead>
            <tbody>
              {CASES.map(([when, then]) => <tr key={when}><th scope="row">{when}</th><td>{then}</td></tr>)}
            </tbody>
          </table>
        </div>
      </Part>
      <Part title="Why a school would agree">
        <p>
          It gives up spending next month’s fees today. In return, a parent who has never heard of it risks only the classes it marks, not
          the whole fee, and the school never has to chase a payment. Online tutors already work this way, as the examples
          on <a href="#/">the first page</a> show.
        </p>
      </Part>
      <Part title="What it cannot do">
        <ul className="list">
          <li>It cannot see a classroom. It only knows what the school marks and what families say.</li>
          <li>It cannot object for you. A family that never looks pays for whatever the school marks, as fast as the terms let it mark. A failing school could also keep its course open by marking a false class now and then.</li>
          <li>It cannot stop a family from unfairly taking back classes still in pencil, up to ten of them. That ends the seat, but the same family could join again with a new account.</li>
          <li>It cannot tell one person with two accounts from two people, so read the counts on the Courses page as a reason to ask, not as proof.</li>
          <li>It cannot override a token. A company that issues real digital dollars can usually freeze them, here as anywhere. A token that charges the sender extra on every payment is not supported.</li>
        </ul>
      </Part>
      <Part title="What is real here">
        <ul className="list">
          <li>The contracts are real and running on Stellar’s public test network: <A id={ROLLCALL_ID}>Rollcall</A> and <A id={MONEY_ID}>the play money</A>.</li>
          <li>Every payment, mark and refund you make here is a real transaction with a public record.</li>
          <li>The money is play money that anyone can take for free. The contract is written for Stellar’s token standard. It has also run a course in Stellar’s own test XLM, through the built-in contract that digital dollars such as USDC use too. It has not been tried with those, and this site only takes its own play money.</li>
          <li>Quick test accounts are kept in this browser. Clear it and they are gone. A school only has this kind, and without it nobody can collect the fees it earned. The families’ money still goes home.</li>
          <li>A seat held with a passkey can be found again after the browser is cleared. Delete the passkey and nobody can get the money out, not even us. It works only at this web address.</li>
          <li>The passkey prompt does not say what you are approving, so you are trusting this page to ask for what it shows.</li>
          <li>Demo courses use seconds where a real one would use days. This contract allows gaps of 5 seconds and 30 seconds to object. One for real use should be deployed with far longer minimums.</li>
          <li>No school uses this yet, and nobody has audited the contract.</li>
          <li>Paying in rupees or most other local money is not solved. A family has to have digital dollars first.</li>
        </ul>
      </Part>
      <Part title="Others working on this">
        <p>
          The idea of paying a school lesson by lesson is not new. China’s central bank digital currency has <Out href="https://english.www.gov.cn/statecouncil/ministries/202209/09/content_WS631a9350c6d0a757729dfc9e.html">a scheme that does it</Out>, and <Out href="https://www.tpgateway.gov.sg/resources/information-for-private-education-institutions-(peis)/protection-of-course-fees">Singapore</Out> requires
          private schools that hold its EduTrust certificate to insure the fees their students pay. On Stellar, <Out href="https://github.com/tetedu/tuitio-contract">Tuitio</Out> is the closest: a school states that a term was taught, and if nobody disputes it in time, anyone can release the money. Administrators approve schools and decide disputes. <Out href="https://github.com/vanmuse/orbitpay">OrbitPay</Out> releases prepaid periods by the clock.
        </p>
        <p>
          Rollcall has no administrator, because an objection settles itself: the fee goes back and the seat ends. It counts classes, not
          terms, for a whole group at once. And when a school goes silent, anyone can send every family its unused money.
        </p>
      </Part>
    </article>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2>{title}</h2><div className="body">{children}</div></section>
}
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>
const A = ({ id, children }: { id: string; children: ReactNode }) => <Out href={contractLink(id)}>{children}</Out>
