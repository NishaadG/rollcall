# Rollcall

**Pay for the whole course. The school earns it one class at a time.**

Music lessons, swim school and exam coaching often want the whole fee up front. When one shuts, the money goes with it. Rollcall holds the fees in a contract on Stellar instead. Each class the school marks as held earns one class fee. Everything else stays with the families, who can take it back at any time. If the school goes silent, anyone can send the unused money home, and it can only go to the people who paid it.

![The register after a school has shut. Three families, eight classes: two ticks each, one crossed out, and six classes refunded.](docs/register.png)

## Run it

You need [Node](https://nodejs.org) 22.12 or newer. Nothing else: no wallet, no keys, no Rust.

```sh
npm install && npm start
```

Your browser opens the site. It talks to contracts that are already running on Stellar's public test network, and it makes free test accounts for you.

## See it work in about four minutes

Press **Try it with play money**. You play every part on the real test network:

1. As a parent, pay $160 for eight piano classes. The money goes into the contract, not to the school.
2. As the school, mark a class that happened, then one that did not.
3. As another parent, say so, and leave with your money.
4. The school shuts. While its promised two minutes of silence run out, try to cheat. The contract refuses.
5. As a complete stranger, send everyone's unused money home.

Every step is listed under **On the record**, with a link to its transaction.

## Check the claims

| Claim | How to check it | Time |
|---|---|---|
| A whole course works on the test network, and every balance adds up | `npm run proof` plays one with new accounts, compares each balance, and stops at the first mismatch | 2 min |
| The contract refuses to pay early, to reopen, or to let a family back in | The same run tries it and needs each refusal | |
| No order of events loses or creates money | `cargo test` plays 60 random courses of 60 steps and compares every balance with a separate model after each step | 1 min, plus the first build |
| Nobody can move the money anywhere else | [`lib.rs`](contracts/rollcall/src/lib.rs) has four calls that pay out: `leave`, `remove` and `give_back` pay only the family that paid, and `collect` pays only the school. There is no admin and no upgrade | 5 min |

The last proof run is in [`docs/proof.json`](docs/proof.json):

<!-- proof -->
| Step | Transaction |
|---|---|
| The school opens a course of 8 classes at $20 each | [e61a5a54](https://stellar.expert/explorer/testnet/tx/e61a5a54e189db28b84a4a8ae18cb98346b9a010da202771a49ec2b4bc9c69ab) |
| Ada's family pays for all 8 classes | [f3f0701b](https://stellar.expert/explorer/testnet/tx/f3f0701b20fdbc47ce081317d16ceba41d5ea6dcc645bd50ca9a240ebb074c0e) |
| Cleo's family pays for all 8 classes | [a4449c9a](https://stellar.expert/explorer/testnet/tx/a4449c9a7dc88e52ece85ba2a30fd08ba4d31f330bf4a7e55aa90e634dc404ab) |
| Ben's family pays for all 8 classes | [73a83de7](https://stellar.expert/explorer/testnet/tx/73a83de759a65d2f3769aec2e9576b84c353470d1e4993313a2d82ed2a3531e4) |
| The school marks class 1 | [7a6f9d09](https://stellar.expert/explorer/testnet/tx/7a6f9d09bd19fa0a367323c03ab565d6f1e76f66c1098973aadc8bfbe5030ab6) |
| The school marks class 2, which did not happen | [73ba6eb1](https://stellar.expert/explorer/testnet/tx/73ba6eb1381edd45ca6de8b6487453cee03dace4b15412d34813c5f263e4ab5c) |
| Ben's family says class 2 did not happen, and leaves with that fee and every unused one | [9ace8084](https://stellar.expert/explorer/testnet/tx/9ace8084541f82e0f377690385895abb0a16d7f2a89a6c8707f82f8b6af82676) |
| The school went silent, so a stranger sends the unused money home | [281de785](https://stellar.expert/explorer/testnet/tx/281de78579f178ed38f6d62b3c748a0268d2ec66ee07b9060fafae25c69fbab9) |
| The school collects the fees it earned | [1163e811](https://stellar.expert/explorer/testnet/tx/1163e811de94ae1ded61f7decd102dc1515b1e53a979ab2a413edc0ec9a9de36) |
<!-- /proof -->

## The rules

The school fixes these when it opens a course, and nobody can change them afterwards: the fee, the number of classes, the shortest time between two classes, how long families have to object, and how long it may go silent.

| When | What the contract does |
|---|---|
| A family joins | It pays for every class still to come. A late joiner does not pay for the ones it missed |
| The school marks a class | One fee per family is set aside. It cannot be collected until the time to object has passed |
| A family says a class did not happen | It gets that fee back with every unused one, and its seat ends |
| A family leaves | It gets every unused class back at once, without asking. Leaving is final |
| The school ends a seat | The family gets back everything that is not final, so the school cannot profit by it |
| The school goes silent or stops | Anyone can send the unused money home. It can only go to the families |

Why does saying so end the seat? There is no judge here, so both sides need a reason to be honest. A school that marks classes it did not hold loses its pupils and their fees. A family that lies gets back a few classes at most, once, and loses the course.

## What is real, and what is not

| | |
|---|---|
| **Real** | Both contracts, running on Stellar's test network. Every payment, mark and refund you make is a public transaction |
| **Play** | The money. Anyone can take $10,000 of it for free. The Rollcall contract takes any token that follows Stellar's standard, but it has only been run with this one and, in the tests, with Stellar's built-in token |
| **Short** | The times. Demo courses use seconds. This deployment allows gaps of 5 seconds and 30 seconds to object. One for real use needs hours and days, which are set when it is deployed |
| **Not done** | An audit. A way back for a family that loses its passkey. Reminders to check the register. A way to pay in local money |
| **Not known** | Whether schools will accept it. None uses it yet |

A family can hold its seat with a passkey instead of a quick test account. Its money then sits in a [smart account](https://github.com/OpenZeppelin/stellar-contracts) that only the passkey can spend from, and the passkey alone finds it again after the browser is cleared. [`docs/passkey-proof.json`](docs/passkey-proof.json) is a run of that on the test network, with twelve attempts to get around it. What to know before trusting it:

- The library behind the account was audited. The copy running on the test network and the code in this site were not.
- There is no spare key. Delete the passkey and the money stays where it is.
- A passkey belongs to one web address. Move the site and the seats held with it cannot be reached from the new one.
- The passkey prompt does not say what is being approved, so a tampered page could ask for something else.
- It has been run in Chromium with a simulated passkey, not yet on real phones or in Safari.

And some things Rollcall cannot do at all:

- **It cannot see a classroom.** A family that never looks pays for whatever the school marks, as fast as the terms let it mark.
- **It cannot stop every free ride.** A family can attend, wrongly say the latest classes did not happen, and get those fees back. That account can never rejoin the course, but a new account could. The school sees who it is teaching, and can end a seat.
- **It cannot tell two accounts from two people.** The counts on the Courses page are a reason to ask, not proof.
- **It cannot override a token.** Most companies that issue digital dollars can freeze them.
- **It does not solve payment in rupees**, or in most other local money. The families hurt worst cannot easily get digital dollars yet.

## Why this problem

- India's Enforcement Directorate alleges that one coaching chain closed 32 centres between May 2024 and February 2025, leaving 14,411 students without classes they had paid for ([Deccan Herald, October 2026](https://www.deccanherald.com/india/ed-files-chargesheet-against-fiitjee-director-couple-in-money-laundering-case-4183978)). This is the agency's allegation in a chargesheet, not a court finding.
- One gym chain's closure in Hong Kong brought 5,619 complaints over contracts worth almost HK$200 million ([Consumer Council, February 2025](https://www.consumer.org.hk/en/press-release/p-top10-consumer-2025)).
- In Singapore, people reported S$6.69 million in lost prepayments in the first nine months of 2026, against S$2.71 million in all of 2025 ([The Straits Times, November 2026](https://sg.news.yahoo.com/consumer-protection-panel-proposes-cooling-034500441.html)).

## Others working on this

Paying a school lesson by lesson is not a new idea. China's central bank digital currency has [a scheme that does it](https://english.www.gov.cn/statecouncil/ministries/202209/09/content_WS631a9350c6d0a757729dfc9e.html). Singapore makes certified private schools insure their fees, which protects families in ordinary money, and is further along than this. On Stellar, [Tuitio](https://github.com/tetedu/tuitio-contract) releases tuition term by term with an administrator for disputes, and [OrbitPay](https://github.com/vanmuse/orbitpay) releases prepaid periods by the clock.

Rollcall is different in three ways: it works class by class for a whole group, it has no administrator, and it has a rule for a school that disappears.

## The code

| Where | What |
|---|---|
| [`contracts/rollcall`](contracts/rollcall/src) | The contract: `lib.rs` for the calls, `types.rs` for the records and sums, `test.rs` |
| [`contracts/test-dollars`](contracts/test-dollars/src/lib.rs) | The play money, with a tap that anyone can use |
| [`src/chain`](src/chain) | Reading from and writing to the network. The two `.gen.ts` files are generated from the contracts |
| [`src/lib`](src/lib) | What the register shows, the story's steps, the rules for terms. Tested in [`tests`](tests) |
| [`src/pages`](src/pages), [`src/components`](src/components) | The site, in React. It has no server |
| [`scripts/proof.ts`](scripts/proof.ts) | The proof run |

```sh
npm test            # the site's logic
npm run build       # type-check and build into dist/
cargo test          # both contracts, needs Rust
stellar contract build
```

To run your own copy, deploy both contracts and put their addresses in [`src/chain/network.ts`](src/chain/network.ts):

```sh
stellar contract deploy --wasm target/wasm32v1-none/release/test_dollars.wasm --source-account <you> --network testnet
stellar contract deploy --wasm target/wasm32v1-none/release/rollcall.wasm --source-account <you> --network testnet \
  -- --floors '{"gap":5,"objection":30}'
```

## Licence

[MIT](LICENSE)
