import { Smartphone } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { translate } from '@/i18n/i18n'
import type { AccountPairRequestPrompt } from '../../../shared/account-device-pairing'

/** Asks before a phone on the signed-in Dolphin account may pair with this desktop. */
export function AccountDevicePairDialog(): React.JSX.Element {
  const [requests, setRequests] = useState<AccountPairRequestPrompt[]>([])
  const [answering, setAnswering] = useState<string | null>(null)
  const requestsRef = useRef(requests)
  const active = requests[0] ?? null
  const lastRef = useRef(active)
  const displayed = active ?? lastRef.current

  useEffect(() => {
    requestsRef.current = requests
    if (active) {
      lastRef.current = active
    }
  }, [active, requests])

  const remove = useCallback((requestId: string) => {
    setRequests((current) => current.filter((request) => request.requestId !== requestId))
    setAnswering((current) => (current === requestId ? null : current))
  }, [])

  const add = useCallback((prompt: AccountPairRequestPrompt) => {
    setRequests((current) =>
      current.some((request) => request.requestId === prompt.requestId)
        ? current
        : [...current, prompt]
    )
  }, [])

  useEffect(() => {
    const mobile = window.api.mobile
    const stopRequests = mobile.onAccountPairRequest?.(add) ?? (() => {})
    const stopClosed =
      mobile.onAccountPairRequestClosed?.(({ requestId }) => remove(requestId)) ?? (() => {})
    // Why: a request can arrive while the window is reloading; main keeps it until answered.
    void mobile
      .listPendingAccountPairRequests?.()
      .then((pending) => pending.forEach(add))
      .catch(() => {})
    return () => {
      stopRequests()
      stopClosed()
    }
  }, [add, remove])

  const answer = useCallback(
    (approve: boolean) => {
      const request = requestsRef.current[0]
      if (!request || answering === request.requestId) {
        return
      }
      setAnswering(request.requestId)
      void (
        window.api.mobile.answerAccountPairRequest?.({ requestId: request.requestId, approve }) ??
        Promise.resolve(false)
      )
        .catch(() => false)
        // Why remove either way: false means main already settled it (expired or answered elsewhere).
        .then(() => remove(request.requestId))
    },
    [answering, remove]
  )

  return (
    <Dialog open={active !== null} onOpenChange={(open) => !open && answer(false)}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-md"
        data-testid="account-device-pair-dialog"
      >
        <DialogHeader>
          <DialogTitle>
            {translate('auto.components.accountDevicePair.title', 'Allow a phone to connect?')}
          </DialogTitle>
          <DialogDescription>
            {displayed?.accountEmail
              ? translate(
                  'auto.components.accountDevicePair.descriptionWithAccount',
                  'A phone signed in to {{value0}} wants to see and control this computer from the Dolphin app.',
                  { value0: displayed.accountEmail }
                )
              : translate(
                  'auto.components.accountDevicePair.description',
                  'A phone signed in to your Dolphin account wants to see and control this computer from the Dolphin app.'
                )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-md border px-3 py-3">
          <Smartphone className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate font-medium" data-testid="account-device-pair-phone">
            {displayed?.phoneLabel}
          </span>
        </div>

        <p className="text-xs text-muted-foreground">
          {translate(
            'auto.components.accountDevicePair.hint',
            'Only allow it if you just asked to connect from your phone. You can remove it later in Settings → Mobile.'
          )}
        </p>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={answering !== null}
            onClick={() => answer(false)}
          >
            {translate('auto.components.accountDevicePair.decline', 'Decline')}
          </Button>
          <Button type="button" disabled={answering !== null} onClick={() => answer(true)}>
            {translate('auto.components.accountDevicePair.allow', 'Allow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
