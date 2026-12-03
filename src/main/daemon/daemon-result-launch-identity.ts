import { isAgentLaunchTokenHash } from '../../shared/agent-launch-token-hash'
import type { PtySpawnResult } from '../providers/types'
import type { CreateOrAttachResult } from './types'

/** The allowlisted launch identity a daemon create/attach reply may hand the app. */
export function daemonResultLaunchIdentity(
  result: Pick<CreateOrAttachResult, 'launchAgent' | 'launchTokenHash'>
): Pick<PtySpawnResult, 'launchAgent' | 'launchTokenHash'> {
  return {
    ...(result.launchAgent ? { launchAgent: result.launchAgent } : {}),
    // Why validate: an old or confused daemon must never smuggle anything but a hash into main.
    ...(isAgentLaunchTokenHash(result.launchTokenHash)
      ? { launchTokenHash: result.launchTokenHash }
      : {})
  }
}
