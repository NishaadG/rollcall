// Generated from the contract by `stellar contract bindings typescript`. Do not edit by hand.
// @ts-nocheck
import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





/**
 * A class that was marked and can still be objected to.
 */
export interface Mark {
  at: u64;
  /**
 * How many seats the school is paid for.
 */
seats: u32;
}


export interface Seat {
  family: string;
  /**
 * Classes already held when the family took this seat. It pays only for the ones after.
 */
from: u32;
  /**
 * How many of the classes up to then the family said did not happen.
 */
not_held: u32;
  /**
 * What the family got back. If the token refused when the school ended the seat, the family can `claim` it.
 */
refund: i128;
  /**
 * The class count when the seat ended, or nothing while the family still has it.
 */
until: Option<u32>;
}


export const Errors = {
  /**
   * There is no course or seat with that number.
   */
  101: {message:"NotFound"},
  /**
   * The terms, or the shortest times given when deploying, are outside what the contract accepts.
   */
  102: {message:"BadTerms"},
  /**
   * The course was stopped, has gone silent, or has held all its classes.
   */
  103: {message:"CourseOver"},
  /**
   * The seat is taken.
   */
  104: {message:"SeatTaken"},
  /**
   * This account has already had a seat in this course. Each account gets one, once.
   */
  105: {message:"AlreadyJoined"},
  /**
   * The next class cannot be marked yet.
   */
  106: {message:"TooSoon"},
  /**
   * A class with nobody enrolled cannot be marked.
   */
  107: {message:"NobodyEnrolled"},
  /**
   * The seat was already given up, or another family has it now.
   */
  108: {message:"SeatEnded"},
  /**
   * The time to object to one of those classes has passed.
   */
  109: {message:"TooLateToObject"},
  /**
   * The course is still running, so only the family or the school can end a seat.
   */
  110: {message:"StillRunning"},
  /**
   * The last classes can still be objected to, so the family has to act first.
   */
  111: {message:"FamilyCanStillObject"},
  /**
   * No class has got past its objection time since the last collection.
   */
  112: {message:"NothingToCollect"},
  /**
   * There is no money that can be sent back now.
   */
  113: {message:"NothingToReturn"},
  /**
   * The token would not move the exact amount, for example because an account is frozen or it keeps a part itself.
   */
  114: {message:"TokenRefused"}
}


/**
 * What a school promises when it opens a course. Times are in seconds.
 */
export interface Terms {
  classes: u32;
  /**
 * The fee for one class.
 */
fee: i128;
  /**
 * The shortest time between two classes. The closer to the real timetable, the slower a dishonest school is.
 */
gap: u64;
  name: string;
  /**
 * How long a family can say that a marked class did not happen.
 */
objection: u64;
  school: string;
  /**
 * Seats are numbered from 0 to one less than this.
 */
seats: u32;
  /**
 * After this long without a class the course is over and unused money goes back.
 */
silence: u64;
  /**
 * When the first class can be marked.
 */
starts: u64;
  /**
 * The token fees are paid in.
 */
token: string;
}


export interface Course {
  collected: i128;
  /**
 * Fees that families took back because, they said, the class did not happen.
 */
disputed: u32;
  /**
 * What the school can collect.
 */
earned: i128;
  /**
 * Classes marked so far.
 */
held: u32;
  /**
 * When the last class was marked, or when the course starts if there has been none.
 */
last: u64;
  pending: Array<Mark>;
  /**
 * Seats that the school ended.
 */
removed: u32;
  /**
 * Seats taken now.
 */
seats: u32;
  /**
 * The school ended the course early.
 */
stopped: boolean;
  terms: Terms;
}


/**
 * The shortest times any course may promise. Set once, when the contract is deployed.
 */
export interface Floors {
  /**
 * Between two classes, so that a school cannot mark a whole course in one afternoon.
 */
gap: u64;
  /**
 * To object to a class, so that a family has a real chance to.
 */
objection: u64;
}









export interface Client {
  /**
   * Construct and simulate a hold transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The school marks one class as held. Returns how many have been held so far.
   */
  hold: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Takes a free seat and pays for every class still to come. Returns what was paid.
   * 
   * The family picks the seat. If the contract handed out the next number instead, two families joining in the same
   * few seconds would be given the same one, and one of them would fail.
   */
  join: ({course, seat, family}: {course: u32, seat: u32, family: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a open transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Publishes a course. Its terms can never change afterwards.
   */
  open: ({terms}: {terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a seat transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The last family to take a seat, whether or not it still has it.
   */
  seat: ({course, seat}: {course: u32, seat: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Seat>>>

  /**
   * Construct and simulate a stop transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The school ends the course early. No class can be marked after this.
   * 
   * A course that is already over stays as it is, so a school that went silent cannot rewrite that afterwards.
   */
  stop: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pays a family what the token refused to pay when the school ended its seat. Anyone can call this, and the money
   * can only go to that family.
   */
  claim: ({course, family}: {course: u32, family: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The family leaves for good and takes back every class that was not used.
   * 
   * `accepts` is how many of the course's classes the family agrees were held. Any marked after that did not happen,
   * and their fees come back too, as long as the time to object has not passed. It counts classes agreed rather than
   * classes refused, so a class marked while this call is on its way cannot change what it means.
   */
  leave: ({course, seat, accepts}: {course: u32, seat: u32, accepts: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a course transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A course as it stands now, with `earned` counting every class that can no longer be objected to.
   */
  course: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Course>>>

  /**
   * Construct and simulate a floors transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The shortest times any course here may promise.
   */
  floors: (options?: MethodOptions) => Promise<AssembledTransaction<Floors>>

  /**
   * Construct and simulate a remove transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The school ends a seat, for example of a family that attends and then says it was not taught.
   * 
   * The family gets back everything that is not final, including classes it could still object to. A school can
   * refuse to go on teaching someone, but it cannot make money by it. Returns what the family is due.
   * 
   * The school names the family as well as the seat, because someone else may have taken the seat a moment ago. If
   * the token refuses to pay, the seat ends all the same and the money waits for `claim`. Otherwise a family could
   * keep its seat by making its own account refuse money.
   */
  remove: ({course, seat, family}: {course: u32, seat: u32, family: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a collect transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pays the school for every class nobody can object to any more.
   */
  collect: ({course}: {course: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a courses transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many courses have been opened. They are numbered from 0.
   */
  courses: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a give_back transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Sends the unused money of these seats back to their families once the course has stopped or gone silent.
   * Returns the total. Anyone can call this, and the money can only go to the family that paid it.
   * 
   * Seats that cannot be paid are skipped, so one family with a frozen account does not hold up the others.
   */
  give_back: ({course, seats}: {course: u32, seats: Array<u32>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {floors}: {floors: Floors},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({floors}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAAEtUaGUgc2Nob29sIG1hcmtzIG9uZSBjbGFzcyBhcyBoZWxkLiBSZXR1cm5zIGhvdyBtYW55IGhhdmUgYmVlbiBoZWxkIHNvIGZhci4AAAAABGhvbGQAAAABAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAABAAAD6QAAAAQAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAQZUYWtlcyBhIGZyZWUgc2VhdCBhbmQgcGF5cyBmb3IgZXZlcnkgY2xhc3Mgc3RpbGwgdG8gY29tZS4gUmV0dXJucyB3aGF0IHdhcyBwYWlkLgoKVGhlIGZhbWlseSBwaWNrcyB0aGUgc2VhdC4gSWYgdGhlIGNvbnRyYWN0IGhhbmRlZCBvdXQgdGhlIG5leHQgbnVtYmVyIGluc3RlYWQsIHR3byBmYW1pbGllcyBqb2luaW5nIGluIHRoZSBzYW1lCmZldyBzZWNvbmRzIHdvdWxkIGJlIGdpdmVuIHRoZSBzYW1lIG9uZSwgYW5kIG9uZSBvZiB0aGVtIHdvdWxkIGZhaWwuAAAAAAAEam9pbgAAAAMAAAAAAAAABmNvdXJzZQAAAAAABAAAAAAAAAAEc2VhdAAAAAQAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAPpAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAADpQdWJsaXNoZXMgYSBjb3Vyc2UuIEl0cyB0ZXJtcyBjYW4gbmV2ZXIgY2hhbmdlIGFmdGVyd2FyZHMuAAAAAAAEb3BlbgAAAAEAAAAAAAAABXRlcm1zAAAAAAAH0AAAAAVUZXJtcwAAAAAAAAEAAAPpAAAABAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAD9UaGUgbGFzdCBmYW1pbHkgdG8gdGFrZSBhIHNlYXQsIHdoZXRoZXIgb3Igbm90IGl0IHN0aWxsIGhhcyBpdC4AAAAABHNlYXQAAAACAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAAAAAAABHNlYXQAAAAEAAAAAQAAA+kAAAfQAAAABFNlYXQAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAALBUaGUgc2Nob29sIGVuZHMgdGhlIGNvdXJzZSBlYXJseS4gTm8gY2xhc3MgY2FuIGJlIG1hcmtlZCBhZnRlciB0aGlzLgoKQSBjb3Vyc2UgdGhhdCBpcyBhbHJlYWR5IG92ZXIgc3RheXMgYXMgaXQgaXMsIHNvIGEgc2Nob29sIHRoYXQgd2VudCBzaWxlbnQgY2Fubm90IHJld3JpdGUgdGhhdCBhZnRlcndhcmRzLgAAAARzdG9wAAAAAQAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAItQYXlzIGEgZmFtaWx5IHdoYXQgdGhlIHRva2VuIHJlZnVzZWQgdG8gcGF5IHdoZW4gdGhlIHNjaG9vbCBlbmRlZCBpdHMgc2VhdC4gQW55b25lIGNhbiBjYWxsIHRoaXMsIGFuZCB0aGUgbW9uZXkKY2FuIG9ubHkgZ28gdG8gdGhhdCBmYW1pbHkuAAAAAAVjbGFpbQAAAAAAAAIAAAAAAAAABmNvdXJzZQAAAAAABAAAAAAAAAAGZmFtaWx5AAAAAAATAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAYlUaGUgZmFtaWx5IGxlYXZlcyBmb3IgZ29vZCBhbmQgdGFrZXMgYmFjayBldmVyeSBjbGFzcyB0aGF0IHdhcyBub3QgdXNlZC4KCmBhY2NlcHRzYCBpcyBob3cgbWFueSBvZiB0aGUgY291cnNlJ3MgY2xhc3NlcyB0aGUgZmFtaWx5IGFncmVlcyB3ZXJlIGhlbGQuIEFueSBtYXJrZWQgYWZ0ZXIgdGhhdCBkaWQgbm90IGhhcHBlbiwKYW5kIHRoZWlyIGZlZXMgY29tZSBiYWNrIHRvbywgYXMgbG9uZyBhcyB0aGUgdGltZSB0byBvYmplY3QgaGFzIG5vdCBwYXNzZWQuIEl0IGNvdW50cyBjbGFzc2VzIGFncmVlZCByYXRoZXIgdGhhbgpjbGFzc2VzIHJlZnVzZWQsIHNvIGEgY2xhc3MgbWFya2VkIHdoaWxlIHRoaXMgY2FsbCBpcyBvbiBpdHMgd2F5IGNhbm5vdCBjaGFuZ2Ugd2hhdCBpdCBtZWFucy4AAAAAAAAFbGVhdmUAAAAAAAADAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAAAAAAABHNlYXQAAAAEAAAAAAAAAAdhY2NlcHRzAAAAAAQAAAABAAAD6QAAAAsAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAGBBIGNvdXJzZSBhcyBpdCBzdGFuZHMgbm93LCB3aXRoIGBlYXJuZWRgIGNvdW50aW5nIGV2ZXJ5IGNsYXNzIHRoYXQgY2FuIG5vIGxvbmdlciBiZSBvYmplY3RlZCB0by4AAAAGY291cnNlAAAAAAABAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAABAAAD6QAAB9AAAAAGQ291cnNlAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAC9UaGUgc2hvcnRlc3QgdGltZXMgYW55IGNvdXJzZSBoZXJlIG1heSBwcm9taXNlLgAAAAAGZmxvb3JzAAAAAAAAAAAAAQAAB9AAAAAGRmxvb3JzAAA=",
        "AAAAAAAAAkFUaGUgc2Nob29sIGVuZHMgYSBzZWF0LCBmb3IgZXhhbXBsZSBvZiBhIGZhbWlseSB0aGF0IGF0dGVuZHMgYW5kIHRoZW4gc2F5cyBpdCB3YXMgbm90IHRhdWdodC4KClRoZSBmYW1pbHkgZ2V0cyBiYWNrIGV2ZXJ5dGhpbmcgdGhhdCBpcyBub3QgZmluYWwsIGluY2x1ZGluZyBjbGFzc2VzIGl0IGNvdWxkIHN0aWxsIG9iamVjdCB0by4gQSBzY2hvb2wgY2FuCnJlZnVzZSB0byBnbyBvbiB0ZWFjaGluZyBzb21lb25lLCBidXQgaXQgY2Fubm90IG1ha2UgbW9uZXkgYnkgaXQuIFJldHVybnMgd2hhdCB0aGUgZmFtaWx5IGlzIGR1ZS4KClRoZSBzY2hvb2wgbmFtZXMgdGhlIGZhbWlseSBhcyB3ZWxsIGFzIHRoZSBzZWF0LCBiZWNhdXNlIHNvbWVvbmUgZWxzZSBtYXkgaGF2ZSB0YWtlbiB0aGUgc2VhdCBhIG1vbWVudCBhZ28uIElmCnRoZSB0b2tlbiByZWZ1c2VzIHRvIHBheSwgdGhlIHNlYXQgZW5kcyBhbGwgdGhlIHNhbWUgYW5kIHRoZSBtb25leSB3YWl0cyBmb3IgYGNsYWltYC4gT3RoZXJ3aXNlIGEgZmFtaWx5IGNvdWxkCmtlZXAgaXRzIHNlYXQgYnkgbWFraW5nIGl0cyBvd24gYWNjb3VudCByZWZ1c2UgbW9uZXkuAAAAAAAABnJlbW92ZQAAAAAAAwAAAAAAAAAGY291cnNlAAAAAAAEAAAAAAAAAARzZWF0AAAABAAAAAAAAAAGZmFtaWx5AAAAAAATAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAD5QYXlzIHRoZSBzY2hvb2wgZm9yIGV2ZXJ5IGNsYXNzIG5vYm9keSBjYW4gb2JqZWN0IHRvIGFueSBtb3JlLgAAAAAAB2NvbGxlY3QAAAAAAQAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAADxIb3cgbWFueSBjb3Vyc2VzIGhhdmUgYmVlbiBvcGVuZWQuIFRoZXkgYXJlIG51bWJlcmVkIGZyb20gMC4AAAAHY291cnNlcwAAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAATBTZW5kcyB0aGUgdW51c2VkIG1vbmV5IG9mIHRoZXNlIHNlYXRzIGJhY2sgdG8gdGhlaXIgZmFtaWxpZXMgb25jZSB0aGUgY291cnNlIGhhcyBzdG9wcGVkIG9yIGdvbmUgc2lsZW50LgpSZXR1cm5zIHRoZSB0b3RhbC4gQW55b25lIGNhbiBjYWxsIHRoaXMsIGFuZCB0aGUgbW9uZXkgY2FuIG9ubHkgZ28gdG8gdGhlIGZhbWlseSB0aGF0IHBhaWQgaXQuCgpTZWF0cyB0aGF0IGNhbm5vdCBiZSBwYWlkIGFyZSBza2lwcGVkLCBzbyBvbmUgZmFtaWx5IHdpdGggYSBmcm96ZW4gYWNjb3VudCBkb2VzIG5vdCBob2xkIHVwIHRoZSBvdGhlcnMuAAAACWdpdmVfYmFjawAAAAAAAAIAAAAAAAAABmNvdXJzZQAAAAAABAAAAAAAAAAFc2VhdHMAAAAAAAPqAAAABAAAAAEAAAPpAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAKlGaXhlcyB0aGUgc2hvcnRlc3QgdGltZXMgYW55IGNvdXJzZSBoZXJlIG1heSBwcm9taXNlLiBBIHJlYWwgZGVwbG95bWVudCBuZWVkcyBob3VycyBhbmQgZGF5cy4gVGhlIHB1YmxpYyBkZW1vCnVzZXMgc2Vjb25kcywgc28gdGhhdCBhIHdob2xlIGNvdXJzZSBmaXRzIGluIGEgZmV3IG1pbnV0ZXMuAAAAAAAADV9fY29uc3RydWN0b3IAAAAAAAABAAAAAAAAAAZmbG9vcnMAAAAAB9AAAAAGRmxvb3JzAAAAAAAA",
        "AAAAAQAAADVBIGNsYXNzIHRoYXQgd2FzIG1hcmtlZCBhbmQgY2FuIHN0aWxsIGJlIG9iamVjdGVkIHRvLgAAAAAAAAAAAAAETWFyawAAAAIAAAAAAAAAAmF0AAAAAAAGAAAAJkhvdyBtYW55IHNlYXRzIHRoZSBzY2hvb2wgaXMgcGFpZCBmb3IuAAAAAAAFc2VhdHMAAAAAAAAE",
        "AAAAAQAAAAAAAAAAAAAABFNlYXQAAAAFAAAAAAAAAAZmYW1pbHkAAAAAABMAAABVQ2xhc3NlcyBhbHJlYWR5IGhlbGQgd2hlbiB0aGUgZmFtaWx5IHRvb2sgdGhpcyBzZWF0LiBJdCBwYXlzIG9ubHkgZm9yIHRoZSBvbmVzIGFmdGVyLgAAAAAAAARmcm9tAAAABAAAAEJIb3cgbWFueSBvZiB0aGUgY2xhc3NlcyB1cCB0byB0aGVuIHRoZSBmYW1pbHkgc2FpZCBkaWQgbm90IGhhcHBlbi4AAAAAAAhub3RfaGVsZAAAAAQAAABpV2hhdCB0aGUgZmFtaWx5IGdvdCBiYWNrLiBJZiB0aGUgdG9rZW4gcmVmdXNlZCB3aGVuIHRoZSBzY2hvb2wgZW5kZWQgdGhlIHNlYXQsIHRoZSBmYW1pbHkgY2FuIGBjbGFpbWAgaXQuAAAAAAAABnJlZnVuZAAAAAAACwAAAE5UaGUgY2xhc3MgY291bnQgd2hlbiB0aGUgc2VhdCBlbmRlZCwgb3Igbm90aGluZyB3aGlsZSB0aGUgZmFtaWx5IHN0aWxsIGhhcyBpdC4AAAAAAAV1bnRpbAAAAAAAA+gAAAAE",
        "AAAABQAAAHBUaGUgdG9rZW4gcmVmdXNlZCB0byBwYXkgYSBmYW1pbHkgd2hvc2Ugc2VhdCB0aGUgc2Nob29sIGVuZGVkLiBUaGUgbW9uZXkgc3RheXMgaGVyZSB1bnRpbCBzb21lb25lIGNhbGxzIGBjbGFpbWAuAAAAAAAAAARPd2VkAAAAAQAAAARvd2VkAAAABAAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAGZmFtaWx5AAAAAAATAAAAAQAAAAAAAAAEc2VhdAAAAAQAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAADgAAACxUaGVyZSBpcyBubyBjb3Vyc2Ugb3Igc2VhdCB3aXRoIHRoYXQgbnVtYmVyLgAAAAhOb3RGb3VuZAAAAGUAAABdVGhlIHRlcm1zLCBvciB0aGUgc2hvcnRlc3QgdGltZXMgZ2l2ZW4gd2hlbiBkZXBsb3lpbmcsIGFyZSBvdXRzaWRlIHdoYXQgdGhlIGNvbnRyYWN0IGFjY2VwdHMuAAAAAAAACEJhZFRlcm1zAAAAZgAAAEVUaGUgY291cnNlIHdhcyBzdG9wcGVkLCBoYXMgZ29uZSBzaWxlbnQsIG9yIGhhcyBoZWxkIGFsbCBpdHMgY2xhc3Nlcy4AAAAAAAAKQ291cnNlT3ZlcgAAAAAAZwAAABJUaGUgc2VhdCBpcyB0YWtlbi4AAAAAAAlTZWF0VGFrZW4AAAAAAABoAAAAUFRoaXMgYWNjb3VudCBoYXMgYWxyZWFkeSBoYWQgYSBzZWF0IGluIHRoaXMgY291cnNlLiBFYWNoIGFjY291bnQgZ2V0cyBvbmUsIG9uY2UuAAAADUFscmVhZHlKb2luZWQAAAAAAABpAAAAJFRoZSBuZXh0IGNsYXNzIGNhbm5vdCBiZSBtYXJrZWQgeWV0LgAAAAdUb29Tb29uAAAAAGoAAAAuQSBjbGFzcyB3aXRoIG5vYm9keSBlbnJvbGxlZCBjYW5ub3QgYmUgbWFya2VkLgAAAAAADk5vYm9keUVucm9sbGVkAAAAAABrAAAAPFRoZSBzZWF0IHdhcyBhbHJlYWR5IGdpdmVuIHVwLCBvciBhbm90aGVyIGZhbWlseSBoYXMgaXQgbm93LgAAAAlTZWF0RW5kZWQAAAAAAABsAAAANlRoZSB0aW1lIHRvIG9iamVjdCB0byBvbmUgb2YgdGhvc2UgY2xhc3NlcyBoYXMgcGFzc2VkLgAAAAAAD1Rvb0xhdGVUb09iamVjdAAAAABtAAAATVRoZSBjb3Vyc2UgaXMgc3RpbGwgcnVubmluZywgc28gb25seSB0aGUgZmFtaWx5IG9yIHRoZSBzY2hvb2wgY2FuIGVuZCBhIHNlYXQuAAAAAAAADFN0aWxsUnVubmluZwAAAG4AAABKVGhlIGxhc3QgY2xhc3NlcyBjYW4gc3RpbGwgYmUgb2JqZWN0ZWQgdG8sIHNvIHRoZSBmYW1pbHkgaGFzIHRvIGFjdCBmaXJzdC4AAAAAABRGYW1pbHlDYW5TdGlsbE9iamVjdAAAAG8AAABDTm8gY2xhc3MgaGFzIGdvdCBwYXN0IGl0cyBvYmplY3Rpb24gdGltZSBzaW5jZSB0aGUgbGFzdCBjb2xsZWN0aW9uLgAAAAAQTm90aGluZ1RvQ29sbGVjdAAAAHAAAAAsVGhlcmUgaXMgbm8gbW9uZXkgdGhhdCBjYW4gYmUgc2VudCBiYWNrIG5vdy4AAAAPTm90aGluZ1RvUmV0dXJuAAAAAHEAAABuVGhlIHRva2VuIHdvdWxkIG5vdCBtb3ZlIHRoZSBleGFjdCBhbW91bnQsIGZvciBleGFtcGxlIGJlY2F1c2UgYW4gYWNjb3VudCBpcyBmcm96ZW4gb3IgaXQga2VlcHMgYSBwYXJ0IGl0c2VsZi4AAAAAAAxUb2tlblJlZnVzZWQAAABy",
        "AAAAAQAAAERXaGF0IGEgc2Nob29sIHByb21pc2VzIHdoZW4gaXQgb3BlbnMgYSBjb3Vyc2UuIFRpbWVzIGFyZSBpbiBzZWNvbmRzLgAAAAAAAAAFVGVybXMAAAAAAAAKAAAAAAAAAAdjbGFzc2VzAAAAAAQAAAAWVGhlIGZlZSBmb3Igb25lIGNsYXNzLgAAAAAAA2ZlZQAAAAALAAAAalRoZSBzaG9ydGVzdCB0aW1lIGJldHdlZW4gdHdvIGNsYXNzZXMuIFRoZSBjbG9zZXIgdG8gdGhlIHJlYWwgdGltZXRhYmxlLCB0aGUgc2xvd2VyIGEgZGlzaG9uZXN0IHNjaG9vbCBpcy4AAAAAAANnYXAAAAAABgAAAAAAAAAEbmFtZQAAABAAAAA9SG93IGxvbmcgYSBmYW1pbHkgY2FuIHNheSB0aGF0IGEgbWFya2VkIGNsYXNzIGRpZCBub3QgaGFwcGVuLgAAAAAAAAlvYmplY3Rpb24AAAAAAAAGAAAAAAAAAAZzY2hvb2wAAAAAABMAAAAwU2VhdHMgYXJlIG51bWJlcmVkIGZyb20gMCB0byBvbmUgbGVzcyB0aGFuIHRoaXMuAAAABXNlYXRzAAAAAAAABAAAAE5BZnRlciB0aGlzIGxvbmcgd2l0aG91dCBhIGNsYXNzIHRoZSBjb3Vyc2UgaXMgb3ZlciBhbmQgdW51c2VkIG1vbmV5IGdvZXMgYmFjay4AAAAAAAdzaWxlbmNlAAAAAAYAAAAjV2hlbiB0aGUgZmlyc3QgY2xhc3MgY2FuIGJlIG1hcmtlZC4AAAAABnN0YXJ0cwAAAAAABgAAABtUaGUgdG9rZW4gZmVlcyBhcmUgcGFpZCBpbi4AAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABkNvdXJzZQAAAAAACgAAAAAAAAAJY29sbGVjdGVkAAAAAAAACwAAAEpGZWVzIHRoYXQgZmFtaWxpZXMgdG9vayBiYWNrIGJlY2F1c2UsIHRoZXkgc2FpZCwgdGhlIGNsYXNzIGRpZCBub3QgaGFwcGVuLgAAAAAACGRpc3B1dGVkAAAABAAAABxXaGF0IHRoZSBzY2hvb2wgY2FuIGNvbGxlY3QuAAAABmVhcm5lZAAAAAAACwAAABZDbGFzc2VzIG1hcmtlZCBzbyBmYXIuAAAAAAAEaGVsZAAAAAQAAABRV2hlbiB0aGUgbGFzdCBjbGFzcyB3YXMgbWFya2VkLCBvciB3aGVuIHRoZSBjb3Vyc2Ugc3RhcnRzIGlmIHRoZXJlIGhhcyBiZWVuIG5vbmUuAAAAAAAABGxhc3QAAAAGAAAAAAAAAAdwZW5kaW5nAAAAA+oAAAfQAAAABE1hcmsAAAAcU2VhdHMgdGhhdCB0aGUgc2Nob29sIGVuZGVkLgAAAAdyZW1vdmVkAAAAAAQAAAAQU2VhdHMgdGFrZW4gbm93LgAAAAVzZWF0cwAAAAAAAAQAAAAiVGhlIHNjaG9vbCBlbmRlZCB0aGUgY291cnNlIGVhcmx5LgAAAAAAB3N0b3BwZWQAAAAAAQAAAAAAAAAFdGVybXMAAAAAAAfQAAAABVRlcm1zAAAA",
        "AAAAAQAAAFNUaGUgc2hvcnRlc3QgdGltZXMgYW55IGNvdXJzZSBtYXkgcHJvbWlzZS4gU2V0IG9uY2UsIHdoZW4gdGhlIGNvbnRyYWN0IGlzIGRlcGxveWVkLgAAAAAAAAAABkZsb29ycwAAAAAAAgAAAFJCZXR3ZWVuIHR3byBjbGFzc2VzLCBzbyB0aGF0IGEgc2Nob29sIGNhbm5vdCBtYXJrIGEgd2hvbGUgY291cnNlIGluIG9uZSBhZnRlcm5vb24uAAAAAAADZ2FwAAAAAAYAAAA8VG8gb2JqZWN0IHRvIGEgY2xhc3MsIHNvIHRoYXQgYSBmYW1pbHkgaGFzIGEgcmVhbCBjaGFuY2UgdG8uAAAACW9iamVjdGlvbgAAAAAAAAY=",
        "AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAQAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAAAAAAABHNlYXQAAAAEAAAAAAAAAAAAAAAEcGFpZAAAAAsAAAAAAAAAAg==",
        "AAAABQAAACNBIGZhbWlseSB3YXMgcGFpZCB3aGF0IGl0IHdhcyBvd2VkLgAAAAAAAAAAB0NsYWltZWQAAAAAAQAAAAdjbGFpbWVkAAAAAAMAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAHJUaGUgc2Nob29sIGVuZGVkIGEgc2VhdC4gQSBgUmVmdW5kZWRgIGV2ZW50IGZvbGxvd3Mgd2l0aCB0aGUgYW1vdW50LCBvciBhbiBgT3dlZGAgb25lIGlmIHRoZSB0b2tlbiByZWZ1c2VkIHRvIHBheS4AAAAAAAAAAAAHUmVtb3ZlZAAAAAABAAAAB3JlbW92ZWQAAAAAAgAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAEc2VhdAAAAAQAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAACFJlZnVuZGVkAAAAAQAAAAhyZWZ1bmRlZAAAAAUAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABmZhbWlseQAAAAAAEwAAAAEAAAAAAAAABHNlYXQAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAIbm90X2hlbGQAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAACUNvbGxlY3RlZAAAAAAAAAEAAAAJY29sbGVjdGVkAAAAAAAAAgAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAC0NsYXNzTWFya2VkAAAAAAEAAAAMY2xhc3NfbWFya2VkAAAAAwAAAAAAAAAGY291cnNlAAAAAAAEAAAAAQAAAAAAAAAFY2xhc3MAAAAAAAAEAAAAAAAAAAAAAAAFc2VhdHMAAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADENvdXJzZU9wZW5lZAAAAAEAAAANY291cnNlX29wZW5lZAAAAAAAAAMAAAAAAAAABmNvdXJzZQAAAAAABAAAAAEAAAAAAAAABnNjaG9vbAAAAAAAEwAAAAEAAAAAAAAABG5hbWUAAAAQAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADUNvdXJzZVN0b3BwZWQAAAAAAAABAAAADmNvdXJzZV9zdG9wcGVkAAAAAAACAAAAAAAAAAZjb3Vyc2UAAAAAAAQAAAABAAAAAAAAAARoZWxkAAAABAAAAAAAAAAC" ]),
      options
    )
  }
  public readonly fromJSON = {
    hold: this.txFromJSON<Result<u32>>,
        join: this.txFromJSON<Result<i128>>,
        open: this.txFromJSON<Result<u32>>,
        seat: this.txFromJSON<Result<Seat>>,
        stop: this.txFromJSON<Result<void>>,
        claim: this.txFromJSON<Result<i128>>,
        leave: this.txFromJSON<Result<i128>>,
        course: this.txFromJSON<Result<Course>>,
        floors: this.txFromJSON<Floors>,
        remove: this.txFromJSON<Result<i128>>,
        collect: this.txFromJSON<Result<i128>>,
        courses: this.txFromJSON<u32>,
        give_back: this.txFromJSON<Result<i128>>
  }
}