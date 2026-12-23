//! A second version of the rules, written from the README and not from the contract. For each call it works out the
//! exact answer first, refusals included, and then compares the answer and the money.
//!
//! It works the slow way: a notebook with one row for each seat a family took, listing every class that row is charged
//! for. Courses overlap and share tokens, the schools take seats too, accounts are frozen and unfrozen, and the clock
//! often stops one second before, at, or after a limit.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Debug;

use super::*;

const PEOPLE: usize = 8;
const RICH: i128 = 1_000_000_000;

/// What a call answers. `None` is the token's own error, which passes through unchanged.
type Answer<T> = Result<T, Option<Error>>;

fn answer<T, E: Debug>(got: Result<Result<T, E>, Result<Error, InvokeError>>) -> Answer<T> {
    got.map(|value| value.unwrap()).map_err(|refusal| refusal.ok())
}

struct Row {
    seat: u32,
    who: usize,
    /// The classes it is charged for, counted from 0.
    charged: Vec<usize>,
    ended: bool,
}

struct Notebook {
    terms: Terms,
    token: usize,
    school: usize,
    /// When each class was marked.
    marks: Vec<u64>,
    rows: Vec<Row>,
    /// Refunds the token refused when the school ended a seat.
    owed: BTreeMap<usize, i128>,
    /// What each person has put into the course so far. Less than nothing for a school that earned more than it paid.
    put_in: [i128; PEOPLE],
    collected: i128,
    disputed: u32,
    removed: u32,
    stopped: bool,
}

impl Notebook {
    fn last(&self) -> u64 {
        self.marks.last().copied().unwrap_or(self.terms.starts)
    }

    fn finished(&self) -> bool {
        self.marks.len() == self.terms.classes as usize
    }

    fn silent(&self, now: u64) -> bool {
        !self.finished() && now > self.last() + self.terms.silence
    }

    fn over(&self, now: u64) -> bool {
        self.stopped || self.finished() || self.silent(now)
    }

    fn open(&self, class: usize, now: u64) -> bool {
        now < self.marks[class] + self.terms.objection
    }

    fn fees(&self, classes: usize) -> i128 {
        self.terms.fee * classes as i128
    }

    fn unused(&self) -> i128 {
        self.fees(self.terms.classes as usize - self.marks.len())
    }

    /// The row that has this seat now.
    fn row(&self, seat: u32) -> Answer<usize> {
        let has_it = self.rows.iter().position(|row| row.seat == seat && !row.ended);
        let had_it = self.rows.iter().any(|row| row.seat == seat);
        has_it.ok_or(Some(if had_it { Error::SeatEnded } else { Error::NotFound }))
    }

    fn end(&mut self, row: usize, uncharged: &[usize], paid: i128) {
        self.rows[row].ended = true;
        self.rows[row].charged.retain(|class| !uncharged.contains(class));
        self.put_in[self.rows[row].who] -= paid;
    }

    fn join(&mut self, now: u64, seat: u32, who: usize, frozen: &[bool]) -> Answer<i128> {
        if self.over(now) {
            return Err(Some(Error::CourseOver));
        }
        if seat >= self.terms.seats {
            return Err(Some(Error::NotFound));
        }
        if self.row(seat).is_ok() {
            return Err(Some(Error::SeatTaken));
        }
        if self.rows.iter().any(|row| row.who == who) {
            return Err(Some(Error::AlreadyJoined));
        }
        if frozen[who] {
            return Err(None);
        }
        self.rows.push(Row { seat, who, charged: Vec::new(), ended: false });
        self.put_in[who] += self.unused();
        Ok(self.unused())
    }

    fn hold(&mut self, now: u64) -> Answer<u32> {
        if self.over(now) {
            return Err(Some(Error::CourseOver));
        }
        if self.rows.iter().all(|row| row.ended) {
            return Err(Some(Error::NobodyEnrolled));
        }
        let due = if self.marks.is_empty() { self.terms.starts } else { self.last() + self.terms.gap };
        if now < due {
            return Err(Some(Error::TooSoon));
        }
        let class = self.marks.len();
        self.marks.push(now);
        self.rows.iter_mut().filter(|row| !row.ended).for_each(|row| row.charged.push(class));
        Ok(self.marks.len() as u32)
    }

    fn leave(&mut self, now: u64, seat: u32, accepts: u32, frozen: &[bool]) -> Answer<i128> {
        let row = self.row(seat)?;
        let refused: Vec<usize> = (0..self.marks.len()).filter(|class| *class >= accepts as usize).collect();
        if refused.iter().any(|class| !self.rows[row].charged.contains(class) || !self.open(*class, now)) {
            return Err(Some(Error::TooLateToObject));
        }
        let back = self.unused() + self.fees(refused.len());
        if back > 0 && frozen[self.rows[row].who] {
            return Err(Some(Error::TokenRefused));
        }
        self.disputed += refused.len() as u32;
        self.end(row, &refused, back);
        Ok(back)
    }

    fn remove(&mut self, now: u64, seat: u32, who: usize, frozen: &[bool]) -> Answer<i128> {
        let row = self.row(seat)?;
        if self.rows[row].who != who {
            return Err(Some(Error::SeatEnded));
        }
        let open: Vec<usize> = self.rows[row].charged.iter().copied().filter(|class| self.open(*class, now)).collect();
        let due = self.unused() + self.fees(open.len());
        let kept = due > 0 && frozen[who];
        if kept {
            self.owed.insert(who, due);
        }
        self.removed += 1;
        self.end(row, &open, if kept { 0 } else { due });
        Ok(due)
    }

    fn claim(&mut self, who: usize, frozen: &[bool]) -> Answer<i128> {
        let amount = *self.owed.get(&who).ok_or(Some(Error::NothingToReturn))?;
        if frozen[who] {
            return Err(Some(Error::TokenRefused));
        }
        self.owed.remove(&who);
        self.put_in[who] -= amount;
        Ok(amount)
    }

    fn give_back(&mut self, now: u64, seats: &[u32], frozen: &[bool]) -> Answer<i128> {
        if !self.stopped && !self.silent(now) {
            return Err(Some(Error::StillRunning));
        }
        if (0..self.marks.len()).any(|class| self.open(class, now)) {
            return Err(Some(Error::FamilyCanStillObject));
        }
        let (back, mut ended) = (self.unused(), 0);
        for seat in seats {
            let Ok(row) = self.row(*seat) else { continue };
            if !frozen[self.rows[row].who] {
                self.end(row, &[], back);
                ended += 1;
            }
        }
        if ended == 0 { Err(Some(Error::NothingToReturn)) } else { Ok(back * ended) }
    }

    fn stop(&mut self, now: u64) -> Answer<()> {
        if self.over(now) {
            return Err(Some(Error::CourseOver));
        }
        self.stopped = true;
        Ok(())
    }

    fn earned(&self, now: u64) -> i128 {
        let settled = self.rows.iter().flat_map(|row| &row.charged).filter(|class| !self.open(**class, now)).count();
        self.fees(settled) - self.collected
    }

    fn collect(&mut self, now: u64, frozen: &[bool]) -> Answer<i128> {
        let amount = self.earned(now);
        if amount == 0 {
            return Err(Some(Error::NothingToCollect));
        }
        if frozen[self.school] {
            return Err(None);
        }
        self.collected += amount;
        self.put_in[self.school] -= amount;
        Ok(amount)
    }

    /// Everything the contract should be holding for this course, added up by who it belongs to.
    fn holds(&self) -> i128 {
        let charged: usize = self.rows.iter().map(|row| row.charged.len()).sum();
        let seated = self.rows.iter().filter(|row| !row.ended).count() as i128;
        self.unused() * seated + self.fees(charged) - self.collected + self.owed.values().sum::<i128>()
    }
}

/// Every answer that has to come up, so that a change to the dice cannot quietly make this test prove less.
const ANSWERS: [&str; 34] = [
    "join Ok", "join CourseOver", "join NotFound", "join SeatTaken", "join AlreadyJoined", "join the token's",
    "hold Ok", "hold CourseOver", "hold NobodyEnrolled", "hold TooSoon",
    "leave Ok", "leave NotFound", "leave SeatEnded", "leave TooLateToObject", "leave TokenRefused",
    "remove Ok", "remove NotFound", "remove SeatEnded", "remove kept",
    "claim Ok", "claim NothingToReturn", "claim TokenRefused",
    "give_back Ok", "give_back StillRunning", "give_back FamilyCanStillObject", "give_back NothingToReturn",
    "stop Ok", "stop CourseOver", "stop silent", "stop finished",
    "collect Ok", "collect NothingToCollect", "collect the token's",
    "open Ok",
];

#[test]
fn every_answer_and_every_balance_matches_a_second_version_of_the_rules() {
    let mut seen = BTreeSet::new();
    for seed in 1..=60 {
        play(seed, &mut seen);
    }
    for expected in ANSWERS {
        assert!(seen.contains(expected), "{expected} never came up");
    }
}

fn play(seed: u64, seen: &mut BTreeSet<std::string::String>) {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15);
    let mut roll = |n: u64| {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        (x >> 11) % n
    };
    let env = quiet_env();
    let app = RollcallClient::new(&env, &env.register(Rollcall, (Floors { gap: 1, objection: 1 },)));
    let tokens = [0, 1].map(|_| {
        let token = env.register_stellar_asset_contract_v2(Address::generate(&env));
        token.issuer().set_flag(IssuerFlags::RevocableFlag);
        token.address()
    });
    // The first two are also the schools.
    let people: [Address; PEOPLE] = std::array::from_fn(|_| Address::generate(&env));
    for token in &tokens {
        people.iter().for_each(|who| StellarAssetClient::new(&env, token).mint(who, &RICH));
    }
    let mut frozen = [[false; PEOPLE]; 2];
    let mut books: Vec<Notebook> = Vec::new();

    for step in 0..150 {
        let now = env.ledger().timestamp();
        if step < 3 || roll(20) == 0 {
            let gap = [1, 7, 100][roll(3) as usize];
            let objection = [1, gap / 2 + 1, gap, gap * 3 + 1, gap * 10 - 1][roll(5) as usize];
            let silence = gap.max(objection) + 1 + roll(2_000);
            let (token, school) = (roll(2) as usize, roll(2) as usize);
            let terms = Terms {
                school: people[school].clone(),
                name: String::from_str(&env, "x"),
                token: tokens[token].clone(),
                fee: 1 + i128::from(roll(1_000)),
                classes: 1 + roll(14) as u32,
                seats: 1 + roll(4) as u32,
                starts: now + roll(60) - roll(silence.min(30)),
                gap,
                objection,
                silence,
            };
            assert_eq!(app.open(&terms), books.len() as u32);
            seen.insert("open Ok".into());
            books.push(Notebook {
                terms,
                token,
                school,
                marks: Vec::new(),
                rows: Vec::new(),
                owed: BTreeMap::new(),
                put_in: [0; PEOPLE],
                collected: 0,
                disputed: 0,
                removed: 0,
                stopped: false,
            });
        }

        // Mostly the newest courses, because the older ones tend to be over.
        let id = books.len() - 1 - roll(4.min(books.len() as u64)) as usize;
        let (book, id) = (&mut books[id], id as u32);
        let ice = frozen[book.token];
        let (who, seat) = (roll(PEOPLE as u64) as usize, roll(5) as u32);
        let was = (book.silent(now), book.finished(), book.owed.len());
        let (call, expected, got): (_, Answer<i128>, Answer<i128>) = match roll(27) {
            0..=5 => ("join", book.join(now, seat, who, &ice), answer(app.try_join(&id, &seat, &people[who]))),
            6..=12 => ("hold", book.hold(now).map(i128::from), answer(app.try_hold(&id)).map(i128::from)),
            13 | 14 => {
                let held = book.marks.len() as u32;
                let some = roll(u64::from(held) + 1) as u32;
                let accepts = [0, some, held.saturating_sub(1), held, held + 1, u32::MAX][roll(6) as usize];
                ("leave", book.leave(now, seat, accepts, &ice), answer(app.try_leave(&id, &seat, &accepts)))
            }
            15 | 16 => {
                // Usually the family that has the seat, and sometimes another.
                let who = book.row(seat).ok().filter(|_| roll(5) > 0).map_or(who, |row| book.rows[row].who);
                ("remove", book.remove(now, seat, who, &ice), answer(app.try_remove(&id, &seat, &people[who])))
            }
            17 | 18 => {
                let who = book.owed.keys().next().copied().unwrap_or(who);
                ("claim", book.claim(who, &ice), answer(app.try_claim(&id, &people[who])))
            }
            19 | 20 => {
                let seats: Vec<u32> = (0..roll(7)).map(|_| roll(5) as u32).collect();
                let list = soroban_sdk::Vec::from_slice(&env, &seats);
                ("give_back", book.give_back(now, &seats, &ice), answer(app.try_give_back(&id, &list)))
            }
            21 if roll(5) == 0 || book.over(now) => {
                ("stop", book.stop(now).map(|()| 0), answer(app.try_stop(&id)).map(|()| 0))
            }
            22 | 23 => ("collect", book.collect(now, &ice), answer(app.try_collect(&id))),
            _ => {
                // Often someone who is owed money, so that it can be claimed again.
                let who = book.owed.keys().next().copied().filter(|_| roll(2) == 0).unwrap_or(who);
                let token = book.token;
                frozen[token][who] = !frozen[token][who];
                StellarAssetClient::new(&env, &tokens[token]).set_authorized(&people[who], &!frozen[token][who]);
                continue;
            }
        };
        assert_eq!(got, expected, "seed {seed}, step {step}: {call}");
        seen.insert(match expected {
            Ok(_) if call == "remove" && book.owed.len() > was.2 => "remove kept".into(),
            Ok(_) => std::format!("{call} Ok"),
            Err(None) => std::format!("{call} the token's"),
            Err(Some(_)) if call == "stop" && was.0 => "stop silent".into(),
            Err(Some(_)) if call == "stop" && was.1 => "stop finished".into(),
            Err(Some(error)) => std::format!("{call} {error:?}"),
        });

        let course = app.course(&id);
        assert_eq!(
            (course.earned, course.collected, course.disputed, course.removed, course.stopped),
            (book.earned(now), book.collected, book.disputed, book.removed, book.stopped),
            "seed {seed}, step {step}: {call}",
        );
        let token = book.token;
        let sharing = || books.iter().filter(|book| book.token == token);
        let money = TokenClient::new(&env, &tokens[token]);
        let holds: i128 = sharing().map(Notebook::holds).sum();
        assert_eq!(money.balance(&app.address), holds, "seed {seed}, step {step}: {call}");
        // A refused call moved nothing in or out, so nobody else's money can have changed.
        for (i, person) in people.iter().enumerate().filter(|_| expected.is_ok()) {
            let put_in: i128 = sharing().map(|book| book.put_in[i]).sum();
            assert_eq!(money.balance(person), RICH - put_in, "seed {seed}, step {step}: {call}");
        }

        // Often to one second before, at, or after a limit of some course.
        let book = &books[books.len() - 1 - roll(3.min(books.len() as u64)) as usize];
        let first = book.marks.first().copied().unwrap_or(book.terms.starts);
        let from = if roll(3) == 0 { first } else { book.last() };
        let Terms { gap, objection, silence, .. } = book.terms;
        let limit = from + [0, gap, gap, gap, gap, gap, gap, objection, objection, silence][roll(10) as usize];
        let next = limit + roll(3) - 1;
        if next > now && (next - now < 12 || roll(3) == 0) {
            env.ledger().set_timestamp(next);
        }
    }

    // Everyone is paid what is theirs, and not one unit is left behind.
    env.ledger().with_mut(|l| l.timestamp += LONGEST);
    for (t, token) in tokens.iter().enumerate() {
        people.iter().for_each(|who| StellarAssetClient::new(&env, token).set_authorized(who, &true));
        for (id, book) in (0u32..).zip(&books).filter(|(_, book)| book.token == t) {
            book.rows.iter().filter(|row| !row.ended).for_each(|row| {
                app.leave(&id, &row.seat, &u32::MAX);
            });
            book.owed.keys().for_each(|who| {
                app.claim(&id, &people[*who]);
            });
            let _ = app.try_collect(&id);
        }
        assert_eq!(TokenClient::new(&env, token).balance(&app.address), 0, "seed {seed}");
    }
}
