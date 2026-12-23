import { rpc } from '@stellar/stellar-sdk'

/** Stellar's public test network. Money here is free and worth nothing. */
export const PASSPHRASE = 'Test SDF Network ; September 2015'
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const FRIENDBOT = 'https://friendbot.stellar.org'

/** Everything the site asks the network goes through here. A question without an answer must not keep a page waiting for ever. */
export const server = new rpc.Server(RPC_URL, { timeout: 15_000 })

/** The two contracts in `contracts/`, as deployed from this repository. */
export const ROLLCALL_ID = 'CAB25Z367ZPPCANIGDJGS33ATFEN2FS5ZLYDVJ5WTQISYO7ERMSVL53E'
export const MONEY_ID = 'CDD6NQP2IAYNKAQH4WE3VEXELR47OC65EFLVCN5XLTPOS4DVL7WOMZTQ'

/** The shortest times this copy of the contract accepts, in seconds. They were fixed when it was deployed. */
export const FLOORS = { gap: 5, objection: 30 }

/** The same number of decimals as USDC on Stellar. */
export const MONEY_DECIMALS = 7
/** What the test money contract gives each new account: $10,000. */
export const HANDOUT = 10_000n * 10n ** 7n

const EXPLORER = 'https://stellar.expert/explorer/testnet'
export const txLink = (hash: string) => `${EXPLORER}/tx/${hash}`
export const contractLink = (id: string) => `${EXPLORER}/contract/${id}`

/**
 * What a passkey account is made of: the code of the account, and the contract that checks passkey signatures for it.
 * Both were built from OpenZeppelin's audited Stellar library, and put on the test network, by the authors of Stellar's
 * smart-account-kit. The account is version 0.8.0. The builds themselves were not part of the audit.
 * https://github.com/stellar/smart-account-kit/blob/v0.11.1/docs/deployments-stellar-accounts-0.8-2026-10-25.md
 */
export const ACCOUNT_CODE = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1'
export const PASSKEY_CHECKER = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F'
