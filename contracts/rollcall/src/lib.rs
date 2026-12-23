#![no_std]
//! Prepaid class fees that a centre earns one class at a time.
//!
//! A family pays for the whole course, and the money waits here. Each class the centre marks as held moves one class
//! fee per seat towards the centre. Everything not yet used belongs to the family, who can take it back at any time.
//! Nobody else can move it: there is no admin, no upgrade and no arbitrator.

mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, token, Address, Env, Vec};

pub use types::{Course, Error, Mark, Seat, Terms};
use types::{ClassMarked, Collected, CourseOpened, CourseStopped, Joined, Key, Refunded};

/// Limits that keep every call small enough to run, whatever terms a centre picks.
pub const MOST_CLASSES: u32 = 400;
pub const MOST_SEATS: u32 = 200;
pub const MOST_PENDING: u64 = 10;
pub const LONGEST: u64 = 366 * 24 * 60 * 60;
pub const LARGEST_FEE: i128 = 1_000_000_000_000_000;
pub const LONGEST_NAME: u32 = 80;

#[contract]
pub struct Rollcall;

#[contractimpl]
impl Rollcall {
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

        let s = Seat { family: family.clone(), from: c.held, until: None, not_held: 0, refund: 0 };
        let paid = c.unused(&s);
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

    /// The family leaves and takes back every class that was not used.
    ///
    /// `not_held` is how many of the latest marked classes did not happen. Their fees come back too, as long as the
    /// time to object has not passed. Saying so ends the seat, which is what keeps both sides honest: a family that
    /// makes it up loses the course, and a centre that makes up a class loses the family.
    pub fn leave(env: Env, course: u32, seat: u32, not_held: u32) -> Result<i128, Error> {
        let mut c = load(&env, course)?;
        let s = load_seat(&env, course, seat)?;
        s.family.require_auth();
        if s.until.is_some() {
            return Err(Error::SeatEnded);
        }
        c.settle(env.ledger().timestamp());
        if not_held > c.open_to_objection(&s) {
            return Err(Error::TooLateToObject);
        }
        let back = end_seat(&env, course, seat, &mut c, s, not_held);
        save(&env, course, &c);
        Ok(back)
    }

    /// Sends the unused money of these seats back to their families once the course has stopped or gone silent.
    /// Returns the total. Anyone can call this, and the money can only go to the family that paid it.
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
            let s = load_seat(&env, course, seat)?;
            // A family may have left on its own a moment ago. That must not hold up everyone else.
            if s.until.is_none() {
                total += end_seat(&env, course, seat, &mut c, s, 0);
            }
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
    let fits = t.fee > 0
        && t.fee <= LARGEST_FEE
        && (1..=MOST_CLASSES).contains(&t.classes)
        && (1..=MOST_SEATS).contains(&t.seats)
        && (1..=LONGEST_NAME).contains(&t.name.len())
        && t.starts <= now.saturating_add(LONGEST)
        && t.starts.saturating_add(t.silence) > now
        && t.gap > 0
        && t.silence <= LONGEST
        // A course is only called silent after every objection has had its time, and after the next class was due.
        && t.objection < t.silence
        && t.gap < t.silence
        // Keeps the list of classes waiting for objections short.
        && t.objection / t.gap < MOST_PENDING;
    if fits { Ok(()) } else { Err(Error::BadTerms) }
}

/// Ends a seat that is still taken and pays its family. The caller saves the course.
fn end_seat(env: &Env, course: u32, seat: u32, c: &mut Course, s: Seat, not_held: u32) -> i128 {
    let amount = c.unused(&s) + c.terms.fee * i128::from(not_held);
    c.release(not_held);
    let s = Seat { until: Some(c.held), not_held, refund: amount, ..s };
    save_seat(env, course, seat, &s);
    if amount > 0 {
        token::Client::new(env, &c.terms.token).transfer(&env.current_contract_address(), &s.family, &amount);
    }
    Refunded { course, family: s.family, seat, amount, not_held }.publish(env);
    amount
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

/// Asks the network to keep an entry for as long as it allows, and the contract itself with it.
fn keep(env: &Env, key: &Key) {
    let most = env.storage().max_ttl();
    env.storage().persistent().extend_ttl(key, most / 2, most);
    env.storage().instance().extend_ttl(most / 2, most);
}
