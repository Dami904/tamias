/** The jobs a wallet owns; every job when no wallet is connected (the public view). */
export function ownedBy<T extends { owner: string }>(jobs: T[], address: string | null): T[] {
  return address ? jobs.filter((j) => j.owner === address) : jobs;
}
