#![no_std]
//! Prepaid class fees that a school earns one class at a time.
//!
//! A family pays for the whole course, and the money waits here. Each class the school marks as held moves one class
//! fee per seat towards the school. Everything not yet used belongs to the family, who can take it back at any time.
//!
//! This contract has no admin, no upgrade and no arbitrator, so nobody here can move that money anywhere else. The
//! token's own rules still apply: an issuer that can freeze or claw back its token can do so here too.

mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, panic_with_error, token, Address, Env, IntoVal, Val, Vec};

pub use types::{Course, Error, Floors, Mark, Seat, Terms};
use types::{Claimed, ClassMarked, Collected, CourseOpened, CourseStopped, Joined, Key, Owed, Refunded, Removed};

/// Limits that keep every call small enough to run, whatever terms a school picks.
pub const MOST_CLASSES: u32 = 400;
pub const MOST_SEATS: u32 = 200;
pub const MOST_PENDING: u64 = 10;
pub const LONGEST: u64 = 366 * 24 * 60 * 60;
pub const LARGEST_FEE: i128 = 1_000_000_000_000_000;
pub const LONGEST_NAME: u32 = 80;
/// About a day, at five seconds a ledger.
const DAY_OF_LEDGERS: u32 = 17_280;

#[contract]
pub struct Rollcall;

#[contractimpl]
impl Rollcall {
    /// Fixes the shortest times any course here may promise. A real deployment needs hours and days. The public demo
    /// uses seconds, so that a whole course fits in a few minutes.
    pub fn __constructor(env: Env, floors: Floors) {
        // Below this range families would have no time to object. Above it, no terms could ever pass `check`.
        let usable = 1..LONGEST;
        if !usable.contains(&floors.gap) || !usable.contains(&floors.objection) {
            panic_with_error!(&env, Error::BadTerms);
        }
        env.storage().instance().set(&Key::Floors, &floors);
    }

    /// Publishes a course. Its terms can never change afterwards.
    pub fn open(env: Env, terms: Terms) -> Result<u32, Error> {
        terms.school.require_auth();
        check(&env, &terms)?;

        let id: u32 = env.storage().instance().get(&Key::Courses).unwrap_or(0);
        env.storage().instance().set(&Key::Courses, &(id + 1));
        CourseOpened { course: id, school: terms.school.clone(), name: terms.name.clone() }.publish(&env);
        let course = Course {
            last: terms.starts,
            terms,
            held: 0,
            seats: 0,
            pending: Vec::new(&env),
            earned: 0,
            collected: 0,
            disputed: 0,
            removed: 0,
            stopped: false,
        };
        save(&env, id, &course);
        Ok(id)
    }

    /// Takes a free seat and pays for every class still to come. Returns what was paid.
    ///
    /// The family picks the seat. If the contract handed out the next number instead, two families joining in the same
    /// few seconds would be given the same one, and one of them would fail.
    pub fn join(env: Env, course: u32, seat: u32, family: Address) -> Result<i128, Error> {
        family.require_auth();
        let mut c = load(&env, course)?;
        if c.is_over(env.ledger().timestamp()) {
            return Err(Error::CourseOver);
        }
        if seat >= c.terms.seats {
            return Err(Error::NotFound);
        }
        if load_seat(&env, course, seat).is_ok_and(|s| s.until.is_none()) {
            return Err(Error::SeatTaken);
        }
        // Otherwise a family could step out for every class, or refuse to pay for one seat and stay on in a second.
        let joined = Key::Joined(course, family.clone());
        if env.storage().persistent().has(&joined) {
            return Err(Error::AlreadyJoined);
        }

        let s = Seat { family: family.clone(), from: c.held, until: None, not_held: 0, refund: 0 };
        let paid = c.unused();
        c.seats += 1;
        save(&env, course, &c);
        save_seat(&env, course, seat, &s);
        store(&env, &joined, &());
        let (money, here) = (token::Client::new(&env, &c.terms.token), env.current_contract_address());
        let before = money.balance(&here);
        money.transfer(&family, &here, &paid);
        // A token that keeps a part for itself would leave too little here, and another course would pay for that.
        if money.balance(&here) - before != paid {
            return Err(Error::TokenRefused);
        }
        Joined { course, family, seat, paid }.publish(&env);
        Ok(paid)
    }

    /// The school marks one class as held. Returns how many have been held so far.
    pub fn hold(env: Env, course: u32) -> Result<u32, Error> {
        let mut c = load(&env, course)?;
        c.terms.school.require_auth();
        let now = env.ledger().timestamp();
        if c.is_over(now) {
            return Err(Error::CourseOver);
        }
        if c.seats == 0 {
            return Err(Error::NobodyEnrolled);
        }
        if now < c.next_class() {
            return Err(Error::TooSoon);
        }

        c.settle(now);
        c.pending.push_back(Mark { at: now, seats: c.seats });
        c.held += 1;
        c.last = now;
        save(&env, course, &c);
        ClassMarked { course, class: c.held, seats: c.seats }.publish(&env);
        Ok(c.held)
    }

    /// The family leaves for good and takes back every class that was not used.
    ///
    /// `accepts` is how many of the course's classes the family agrees were held. Any marked after that did not happen,
    /// and their fees come back too, as long as the time to object has not passed. It counts classes agreed rather than
    /// classes refused, so a class marked while this call is on its way cannot change what it means.
    pub fn leave(env: Env, course: u32, seat: u32, accepts: u32) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        let s = load_seat(&env, course, seat)?;
        s.family.require_auth();
        if s.until.is_some() {
            return Err(Error::SeatEnded);
        }
        c.settle(env.ledger().timestamp());
        let not_held = c.held.saturating_sub(accepts);
        if not_held > c.open_to_objection(&s) {
            return Err(Error::TooLateToObject);
        }
        c.disputed += not_held;
        let ended = Seat { until: Some(c.held), not_held, refund: c.due(not_held), ..s };
        if !refund(&env, course, seat, &c, &ended) {
            return Err(Error::TokenRefused);
        }
        c.release(not_held);
        save_seat(&env, course, seat, &ended);
        save(&env, course, &c);
        Ok(ended.refund)
    }

    /// The school ends a seat, for example of a family that attends and then says it was not taught.
    ///
    /// The family gets back everything that is not final, including classes it could still object to. A school can
    /// refuse to go on teaching someone, but it cannot make money by it. Returns what the family is due.
    ///
    /// The school names the family as well as the seat, because someone else may have taken the seat a moment ago. If
    /// the token refuses to pay, the seat ends all the same and the money waits for `claim`. Otherwise a family could
    /// keep its seat by making its own account refuse money.
    pub fn remove(env: Env, course: u32, seat: u32, family: Address) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        c.terms.school.require_auth();
        let s = load_seat(&env, course, seat)?;
        if s.until.is_some() || s.family != family {
            return Err(Error::SeatEnded);
        }
        c.settle(env.ledger().timestamp());
        let open = c.open_to_objection(&s);
        let ended = Seat { until: Some(c.held - open), refund: c.due(open), ..s };
        Removed { course, seat }.publish(&env);
        if !refund(&env, course, seat, &c, &ended) {
            store(&env, &Key::Owed(course, family.clone()), &ended.refund);
            Owed { course, family, seat, amount: ended.refund }.publish(&env);
        }
        c.removed += 1;
        c.release(open);
        save_seat(&env, course, seat, &ended);
        save(&env, course, &c);
        Ok(ended.refund)
    }

    /// Pays a family what the token refused to pay when the school ended its seat. Anyone can call this, and the money
    /// can only go to that family.
    pub fn claim(env: Env, course: u32, family: Address) -> Result<i128, Error> {
        let c = load(&env, course)?;
        let key = Key::Owed(course, family.clone());
        let amount = env.storage().persistent().get(&key).ok_or(Error::NothingToReturn)?;
        if !pay(&env, &c.terms.token, &family, amount) {
            return Err(Error::TokenRefused);
        }
        env.storage().persistent().remove(&key);
        Claimed { course, family, amount }.publish(&env);
        Ok(amount)
    }

    /// Sends the unused money of these seats back to their families once the course has stopped or gone silent.
    /// Returns the total. Anyone can call this, and the money can only go to the family that paid it.
    ///
    /// Seats that cannot be paid are skipped, so one family with a frozen account does not hold up the others.
    pub fn give_back(env: Env, course: u32, seats: Vec<u32>) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        let now = env.ledger().timestamp();
        if !(c.stopped || c.is_silent(now)) {
            return Err(Error::StillRunning);
        }
        c.settle(now);
        // The family may still want to object to the last classes, and only they can do that.
        if !c.pending.is_empty() {
            return Err(Error::FamilyCanStillObject);
        }
        let taken = c.seats;
        let mut total = 0;
        for seat in seats {
            let Ok(s) = load_seat(&env, course, seat) else { continue };
            if s.until.is_some() {
                continue;
            }
            let ended = Seat { until: Some(c.held), refund: c.unused(), ..s };
            if refund(&env, course, seat, &c, &ended) {
                c.release(0);
                save_seat(&env, course, seat, &ended);
                total += ended.refund;
            }
        }
        if c.seats == taken {
            return Err(Error::NothingToReturn);
        }
        save(&env, course, &c);
        Ok(total)
    }

    /// The school ends the course early. No class can be marked after this.
    ///
    /// A course that is already over stays as it is, so a school that went silent cannot rewrite that afterwards.
    pub fn stop(env: Env, course: u32) -> Result<(), Error> {
        let mut c = load(&env, course)?;
        c.terms.school.require_auth();
        if c.is_over(env.ledger().timestamp()) {
            return Err(Error::CourseOver);
        }
        c.stopped = true;
        save(&env, course, &c);
        CourseStopped { course, held: c.held }.publish(&env);
        Ok(())
    }

    /// Pays the school for every class nobody can object to any more.
    pub fn collect(env: Env, course: u32) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        c.terms.school.require_auth();
        c.settle(env.ledger().timestamp());
        let amount = c.earned;
        if amount == 0 {
            return Err(Error::NothingToCollect);
        }
        c.earned = 0;
        c.collected += amount;
        save(&env, course, &c);
        token::Client::new(&env, &c.terms.token).transfer(&env.current_contract_address(), &c.terms.school, &amount);
        Collected { course, amount }.publish(&env);
        Ok(amount)
    }

    /// The shortest times any course here may promise.
    pub fn floors(env: Env) -> Floors {
        env.storage().instance().get(&Key::Floors).unwrap()
    }

    /// How many courses have been opened. They are numbered from 0.
    pub fn courses(env: Env) -> u32 {
        env.storage().instance().get(&Key::Courses).unwrap_or(0)
    }

    /// A course as it stands now, with `earned` counting every class that can no longer be objected to.
    pub fn course(env: Env, course: u32) -> Result<Course, Error> {
        let mut c = load(&env, course)?;
        c.settle(env.ledger().timestamp());
        Ok(c)
    }

    /// The last family to take a seat, whether or not it still has it.
    pub fn seat(env: Env, course: u32, seat: u32) -> Result<Seat, Error> {
        load_seat(&env, course, seat)
    }
}

fn check(env: &Env, t: &Terms) -> Result<(), Error> {
    let now = env.ledger().timestamp();
    let floors = Rollcall::floors(env.clone());
    let fits = t.fee > 0
        && t.fee <= LARGEST_FEE
        && (1..=MOST_CLASSES).contains(&t.classes)
        && (1..=MOST_SEATS).contains(&t.seats)
        && (1..=LONGEST_NAME).contains(&t.name.len())
        && t.starts <= now.saturating_add(LONGEST)
        && t.starts.saturating_add(t.silence) > now
        && t.gap >= floors.gap
        && t.objection >= floors.objection
        && t.silence <= LONGEST
        // A course is only called silent after every objection has had its time, and after the next class was due.
        && t.objection < t.silence
        && t.gap < t.silence
        // Keeps the list of classes waiting for objections short.
        && t.objection / t.gap < MOST_PENDING;
    if fits { Ok(()) } else { Err(Error::BadTerms) }
}

/// Pays the family of a seat that ends, and announces it. Returns false if the token refuses, and then nothing changed.
fn refund(env: &Env, course: u32, seat: u32, c: &Course, ended: &Seat) -> bool {
    let (family, amount) = (ended.family.clone(), ended.refund);
    if amount > 0 && !pay(env, &c.terms.token, &family, amount) {
        return false;
    }
    Refunded { course, family, seat, amount, not_held: ended.not_held }.publish(env);
    true
}

/// Returns false if the token refuses, and then no money moved.
fn pay(env: &Env, token: &Address, to: &Address, amount: i128) -> bool {
    let sent = token::Client::new(env, token).try_transfer(&env.current_contract_address(), to, &amount);
    let Ok(answer) = sent else { return false };
    // The standard has no answer here. A token that gives one may have moved the money, so the whole call is undone.
    answer.unwrap();
    true
}

fn load(env: &Env, id: u32) -> Result<Course, Error> {
    env.storage().persistent().get(&Key::Course(id)).ok_or(Error::NotFound)
}

fn load_seat(env: &Env, course: u32, seat: u32) -> Result<Seat, Error> {
    env.storage().persistent().get(&Key::Seat(course, seat)).ok_or(Error::NotFound)
}

fn save(env: &Env, id: u32, course: &Course) {
    store(env, &Key::Course(id), course);
}

fn save_seat(env: &Env, course: u32, number: u32, seat: &Seat) {
    store(env, &Key::Seat(course, number), seat);
}

fn store(env: &Env, key: &Key, value: &impl IntoVal<Env, Val>) {
    env.storage().persistent().set(key, value);
    keep(env, key);
}

/// Asks the network to keep an entry, and the contract itself, for as long as it allows. Doing that again within a day
/// would cost a fee and gain nothing. An entry that does run out is archived, not lost: the next call brings it back.
fn keep(env: &Env, key: &Key) {
    let most = env.storage().max_ttl();
    let nearly = most.saturating_sub(DAY_OF_LEDGERS);
    env.storage().persistent().extend_ttl(key, nearly, most);
    env.storage().instance().extend_ttl(nearly, most);
}
