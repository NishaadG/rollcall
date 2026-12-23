extern crate std;

mod events;
mod kept;
mod model;
mod tokens;

use soroban_sdk::testutils::{Address as _, AuthorizedFunction, EnvTestConfig, IssuerFlags, Ledger as _};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{vec, Address, Env, InvokeError, String, Symbol};
use std::panic::catch_unwind;
use std::vec::Vec;

use crate::types::Key;
use crate::{Course, Error, Floors, Rollcall, RollcallClient, Terms};

const START: u64 = 1_800_000_000;
const HOUR: u64 = 60 * 60;
const DAY: u64 = 24 * HOUR;
const FEE: i128 = 500;
// The contract's limits. The site has them too, so they are written out again here: changing one has to be noticed.
const LARGEST_FEE: i128 = 1_000_000_000_000_000;
const MOST_CLASSES: u32 = 400;
const MOST_SEATS: u32 = 200;
const LONGEST: u64 = 366 * DAY;

struct World<'a> {
    env: Env,
    app: RollcallClient<'a>,
    money: TokenClient<'a>,
    school: Address,
}

/// Without the file that the test tools otherwise write for every test.
fn quiet_env() -> Env {
    let env = Env::new_with_config(EnvTestConfig { capture_snapshot_at_drop: false });
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    env
}

impl World<'_> {
    fn new() -> Self {
        let env = quiet_env();
        let school = Address::generate(&env);
        // A token whose issuer can freeze accounts, as the issuers of most real dollars can.
        let token = env.register_stellar_asset_contract_v2(Address::generate(&env));
        token.issuer().set_flag(IssuerFlags::RevocableFlag);
        let floors = Floors { gap: 12 * HOUR, objection: DAY };
        let app = RollcallClient::new(&env, &env.register(Rollcall, (floors,)));
        World { money: TokenClient::new(&env, &token.address()), app, school, env }
    }

    /// 24 daily classes of 500, two days to object, over after three quiet weeks.
    fn terms(&self) -> Terms {
        Terms {
            school: self.school.clone(),
            name: String::from_str(&self.env, "Evening Maths"),
            token: self.money.address.clone(),
            fee: FEE,
            classes: 24,
            seats: 30,
            starts: START,
            gap: 20 * HOUR,
            objection: 2 * DAY,
            silence: 21 * DAY,
        }
    }

    fn family(&self) -> Address {
        let family = Address::generate(&self.env);
        StellarAssetClient::new(&self.env, &self.money.address).mint(&family, &1_000_000);
        family
    }

    fn wait(&self, seconds: u64) {
        self.env.ledger().with_mut(|l| l.timestamp += seconds);
    }

    /// Marks one class a day.
    fn days(&self, course: u32, classes: u32) {
        for _ in 0..classes {
            self.app.hold(&course);
            self.wait(DAY);
        }
    }

    /// Takes a seat for a new family.
    fn enrol(&self, course: u32, seat: u32) -> Address {
        let family = self.family();
        self.app.join(&course, &seat, &family);
        family
    }

    /// The course exactly as it was last saved. `course` works out what has become final since then.
    fn saved(&self, course: u32) -> Course {
        self.env.as_contract(&self.app.address, || self.env.storage().persistent().get(&Key::Course(course)).unwrap())
    }

    /// Freezes an account, or unfreezes it.
    fn freeze(&self, family: &Address, frozen: bool) {
        StellarAssetClient::new(&self.env, &self.money.address).set_authorized(family, &!frozen);
    }

    fn send_home(&self, course: u32, seat: u32) -> Result<i128, Error> {
        self.app.try_give_back(&course, &vec![&self.env, seat]).map(|ok| ok.unwrap()).map_err(|e| e.unwrap())
    }

    fn spent(&self, family: &Address) -> i128 {
        1_000_000 - self.money.balance(family)
    }

    fn locked(&self) -> i128 {
        self.money.balance(&self.app.address)
    }
}

#[test]
fn a_family_pays_for_the_whole_course_and_the_school_is_paid_class_by_class() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.family();
    assert_eq!(w.app.join(&course, &0, &family), 24 * FEE);
    assert_eq!(w.spent(&family), 24 * FEE);
    assert_eq!(w.locked(), 24 * FEE);
    assert_eq!(w.money.balance(&w.school), 0);

    w.days(course, 24);
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), 24 * FEE);
    assert_eq!(w.money.balance(&w.school), 24 * FEE);
    assert_eq!(w.locked(), 0);
}

#[test]
fn a_class_is_only_collectable_once_nobody_can_object_to_it() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.app.hold(&course);
    w.wait(2 * DAY - 1);
    assert_eq!(w.app.try_collect(&course), Err(Ok(Error::NothingToCollect)));
    w.wait(1);
    assert_eq!(w.app.course(&course).earned, FEE);
    assert_eq!(w.app.collect(&course), FEE);
    assert_eq!(w.app.try_collect(&course), Err(Ok(Error::NothingToCollect)));
}

#[test]
fn leaving_returns_every_unused_class_at_once() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let (seat, family) = (0, w.enrol(course, 0));
    w.days(course, 7);
    assert_eq!(w.app.leave(&course, &seat, &7), 17 * FEE);
    assert_eq!(w.spent(&family), 7 * FEE);
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), 7 * FEE);
    assert_eq!(w.locked(), 0);
    assert_eq!(w.app.try_leave(&course, &seat, &7), Err(Ok(Error::SeatEnded)));
    assert_eq!(w.app.try_remove(&course, &seat, &family), Err(Ok(Error::SeatEnded)));
}

#[test]
fn a_late_joiner_pays_only_for_the_classes_still_to_come() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.days(course, 10);
    let (seat, late) = (1, w.enrol(course, 1));
    assert_eq!(w.spent(&late), 14 * FEE);
    // The tenth class can still be objected to, but not by someone who joined after it.
    assert_eq!(w.app.try_leave(&course, &seat, &9), Err(Ok(Error::TooLateToObject)));
    assert_eq!(w.app.leave(&course, &seat, &10), 14 * FEE);
    assert_eq!(w.spent(&late), 0);
}

#[test]
fn a_class_that_never_happened_is_returned_to_the_family_who_says_so() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let (seat, honest) = (0, w.enrol(course, 0));
    w.enrol(course, 1);
    w.days(course, 5);

    // Class 5 is one day old. Class 4 is exactly two days old, so it is final.
    assert_eq!(w.app.try_leave(&course, &seat, &3), Err(Ok(Error::TooLateToObject)));
    assert_eq!(w.app.leave(&course, &seat, &4), 20 * FEE);
    assert_eq!(w.spent(&honest), 4 * FEE);
    assert_eq!(w.app.course(&course).disputed, 1);

    // The school is still paid for the fifth class by the family that did not object.
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), 9 * FEE);
    assert_eq!(w.locked(), 19 * FEE);
}

#[test]
fn refusing_the_last_class_does_not_touch_the_fee_for_an_earlier_one() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.enrol(course, 1);
    w.days(course, 1);
    w.app.hold(&course);
    // Both classes are still open. This family agrees that the first was held.
    w.app.leave(&course, &0, &1);
    w.wait(DAY);
    assert_eq!(w.app.course(&course).earned, 2 * FEE);
    w.wait(DAY);
    assert_eq!(w.app.course(&course).earned, 3 * FEE);
}

#[test]
fn a_school_that_marks_classes_as_fast_as_it_can_gains_nothing_from_a_family_that_objects() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let (seat, family) = (0, w.enrol(course, 0));
    w.app.hold(&course);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::TooSoon)));
    w.wait(20 * HOUR);
    w.app.hold(&course);
    w.wait(20 * HOUR);
    w.app.hold(&course);
    assert_eq!(w.app.leave(&course, &seat, &0), 24 * FEE);
    assert_eq!(w.spent(&family), 0);
    w.wait(2 * DAY);
    assert_eq!(w.app.try_collect(&course), Err(Ok(Error::NothingToCollect)));
}

#[test]
fn when_the_school_goes_quiet_anyone_can_send_the_money_home() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let families: Vec<Address> = (0..3).map(|seat| w.enrol(course, seat)).collect();
    w.days(course, 6);
    // The last class was one day ago, so twenty more days is exactly the limit and one second more is past it.
    w.wait(20 * DAY);
    assert_eq!(w.send_home(course, 0), Err(Error::StillRunning));
    w.wait(1);
    // One family leaves by itself first. It is skipped, and the others are still paid.
    assert_eq!(w.app.leave(&course, &1, &6), 18 * FEE);
    w.env.mock_auths(&[]);
    assert_eq!(w.app.give_back(&course, &vec![&w.env, 0, 1, 2, 2, 9]), 2 * 18 * FEE);
    assert_eq!(w.send_home(course, 0), Err(Error::NothingToReturn));
    assert_eq!(w.app.course(&course).seats, 0);
    for f in &families {
        assert_eq!(w.spent(f), 6 * FEE);
    }
    assert_eq!(w.locked(), 3 * 6 * FEE);
}

#[test]
fn a_course_that_went_quiet_cannot_be_started_again() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.days(course, 1);
    w.wait(21 * DAY);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::CourseOver)));
    assert_eq!(w.app.try_join(&course, &1, &w.family()), Err(Ok(Error::CourseOver)));
}

#[test]
fn a_school_that_never_starts_loses_the_course_too() {
    let w = World::new();
    let course = w.app.open(&Terms { starts: START + 5 * DAY, ..w.terms() });
    let family = w.enrol(course, 0);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::TooSoon)));
    w.wait(26 * DAY);
    assert_eq!(w.send_home(course, 0), Err(Error::StillRunning));
    w.wait(1);
    assert_eq!(w.send_home(course, 0), Ok(24 * FEE));
    assert_eq!(w.spent(&family), 0);
}

#[test]
fn stopping_early_leaves_time_to_object_before_money_is_sent_back() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    w.enrol(course, 0);
    w.enrol(course, 1);
    w.app.hold(&course);
    w.app.stop(&course);
    assert_eq!(w.app.try_stop(&course), Err(Ok(Error::CourseOver)));
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::CourseOver)));

    // Nobody can end a seat for a family that could still say the class never happened.
    assert_eq!(w.send_home(course, 0), Err(Error::FamilyCanStillObject));
    assert_eq!(w.app.leave(&course, &0, &0), 24 * FEE);
    w.wait(2 * DAY);
    assert_eq!(w.send_home(course, 1), Ok(23 * FEE));
    assert_eq!(w.app.collect(&course), FEE);
    assert_eq!(w.locked(), 0);
}

#[test]
fn a_seat_holds_one_family_at_a_time() {
    let w = World::new();
    let course = w.app.open(&Terms { seats: 2, ..w.terms() });
    let family = w.enrol(course, 1);
    assert_eq!(w.app.try_join(&course, &1, &w.family()), Err(Ok(Error::SeatTaken)));
    assert_eq!(w.app.try_join(&course, &2, &w.family()), Err(Ok(Error::NotFound)));
    w.days(course, 2);
    w.app.leave(&course, &1, &2);

    let next = w.enrol(course, 1);
    assert_eq!(w.spent(&next), 22 * FEE);
    assert_eq!(w.app.seat(&course, &1).family, next);
    assert_eq!(w.app.course(&course).seats, 1);
    // The new family cannot object to a class from before it came, and the old one has nothing left to take.
    assert_eq!(w.app.try_leave(&course, &1, &1), Err(Ok(Error::TooLateToObject)));
    assert_eq!(w.spent(&family), 2 * FEE);
}

#[test]
fn an_empty_class_cannot_be_marked() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::NobodyEnrolled)));
}

#[test]
fn a_finished_course_takes_no_more_classes_or_families() {
    let w = World::new();
    let course = w.app.open(&Terms { classes: 2, ..w.terms() });
    let seat = 0;
    w.enrol(course, seat);
    w.days(course, 2);
    assert_eq!(w.app.try_hold(&course), Err(Ok(Error::CourseOver)));
    assert_eq!(w.app.try_join(&course, &1, &w.family()), Err(Ok(Error::CourseOver)));
    // The last class can still be objected to.
    assert_eq!(w.app.leave(&course, &seat, &1), FEE);
    // A course that finished never counts as silent.
    w.wait(100 * DAY);
    assert_eq!(w.send_home(course, seat), Err(Error::StillRunning));
}

#[test]
fn only_the_school_and_the_family_can_act_for_themselves() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let seat = 0;
    let family = w.enrol(course, seat);
    w.days(course, 3);
    w.env.mock_auths(&[]);
    assert!(w.app.try_open(&w.terms()).is_err());
    assert!(w.app.try_join(&course, &1, &w.school).is_err());
    assert!(w.app.try_hold(&course).is_err());
    assert!(w.app.try_collect(&course).is_err());
    assert!(w.app.try_stop(&course).is_err());
    assert!(w.app.try_leave(&course, &seat, &3).is_err());
    assert!(w.app.try_remove(&course, &seat, &family).is_err());
    assert_eq!(w.locked(), 24 * FEE);
}

#[test]
fn terms_outside_the_limits_are_refused() {
    let w = World::new();
    let ok = w.terms();
    let name = |n: usize| String::from_str(&w.env, &"x".repeat(n));
    let bad = [
        Terms { fee: 0, ..ok.clone() },
        Terms { fee: -1, ..ok.clone() },
        Terms { fee: LARGEST_FEE + 1, ..ok.clone() },
        Terms { classes: 0, ..ok.clone() },
        Terms { classes: MOST_CLASSES + 1, ..ok.clone() },
        Terms { seats: 0, ..ok.clone() },
        Terms { seats: MOST_SEATS + 1, ..ok.clone() },
        Terms { name: name(0), ..ok.clone() },
        Terms { name: name(81), ..ok.clone() },
        Terms { gap: 12 * HOUR - 1, ..ok.clone() },
        Terms { gap: 21 * DAY, ..ok.clone() },
        Terms { objection: DAY - 1, ..ok.clone() },
        // Wide enough apart that only the rule about silence can refuse it.
        Terms { gap: 10 * DAY, objection: 21 * DAY, ..ok.clone() },
        Terms { silence: LONGEST + 1, ..ok.clone() },
        Terms { silence: u64::MAX, ..ok.clone() },
        Terms { starts: START + LONGEST + 1, ..ok.clone() },
        Terms { starts: START - 21 * DAY, ..ok.clone() },
        Terms { gap: DAY, objection: 10 * DAY, ..ok.clone() },
    ];
    for terms in bad {
        assert_eq!(w.app.try_open(&terms), Err(Ok(Error::BadTerms)), "{terms:?}");
    }
    assert_eq!(w.app.courses(), 0);
    assert_eq!(w.app.open(&Terms { gap: DAY, objection: 10 * DAY - 1, ..ok.clone() }), 0);
    assert_eq!(w.app.open(&Terms { gap: 12 * HOUR, objection: DAY, ..ok.clone() }), 1);
    // The largest and the smallest of everything else.
    let most = Terms { fee: LARGEST_FEE, classes: MOST_CLASSES, seats: MOST_SEATS, name: name(80), ..ok.clone() };
    assert_eq!(w.app.open(&Terms { starts: START + LONGEST, silence: LONGEST, ..most }), 2);
    let least = Terms { fee: 1, classes: 1, seats: 1, name: name(1), starts: START - 21 * DAY + 1, ..ok.clone() };
    assert_eq!(w.app.open(&least), 3);
    assert_eq!(w.app.open(&Terms { gap: 21 * DAY - 1, objection: 21 * DAY - 1, ..ok }), 4);
}

#[test]
fn numbers_that_do_not_exist_are_refused() {
    let w = World::new();
    assert_eq!(w.app.try_course(&0), Err(Ok(Error::NotFound)));
    let course = w.app.open(&w.terms());
    assert_eq!(w.app.try_seat(&course, &0), Err(Ok(Error::NotFound)));
    assert_eq!(w.app.try_leave(&course, &0, &0), Err(Ok(Error::NotFound)));
    assert_eq!(w.app.try_remove(&course, &0, &w.school), Err(Ok(Error::NotFound)));
    assert_eq!(w.app.try_claim(&9, &w.school), Err(Ok(Error::NotFound)));
    assert_eq!(w.app.try_claim(&course, &w.school), Err(Ok(Error::NothingToReturn)));
    w.app.stop(&course);
    assert_eq!(w.send_home(course, 0), Err(Error::NothingToReturn));
}

#[test]
fn leaving_is_final() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    // One family steps out just before a class is marked. The other sits through it and then says it did not happen.
    let (steps_out, denies) = (w.enrol(course, 0), w.enrol(course, 1));
    w.enrol(course, 2);
    w.app.leave(&course, &0, &0);
    w.app.hold(&course);
    w.app.leave(&course, &1, &0);
    // Neither can come back for the next one, whichever seat it asks for.
    for (seat, family) in [(0, &steps_out), (1, &denies), (3, &denies)] {
        assert_eq!(w.app.try_join(&course, &seat, family), Err(Ok(Error::AlreadyJoined)));
    }
    let another = w.app.open(&w.terms());
    assert_eq!(w.app.join(&another, &0, &denies), 24 * FEE);
}

#[test]
fn a_class_marked_at_the_last_moment_cannot_change_what_a_family_agreed_to() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.days(course, 2);
    // The family agrees that only class 1 was held. Before its call arrives, the school marks class 3.
    w.app.hold(&course);
    assert_eq!(w.app.leave(&course, &0, &1), 23 * FEE);
    assert_eq!(w.spent(&family), FEE);
    let seat = w.app.seat(&course, &0);
    assert_eq!((seat.until, seat.not_held, seat.refund), (Some(3), 2, 23 * FEE));
}

#[test]
fn a_school_can_end_a_seat_but_gains_nothing_by_it() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.enrol(course, 1);
    w.days(course, 5);
    // Class 5 is not final, so it goes back as well, although nobody said that it did not happen.
    assert_eq!(w.app.remove(&course, &0, &family), 20 * FEE);
    assert_eq!(w.spent(&family), 4 * FEE);
    let seat = w.app.seat(&course, &0);
    assert_eq!((seat.until, seat.not_held, seat.refund), (Some(4), 0, 20 * FEE));
    assert_eq!(w.app.course(&course).disputed, 0);
    assert_eq!(w.app.try_join(&course, &0, &family), Err(Ok(Error::AlreadyJoined)));
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), (4 + 5) * FEE);
    assert_eq!(w.locked(), 19 * FEE);
}

#[test]
fn an_account_gets_one_seat_in_a_course_so_it_cannot_refuse_to_pay_and_stay() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.enrol(course, 1);
    w.app.hold(&course);
    // With a second seat, it could now refuse class 1 on the first and still be there for class 2.
    assert_eq!(w.app.try_join(&course, &2, &family), Err(Ok(Error::AlreadyJoined)));
    assert_eq!(w.spent(&family), 24 * FEE);
    assert_eq!(w.app.course(&course).seats, 2);
}

#[test]
fn a_school_cannot_rewrite_how_a_course_ended() {
    let w = World::new();
    let (silent, finished) = (w.app.open(&w.terms()), w.app.open(&Terms { classes: 1, ..w.terms() }));
    for course in [silent, finished] {
        w.enrol(course, 0);
        w.app.hold(&course);
    }
    w.wait(21 * DAY);
    assert_eq!(w.app.try_stop(&finished), Err(Ok(Error::CourseOver)));
    w.wait(1);
    assert_eq!(w.app.try_stop(&silent), Err(Ok(Error::CourseOver)));
    assert!(!w.app.course(&silent).stopped && !w.app.course(&finished).stopped);
    // At the last second before that, it still could.
    let running = w.app.open(&Terms { starts: START + 21 * DAY, ..w.terms() });
    w.wait(21 * DAY - 1);
    w.app.stop(&running);
    assert!(w.app.course(&running).stopped);
}

#[test]
fn a_school_ends_the_seat_of_the_family_it_means_and_nobody_else() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let meant = w.enrol(course, 0);
    // Before the school's call arrives, that family leaves and another one takes the seat.
    w.app.leave(&course, &0, &0);
    let next = w.enrol(course, 0);
    assert_eq!(w.app.try_remove(&course, &0, &meant), Err(Ok(Error::SeatEnded)));
    assert_eq!((w.app.course(&course).seats, w.app.course(&course).removed), (1, 0));
    assert_eq!((w.app.seat(&course, &0).until, w.spent(&next)), (None, 24 * FEE));
}

#[test]
fn a_family_whose_account_refuses_money_can_still_be_removed_and_claims_it_later() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let family = w.enrol(course, 0);
    w.enrol(course, 1);
    w.days(course, 5);
    w.freeze(&family, true);
    // Four classes are final. The rest is its own, but cannot be paid now.
    assert_eq!(w.app.remove(&course, &0, &family), 20 * FEE);
    assert_eq!((w.spent(&family), w.app.seat(&course, &0).until), (24 * FEE, Some(4)));
    assert_eq!((w.app.course(&course).seats, w.app.course(&course).removed), (1, 1));
    assert_eq!(w.app.try_claim(&course, &family), Err(Ok(Error::TokenRefused)));

    // Someone else takes the seat, and the school collects. Neither touches what is kept for the family.
    let next = w.enrol(course, 0);
    w.wait(2 * DAY);
    assert_eq!(w.app.collect(&course), (4 + 5) * FEE);
    assert_eq!(w.locked(), (20 + 19 + 19) * FEE);

    // Once its account takes money again, a stranger can send it.
    w.freeze(&family, false);
    w.env.mock_auths(&[]);
    assert_eq!(w.app.try_claim(&course, &next), Err(Ok(Error::NothingToReturn)));
    assert_eq!(w.app.claim(&course, &family), 20 * FEE);
    assert_eq!((w.spent(&family), w.spent(&next)), (4 * FEE, 19 * FEE));
    assert_eq!(w.app.try_claim(&course, &family), Err(Ok(Error::NothingToReturn)));
    assert_eq!(w.locked(), (19 + 19) * FEE);
}

#[test]
fn the_record_counts_the_seats_a_school_ended_and_not_the_ones_families_left() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let families: Vec<Address> = (0..4).map(|seat| w.enrol(course, seat)).collect();
    w.app.hold(&course);
    w.app.remove(&course, &0, &families[0]);
    w.app.remove(&course, &1, &families[1]);
    w.app.leave(&course, &2, &0);
    assert_eq!((w.app.course(&course).removed, w.app.course(&course).disputed), (2, 1));
}

#[test]
fn marking_a_class_first_settles_the_ones_that_became_final() {
    let w = World::new();
    // The longest list of open classes that any terms allow.
    let course = w.app.open(&Terms { gap: DAY, objection: 10 * DAY - 1, ..w.terms() });
    w.enrol(course, 0);
    for held in 1..=24 {
        w.app.hold(&course);
        let saved = w.saved(course);
        let open = held.min(10);
        assert_eq!((saved.pending.len(), saved.earned), (open, i128::from(held - open) * FEE));
        w.wait(DAY);
    }
}

#[test]
fn a_contract_with_floors_no_course_could_meet_is_refused() {
    let deploy = |gap: u64, objection: u64| {
        catch_unwind(|| {
            let env = quiet_env();
            let app = RollcallClient::new(&env, &env.register(Rollcall, (Floors { gap, objection },)));
            assert_eq!(app.floors(), Floors { gap, objection });
        })
    };
    for (gap, objection) in [(0, 1), (1, 0), (LONGEST, 1), (1, LONGEST), (u64::MAX, u64::MAX)] {
        assert!(deploy(gap, objection).is_err(), "{gap} {objection}");
    }
    assert!(deploy(1, 1).is_ok());

    // At the very top there is still one set of terms that fits.
    let env = quiet_env();
    let floors = Floors { gap: LONGEST - 1, objection: LONGEST - 1 };
    let app = RollcallClient::new(&env, &env.register(Rollcall, (floors,)));
    let terms = World::new().terms();
    let terms = Terms {
        school: Address::generate(&env),
        name: String::from_str(&env, "Once a year"),
        token: Address::generate(&env),
        gap: LONGEST - 1,
        objection: LONGEST - 1,
        silence: LONGEST,
        ..terms
    };
    assert_eq!(app.open(&terms), 0);
}

#[test]
fn a_family_whose_account_is_frozen_does_not_hold_up_the_others() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    let families: Vec<Address> = (0..3).map(|seat| w.enrol(course, seat)).collect();
    w.app.stop(&course);
    w.freeze(&families[1], true);
    assert_eq!(w.app.try_leave(&course, &1, &0), Err(Ok(Error::TokenRefused)));
    assert_eq!(w.app.give_back(&course, &vec![&w.env, 0, 1, 2]), 2 * 24 * FEE);
    assert_eq!(w.app.course(&course).seats, 1);
    assert_eq!(w.send_home(course, 1), Err(Error::NothingToReturn));
    // Its money stays here until it can be paid.
    assert_eq!(w.locked(), 24 * FEE);
    w.freeze(&families[1], false);
    assert_eq!(w.send_home(course, 1), Ok(24 * FEE));
    assert_eq!(w.locked(), 0);
}

#[test]
fn a_family_that_cannot_pay_hears_it_from_the_token() {
    let w = World::new();
    let course = w.app.open(&w.terms());
    // 10 is the built-in token's number for too low a balance. No Rollcall error uses it.
    let refused = w.app.try_join(&course, &0, &Address::generate(&w.env));
    assert_eq!(refused, Err(Err(InvokeError::Contract(10))));
    assert_eq!(w.app.course(&course).seats, 0);
}

#[test]
fn courses_do_not_touch_each_other() {
    let w = World::new();
    let (first, second) = (w.app.open(&w.terms()), w.app.open(&Terms { fee: 3 * FEE, ..w.terms() }));
    assert_eq!((first, second, w.app.courses()), (0, 1, 2));
    let (a, b) = (w.enrol(first, 0), w.enrol(second, 0));
    w.app.hold(&first);
    w.app.stop(&second);
    assert_eq!((w.app.course(&first).held, w.app.course(&second).held), (1, 0));
    assert_eq!((w.app.course(&first).stopped, w.app.course(&second).stopped), (false, true));
    assert_eq!((w.app.seat(&first, &0).family, w.app.seat(&second, &0).family), (a.clone(), b.clone()));
    assert_eq!(w.send_home(second, 0), Ok(24 * 3 * FEE));
    assert_eq!((w.spent(&a), w.spent(&b)), (24 * FEE, 0));
}

#[test]
fn each_call_needs_the_right_signature() {
    let w = World::new();
    // Who signed the last call, and that they signed for exactly this call.
    let signed = |who: &Address, call: &str| {
        let (signer, what) = w.env.auths().first().unwrap().clone();
        let AuthorizedFunction::Contract((_, name, _)) = what.function else { panic!() };
        assert_eq!((&signer, name), (who, Symbol::new(&w.env, call)));
    };
    let course = w.app.open(&w.terms());
    signed(&w.school, "open");
    let family = w.enrol(course, 0);
    signed(&family, "join");
    let other = w.enrol(course, 1);
    w.app.hold(&course);
    signed(&w.school, "hold");
    w.app.remove(&course, &1, &other);
    signed(&w.school, "remove");
    w.app.leave(&course, &0, &1);
    signed(&family, "leave");
    w.wait(2 * DAY);
    w.app.collect(&course);
    signed(&w.school, "collect");
    w.app.stop(&course);
    signed(&w.school, "stop");
}
