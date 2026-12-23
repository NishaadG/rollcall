/** Stellar's public test network. Money here is free and worth nothing. */
export const PASSPHRASE = 'Test SDF Network ; September 2015'
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const FRIENDBOT = 'https://friendbot.stellar.org'

/** The two contracts in `contracts/`, as deployed from this repository. */
export const ROLLCALL_ID = 'CCZFQW7UZNHUMSVQJ22VA3Y2IXZK7RMJZ3373BSOTNMWKCZ2J7T4NF4O'
export const MONEY_ID = 'CDPC7VR7JB3YHMC3PEO3J2WRJOLSCSPRZOINYZT2RH3Y5J4KIIDLYR7J'

/** The shortest times this copy of the contract accepts, in seconds. They were fixed when it was deployed. */
export const FLOORS = { gap: 5, objection: 30 }

/** The same number of decimals as USDC on Stellar. */
export const MONEY_DECIMALS = 7
/** What the test money contract gives each new account: $10,000. */
export const HANDOUT = 10_000n * 10n ** 7n

const EXPLORER = 'https://stellar.expert/explorer/testnet'
export const txLink = (hash: string) => `${EXPLORER}/tx/${hash}`
export const contractLink = (id: string) => `${EXPLORER}/contract/${id}`
export const accountLink = (address: string) => `${EXPLORER}/account/${address}`
