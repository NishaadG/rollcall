#![no_std]
//! Prepaid class fees that a centre earns one class at a time.
//!
//! A family pays for the whole course, and the money waits here. Each class the centre marks as held moves one class
//! fee per seat towards the centre. Everything not yet used belongs to the family, who can take it back at any time.
//!
//! This contract has no admin, no upgrade and no arbitrator, so nobody here can move that money anywhere else. The
//! token's own rules still apply: an issuer that can freeze or claw back its token can do so here too.

mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, token, Address, Env, Vec};

pub use types::{Course, Error, Floors, Mark, Seat, Terms};
use types::{ClassMarked, Collected, CourseOpened, CourseStopped, Joined, Key, Refunded, Removed};

/// Limits that keep every call small enough to run, whatever terms a centre picks.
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
        env.storage().instance().set(&Key::Floors, &floors);
    }

    /// Publishes a course. Its terms can never change afterwards.
    pub fn open(env: Env, terms: Terms) -> Result<u32, Error> {
        terms.centre.require_auth();
        check(&env, &terms)?;

        let id: u32 = env.storage().instance().get(&Key::Courses).unwrap_or(0);
        env.storage().instance().set(&Key::Courses, &(id + 1));
        CourseOpened { course: id, centre: terms.centre.clone(), name: terms.name.clone() }.publish(&env);
        let course = Course {
            last: terms.starts,
            terms,
            held: 0,
            seats: 0,
            pending: Vec::new(&env),
            earned: 0,
            collected: 0,
            disputed: 0,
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
        // Without this, a family could step out for every class and pay for none of them.
        if env.storage().persistent().has(&Key::Left(course, family.clone())) {
            return Err(Error::CannotReturn);
        }

        let s = Seat { family: family.clone(), from: c.held, until: None, not_held: 0, refund: 0 };
        let paid = c.unused();
        c.seats += 1;
        save(&env, course, &c);
        save_seat(&env, course, seat, &s);
        token::Client::new(&env, &c.terms.token).transfer(&family, env.current_contract_address(), &paid);
        Joined { course, family, seat, paid }.publish(&env);
        Ok(paid)
    }

    /// The centre marks one class as held. Returns how many have been held so far.
    pub fn hold(env: Env, course: u32) -> Result<u32, Error> {
        let mut c = load(&env, course)?;
        c.terms.centre.require_auth();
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
        bar(&env, course, &s.family);
        let ended = Seat { until: Some(c.held), not_held, ..s };
        let back = end_seat(&env, course, seat, &mut c, ended, not_held)?;
        save(&env, course, &c);
        Ok(back)
    }

    /// The centre ends a seat, for example of a family that attends and then says it was not taught.
    ///
    /// The family gets back everything that is not final, including classes it could still object to. A centre can
    /// refuse to go on teaching someone, but it cannot make money by it.
    pub fn remove(env: Env, course: u32, seat: u32) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        c.terms.centre.require_auth();
        let s = load_seat(&env, course, seat)?;
        if s.until.is_some() {
            return Err(Error::SeatEnded);
        }
        c.settle(env.ledger().timestamp());
        let open = c.open_to_objection(&s);
        bar(&env, course, &s.family);
        Removed { course, seat }.publish(&env);
        let ended = Seat { until: Some(c.held - open), ..s };
        let back = end_seat(&env, course, seat, &mut c, ended, open)?;
        save(&env, course, &c);
        Ok(back)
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
            let ended = Seat { until: Some(c.held), ..s };
            total += end_seat(&env, course, seat, &mut c, ended, 0).unwrap_or(0);
        }
        if c.seats == taken {
            return Err(Error::NothingToReturn);
        }
        save(&env, course, &c);
        Ok(total)
    }

    /// The centre ends the course early. No class can be marked after this.
    pub fn stop(env: Env, course: u32) -> Result<(), Error> {
        let mut c = load(&env, course)?;
        c.terms.centre.require_auth();
        if c.stopped {
            return Err(Error::CourseOver);
        }
        c.stopped = true;
        save(&env, course, &c);
        CourseStopped { course, held: c.held }.publish(&env);
        Ok(())
    }

    /// Pays the centre for every class nobody can object to any more.
    pub fn collect(env: Env, course: u32) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        c.terms.centre.require_auth();
        c.settle(env.ledger().timestamp());
        let amount = c.earned;
        if amount == 0 {
            return Err(Error::NothingToCollect);
        }
        c.earned = 0;
        c.collected += amount;
        save(&env, course, &c);
        token::Client::new(&env, &c.terms.token).transfer(&env.current_contract_address(), &c.terms.centre, &amount);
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
        && t.gap >= floors.gap.max(1)
        && t.objection >= floors.objection
        && t.silence <= LONGEST
        // A course is only called silent after every objection has had its time, and after the next class was due.
        && t.objection < t.silence
        && t.gap < t.silence
        // Keeps the list of classes waiting for objections short.
        && t.objection / t.gap < MOST_PENDING;
    if fits { Ok(()) } else { Err(Error::BadTerms) }
}

/// Pays a family for every unused class and for the latest `unpaid` marked ones, and records how its seat ended. If the
/// token refuses, nothing changes. The caller saves the course.
fn end_seat(env: &Env, course: u32, seat: u32, c: &mut Course, ended: Seat, unpaid: u32) -> Result<i128, Error> {
    let amount = c.unused() + c.terms.fee * i128::from(unpaid);
    if amount > 0 {
        let paid = token::Client::new(env, &c.terms.token).try_transfer(
            &env.current_contract_address(),
            &ended.family,
            &amount,
        );
        if !matches!(paid, Ok(Ok(()))) {
            return Err(Error::TokenRefused);
        }
    }
    c.release(unpaid);
    let s = Seat { refund: amount, ..ended };
    save_seat(env, course, seat, &s);
    Refunded { course, family: s.family, seat, amount, not_held: s.not_held }.publish(env);
    Ok(amount)
}

/// Remembers that a family left, so that it cannot take a seat in the same course again.
fn bar(env: &Env, course: u32, family: &Address) {
    let key = Key::Left(course, family.clone());
    env.storage().persistent().set(&key, &());
    keep(env, &key);
}

fn load(env: &Env, id: u32) -> Result<Course, Error> {
    env.storage().persistent().get(&Key::Course(id)).ok_or(Error::NotFound)
}

fn load_seat(env: &Env, course: u32, seat: u32) -> Result<Seat, Error> {
    env.storage().persistent().get(&Key::Seat(course, seat)).ok_or(Error::NotFound)
}

fn save(env: &Env, id: u32, course: &Course) {
    let key = Key::Course(id);
    env.storage().persistent().set(&key, course);
    keep(env, &key);
}

fn save_seat(env: &Env, course: u32, number: u32, seat: &Seat) {
    let key = Key::Seat(course, number);
    env.storage().persistent().set(&key, seat);
    keep(env, &key);
}

/// Asks the network to keep an entry, and the contract itself, for as long as it allows. Doing that again within a day
/// would cost a fee and gain nothing. An entry that does run out is archived, not lost: the next call brings it back.
fn keep(env: &Env, key: &Key) {
    let most = env.storage().max_ttl();
    let nearly = most.saturating_sub(DAY_OF_LEDGERS);
    env.storage().persistent().extend_ttl(key, nearly, most);
    env.storage().instance().extend_ttl(nearly, most);
}
