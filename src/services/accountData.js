import { getDatabase } from './patientDatabase';
import { createAccountDataRepository } from './accountDataRepository';
import { clearActivityWithAccount } from './activityDatabase';
const repository = createAccountDataRepository(getDatabase);
export const accountData = {
  ...repository,
  /** @param {string} owner @param {() => boolean} isCurrent */
  clear: (owner, isCurrent) => clearActivityWithAccount(owner, () => repository.clear(owner, isCurrent)),
};
