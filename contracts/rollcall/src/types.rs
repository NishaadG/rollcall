use soroban_sdk::{contracterror, contractevent, contracttype, Address, String, Vec};

// Numbered from 101 because a token's own errors pass through `join` unchanged, and Stellar's built-in tokens use the
// first few numbers.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// There is no course or seat with that number.
    NotFound = 101,
    /// The terms, or the shortest times given when deploying, are outside what the contract accepts.
    BadTerms = 102,
    /// The course was stopped, has gone silent, or has held all its classes.
    CourseOver = 103,
    /// The seat is taken.
    SeatTaken = 104,
    /// This account has already had a seat in this course. Each account gets one, once.
    AlreadyJoined = 105,
    /// The next class cannot be marked yet.
    TooSoon = 106,
    /// A class with nobody enrolled cannot be marked.
    NobodyEnrolled = 107,
    /// The seat was already given up, or another family has it now.
    SeatEnded = 108,
    /// The time to object to one of those classes has passed.
    TooLateToObject = 109,
    /// The course is still running, so only the family or the school can end a seat.
    StillRunning = 110,
    /// The last classes can still be objected to, so the family has to act first.
    FamilyCanStillObject = 111,
    /// No class has got past its objection time since the last collection.
    NothingToCollect = 112,
    /// There is no money that can be sent back now.
    NothingToReturn = 113,
    /// The token would not move the exact amount, for example because an account is frozen or it keeps a part itself.
    TokenRefused = 114,
}

/// The shortest times any course may promise. Set once, when the contract is deployed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Floors {
    /// Between two classes, so that a school cannot mark a whole course in one afternoon.
    pub gap: u64,
    /// To object to a class, so that a family has a real chance to.
    pub objection: u64,
}

/// What a school promises when it opens a course. Times are in seconds.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub school: Address,
    pub name: String,
    /// The token fees are paid in.
    pub token: Address,
    /// The fee for one class.
    pub fee: i128,
    pub classes: u32,
    /// Seats are numbered from 0 to one less than this.
    pub seats: u32,
    /// When the first class can be marked.
    pub starts: u64,
    /// The shortest time between two classes. The closer to the real timetable, the slower a dishonest school is.
    pub gap: u64,
    /// How long a family can say that a marked class did not happen.
    pub objection: u64,
    /// After this long without a class the course is over and unused money goes back.
    pub silence: u64,
}

/// A class that was marked and can still be objected to.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mark {
    pub at: u64,
    /// How many seats the school is paid for.
    pub seats: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Course {
    pub terms: Terms,
    /// Classes marked so far.
    pub held: u32,
    /// When the last class was marked, or when the course starts if there has been none.
    pub last: u64,
    /// Seats taken now.
    pub seats: u32,
    pub pending: Vec<Mark>,
    /// What the school can collect.
    pub earned: i128,
    pub collected: i128,
    /// Fees that families took back because, they said, the class did not happen.
    pub disputed: u32,
    /// Seats that the school ended.
    pub removed: u32,
    /// The school ended the course early.
    pub stopped: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Seat {
    pub family: Address,
    /// Classes already held when the family took this seat. It pays only for the ones after.
    pub from: u32,
    /// The class count when the seat ended, or nothing while the family still has it.
    pub until: Option<u32>,
    /// How many of the classes up to then the family said did not happen.
    pub not_held: u32,
    /// What the family got back. If the token refused when the school ended the seat, the family can `claim` it.
    pub refund: i128,
}

impl Course {
    /// Moves every class whose objection time has passed into `earned`.
    pub fn settle(&mut self, now: u64) {
        while let Some(mark) = self.pending.first() {
            if now < mark.at.saturating_add(self.terms.objection) {
                break;
            }
            self.earned += self.terms.fee * i128::from(mark.seats);
            self.pending.pop_front();
        }
    }

    /// True once the school has gone longer than it promised without a class. This cannot be undone.
    pub fn is_silent(&self, now: u64) -> bool {
        self.held < self.terms.classes && now > self.last.saturating_add(self.terms.silence)
    }

    pub fn is_over(&self, now: u64) -> bool {
        self.stopped || self.held == self.terms.classes || self.is_silent(now)
    }

    pub fn next_class(&self) -> u64 {
        if self.held == 0 {
            self.terms.starts
        } else {
            self.last.saturating_add(self.terms.gap)
        }
    }

    /// What each seat has paid for classes that have not been marked.
    pub fn unused(&self) -> i128 {
        self.terms.fee * i128::from(self.terms.classes - self.held)
    }

    /// What a family gets back when its seat ends: every unused class, and the latest `unpaid` marked ones.
    pub fn due(&self, unpaid: u32) -> i128 {
        self.unused() + self.terms.fee * i128::from(unpaid)
    }

    /// How many of the latest classes this seat can still say did not happen.
    pub fn open_to_objection(&self, seat: &Seat) -> u32 {
        self.pending.len().min(self.held - seat.from)
    }

    /// Takes one seat out of the course, and out of the latest `unpaid` classes the school would have been paid for.
    pub fn release(&mut self, unpaid: u32) {
        let marks = self.pending.len();
        for i in marks - unpaid..marks {
            let mut mark = self.pending.get_unchecked(i);
            mark.seats -= 1;
            self.pending.set(i, mark);
        }
        self.seats -= 1;
    }
}

#[contracttype]
pub enum Key {
    Courses,
    Course(u32),
    Seat(u32, u32),
    /// Set for good when an account takes a seat in a course.
    Joined(u32, Address),
    /// Money the token refused to pay when the school ended a seat.
    Owed(u32, Address),
    Floors,
}

#[contractevent]
pub struct CourseOpened {
    #[topic]
    pub course: u32,
    #[topic]
    pub school: Address,
    pub name: String,
}

#[contractevent]
pub struct Joined {
    #[topic]
    pub course: u32,
    #[topic]
    pub family: Address,
    pub seat: u32,
    pub paid: i128,
}

#[contractevent]
pub struct ClassMarked {
    #[topic]
    pub course: u32,
    pub class: u32,
    pub seats: u32,
}

#[contractevent]
pub struct Refunded {
    #[topic]
    pub course: u32,
    #[topic]
    pub family: Address,
    pub seat: u32,
    pub amount: i128,
    pub not_held: u32,
}

/// The school ended a seat. A `Refunded` event follows with the amount, or an `Owed` one if the token refused to pay.
#[contractevent]
pub struct Removed {
    #[topic]
    pub course: u32,
    pub seat: u32,
}

/// The token refused to pay a family whose seat the school ended. The money stays here until someone calls `claim`.
#[contractevent]
pub struct Owed {
    #[topic]
    pub course: u32,
    #[topic]
    pub family: Address,
    pub seat: u32,
    pub amount: i128,
}

/// A family was paid what it was owed.
#[contractevent]
pub struct Claimed {
    #[topic]
    pub course: u32,
    #[topic]
    pub family: Address,
    pub amount: i128,
}

#[contractevent]
pub struct CourseStopped {
    #[topic]
    pub course: u32,
    pub held: u32,
}

#[contractevent]
pub struct Collected {
    #[topic]
    pub course: u32,
    pub amount: i128,
}
