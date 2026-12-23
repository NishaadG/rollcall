import { contractLink, MONEY_ID, ROLLCALL_ID } from '../chain/network'

export function How() {
  return (
    <article className="how">
      <h1>How it works, and what it cannot do</h1>
      <p>placeholder</p>
      <p><a href={contractLink(ROLLCALL_ID)}>Rollcall</a> <a href={contractLink(MONEY_ID)}>Money</a></p>
    </article>
  )
}
